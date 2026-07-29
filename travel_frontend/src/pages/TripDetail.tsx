import React, { useState, useEffect } from 'react';
import { ArrowLeft, Users, Edit, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { useNavigate, useParams } from 'react-router-dom';
import RealTimeItinerary from '@/components/RealTimeItinerary';
import { tripService, Trip } from '@/services/tripService';

const TripDetail: React.FC = () => {
  const navigate = useNavigate();
  const { tripId } = useParams();

  const [trip, setTrip] = useState<Trip | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!tripId) return;
    let cancelled = false;

    (async () => {
      try {
        setIsLoading(true);
        setError(null);
        const data = await tripService.getTrip(tripId);
        if (!cancelled) setTrip(data);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Failed to load trip');
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [tripId]);

  if (isLoading) {
    return (
      <div className="max-w-6xl mx-auto w-full px-6 py-10">
        <Card className="p-12 text-center">
          <Loader2 className="w-8 h-8 text-primary animate-spin mx-auto mb-4" />
          <p className="text-muted-foreground">Loading trip...</p>
        </Card>
      </div>
    );
  }

  if (error || !trip) {
    return (
      <div className="max-w-6xl mx-auto w-full px-6 py-10">
        <Card className="p-12 text-center">
          <p className="text-destructive mb-4">{error || 'Trip not found'}</p>
          <Button variant="outline" onClick={() => navigate('/my-trips')}>
            <ArrowLeft className="w-4 h-4" />
            Back to My Trips
          </Button>
        </Card>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto w-full px-6 py-10 space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <Button variant="outline" onClick={() => navigate('/my-trips')}>
          <ArrowLeft className="w-4 h-4" />
          Back to My Trips
        </Button>

        <div className="text-center order-first sm:order-none w-full sm:w-auto">
          <h1 className="font-display text-3xl font-semibold text-foreground">
            {trip.title}
          </h1>
          <p className="text-muted-foreground">
            {trip.destination} &middot; {new Date(trip.start_date).toLocaleDateString()} - {new Date(trip.end_date).toLocaleDateString()}
          </p>
        </div>

        <div className="flex gap-2">
          <Button variant="outline" onClick={() => navigate('/plan', { state: { editTripId: trip.id } })}>
            <Edit className="w-4 h-4" />
            Edit
          </Button>
        </div>
      </div>

      {/* Trip Info */}
      <Card className="p-6">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-primary/15 flex items-center justify-center text-primary">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <p className="font-medium text-foreground">
                {trip.travelers} {trip.travelers === 1 ? 'Traveler' : 'Travelers'}
              </p>
              <Badge variant="outline" className="capitalize mt-0.5">{trip.status}</Badge>
            </div>
          </div>
          <div className="sm:text-right">
            <p className="font-display text-2xl font-semibold text-primary">${Number(trip.budget).toLocaleString()}</p>
            <p className="text-sm text-muted-foreground">Total Budget</p>
          </div>
        </div>
      </Card>

      {/* Live Itinerary */}
      <RealTimeItinerary tripId={trip.id} />
    </div>
  );
};

export default TripDetail;
