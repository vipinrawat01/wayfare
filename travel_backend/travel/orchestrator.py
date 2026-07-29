import os
import json
import logging
import asyncio
from datetime import datetime, timedelta
from django.shortcuts import get_object_or_404
from rest_framework.response import Response
from django.test import RequestFactory
from openai import OpenAI
from .models import Trip, TripItem, TripItinerary

logger = logging.getLogger(__name__)

def parse_llm_json(content: str) -> dict:
    import re
    match = re.search(r"```json\s*(.*?)\s*```", content, re.DOTALL)
    if match:
        content = match.group(1)
    try:
        return json.loads(content)
    except Exception as e:
        logger.error(f"Failed to parse LLM JSON: {e}\nContent: {content}")
        return {}

def build_multi_agent_itinerary(request, trip_id):
    """
    Executes the 4-stage multi-agent pipeline for itinerary generation.
    """
    try:
        from .flight_agent import get_flight_agent
        from .hotel_agent import get_hotel_agent
        from .views import _geoapify_places, search_events, _get_geoapify_key
    except Exception as e:
        logger.error(f"Failed to import agents: {e}")
        return Response({'success': False, 'error': 'Failed to initialize agents'}, status=500)

    trip = get_object_or_404(Trip, id=trip_id, user=request.user)
    start = trip.start_date
    end = trip.end_date if trip.end_date >= trip.start_date else trip.start_date
    num_days = (end - start).days + 1

    body = getattr(request, 'data', None)
    if not body and hasattr(request, 'POST'):
        try:
            body = json.loads(request.body) if request.body else {}
        except:
            body = {}
    origin = body.get('origin') or ''
    user_country = (body.get('country') or '').lower() or None
    destination = trip.destination

    api_key = os.getenv('OPENAI_API_KEY')
    if not api_key:
        return Response({'success': False, 'error': 'OPENAI_API_KEY not configured'}, status=500)
    client = OpenAI(api_key=api_key)

    # ---------------------------------------------------------
    # STAGE 1: Geography & Routing Analyst
    # ---------------------------------------------------------
    logger.info("[orchestrator] STAGE 1: Geography Analyst")
    geo_prompt = (
        "You are an expert travel geography analyst. The user wants to visit a destination for a specific number of days. "
        "Your job is to break down the destination into a logical sequence of 'hubs' (cities or regions to stay in). "
        "For example, if the destination is 'Japan' for 10 days, you might return 3 days 'Tokyo, Japan', 4 days 'Kyoto, Japan', 3 days 'Osaka, Japan'. "
        "If the destination is just a single city (e.g., 'Paris'), return just one hub covering the ENTIRE duration. "
        "The total days of all hubs MUST exactly equal the user's requested Total Days. "
        "Provide your answer as a JSON array of objects, where each object has 'city' (string) and 'days' (integer). "
        "IMPORTANT: The 'city' string MUST be a fully qualified name including the country (e.g., 'London, UK' instead of just 'London'). "
        "Return STRICT JSON ONLY."
    )
    user_msg = f"Destination: {destination}. Total Days: {num_days}."
    
    hubs = []
    try:
        comp = client.chat.completions.create(
            model="gpt-4o-mini",
            messages=[
                {"role": "system", "content": geo_prompt},
                {"role": "user", "content": user_msg}
            ],
            temperature=0.2,
        )
        hubs_data = parse_llm_json(comp.choices[0].message.content)
        if isinstance(hubs_data, list):
            hubs = hubs_data
    except Exception as e:
        logger.error(f"Stage 1 failed: {e}")
    
    if not hubs:
        hubs = [{"city": destination, "days": num_days}]
    
    # Normalize days to perfectly match num_days
    total_assigned_days = sum(h.get('days', 0) for h in hubs)
    if total_assigned_days != num_days:
        logger.warning(f"Geo agent assigned {total_assigned_days} days instead of {num_days}. Overriding.")
        # Just fallback to a single hub to avoid complex date math errors
        hubs = [{"city": destination, "days": num_days}]

    logger.info(f"[orchestrator] Hubs determined: {hubs}")

    # Calculate dates for each hub
    current_date = start
    for hub in hubs:
        hub['start_date'] = current_date
        hub['end_date'] = current_date + timedelta(days=hub['days'] - 1)
        current_date = current_date + timedelta(days=hub['days'])

    # ---------------------------------------------------------
    # STAGE 2: Logistics Agents (Flights & Hotels)
    # ---------------------------------------------------------
    logger.info("[orchestrator] STAGE 2: Logistics Agents")
    outbound_flight = None
    inbound_flight = None
    
    flight_agent = None
    try:
        flight_agent = get_flight_agent()
    except Exception as e:
        logger.warning(f"Flight agent init failed: {e}")

    async def _fetch_logistics():
        tasks = []
        out_task = None
        in_task = None
        h_tasks = []

        if flight_agent and origin:
            out_task = asyncio.create_task(flight_agent.search_and_recommend_flights(
                origin=origin,
                destination=hubs[0]['city'],
                departure_date=str(start),
                adults=int(trip.travelers or 1),
                country=user_country
            ))
            tasks.append(out_task)
            
            in_task = asyncio.create_task(flight_agent.search_and_recommend_flights(
                origin=hubs[-1]['city'],
                destination=origin,
                departure_date=str(end),
                adults=int(trip.travelers or 1),
                country=user_country
            ))
            tasks.append(in_task)

        if hotel_agent:
            for hub in hubs:
                t = asyncio.create_task(hotel_agent.search_and_recommend_hotels(
                    destination=hub['city'],
                    check_in_date=str(hub['start_date']),
                    check_out_date=str(hub['end_date'] + timedelta(days=1)),
                    adults=int(trip.travelers or 1)
                ))
                h_tasks.append((hub, t))
                tasks.append(t)

        if tasks:
            await asyncio.gather(*tasks, return_exceptions=True)

        o_flight = None
        i_flight = None
        
        if out_task and not out_task.exception():
            r = out_task.result()
            f_list = r.get('data', {}).get('flights', []) if isinstance(r, dict) else []
            if f_list: o_flight = f_list[0]
            
        if in_task and not in_task.exception():
            r = in_task.result()
            f_list = r.get('data', {}).get('flights', []) if isinstance(r, dict) else []
            if f_list: i_flight = f_list[0]
            
        for hub, t in h_tasks:
            hub['hotel'] = None
            if not t.exception():
                r = t.result()
                h_list = r.get('data', {}).get('hotels', []) if isinstance(r, dict) else []
                if h_list: hub['hotel'] = h_list[0]
                
        return o_flight, i_flight

    hotel_agent = None
    try:
        hotel_agent = get_hotel_agent()
    except Exception as e:
        logger.warning(f"Hotel agent init failed: {e}")

    try:
        outbound_flight, inbound_flight = asyncio.run(_fetch_logistics())
    except Exception as e:
        logger.warning(f"Logistics fetch failed: {e}")

    # ---------------------------------------------------------
    # STAGE 3: Local Researchers (Attractions, Food, Events)
    # ---------------------------------------------------------
    logger.info("[orchestrator] STAGE 3: Local Researchers")
    geoapify_key = _get_geoapify_key(request)
    
    for hub in hubs:
        c = hub['city']
        print(f"[orchestrator] Local Research for hub: {c}")
        from .views import _geoapify_geocode
        geo = _geoapify_geocode(c, geoapify_key) or {}
        lat = geo.get('lat')
        lon = geo.get('lon')
        if lat and lon:
            print(f"[orchestrator] Geocoded {c} to lat={lat}, lon={lon}. Fetching places...")
            a_res = _geoapify_places(lat, lon, 'tourism.sights,tourism.attraction,entertainment', geoapify_key, name=c) or {}
            r_res = _geoapify_places(lat, lon, 'catering.restaurant,catering.cafe', geoapify_key, name=c) or {}
            
            # Map features to our standard dict format
            hub['attractions'] = [
                {'name': feat.get('properties', {}).get('name', 'Attraction'), 
                 'address': feat.get('properties', {}).get('formatted', ''),
                 'id': feat.get('properties', {}).get('place_id', ''),
                 'price': 0}
                for feat in a_res.get('features', []) if feat.get('properties', {}).get('name')
            ]
            hub['restaurants'] = [
                {'name': feat.get('properties', {}).get('name', 'Restaurant'), 
                 'address': feat.get('properties', {}).get('formatted', ''),
                 'id': feat.get('properties', {}).get('place_id', ''),
                 'price': 0}
                for feat in r_res.get('features', []) if feat.get('properties', {}).get('name')
            ]
            print(f"[orchestrator] Found {len(hub['attractions'])} attractions and {len(hub['restaurants'])} restaurants for {c}.")
        else:
            print(f"[orchestrator] WARNING: Geocode failed for {c}. No lat/lon found.")
            hub['attractions'] = []
            hub['restaurants'] = []
        
        # Events
        hub['events'] = []
        try:
            print(f"[orchestrator] Fetching events for {c}...")
            rf = RequestFactory()
            req = rf.get('/api/events/search/', {
                'destination': c,
                'start_date': str(hub['start_date']),
                'end_date': str(hub['end_date']),
            })
            req.user = request.user
            resp = search_events(req)
            data = getattr(resp, 'data', None) or {}
            if isinstance(data, dict) and data.get('success'):
                events_list = data.get('data', {}).get('events', [])[:10]
                hub['events'] = events_list
                print(f"[orchestrator] Found {len(events_list)} events for {c}.")
            else:
                print(f"[orchestrator] Event search for {c} returned no success flag.")
        except Exception as e:
            print(f"[orchestrator] ERROR: Events fetch failed for {c}: {e}")

    # ---------------------------------------------------------
    # Persist the generated items to database
    # ---------------------------------------------------------
    TripItem.objects.filter(trip=trip).delete()
    
    def add_item(item_type, name, item_price, ext_id, metadata):
        if len(ext_id) > 100:
            ext_id = ext_id[:100]
        TripItem.objects.create(
            trip=trip, item_type=item_type, name=name,
            price=item_price, external_id=ext_id, metadata=metadata,
            is_selected=True
        )

    if outbound_flight:
        add_item('flight', outbound_flight.get('airline', 'Outbound Flight'), float(outbound_flight.get('price') or 0), str(outbound_flight.get('id', '')), outbound_flight)
    if inbound_flight:
        add_item('flight', inbound_flight.get('airline', 'Inbound Flight'), float(inbound_flight.get('price') or 0), str(inbound_flight.get('id', '')), inbound_flight)
        
    for hub in hubs:
        if hub['hotel']:
            add_item('hotel', hub['hotel'].get('name', 'Hotel'), float(hub['hotel'].get('price') or 0), str(hub['hotel'].get('id', '')), hub['hotel'])
        for a in hub['attractions'][:5]:
            add_item('attraction', a.get('name', 'Attraction'), float(a.get('price') or 0), str(a.get('id', '')), a)
        for r in hub['restaurants'][:5]:
            add_item('restaurant', r.get('name', 'Restaurant'), float(r.get('price') or 0), str(r.get('id', '')), r)
        for e in hub['events'][:5]:
            add_item('event', e.get('name', 'Event'), 0, str(e.get('id', '')), e)

    # ---------------------------------------------------------
    # STAGE 4: Daily Itinerary Synthesizer
    # ---------------------------------------------------------
    logger.info("[orchestrator] STAGE 4: Synthesizer")
    
    synth_prompt = (
        f"You are a meticulous trip planner orchestrating a multi-agent travel plan. "
        f"You have been provided with a sequence of geographic hubs, along with flights, hotels, and local activities for each. "
        f"Create a full day-by-day itinerary. "
        f"Rules:\n"
        f"1) Use time ranges 'HH:MM - HH:MM'.\n"
        f"2) Do not repeat the same place.\n"
        f"3) Group activities logically by location to minimize travel distance.\n"
        f"4) When changing hubs, add a 'transport' or 'flight' activity to represent the travel.\n"
        f"5) CRITICAL: On Day 1, add an 'Arrive' flight activity if outbound_flight is provided, AND add a 'hotel' activity for Check-in. On the final day, add a 'Depart' flight activity if inbound_flight is provided, AND a 'hotel' activity for Check-out.\n"
        f"6) IMPORTANT: All output must be translated to English.\n"
        f"7) CRITICAL: You must generate EXACTLY {num_days} days of plans, from Day 1 to Day {num_days}. Do not skip any days.\n"
        f"8) CRITICAL: EVERY single day MUST have at least 3-4 activities. NEVER leave the 'activities' array empty. Fill gaps with meals, leisure, or local exploration.\n"
        f"9) Return STRICT JSON with key 'day_plans' matching this structure exactly:\n"
        f"{{ \"day_plans\": [ {{ \"date\": \"Month DD, YYYY\", \"day_number\": 1, \"activities\": [ {{ \"time\": \"09:00 - 10:00\", \"type\": \"flight|hotel|attraction|meal|transport|event\", \"title\": \"string\", \"location\": \"string\", \"duration\": \"1.0\", \"cost\": 0, \"notes\": \"string\" }} ], \"total_cost\": 0, \"walking_distance\": \"-\", \"weather\": \"\" }} ] }}"
    )
    
    # Simplify the payload sent to LLM to prevent context overflow
    synth_payload = {
        'trip_details': {
            'destination': destination,
            'start_date': str(start),
            'end_date': str(end),
            'num_days': num_days,
            'travelers': trip.travelers,
        },
        'outbound_flight': outbound_flight,
        'inbound_flight': inbound_flight,
        'hubs': []
    }
    
    for h in hubs:
        synth_payload['hubs'].append({
            'city': h['city'],
            'start_date': str(h['start_date']),
            'end_date': str(h['end_date']),
            'days': h['days'],
            'hotel': h['hotel'],
            'candidates': {
                'attractions': [{'name': x.get('name'), 'address': x.get('address')} for x in h['attractions'][:15]],
                'restaurants': [{'name': x.get('name'), 'address': x.get('address')} for x in h['restaurants'][:15]],
                'events': [{'name': x.get('name'), 'date': x.get('date')} for x in h['events'][:5]],
            }
        })
        
    try:
        comp = client.chat.completions.create(
            model="gpt-4o",  # Use stronger model for complex synthesis
            messages=[
                {"role": "system", "content": synth_prompt},
                {"role": "user", "content": json.dumps(synth_payload)}
            ],
            temperature=0.3,
            max_tokens=4096,
        )
        final_itinerary = parse_llm_json(comp.choices[0].message.content)
    except Exception as e:
        logger.error(f"Synthesis failed: {e}")
        return Response({'success': False, 'error': f'Failed to generate itinerary: {e}'}, status=500)

    import datetime

    # Calculate overall total cost
    day_plans = final_itinerary.get('day_plans', [])
    total_cost = 0
    
    for day in day_plans:
        day_cost = 0
        day_number = day.get('day_number', 1)
        activities = day.get('activities', [])
        
        for act in activities:
            cost = float(act.get('cost', 0))
            day_cost += cost
            
            
        day['total_cost'] = round(day_cost, 2)
        total_cost += day_cost

    
    from travel.models import TripItinerary
    itinerary_obj, _ = TripItinerary.objects.get_or_create(trip=trip)
    itinerary_obj.day_plans = day_plans
    itinerary_obj.total_estimated_cost = round(total_cost, 2)
    itinerary_obj.save()
        


    return Response({
        'success': True,
        'data': {
            'itinerary': {
                'day_plans': day_plans,
                'total_cost': total_cost
            }
        }
    })
