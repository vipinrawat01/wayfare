import React, { useState, useEffect } from 'react';
import { ArrowLeft, Plus, Calendar, MapPin, Users, Edit2, Trash2, Eye, DollarSign, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { tripService, Trip } from '../services/tripService';

const MyTrips = () => {
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();

  const [trips, setTrips] = useState<Trip[]>([]);
  const [tripToDelete, setTripToDelete] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isAuthenticated) {
      loadTrips();
    }
  }, [isAuthenticated]);

  const loadTrips = async () => {
    try {
      setIsLoading(true);
      setError(null);
      const fetchedTrips = await tripService.getTrips();
      setTrips(fetchedTrips);
    } catch (error) {
      console.error('Error loading trips:', error);
      setError(error instanceof Error ? error.message : 'Failed to load trips');
    } finally {
      setIsLoading(false);
    }
  };

  const handleDeleteTrip = async (tripId: string) => {
    try {
      await tripService.deleteTrip(tripId);
      setTrips(trips.filter(t => t.id !== tripId));
    } catch (error) {
      console.error('Failed to delete trip:', error);
      alert('Failed to delete trip. Please try again.');
    } finally {
      setTripToDelete(null);
    }
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric'
    });
  };

  const getStatusVariant = (status: string): 'default' | 'secondary' | 'outline' => {
    switch (status) {
      case 'ongoing': return 'default';
      case 'completed': return 'secondary';
      default: return 'outline';
    }
  };

  const getTravelStyleName = (style: string) => {
    const styles: { [key: string]: string } = {
      'luxury': 'Luxury',
      'adventure': 'Adventure',
      'cultural': 'Cultural',
      'culinary': 'Culinary'
    };
    return styles[style] || style;
  };

  return (
    <div className="max-w-6xl mx-auto w-full px-6 py-10 space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold text-foreground">My Trips</h1>
          <p className="text-muted-foreground mt-1">Manage and view your travel plans</p>
        </div>
        <Button onClick={() => navigate('/plan')}>
          <Plus className="w-4 h-4" />
          Plan New Trip
        </Button>
      </div>

      {/* Loading State */}
      {isLoading && (
        <Card className="p-12 text-center">
          <Loader2 className="w-8 h-8 text-primary animate-spin mx-auto mb-4" />
          <p className="text-muted-foreground">Loading your trips...</p>
        </Card>
      )}

      {/* Error State */}
      {error && (
        <Card className="p-6 border-destructive/20">
          <p className="text-destructive text-center">{error}</p>
          <div className="flex justify-center mt-4">
            <Button variant="outline" onClick={loadTrips}>Try Again</Button>
          </div>
        </Card>
      )}

      {/* Trips Grid */}
      {!isLoading && !error && trips.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {trips.map((trip) => (
            <Card
              key={trip.id}
              className="overflow-hidden group hover:shadow-lift hover:-translate-y-1 transition-all duration-300"
            >
              <div className="h-40 bg-gradient-to-br from-primary/15 to-accent relative overflow-hidden">
                <img
                  src={trip.image_url || '/placeholder.svg'}
                  alt={trip.destination}
                  className="w-full h-full object-cover opacity-90"
                />
                <Badge variant={getStatusVariant(trip.status)} className="absolute top-3 right-3 capitalize">
                  {trip.status}
                </Badge>
              </div>

              <CardContent className="p-6 space-y-4">
                <div>
                  <h3 className="font-display text-xl font-semibold text-foreground">
                    {trip.destination}
                  </h3>
                  <p className="text-sm text-primary font-medium">
                    {getTravelStyleName(trip.travel_style)} Trip
                  </p>
                </div>

                <div className="space-y-2 text-sm">
                  <div className="flex items-center gap-2 text-muted-foreground">
                    <Calendar className="w-4 h-4 shrink-0" />
                    <span>{formatDate(trip.start_date)} – {formatDate(trip.end_date)}</span>
                  </div>
                  <div className="flex items-center gap-2 text-muted-foreground">
                    <Users className="w-4 h-4 shrink-0" />
                    <span>{trip.travelers} {trip.travelers === 1 ? 'traveler' : 'travelers'}</span>
                  </div>
                  <div className="flex items-center gap-2 text-muted-foreground">
                    <DollarSign className="w-4 h-4 shrink-0" />
                    <span>${trip.budget.toLocaleString()} budget</span>
                  </div>
                </div>

                <div className="flex gap-2 pt-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => navigate(`/trip/${trip.id}`)}
                    className="flex-1"
                  >
                    <Eye className="w-3.5 h-3.5 mr-1" />
                    View
                  </Button>
                  <Button
                    variant="outline"
                    size="icon"
                    onClick={() => navigate('/plan', { state: { editTripId: trip.id } })}
                    className="shrink-0 text-muted-foreground hover:text-foreground"
                    title="Edit Trip"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                  </Button>
                  <Button
                    variant="outline"
                    size="icon"
                    onClick={() => setTripToDelete(trip.id)}
                    className="shrink-0 text-destructive hover:text-destructive hover:bg-destructive/10"
                    title="Delete Trip"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Empty State */}
      {!isLoading && !error && trips.length === 0 && (
        <Card className="p-12 text-center">
          <div className="w-14 h-14 rounded-full bg-primary/10 text-primary flex items-center justify-center mx-auto mb-4">
            <MapPin className="w-7 h-7" />
          </div>
          <h3 className="font-display text-xl font-semibold text-foreground mb-2">
            No trips planned yet
          </h3>
          <p className="text-muted-foreground mb-6">
            Start planning your next adventure with our AI agents
          </p>
          <Button onClick={() => navigate('/plan')}>
            <Plus className="w-4 h-4" />
            Plan Your First Trip
          </Button>
        </Card>
      )}

      <AlertDialog open={!!tripToDelete} onOpenChange={(open) => !open && setTripToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you absolutely sure?</AlertDialogTitle>
            <AlertDialogDescription>
              This action cannot be undone. This will permanently delete your trip
              and remove all associated data from our servers.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction 
              onClick={() => tripToDelete && handleDeleteTrip(tripToDelete)}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default MyTrips;
