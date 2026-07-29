from django.urls import path
from . import views

urlpatterns = [
    # Authentication endpoints
    path('auth/register/', views.register_user, name='register'),
    path('auth/login/', views.login_user, name='login'),
    path('auth/logout/', views.logout_user, name='logout'),
    path('auth/change-password/', views.change_password, name='change_password'),
    
    # User profile and preferences
    path('user/profile/', views.user_profile, name='user_profile'),
    path('user/preferences/', views.user_preferences, name='user_preferences'),
    path('user/dashboard/', views.user_dashboard, name='user_dashboard'),
    
    # Trip endpoints
    path('trips/', views.TripListCreateView.as_view(), name='trip_list_create'),
    path('trips/<uuid:pk>/', views.TripDetailView.as_view(), name='trip_detail'),
    path('trips/<uuid:trip_id>/summary/', views.trip_summary, name='trip_summary'),
    path('trips/<uuid:trip_id>/itinerary/auto/', views.generate_full_itinerary, name='generate_full_itinerary'),    

    # Geoapify Places endpoints
    path('places/guide/', views.place_ai_guide, name='place_ai_guide'),
]
