from rest_framework import status, generics, permissions
from rest_framework.decorators import api_view, permission_classes
from rest_framework.response import Response
from rest_framework.authtoken.models import Token
from rest_framework.permissions import IsAuthenticated, AllowAny
from django.contrib.auth import authenticate, login, logout
from django.shortcuts import get_object_or_404
from .models import UserProfile, Trip, TripItem, UserPreference, PlaceGuide
from .serializers import (
    UserRegistrationSerializer, UserLoginSerializer, UserProfileSerializer,
    TripSerializer, TripCreateSerializer, TripItemSerializer, TripItemCreateSerializer,
    UserPreferenceSerializer,
    TripUpdateSerializer, ChangePasswordSerializer
)
import os
import requests
from urllib.parse import urlencode
import json
from openai import OpenAI
from django.conf import settings
import time
from functools import lru_cache
import logging

# Authentication Views
@api_view(['POST'])
@permission_classes([AllowAny])
def register_user(request):
    """Register a new user"""
    serializer = UserRegistrationSerializer(data=request.data)
    if serializer.is_valid():
        user = serializer.save()
        token, created = Token.objects.get_or_create(user=user)
        
        # Create user profile
        UserProfile.objects.create(user=user)
        
        return Response({
            'token': token.key,
            'user_id': user.pk,
            'username': user.username,
            'email': user.email,
            'message': 'User registered successfully'
        }, status=status.HTTP_201_CREATED)
    return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

@api_view(['POST'])
@permission_classes([AllowAny])
def login_user(request):
    """Login user and return token"""
    serializer = UserLoginSerializer(data=request.data)
    if serializer.is_valid():
        user = serializer.validated_data['user']
        token, created = Token.objects.get_or_create(user=user)
        
        return Response({
            'token': token.key,
            'user_id': user.pk,
            'username': user.username,
            'email': user.email,
            'message': 'Login successful'
        }, status=status.HTTP_200_OK)
    return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

@api_view(['POST'])
@permission_classes([IsAuthenticated])
def logout_user(request):
    """Logout user by deleting token"""
    try:
        request.user.auth_token.delete()
        return Response({'message': 'Logout successful'}, status=status.HTTP_200_OK)
    except:
        return Response({'message': 'Logout successful'}, status=status.HTTP_200_OK)

@api_view(['POST'])
@permission_classes([IsAuthenticated])
def change_password(request):
    """Change user password"""
    serializer = ChangePasswordSerializer(data=request.data)
    if serializer.is_valid():
        user = request.user
        if not user.check_password(serializer.validated_data['old_password']):
            return Response({"old_password": ["Wrong password."]}, status=status.HTTP_400_BAD_REQUEST)
        user.set_password(serializer.validated_data['new_password'])
        user.save()
        return Response({"message": "Password updated successfully"}, status=status.HTTP_200_OK)
    return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

# User Profile Views
@api_view(['GET', 'PUT'])
@permission_classes([IsAuthenticated])
def user_profile(request):
    """Get or update user profile"""
    profile, created = UserProfile.objects.get_or_create(user=request.user)
    
    if request.method == 'GET':
        serializer = UserProfileSerializer(profile)
        return Response(serializer.data)
    
    elif request.method == 'PUT':
        serializer = UserProfileSerializer(profile, data=request.data, partial=True)
        if serializer.is_valid():
            serializer.save()
            return Response(serializer.data)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

# Trip Views
class TripListCreateView(generics.ListCreateAPIView):
    """List all trips for authenticated user or create new trip"""
    permission_classes = [IsAuthenticated]
    
    def get_queryset(self):
        return Trip.objects.filter(user=self.request.user)
    
    def get_serializer_class(self):
        if self.request.method == 'POST':
            return TripCreateSerializer
        return TripSerializer
    
    def perform_create(self, serializer):
        trip = serializer.save(user=self.request.user)
        return trip
    
    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        trip = self.perform_create(serializer)
        
        # Return the created trip with all fields including id
        response_serializer = TripSerializer(trip)
        response_data = response_serializer.data
        print(f"Debug - Created trip ID: {trip.id}")
        print(f"Debug - Response data: {response_data}")
        return Response(response_data, status=status.HTTP_201_CREATED)

