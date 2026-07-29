from rest_framework import serializers
from django.contrib.auth.models import User
from django.contrib.auth import authenticate
from .models import UserProfile, Trip, TripItem, TripBudget, TripItinerary, UserPreference, PlaceGuide

class UserRegistrationSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, min_length=8)
    confirm_password = serializers.CharField(write_only=True)
    email = serializers.EmailField(required=True)

    class Meta:
        model = User
        fields = ['username', 'email', 'first_name', 'last_name', 'password', 'confirm_password']

    def validate(self, attrs):
        if attrs['password'] != attrs['confirm_password']:
            raise serializers.ValidationError("Passwords don't match")
        return attrs

    def create(self, validated_data):
        validated_data.pop('confirm_password')
        user = User.objects.create_user(**validated_data)
        return user

class UserLoginSerializer(serializers.Serializer):
    username = serializers.CharField()
    password = serializers.CharField()

    def validate(self, attrs):
        username = attrs.get('username')
        password = attrs.get('password')

        if username and password:
            user = authenticate(username=username, password=password)
            if not user:
                raise serializers.ValidationError('Invalid credentials')
            if not user.is_active:
                raise serializers.ValidationError('User account is disabled')
            attrs['user'] = user
        else:
            raise serializers.ValidationError('Must include username and password')

        return attrs

class ChangePasswordSerializer(serializers.Serializer):
    old_password = serializers.CharField(required=True)
    new_password = serializers.CharField(required=True, min_length=8)

class UserProfileSerializer(serializers.ModelSerializer):
    username = serializers.CharField(source='user.username', read_only=True)
    email = serializers.CharField(source='user.email', read_only=True)
    first_name = serializers.CharField(source='user.first_name', read_only=True)
    last_name = serializers.CharField(source='user.last_name', read_only=True)

    class Meta:
        model = UserProfile
        fields = ['id', 'username', 'email', 'first_name', 'last_name', 'phone_number', 
                 'date_of_birth', 'profile_picture', 'preferences', 'created_at', 'updated_at']



class TripItemSerializer(serializers.ModelSerializer):
    class Meta:
        model = TripItem
        fields = ['id', 'item_type', 'name', 'description', 'price', 'currency', 
                 'booking_reference', 'external_id', 'metadata', 'is_selected', 
                 'created_at', 'updated_at']

fields = ['id', 'day_plans', 'notes', 'created_at', 'updated_at']


class TripBudgetSerializer(serializers.ModelSerializer):
    class Meta:
        model = TripBudget
        fields = '__all__'

class TripItinerarySerializer(serializers.ModelSerializer):
    class Meta:
        model = TripItinerary
        fields = '__all__'

class TripSerializer(serializers.ModelSerializer):
    items = TripItemSerializer(many=True, read_only=True)
    duration_days = serializers.IntegerField(read_only=True)
    budget_info = TripBudgetSerializer(read_only=True)
    itinerary = TripItinerarySerializer(read_only=True)
    user_username = serializers.CharField(source='user.username', read_only=True)

    class Meta:
        model = Trip
        fields = ['id', 'user_username', 'title', 'destination', 'description',
                 'start_date', 'end_date', 'budget', 'travelers', 'travel_style',
                 'status', 'image_url', 'duration_days', 'items', 'budget_info',
                 'itinerary', 'created_at', 'updated_at']
        read_only_fields = ['user']

class TripCreateSerializer(serializers.ModelSerializer):
    class Meta:
        model = Trip
        fields = ['id', 'title', 'destination', 'description', 'start_date', 'end_date', 
                 'budget', 'travelers', 'travel_style', 'image_url']
        read_only_fields = ['id']

    def create(self, validated_data):
        validated_data['user'] = self.context['request'].user
        trip = Trip.objects.create(**validated_data)
        
        # Create associated budget
        TripBudget.objects.create(trip=trip, total_budget=trip.budget)
        
        # Create associated itinerary
        TripItinerary.objects.create(trip=trip)
        
        return trip

class TripItemCreateSerializer(serializers.ModelSerializer):
    class Meta:
        model = TripItem
        fields = ['item_type', 'name', 'description', 'price', 'currency', 
                 'booking_reference', 'external_id', 'metadata', 'is_selected']

    def create(self, validated_data):
        trip_id = self.context['trip_id']
        validated_data['trip_id'] = trip_id
        return TripItem.objects.create(**validated_data)

class UserPreferenceSerializer(serializers.ModelSerializer):
    class Meta:
        model = UserPreference
        fields = ['id', 'preferred_destinations', 'preferred_activities', 
                 'budget_range', 'travel_style_preferences', 'dietary_restrictions', 
                 'accessibility_needs', 'created_at', 'updated_at']

class TripUpdateSerializer(serializers.ModelSerializer):
    class Meta:
        model = Trip
        fields = ['title', 'destination', 'description', 'start_date', 'end_date', 
                 'budget', 'travelers', 'travel_style', 'status', 'image_url']

class TripItemUpdateSerializer(serializers.ModelSerializer):
    class Meta:
        model = TripItem
        fields = ['name', 'description', 'price', 'currency', 'booking_reference', 
                 'external_id', 'metadata', 'is_selected']



class PlaceGuideSerializer(serializers.ModelSerializer):
    class Meta:
        model = PlaceGuide
        fields = ['id', 'place_id', 'place_type', 'name', 'city', 'country', 'guide_data', 'created_at', 'updated_at']
