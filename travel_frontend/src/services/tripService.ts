import { authService } from './authService';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api';

export interface TripData {
  title: string;
  destination: string;
  description?: string;
  start_date: string;
  end_date: string;
  budget: number;
  travelers: number;
  travel_style: string;
  image_url?: string;
}

export interface TripItemData {
  item_type: 'flight' | 'hotel' | 'attraction' | 'restaurant' | 'transport' | 'activity' | 'event';
  name: string;
  description?: string;
  price: number;
  currency?: string;
  booking_reference?: string;
  external_id?: string;
  metadata?: any;
  is_selected?: boolean;
}

export interface Trip {
  id: string;
  user_username: string;
  title: string;
  destination: string;
  description: string;
  start_date: string;
  end_date: string;
  budget: number;
  travelers: number;
  travel_style: string;
  status: string;
  image_url?: string;
  duration_days: number;
  items: TripItem[];
  budget_info: any;
  itinerary: any;
  created_at: string;
  updated_at: string;
}

export interface TripItem {
  id: string;
  item_type: string;
  name: string;
  description: string;
  price: number;
  currency: string;
  booking_reference: string;
  external_id: string;
  metadata: any;
  is_selected: boolean;
  created_at: string;
  updated_at: string;
}

class TripService {
  private getHeaders(): HeadersInit {
    const headers: HeadersInit = {
      'Content-Type': 'application/json',
    };
    
    const token = authService.getToken();
    console.log('Debug - Auth token:', token ? 'Present' : 'Missing');
    
    if (token) {
      headers['Authorization'] = `Token ${token}`;
    }
    
    console.log('Debug - Final headers:', headers);
    return headers;
  }

  private async makeRequest<T>(url: string, options: RequestInit = {}): Promise<T> {
    try {
      const response = await fetch(url, {
        ...options,
        headers: this.getHeaders(),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        const errorMessage = errorData.message || errorData.error || errorData.detail || `HTTP ${response.status}: ${response.statusText}`;
        throw new Error(errorMessage);
      }

      // Handle empty/void responses (e.g., DELETE 204) gracefully
      const status = response.status;
      const contentType = response.headers.get('content-type') || '';
      if (status === 204 || contentType.indexOf('application/json') === -1) {
        // Try to read text; if empty, return undefined as any
        const text = await response.text().catch(() => '');
        if (!text) {
          console.log('Debug - API Response (no content):', { url, method: options.method || 'GET', status });
          return undefined as unknown as T;
        }
        try {
          const parsed = JSON.parse(text);
          console.log('Debug - API Response (json via text):', { url, method: options.method || 'GET', data: parsed });
          return parsed as T;
        } catch {
          console.log('Debug - API Response (non-json text):', { url, method: options.method || 'GET', status });
          return undefined as unknown as T;
        }
      }

      const responseData = await response.json();
      console.log('Debug - API Response:', { url, method: options.method || 'GET', data: responseData });
      return responseData;
    } catch (error) {
      if (error instanceof Error) {
        throw error;
      }
      throw new Error('Network error occurred');
    }
  }

  // Create a new trip
  async createTrip(tripData: TripData): Promise<Trip> {
    console.log('Debug - Creating trip with data:', tripData);
    console.log('Debug - Headers:', this.getHeaders());
    
    const response = await this.makeRequest<Trip>(`${API_BASE_URL}/trips/`, {
      method: 'POST',
      body: JSON.stringify(tripData),
    });
    
    console.log('Debug - createTrip response:', response);
    return response;
  }

  // Get all trips for the authenticated user (handles paginated or array responses)
  async getTrips(): Promise<Trip[]> {
    const resp = await this.makeRequest<any>(`${API_BASE_URL}/trips/`);
    return Array.isArray(resp) ? resp as Trip[] : (resp?.results ?? []) as Trip[];
  }

  // Get a specific trip by ID
  async getTrip(tripId: string): Promise<Trip> {
    return this.makeRequest<Trip>(`${API_BASE_URL}/trips/${tripId}/`);
  }



  async generateFullItinerary(tripId: string, params?: { origin?: string; country?: string }): Promise<any> {
    return this.makeRequest<any>(`${API_BASE_URL}/trips/${tripId}/itinerary/auto/`, {
      method: 'POST',
      body: JSON.stringify(params || {}),
    });
  }


  async getPlaceGuide(name: string, location: string, type: string, placeId: string = ''): Promise<any> {
    return this.makeRequest<any>(`${API_BASE_URL}/places/guide/`, {
      method: 'POST',
      body: JSON.stringify({ name, city: location, place_type: type, place_id: placeId })
    });
  }

  // Update a trip
  async updateTrip(tripId: string, tripData: Partial<TripData>): Promise<Trip> {
    return this.makeRequest<Trip>(`${API_BASE_URL}/trips/${tripId}/`, {
      method: 'PUT',
      body: JSON.stringify(tripData),
    });
  }

  // Delete a trip
  async deleteTrip(tripId: string): Promise<void> {
    return this.makeRequest<void>(`${API_BASE_URL}/trips/${tripId}/`, {
      method: 'DELETE',
    });
  }

  // Get trip summary
  async getTripSummary(tripId: string): Promise<any> {
    return this.makeRequest<any>(`${API_BASE_URL}/trips/${tripId}/summary/`);
  }

  // Get user dashboard data
  async getDashboardData(): Promise<any> {
    return this.makeRequest<any>(`${API_BASE_URL}/user/dashboard/`);
  }

}

export const tripService = new TripService();