class TripDetailView(generics.RetrieveUpdateDestroyAPIView):
    """Retrieve, update or delete a trip"""
    permission_classes = [IsAuthenticated]
    serializer_class = TripSerializer
    
    def get_queryset(self):
        return Trip.objects.filter(user=self.request.user)
    
    def get_serializer_class(self):
        if self.request.method in ['PUT', 'PATCH']:
            return TripUpdateSerializer
        return TripSerializer

# Trip Items Views

# Trip Itinerary Views

# User Preferences Views
@api_view(['GET', 'PUT'])
@permission_classes([IsAuthenticated])
def user_preferences(request):
    """Get or update user preferences"""
    preferences, created = UserPreference.objects.get_or_create(user=request.user)
    
    if request.method == 'GET':
        serializer = UserPreferenceSerializer(preferences)
        return Response(serializer.data)
    
    elif request.method == 'PUT':
        serializer = UserPreferenceSerializer(preferences, data=request.data, partial=True)
        if serializer.is_valid():
            serializer.save()
            return Response(serializer.data)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

# Additional Utility Views
@api_view(['GET'])
@permission_classes([IsAuthenticated])
def user_dashboard(request):
    """Get user dashboard data"""
    user = request.user
    trips = Trip.objects.filter(user=user)
    
    dashboard_data = {
        'total_trips': trips.count(),
        'planned_trips': trips.filter(status='planned').count(),
        'ongoing_trips': trips.filter(status='ongoing').count(),
        'completed_trips': trips.filter(status='completed').count(),
        'recent_trips': TripSerializer(trips[:5], many=True).data,
        'total_budget': sum(trip.budget for trip in trips),
        'user_info': {
            'username': user.username,
            'email': user.email,
            'first_name': user.first_name,
            'last_name': user.last_name,
        }
    }
    
    return Response(dashboard_data)

@api_view(['POST'])
@permission_classes([IsAuthenticated])
def trip_summary(request, trip_id):
    """Get comprehensive trip summary"""
    trip = get_object_or_404(Trip, id=trip_id, user=request.user)
    
    # Get selected items by type
    selected_items = TripItem.objects.filter(trip=trip, is_selected=True)
    items_by_type = {}
    for item in selected_items:
        if item.item_type not in items_by_type:
            items_by_type[item.item_type] = []
        items_by_type[item.item_type].append(TripItemSerializer(item).data)
    
    # Calculate total spent
    total_spent = sum(item.price for item in selected_items)
    
    summary = {
        'trip': TripSerializer(trip).data,
        'selected_items': items_by_type,
        'total_spent': total_spent,
        'remaining_budget': trip.budget - total_spent,
        'budget_percentage': (total_spent / trip.budget * 100) if trip.budget > 0 else 0
    }
    
    return Response(summary)

# Hotel AI endpoints (SerpAPI Google Hotels)

