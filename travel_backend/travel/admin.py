from django.contrib import admin
from .models import UserProfile, Trip, TripItem, TripBudget, TripItinerary, UserPreference, PlaceGuide

@admin.register(UserProfile)
class UserProfileAdmin(admin.ModelAdmin):
    list_display = ['user', 'phone_number', 'created_at']
    search_fields = ['user__username', 'user__email']
    list_filter = ['created_at']

@admin.register(Trip)
class TripAdmin(admin.ModelAdmin):
    list_display = ['title', 'user', 'destination', 'start_date', 'end_date', 'status', 'budget']
    list_filter = ['status', 'travel_style', 'start_date', 'created_at']
    search_fields = ['title', 'destination', 'user__username']
    readonly_fields = ['id', 'created_at', 'updated_at']
    date_hierarchy = 'start_date'

@admin.register(TripItem)
class TripItemAdmin(admin.ModelAdmin):
    list_display = ['name', 'trip', 'item_type', 'price', 'is_selected']
    list_filter = ['item_type', 'is_selected', 'created_at']
    search_fields = ['name', 'trip__title']
    readonly_fields = ['id', 'created_at', 'updated_at']

@admin.register(TripBudget)
class TripBudgetAdmin(admin.ModelAdmin):
    list_display = ['trip', 'total_budget', 'spent_amount', 'remaining_budget', 'spent_percentage']
    readonly_fields = ['remaining_budget', 'spent_percentage']
    search_fields = ['trip__title']

@admin.register(TripItinerary)
class TripItineraryAdmin(admin.ModelAdmin):
    list_display = ['trip', 'created_at']
    search_fields = ['trip__title']
    readonly_fields = ['created_at', 'updated_at']

@admin.register(UserPreference)
class UserPreferenceAdmin(admin.ModelAdmin):
    list_display = ['user', 'created_at']
    search_fields = ['user__username']
    readonly_fields = ['created_at', 'updated_at']



@admin.register(PlaceGuide)
class PlaceGuideAdmin(admin.ModelAdmin):
    list_display = ['name', 'place_type', 'city', 'country', 'created_at']
    list_filter = ['place_type', 'created_at']
    search_fields = ['name', 'place_id', 'city']
    readonly_fields = ['id', 'created_at', 'updated_at']
