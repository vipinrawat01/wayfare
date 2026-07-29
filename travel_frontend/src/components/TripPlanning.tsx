import React, { useState, useEffect } from 'react';
import {
  MapPin,
  Calendar,
  DollarSign,
  ChevronRight,
  Search,
  Plane,
  PlaneTakeoff,
  Camera,
  Utensils,
  Mountain,
  Star
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useAuth } from '../contexts/AuthContext';
import { tripService, TripData } from '../services/tripService';
import { useNavigate } from 'react-router-dom';

const TripPlanning: React.FC = () => {
  const { isAuthenticated } = useAuth();
  const navigate = useNavigate();

  const [formData, setFormData] = useState({
    destination: '',
    origin: '',
    startDate: '',
    endDate: '',
    budget: '',
    travelers: '1',
    travelStyle: ''
  });

  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const editingTrip = localStorage.getItem('editingTrip');
    if (editingTrip) {
      try {
        const tripData = JSON.parse(editingTrip);
        setFormData((prev) => ({
          destination: String(tripData.destination ?? prev.destination ?? ''),
          origin: String(tripData.origin ?? prev.origin ?? ''),
          startDate: String(tripData.startDate ?? prev.startDate ?? ''),
          endDate: String(tripData.endDate ?? prev.endDate ?? ''),
          budget: String(
            tripData.budget !== undefined && tripData.budget !== null
              ? tripData.budget
              : prev.budget ?? ''
          ),
          travelers: String(
            tripData.travelers !== undefined && tripData.travelers !== null
              ? tripData.travelers
              : prev.travelers ?? '1'
          ),
          travelStyle: String(tripData.travelStyle ?? prev.travelStyle ?? ''),
        }));
      } catch {}
      localStorage.removeItem('editingTrip');
    }
  }, []);

  const travelStyles = [
    { id: 'luxury', name: 'Luxury', icon: Star, desc: 'Premium experiences' },
    { id: 'adventure', name: 'Adventure', icon: Mountain, desc: 'Thrilling activities' },
    { id: 'cultural', name: 'Cultural', icon: Camera, desc: 'Local immersion' },
    { id: 'culinary', name: 'Culinary', icon: Utensils, desc: 'Food experiences' }
  ];

  const popularDestinations = [
    'Tokyo, Japan',
    'Paris, France',
    'New York, USA',
    'Bali, Indonesia',
    'London, UK',
    'Rome, Italy'
  ];

  const handleInputChange = (field: string, value: string) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  const handleSubmit = async () => {
    if (!isAuthenticated) {
      setError('Please log in to save your trip');
      navigate('/login');
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      if (!formData.destination || !formData.origin || !formData.startDate || !formData.endDate || !formData.budget || !formData.travelStyle) {
        throw new Error('Please fill in all required fields');
      }

      const tripData: TripData = {
        title: `${formData.destination} Trip`,
        destination: formData.destination,
        description: `A ${formData.travelStyle} trip to ${formData.destination}`,
        start_date: formData.startDate,
        end_date: formData.endDate,
        budget: parseFloat(formData.budget),
        travelers: parseInt(formData.travelers),
        travel_style: formData.travelStyle,
      };

      const savedTrip = await tripService.createTrip(tripData);

      if (!savedTrip.id) {
        throw new Error('Failed to create trip: No trip ID returned');
      }

      const deriveCityCountry = (raw: string): { cityHint?: string; countryHint?: string } => {
        const parts = String(raw).split(',').map((p) => p.trim()).filter(Boolean);
        if (parts.length === 0) return {};
        const normalize = (s: string) => s.toLowerCase().replace(/\./g, '').trim();
        const knownCountries = new Set([
          'india','canada','united states','usa','united kingdom','uk','england',
          'france','germany','italy','spain','japan','australia','mexico'
        ]);
        const first = parts[0];
        const last = parts[parts.length - 1];
        if (knownCountries.has(normalize(first))) return { countryHint: first, cityHint: last };
        if (knownCountries.has(normalize(last))) return { countryHint: last, cityHint: first };
        return {};
      };

      const { cityHint, countryHint } = deriveCityCountry(formData.destination);

      const planningDataToStore = { ...formData, cityHint, countryHint };
      localStorage.setItem('tripPlanningData', JSON.stringify(planningDataToStore));
      localStorage.setItem('currentTripId', savedTrip.id);



      const existingTripData = localStorage.getItem('existingTripData');
      if (existingTripData) {
        localStorage.setItem('editingTripResults', existingTripData);
      }

      navigate('/results');
    } catch (error) {
      console.error('Error saving trip:', error);
      setError(error instanceof Error ? error.message : 'Failed to save trip');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto w-full px-6 py-10 space-y-8">
      {/* Header */}
      <div>
        <h1 className="font-display text-3xl font-semibold text-foreground">Plan Your Perfect Journey</h1>
        <p className="text-muted-foreground mt-1">Let our AI agents create a personalized travel experience just for you</p>
      </div>

      <div className="grid lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          {/* Destination */}
          <Card>
            <CardContent className="p-6 space-y-4">
              <div className="flex items-center gap-2">
                <MapPin className="w-5 h-5 text-primary" />
                <h3 className="font-display text-xl font-semibold text-foreground">Where do you want to go?</h3>
              </div>

              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <Input
                  placeholder="Enter destination..."
                  value={formData.destination}
                  onChange={(e) => handleInputChange('destination', e.target.value)}
                  className="pl-10 h-12 rounded-xl text-base"
                />
              </div>

              <div className="space-y-2 pt-2">
                <Label className="flex items-center gap-1.5 text-sm">
                  <PlaneTakeoff className="w-4 h-4 text-primary" />
                  Departing from
                </Label>
                <Input
                  placeholder="City you're flying from (e.g. Mumbai, India)"
                  value={formData.origin}
                  onChange={(e) => handleInputChange('origin', e.target.value)}
                  className="h-11 rounded-xl"
                />
                <p className="text-xs text-muted-foreground">
                  If your city has no airport, we'll use the nearest one in the same country.
                </p>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                {popularDestinations.map((destination) => (
                  <Button
                    key={destination}
                    variant="outline"
                    className={`justify-start h-11 rounded-xl ${
                      formData.destination === destination
                        ? 'border-primary bg-primary/5 text-primary'
                        : 'text-muted-foreground hover:text-foreground'
                    }`}
                    onClick={() => handleInputChange('destination', destination)}
                  >
                    <Plane className="w-4 h-4" />
                    {destination}
                  </Button>
                ))}
              </div>
            </CardContent>
          </Card>

          {/* Travel Style */}
          <Card>
            <CardContent className="p-6 space-y-4">
              <h3 className="font-display text-xl font-semibold text-foreground">What's your travel style?</h3>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                {travelStyles.map((style) => {
                  const StyleIcon = style.icon;
                  const isSelected = formData.travelStyle === style.id;

                  return (
                    <Button
                      key={style.id}
                      variant="outline"
                      onClick={() => handleInputChange('travelStyle', style.id)}
                      className={`h-auto py-6 flex flex-col items-center justify-center gap-2 rounded-xl transition-all ${
                        isSelected
                          ? 'border-primary bg-primary/5 text-primary ring-1 ring-primary'
                          : 'text-muted-foreground hover:text-foreground hover:border-primary/50'
                      }`}
                    >
                      <StyleIcon className="w-7 h-7" />
                      <span className="font-semibold text-base">{style.name}</span>
                      <span className="text-xs font-normal opacity-80">{style.desc}</span>
                    </Button>
                  );
                })}
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6">
          {/* When */}
          <Card>
            <CardContent className="p-6 space-y-4">
              <div className="flex items-center gap-2">
                <Calendar className="w-5 h-5 text-primary" />
                <h3 className="font-display text-xl font-semibold text-foreground">When?</h3>
              </div>

              <div className="space-y-4">
                <div className="space-y-2">
                  <Label>Start Date</Label>
                  <Input
                    type="date"
                    value={formData.startDate}
                    onChange={(e) => handleInputChange('startDate', e.target.value)}
                    className="h-11 rounded-xl"
                  />
                </div>
                <div className="space-y-2">
                  <Label>End Date</Label>
                  <Input
                    type="date"
                    value={formData.endDate}
                    onChange={(e) => handleInputChange('endDate', e.target.value)}
                    className="h-11 rounded-xl"
                  />
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Budget & Group */}
          <Card>
            <CardContent className="p-6 space-y-4">
              <div className="flex items-center gap-2">
                <DollarSign className="w-5 h-5 text-primary" />
                <h3 className="font-display text-xl font-semibold text-foreground">Budget &amp; Group</h3>
              </div>

              <div className="space-y-4">
                <div className="space-y-2">
                  <Label>Total Budget (USD)</Label>
                  <div className="relative">
                    <DollarSign className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                    <Input
                      type="number"
                      placeholder="0.00"
                      value={formData.budget}
                      onChange={(e) => handleInputChange('budget', e.target.value)}
                      className="pl-9 h-11 rounded-xl"
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label>Travelers</Label>
                  <Select value={formData.travelers} onValueChange={(val) => handleInputChange('travelers', val)}>
                    <SelectTrigger className="h-11 rounded-xl">
                      <SelectValue placeholder="Select group size" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="1">Solo traveler</SelectItem>
                      <SelectItem value="2">2 travelers</SelectItem>
                      <SelectItem value="3">3 travelers</SelectItem>
                      <SelectItem value="4">4+ travelers</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      {error && (
        <div className="p-4 bg-destructive/10 border border-destructive/20 text-destructive rounded-xl text-center">
          {error}
        </div>
      )}

      <div className="flex justify-center pb-4">
        <Button
          onClick={handleSubmit}
          size="lg"
          className="w-full md:w-auto px-12"
          disabled={!formData.destination || !formData.origin || !formData.startDate || !formData.endDate || isLoading}
        >
          {isLoading ? 'Generating...' : 'Generate'}
          {!isLoading && <ChevronRight className="w-5 h-5" />}
        </Button>
      </div>
    </div>
  );
};

export default TripPlanning;