@api_view(['GET'])
@permission_classes([IsAuthenticated])
def search_events(request):
    """Search events using Ticketmaster Discovery API based on destination and dates.
    Query params: destination, start_date, end_date, countryCode? (ISO-2), size?, page?
    """
    try:
        # Accept multiple env var names for convenience
        apikey = (
            os.getenv('TICKETMASTER_API_KEY')
            or os.getenv('TICKETMASTER_CONSUMER_KEY')
            or os.getenv('TICKETMASTER_APIKEY')
            or os.getenv('TM_API_KEY')
            or os.getenv('CONSUMER_KEY')
        )
        if not apikey:
            return Response({'success': False, 'error': 'Ticketmaster API key not configured'}, status=500)

        destination = request.GET.get('destination')
        start_date = request.GET.get('start_date')  # YYYY-MM-DD
        end_date = request.GET.get('end_date')      # YYYY-MM-DD
        country_code = request.GET.get('countryCode')  # optional ISO 2
        size = request.GET.get('size', '20')
        page = request.GET.get('page', '0')

        if not destination or not start_date or not end_date:
            return Response({'success': False, 'error': 'destination, start_date, end_date are required'}, status=400)

        # Ticketmaster expects ISO8601 date-times. Use full-day ranges.
        start_iso = f"{start_date}T00:00:00Z"
        end_iso = f"{end_date}T23:59:59Z"

        # Prefer city name only for keyword to improve matching
        city_keyword = destination
        try:
            parts = [p.strip() for p in str(destination).split(',') if p.strip()]
            if parts:
                city_keyword = parts[0]
        except Exception:
            city_keyword = destination

        params = {
            'apikey': 'spGaDcjhCt7F4dORB1e5xiHs1KaGLGGB',
            'keyword': city_keyword,
            'startDateTime': start_iso,
            'endDateTime': end_iso,
            'size': size,
            'page': page,
            'sort': 'date,asc',
        }
        if country_code:
            cc = country_code.strip().upper()
            # Normalize some common variants
            if cc == 'UK':
                cc = 'GB'
            if len(cc) == 2 and cc.isalpha():
                params['countryCode'] = cc

        url = 'https://app.ticketmaster.com/discovery/v2/events.json'
        r = requests.get(url, params=params, timeout=20)
        try:
            r.raise_for_status()
        except requests.HTTPError as http_err:
            return Response({'success': False, 'error': f'Ticketmaster HTTP error: {r.status_code} {r.text[:300]}'}, status=502)

        try:
            data = r.json()
        except ValueError:
            return Response({'success': False, 'error': f'Invalid JSON from Ticketmaster: {r.text[:300]}'}, status=502)

        events = []
        embedded = data.get('_embedded', {})
        for ev in embedded.get('events', []):
            name = ev.get('name')
            id_ = ev.get('id')
            dates = ev.get('dates', {})
            start = dates.get('start', {})
            local_date = start.get('localDate')
            local_time = start.get('localTime')
            url_tm = ev.get('url')
            price = None
            if 'priceRanges' in ev and isinstance(ev['priceRanges'], list) and ev['priceRanges']:
                pr = ev['priceRanges'][0]
                price = pr.get('min')
            venue_name = None
            city = None
            if '_embedded' in ev and 'venues' in ev['_embedded'] and ev['_embedded']['venues']:
                v = ev['_embedded']['venues'][0]
                venue_name = v.get('name')
                city = (v.get('city') or {}).get('name')

            image = None
            if 'images' in ev and isinstance(ev['images'], list) and ev['images']:
                image = ev['images'][0].get('url')

            events.append({
                'id': id_,
                'name': name,
                'date': local_date,
                'time': local_time,
                'location': f"{venue_name or ''}{' • ' if venue_name and city else ''}{city or ''}",
                'price': price or 0,
                'url': url_tm,
                'image': image,
            })

        return Response({'success': True, 'data': {'events': events, 'total': len(events)}})
    except requests.HTTPError as e:
        return Response({'success': False, 'error': f'Ticketmaster HTTP error: {str(e)}'}, status=502)
    except Exception as e:
        return Response({'success': False, 'error': f'Failed to search events: {str(e)}'}, status=500)

# ---------------------- Geoapify Helpers & Endpoints ----------------------

def _get_geoapify_key(request) -> str:
    # Prefer env; allow override via request; fallback to provided key (per user request)
    env_key = os.getenv('GEOAPIFY_API_KEY')
    body_key = None
    query_key = None
    try:
        body_key = request.data.get('api_key') if hasattr(request, 'data') else None
    except Exception:
        body_key = None
    try:
        query_key = request.GET.get('api_key') if hasattr(request, 'GET') else None
    except Exception:
        query_key = None
    return env_key or body_key or query_key or '0c2d35c01c5c4a17a1ec30454a231ef4'

