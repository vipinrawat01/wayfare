import os
import json
import re
import math
from typing import Dict, List, Optional, Any
from serpapi import GoogleSearch
from dotenv import load_dotenv

load_dotenv()

def haversine(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    R = 6371
    dLat = math.radians(lat2 - lat1)
    dLon = math.radians(lon2 - lon1)
    a = (math.sin(dLat/2) * math.sin(dLat/2) + 
         math.cos(math.radians(lat1)) * math.cos(math.radians(lat2)) * 
         math.sin(dLon/2) * math.sin(dLon/2))
    c = 2 * math.atan2(math.sqrt(a), math.sqrt(1-a))
    return R * c

class FlightSearchTool:
    """Thin wrapper around SerpAPI Google Flights."""

    def __init__(self, serpapi_key: str):
        self.serpapi_key = serpapi_key

    def search_flights(
        self,
        origin: str,
        destination: str,
        departure_date: str,
        return_date: Optional[str] = None,
        adults: int = 1,
        cabin_class: str = "economy",
    ) -> Dict[str, Any]:
        params = {
            "engine": "google_flights",
            "api_key": self.serpapi_key,
            "departure_id": origin,
            "arrival_id": destination,
            "outbound_date": departure_date,
            "adults": adults,
            "currency": "USD",
            "hl": "en",
            "type": 2, # 2 means one-way flight, fixes missing return_date error
        }
        if return_date:
            params["return_date"] = return_date
        if cabin_class != "economy":
            params["cabin_class"] = cabin_class

        try:
            print(f"[flight_agent] Trying SerpAPI search: {origin} -> {destination}")
            results = GoogleSearch(params).get_dict()
            if 'error' in results:
                print(f"[flight_agent] SerpAPI Error: {results['error']}")
        except Exception as e:
            return {"success": False, "error": str(e), "flights": []}

        return self._process_results(results)

    def _process_results(self, results: Dict[str, Any]) -> Dict[str, Any]:
        flights = []
        for key in ("best_flights", "other_flights"):
            flights.extend(results.get(key, []) or [])

        processed = [self._extract(f) for f in flights]
        processed = [f for f in processed if f]

        return {
            "success": True,
            "flights": processed,
            "total_results": len(processed),
        }

    def _extract(self, flight_option: Dict[str, Any]) -> Optional[Dict[str, Any]]:
        legs = flight_option.get("flights", [])
        if not legs:
            return None
        first, last = legs[0], legs[-1]
        total_duration = flight_option.get("total_duration", 0)

        return {
            "airline": first.get("airline", "Unknown"),
            "price": flight_option.get("price", 0),
            "departure": first.get("departure_airport", {}).get("id", ""),
            "arrival": last.get("arrival_airport", {}).get("id", ""),
            "departureTime": first.get("departure_airport", {}).get("time", ""),
            "arrivalTime": last.get("arrival_airport", {}).get("time", ""),
            "duration": f"{total_duration // 60}h {total_duration % 60}m",
            "stops": len(flight_option.get("layovers", [])),
        }


class FlightAIAgent:
    """
    Flight Agent using geocoding and standard Haversine distance
    to find real airport codes instead of LLM hallucination.
    Expands radius iteratively if no flights are found.
    """

    def __init__(self, serpapi_key: str):
        self.flight_search = FlightSearchTool(serpapi_key)

    def _get_closest_airports(self, lat: float, lon: float, radius_deg: float, limit: int = 3) -> List[str]:
        import csv
        import os
        from django.conf import settings
        
        csv_path = os.path.join(settings.BASE_DIR.parent, 'airports.csv')
        airports = []
        
        try:
            with open(csv_path, 'r', encoding='utf-8') as f:
                reader = csv.DictReader(f)
                for row in reader:
                    # Filter to only large/medium airports with an IATA code
                    if row['type'] in ('large_airport', 'medium_airport') and row['iata_code']:
                        try:
                            a_lat = float(row['latitude_deg'])
                            a_lon = float(row['longitude_deg'])
                            
                            # Rough bounding box check before calculating exact distance
                            if (lat - radius_deg) <= a_lat <= (lat + radius_deg) and \
                               (lon - radius_deg) <= a_lon <= (lon + radius_deg):
                                airports.append({
                                    'iata_code': row['iata_code'],
                                    'latitude': a_lat,
                                    'longitude': a_lon
                                })
                        except ValueError:
                            continue
        except Exception as e:
            print(f"[flight_agent] Failed to read airports.csv: {e}")
            return []
            
        # Sort using precise Python math
        airports.sort(key=lambda a: haversine(lat, lon, a['latitude'], a['longitude']))
        
        return [a['iata_code'] for a in airports[:limit]]

    async def search_and_recommend_flights(
        self,
        origin: str,
        destination: str,
        departure_date: str,
        return_date: Optional[str] = None,
        adults: int = 1,
        cabin_class: str = "economy",
        country: Optional[str] = None,
        **kwargs
    ) -> Dict[str, Any]:

        print(f"[flight_agent] Starting search for '{origin}' -> '{destination}'")

        from travel.views import _geoapify_geocode
        from asgiref.sync import sync_to_async
        
        geo_api_key = os.getenv('GEOAPIFY_API_KEY')
        if not geo_api_key:
            return {
                "success": False,
                "data": {"summary": "Missing Geoapify API Key", "flights": []}
            }

        # Geocode
        origin_geo = _geoapify_geocode(origin, geo_api_key)
        dest_geo = _geoapify_geocode(destination, geo_api_key)
        
        if not origin_geo or not dest_geo:
            return {
                "success": False,
                "data": {"summary": "Failed to geocode locations", "flights": []}
            }

        origin_lat, origin_lon = origin_geo['lat'], origin_geo['lon']
        dest_lat, dest_lon = dest_geo['lat'], dest_geo['lon']

        # Expanding radius tiers: roughly 111km, 275km, 550km
        radius_tiers = [1.0, 2.5, 5.0]
        limits = [3, 5, 8] # Pull more airports as we expand
        
        failed_origin_codes = []
        failed_dest_codes = []
        already_tried_combos = set()
        attempt = 0

        for tier_idx in range(len(radius_tiers)):
            radius = radius_tiers[tier_idx]
            limit = limits[tier_idx]
            print(f"[flight_agent] Expansion {tier_idx+1}: radius={radius}deg, limit={limit}")

            origin_codes = await sync_to_async(self._get_closest_airports)(origin_lat, origin_lon, radius, limit)
            dest_codes = await sync_to_async(self._get_closest_airports)(dest_lat, dest_lon, radius, limit)

            print(f"[flight_agent] Origin closest: {origin_codes}")
            print(f"[flight_agent] Dest closest: {dest_codes}")

            # Generate combinations we haven't tried yet
            combos = []
            for i, o_code in enumerate(origin_codes):
                for j, d_code in enumerate(dest_codes):
                    if (o_code, d_code) not in already_tried_combos:
                        combos.append((i+j, o_code, d_code))
            
            # Sort by closest index sum
            combos.sort(key=lambda x: x[0])
            
            # If no new combos, continue to next expansion
            if not combos:
                continue
                
            for _, o_code, d_code in combos:
                attempt += 1
                already_tried_combos.add((o_code, d_code))
                print(f"[flight_agent] Attempt {attempt}: {o_code} -> {d_code} (Radius tier {tier_idx+1})")
                
                # Make SerpAPI request asynchronously so it doesn't block
                result = await sync_to_async(self.flight_search.search_flights)(
                    origin=o_code,
                    destination=d_code,
                    departure_date=departure_date,
                    return_date=return_date,
                    adults=adults,
                    cabin_class=cabin_class,
                )

                flights = result.get("flights", [])
                if flights:
                    print(f"[flight_agent] Found {len(flights)} flights on attempt {attempt}!")
                    return {
                        "success": True,
                        "data": {
                            "flights": flights,
                            "total_flights": len(flights),
                            "used_origin_code": o_code,
                            "used_dest_code": d_code,
                            "attempts": attempt,
                        },
                    }

                print(f"[flight_agent] No flights for {o_code}->{d_code}. Moving to next combo.")
                if o_code not in failed_origin_codes: failed_origin_codes.append(o_code)
                if d_code not in failed_dest_codes: failed_dest_codes.append(d_code)

        print(f"[flight_agent] Finished all combos across all expansions, no flights found.")
        return {
            "success": True,
            "data": {
                "flights": [],
                "total_flights": 0,
                "summary": f"No flights found after {attempt} attempt(s) across {len(radius_tiers)} expansions.",
                "tried_origin_codes": failed_origin_codes,
                "tried_dest_codes": failed_dest_codes,
            },
        }

def get_flight_agent() -> FlightAIAgent:
    serpapi_key = os.getenv("SERPAPI_KEY")
    if not serpapi_key:
        raise ValueError("SERPAPI_KEY environment variable is required")
    return FlightAIAgent(serpapi_key)
