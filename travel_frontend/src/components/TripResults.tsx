import React, { useState, useEffect } from 'react';
import { ArrowLeft, Loader2, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import RealTimeItinerary from './RealTimeItinerary';
import { tripService } from '../services/tripService';

interface TripResultsProps {
  onBack: () => void;
}

const loadingMessages = [
  "Analyzing your destination...",
  "Searching for the best flights...",
  "Booking the perfect hotel...",
  "Selecting top-rated restaurants...",
  "Finding amazing local attractions...",
  "Stitching it all together...",
  "Finalizing your schedule..."
];

const TripResults: React.FC<TripResultsProps> = ({ onBack }) => {
  const [status, setStatus] = useState<'idle' | 'generating' | 'completed'>('generating');
  const [loadingMsgIdx, setLoadingMsgIdx] = useState(0);
  const [tripId, setTripId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const tid = localStorage.getItem('currentTripId');
    if (!tid || tid === 'undefined' || tid === 'null') {
      setError("No trip ID found. Please go back and try planning again.");
      return;
    }
    setTripId(tid);

    // Check if itinerary already exists
    tripService.getTrip(tid).then((existing: any) => {
      const existingPlans = existing?.itinerary?.day_plans;
      if (existingPlans && Array.isArray(existingPlans) && existingPlans.length > 0) {
        setStatus('completed');
      } else {
        handleGenerate(tid);
      }
    }).catch(err => {
      console.warn('Failed to check existing trip', err);
    });
  }, []);

  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (status === 'generating') {
      interval = setInterval(() => {
        setLoadingMsgIdx((prev) => (prev + 1) % loadingMessages.length);
      }, 3000);
    }
    return () => clearInterval(interval);
  }, [status]);

  const handleGenerate = async (targetTripId?: string) => {
    const idToUse = targetTripId || tripId;
    if (!idToUse) return;
    setStatus('generating');
    setError(null);
    setLoadingMsgIdx(0);
    
    try {
      let origin: string | undefined;
      let country: string | undefined;
      try {
        const planningRaw = localStorage.getItem('tripPlanningData');
        if (planningRaw) {
          const planning = JSON.parse(planningRaw);
          origin = planning.origin || undefined;
          country = planning.originCountry || undefined;
        }
      } catch {}

      const gen = await tripService.generateFullItinerary(idToUse, { origin, country });
      if (gen && gen.data) {
        setStatus('completed');
      } else {
        throw new Error('No itinerary data returned');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate itinerary');
      setStatus('idle');
    }
  };

  return (
    <div className="min-h-screen bg-background p-6 flex flex-col">
      <div className="max-w-[1400px] mx-auto w-full flex-1 flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between mb-8">
          <div className="flex-1">
            <Button onClick={onBack} variant="outline" className="w-fit">
              <ArrowLeft className="w-4 h-4 mr-2" />
              Back to Planning
            </Button>
          </div>
          
          <div className="flex-none text-center px-4">
            <h1 className="text-3xl md:text-4xl font-bold text-foreground">
              Trip Orchestrator
            </h1>
            <p className="text-foreground-secondary mt-1">
              Your AI-powered travel agent
            </p>
          </div>

          <div className="flex-1" />
        </div>

        {error && (
          <div className="p-4 mb-8 mx-auto max-w-2xl bg-destructive/10 border border-destructive/20 text-destructive rounded-lg text-center">
            {error}
          </div>
        )}

        {/* Content Area */}
        <div className="flex-1 flex flex-col items-center justify-center">
          
          {status === 'idle' && (
            <div className="text-center space-y-8 animate-in fade-in zoom-in duration-500">
              <div className="w-24 h-24 bg-primary/10 rounded-full flex items-center justify-center mx-auto mb-6">
                <Sparkles className="w-12 h-12 text-primary" />
              </div>
              <h2 className="text-4xl font-bold text-foreground max-w-2xl mx-auto">
                Ready to build your perfect trip?
              </h2>
              <p className="text-xl text-muted-foreground max-w-xl mx-auto">
                Our AI agents will search hundreds of flights, hotels, and attractions to build you a seamless day-by-day itinerary in seconds.
              </p>
              <Button 
                onClick={handleGenerate} 
                size="lg" 
                className="mt-8 text-lg px-8 py-6 rounded-full shadow-lg hover:shadow-primary/25 hover:-translate-y-1 transition-all"
              >
                <Sparkles className="w-5 h-5 mr-2" />
                Generate AI Itinerary
              </Button>
            </div>
          )}

          {status === 'generating' && (
            <div className="text-center space-y-8 animate-in fade-in duration-500">
              <div className="relative w-32 h-32 mx-auto">
                <div className="absolute inset-0 bg-primary/20 rounded-full animate-ping" />
                <div className="absolute inset-2 bg-primary/40 rounded-full animate-pulse" />
                <div className="absolute inset-0 flex items-center justify-center">
                  <Loader2 className="w-12 h-12 text-primary animate-spin" />
                </div>
              </div>
              <div className="space-y-2">
                <h2 className="text-3xl font-bold text-foreground">
                  Orchestrating your journey...
                </h2>
                <p className="text-xl text-primary font-medium animate-pulse transition-all">
                  {loadingMessages[loadingMsgIdx]}
                </p>
              </div>
            </div>
          )}

          {status === 'completed' && tripId && (
            <div className="w-full animate-in slide-in-from-bottom-8 fade-in duration-700">
              <RealTimeItinerary tripId={tripId} />
            </div>
          )}

        </div>
      </div>
    </div>
  );
};

export default TripResults;