def _http_get_json(url: str, timeout: tuple[int, int] = (8, 30), max_retries: int = 2, backoff: float = 0.75):
    """HTTP GET with retries/backoff that returns parsed JSON or raises.
    timeout: (connect_timeout, read_timeout)
    """
    for attempt in range(max_retries + 1):
        try:
            r = requests.get(url, timeout=timeout)
            r.raise_for_status()
            return r.json()
        except (requests.ReadTimeout, requests.Timeout) as e:
            if attempt < max_retries:
                sleep_s = backoff * (2 ** attempt)
                logging.warning("[net] timeout %s on %s (attempt %s/%s) -> sleeping %.2fs", type(e).__name__, url, attempt + 1, max_retries + 1, sleep_s)
                time.sleep(sleep_s)
                continue
            logging.error("[net] timeout final on %s: %s", url, e)
            raise
        except requests.HTTPError as e:
            # Don't retry on HTTP status errors by default
            logging.error("[net] HTTP error on %s: %s %s", url, r.status_code if 'r' in locals() else '?', e)
            raise
        except Exception as e:
            if attempt < max_retries:
                sleep_s = backoff * (2 ** attempt)
                logging.warning("[net] error %s on %s (attempt %s/%s) -> sleeping %.2fs", type(e).__name__, url, attempt + 1, max_retries + 1, sleep_s)
                time.sleep(sleep_s)
                continue
            logging.error("[net] error final on %s: %s", url, e)
            raise

@lru_cache(maxsize=128)
def _geoapify_geocode(destination: str, api_key: str):
    def _do_request(params: dict):
        url = f'https://api.geoapify.com/v1/geocode/search?{urlencode(params)}'
        return _http_get_json(url, timeout=(8, 30), max_retries=2)

    try:
        dest = (destination or '').strip()
        if not dest:
            return None
        # Attempt 1: full text
        params = {'text': dest, 'apiKey': api_key, 'limit': 1, 'lang': 'en'}
        data = _do_request(params)
        features = data.get('features', [])
        # Attempt 2: first token (likely city) with type hint
        if not features:
            try:
                city_token = dest.split(',')[0].strip()
            except Exception:
                city_token = dest
            params2 = {'text': city_token, 'type': 'city', 'apiKey': api_key, 'limit': 1, 'lang': 'en'}
            data = _do_request(params2)
            features = data.get('features', [])
        if not features:
            return None
        feat = features[0]
        geom = feat.get('geometry', {})
        coords = geom.get('coordinates', [])
        if not coords or len(coords) < 2:
            return None
        lon, lat = float(coords[0]), float(coords[1])
        props = feat.get('properties', {})
        return {
            'lat': lat,
            'lon': lon,
            'city': props.get('city') or props.get('town') or props.get('village'),
            'country': props.get('country_code'),
            'formatted': props.get('formatted'),
            'place_id': props.get('place_id'),
        }
    except Exception:
        return None

def _geoapify_places(lat: float, lon: float, categories: str, api_key: str, limit: int = 20, radius_m: int = 15000, name: str | None = None, place_id: str | None = None):
    params = {
        'categories': categories,
        'filter': f'place:{place_id}' if place_id else f'circle:{lon},{lat},{radius_m}',
        'bias': f'proximity:{lon},{lat}',
        'limit': limit,
        'lang': 'en',
        'apiKey': api_key,
    }
    if name:
        params['name'] = name
    url = f'https://api.geoapify.com/v2/places?{urlencode(params)}'
    return _http_get_json(url, timeout=(8, 35), max_retries=2)

@api_view(['POST', 'GET'])
@permission_classes([IsAuthenticated])
def place_ai_guide(request):
    """Return a detailed place guide, serving from the DB cache (PlaceGuide) when
    we've already generated one for this place, and generating + persisting a new
    one via OpenAI otherwise. Cache key is (place_id, place_type)."""
    try:
        data = request.GET if request.method == 'GET' else request.data
        name = (data.get('name') or data.get('q') or '').strip()
        city = (data.get('city') or data.get('destination') or '').strip()
        country = (data.get('country') or '').strip()
        context = (data.get('context') or '').strip()
        place_id = (data.get('place_id') or '').strip()
        place_type = (data.get('place_type') or 'attraction').strip()
        if not name:
            return Response({'success': False, 'error': 'name is required'}, status=400)
        if place_type not in dict(PlaceGuide.PLACE_TYPE_CHOICES):
            place_type = 'attraction'

        # Serve from cache if we already have a guide for this exact place.
        if place_id:
            cached = PlaceGuide.objects.filter(place_id=place_id, place_type=place_type).first()
            if cached:
                return Response({'success': True, 'data': cached.guide_data, 'cached': True}, status=200)

        api_key = settings.OPENAI_API_KEY or os.getenv('OPENAI_API_KEY')
        if not api_key:
            return Response({'success': False, 'error': 'OPENAI_API_KEY not configured'}, status=500)

        client = OpenAI(api_key=api_key)

        system_prompt = (
            "You are a precise local travel guide. Produce STRICT JSON only. "
            "Be concise but helpful. If unsure, say 'Unknown' rather than hallucinating. "
            "IMPORTANT: All output, including names, descriptions, and location details originally in foreign languages, MUST be translated to and returned in English."
        )
        user_prompt = {
            "place": name,
            "city": city,
            "country": country,
            "extra_context": context,
            "output_schema": {
                "place": {"name": "", "city": "", "country": "", "type": "", "summary": ""},
                "bestTimes": {
                    "overall": "",
                    "byTimeOfDay": [{"time": "Morning|Afternoon|Evening|Night", "whatToExpect": "", "tips": ""}],
                    "seasonal": [{"season": "", "why": ""}],
                    "crowdLevels": [{"time": "", "level": "Low|Moderate|High"}]
                },
                "photoGuide": {"bestSpots": [""], "bestTimes": "", "tips": [""]},
                "highlights": [{"title": "", "description": ""}],
                "practicalInfo": {
                    "tickets": {"required": "Yes|No|Unknown", "price": "", "whereToBuy": ""},
                    "openingHours": "",
                    "duration": "",
                    "howToReach": "",
                    "accessibility": "",
                    "safety": "",
                    "etiquette": "",
                    "localRules": ""
                },
                "nearby": [{"name": "", "distance": "", "whyVisit": ""}],
                "suggestedItineraries": [
                    {"duration": "2h", "plan": [{"time": "", "activity": ""}]}
                ]
            }
        }

        completion = client.chat.completions.create(
            model=(settings.OPENAI_MODEL or "gpt-4o-mini"),
            temperature=0.2,
            response_format={"type": "json_object"},
            messages=[
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": json.dumps(user_prompt)}
            ]
        )
        content = completion.choices[0].message.content if completion.choices else "{}"
        try:
            data = json.loads(content)
        except Exception:
            data = {"raw": content}

        # Persist so the next click on this place (by anyone) hits the cache above.
        if place_id and isinstance(data, dict) and 'raw' not in data:
            try:
                PlaceGuide.objects.update_or_create(
                    place_id=place_id,
                    place_type=place_type,
                    defaults={'name': name, 'city': city, 'country': country, 'guide_data': data},
                )
            except Exception as cache_err:
                logger.warning("[place_ai_guide] failed to cache guide for place_id=%s: %s", place_id, cache_err)

        return Response({"success": True, "data": data, "cached": False}, status=200)
    except Exception as e:
        return Response({"success": False, "error": f"Failed to generate guide: {str(e)}"}, status=500)

logger = logging.getLogger(__name__)

@api_view(['POST'])
@permission_classes([IsAuthenticated])
def generate_full_itinerary(request, trip_id):
    """Multi-agent style orchestration to auto-generate a full itinerary."""
    from .orchestrator import build_multi_agent_itinerary
    return build_multi_agent_itinerary(request, trip_id)

