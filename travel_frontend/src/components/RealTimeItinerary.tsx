import React, { useState, useEffect } from 'react';
import { Card } from '@/components/ui/card';
import {
  Clock,
  MapPin,
  Plane,
  Hotel,
  Camera,
  Utensils,
  CheckCircle,
  Play,
  Pause,
  RotateCcw,
  AlertTriangle,
  Loader2,
  BookOpen,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { tripService } from '@/services/tripService';

interface RealTimeItineraryProps {
  tripId: string;
}

interface ItineraryDay {
  date: string;
  dayNumber: number;
  activities: Activity[];
  totalCost: number;
  walkingDistance: string;
  weather: string;
}

interface Activity {
  id: string;
  time: string;
  type: 'flight' | 'hotel' | 'attraction' | 'meal' | 'transport';
  title: string;
  location: string;
  duration: string;
  cost: number;
  notes?: string;
  tips?: string;
  completed?: boolean;
  actualTime?: string;
  estimatedDelay?: number;
}

const RealTimeItinerary: React.FC<RealTimeItineraryProps> = ({ tripId }) => {
  const [selectedDay, setSelectedDay] = useState(0);
  const [currentTime, setCurrentTime] = useState(new Date());
  const [isLive, setIsLive] = useState(false);
  const [activities, setActivities] = useState<ItineraryDay[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isGenerating, setIsGenerating] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [guides, setGuides] = useState<Record<string, { loading: boolean; text: string | null; error: string | null }>>({});

  // Convert backend itinerary into local ItineraryDay shape
  const fromBackend = (data: any): ItineraryDay[] => {
    const plans = data?.day_plans || [];
    return plans.map((p: any) => ({
      date: String(p.date || ''),
      dayNumber: Number(p.day_number || 0),
      weather: String(p.weather || ''),
      walkingDistance: String(p.walking_distance || '—'),
      totalCost: Number(p.total_cost || 0),
      activities: (Array.isArray(p.activities) ? p.activities : []).map((a: any, idx: number) => ({
        id: String(idx + 1),
        time: String(a.time || '09:00'),
        type: (a.type || 'attraction') as Activity['type'],
        title: String(a.title || ''),
        location: String(a.location || ''),
        duration: String(a.duration || '1.0'),
        cost: Number(a.cost || 0),
        notes: a.notes ? String(a.notes) : undefined,
        tips: a.tips ? String(a.tips) : undefined,
        completed: false,
      })),
    }));
  };

  const loadItinerary = async () => {
    try {
      setLoadError(null);
      const existing = await tripService.getTrip(tripId);
      const existingPlans = (existing as any)?.itinerary?.day_plans;
      if (existingPlans && Array.isArray(existingPlans) && existingPlans.length > 0) {
        setActivities(fromBackend((existing as any).itinerary));
      } else {
        setActivities([]);
      }
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to load itinerary');
      setActivities([]);
    }
  };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setIsLoading(true);
      await loadItinerary();
      if (!cancelled) setIsLoading(false);
    })();

    // Update current time every minute
    const timer = setInterval(() => {
      setCurrentTime(new Date());
    }, 60000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [tripId]);

  const handleGenerate = async () => {
    if (isGenerating) return;
    setIsGenerating(true);
    setLoadError(null);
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
      const gen = await tripService.generateFullItinerary(tripId, { origin, country });
      if (gen && gen.data) {
        setActivities(fromBackend(gen.data.itinerary ? gen.data.itinerary : gen.data));
      } else {
        throw new Error('No itinerary data returned');
      }
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to generate itinerary');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleLoadGuide = async (activity: Activity) => {
    if (guides[activity.id]) {
      // Toggle off if already loaded and shown
      setGuides(prev => {
        const next = { ...prev };
        delete next[activity.id];
        return next;
      });
      return;
    }

    setGuides(prev => ({ ...prev, [activity.id]: { loading: true, text: null, error: null } }));
    try {
      const response = await tripService.getPlaceGuide(activity.title, activity.location, activity.type, activity.id);
      if (response && response.data) {
        const d = response.data;
        let text = '';
        if (d.place?.summary) text += d.place.summary + '\n\n';
        if (d.bestTimes?.overall) text += `📍 Best Times: ${d.bestTimes.overall}\n\n`;
        if (d.practicalInfo?.duration) text += `⏱️ Duration: ${d.practicalInfo.duration}\n`;
        if (d.practicalInfo?.tickets?.price) text += `🎟️ Tickets: ${d.practicalInfo.tickets.price}\n`;
        if (d.practicalInfo?.openingHours) text += `🕒 Hours: ${d.practicalInfo.openingHours}\n`;
        
        if (!text.trim()) {
           text = JSON.stringify(d, null, 2);
        }
        setGuides(prev => ({ ...prev, [activity.id]: { loading: false, text: text.trim(), error: null } }));
      } else if (response && response.guide) {
        setGuides(prev => ({ ...prev, [activity.id]: { loading: false, text: response.guide, error: null } }));
      } else {
        throw new Error('Guide not found');
      }
    } catch (err) {
      setGuides(prev => ({
        ...prev,
        [activity.id]: { loading: false, text: null, error: 'Failed to load guide. Please try again.' }
      }));
    }
  };

  const toggleActivityCompletion = (dayIndex: number, activityId: string) => {
    setActivities(prev => prev.map((day, dIndex) => {
      if (dIndex === dayIndex) {
        return {
          ...day,
          activities: day.activities.map(activity => {
            if (activity.id === activityId) {
              const completed = !activity.completed;
              const now = new Date();
              const actualTime = completed ? now.toLocaleTimeString('en-US', { hour12: false, hour: '2-digit', minute: '2-digit' }) : undefined;
              
              return {
                ...activity,
                completed,
                actualTime: completed ? actualTime : undefined
              };
            }
            return activity;
          })
        };
      }
      return day;
    }));

    // Auto-adjust subsequent activities if there's a delay
    if (isLive) {
      autoAdjustItinerary(dayIndex, activityId);
    }
  };

  const autoAdjustItinerary = (dayIndex: number, completedActivityId: string) => {
    const currentActivity = activities[dayIndex]?.activities.find(a => a.id === completedActivityId);
    if (!currentActivity?.actualTime) return;

    const [actualHour, actualMinute] = currentActivity.actualTime.split(':').map(Number);
    const parseRange = (t: string) => {
      const parts = t.split('-').map(s => s.trim());
      return parts.length >= 2 ? { start: parts[0], end: parts[1] } : { start: t };
    };
    const { start, end } = parseRange(currentActivity.time);
    const [scheduledHour, scheduledMinute] = start.split(':').map(Number);
    
    const scheduledTimeInMinutes = end
      ? (() => { const [h, m] = end.split(':').map(Number); return h * 60 + m; })()
      : (scheduledHour * 60 + scheduledMinute + parseInt(currentActivity.duration) * 60);
    const actualTimeInMinutes = actualHour * 60 + actualMinute;
    const delayInMinutes = actualTimeInMinutes - scheduledTimeInMinutes;

    if (delayInMinutes > 15) { // Only adjust if delay is significant
      setActivities(prev => prev.map((day, dIndex) => {
        if (dIndex === dayIndex) {
          let cumulativeAdjustment = delayInMinutes;
          
          return {
            ...day,
            activities: day.activities.map(activity => {
              const activityIndex = day.activities.findIndex(a => a.id === activity.id);
              const completedIndex = day.activities.findIndex(a => a.id === completedActivityId);
              
              if (activityIndex > completedIndex && !activity.completed) {
                const pr = parseRange(activity.time);
                const [hour, minute] = pr.start.split(':').map(Number);
                const originalTimeInMinutes = hour * 60 + minute;
                const adjustedTimeInMinutes = originalTimeInMinutes + Math.min(cumulativeAdjustment, 30);
                const newHour = Math.floor(adjustedTimeInMinutes / 60);
                const newMinute = adjustedTimeInMinutes % 60;
                let newTime = `${newHour.toString().padStart(2, '0')}:${newMinute.toString().padStart(2, '0')}`;
                if (pr.end) {
                  const [eh, em] = pr.end.split(':').map(Number);
                  const endMin = eh * 60 + em + Math.min(cumulativeAdjustment, 30);
                  const newEndH = Math.floor(endMin / 60);
                  const newEndM = endMin % 60;
                  newTime = `${newTime} - ${newEndH.toString().padStart(2, '0')}:${newEndM.toString().padStart(2, '0')}`;
                }
                cumulativeAdjustment = Math.max(0, cumulativeAdjustment - 15);
                return { ...activity, time: newTime, estimatedDelay: delayInMinutes };
              }
              return activity;
            })
          };
        }
        return day;
      }));
    }
  };

  const getCurrentActivityStatus = (activity: Activity, dayIndex: number) => {
    if (!isLive || dayIndex !== selectedDay) return 'upcoming';
    
    const now = new Date();
    const [activityHour, activityMinute] = activity.time.split(':').map(Number);
    const activityTime = new Date();
    activityTime.setHours(activityHour, activityMinute, 0, 0);
    
    const durationInHours = parseFloat(activity.duration);
    const endTime = new Date(activityTime.getTime() + (durationInHours * 60 * 60 * 1000));
    
    if (activity.completed) return 'completed';
    if (now >= activityTime && now <= endTime) return 'current';
    if (now < activityTime) return 'upcoming';
    if (now > endTime) return 'overdue';
    
    return 'upcoming';
  };

  const getActivityIcon = (type: string) => {
    switch (type) {
      case 'flight': return Plane;
      case 'hotel': return Hotel;
      case 'attraction': return Camera;
      case 'meal': return Utensils;
      case 'transport': return MapPin;
      default: return Clock;
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'completed': return 'text-primary';
      case 'current': return 'text-primary animate-pulse';
      case 'overdue': return 'text-ai-warning';
      default: return 'text-muted-foreground';
    }
  };

  const getStatusBgColor = (status: string) => {
    switch (status) {
      case 'completed': return 'from-primary/20 to-primary/10';
      case 'current': return 'from-primary/20 to-primary/10 animate-pulse';
      case 'overdue': return 'from-ai-warning/20 to-ai-warning/10';
      default: return 'from-muted-foreground/10 to-muted-foreground/5';
    }
  };

  const hasItinerary = activities.length > 0;

  if (isLoading) {
    return (
      <Card className="p-12 text-center">
        <Loader2 className="w-8 h-8 text-primary animate-spin mx-auto mb-4" />
        <p className="text-muted-foreground">Loading itinerary...</p>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header with Live Controls */}
      <div className="text-center space-y-4">
        <h1 className="font-display text-3xl md:text-4xl font-semibold text-foreground">Your Live Journey</h1>
        <p className="text-muted-foreground text-lg">
          Real-time itinerary with smart adjustments
        </p>

        <div className="flex flex-wrap justify-center items-center gap-3">
          {hasItinerary && (
            <Button
              onClick={() => setIsLive(!isLive)}
              variant={isLive ? 'default' : 'outline'}
            >
              {isLive ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              {isLive ? 'Live Mode On' : 'Start Live Mode'}
            </Button>
          )}
          <Button onClick={handleGenerate} variant="outline" disabled={isGenerating}>
            {hasItinerary ? <RotateCcw className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            {isGenerating ? 'Generating...' : hasItinerary ? 'Regenerate Itinerary' : 'Generate Itinerary'}
          </Button>
        </div>
      </div>

      {loadError && (
        <Card className="p-4 bg-destructive/10 border-destructive/20 text-destructive text-center">
          {loadError}
        </Card>
      )}

      {!hasItinerary && !loadError && (
        <Card className="p-12 text-center">
          <p className="text-muted-foreground">
            No itinerary yet. Generate one to see a day-by-day plan for this trip.
          </p>
        </Card>
      )}

      {/* Live Status Indicator */}
      {isLive && hasItinerary && (
        <Card className="p-4 bg-primary/5 border-primary/20">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-3">
              <div className="w-2.5 h-2.5 bg-primary rounded-full animate-pulse" />
              <span className="text-foreground font-medium">Live Mode Active</span>
              <span className="text-muted-foreground">
                {currentTime.toLocaleTimeString('en-US', { hour12: false })}
              </span>
            </div>
            <div className="text-sm text-muted-foreground">
              Auto-adjusting for delays
            </div>
          </div>
        </Card>
      )}

      {/* Day Navigation */}
      {hasItinerary && (
        <div className="flex gap-2 overflow-x-auto pb-1">
          {activities.map((day, index) => (
            <button
              key={index}
              onClick={() => setSelectedDay(index)}
              className={`flex-shrink-0 px-6 py-3 rounded-full font-medium transition-all border ${
                selectedDay === index
                  ? 'bg-primary text-primary-foreground border-primary'
                  : 'bg-card text-muted-foreground border-border hover:text-foreground hover:border-foreground/30'
              }`}
            >
              Day {day.dayNumber}
            </button>
          ))}
        </div>
      )}

      {/* Selected Day Details */}
      {activities[selectedDay] && (
        <Card className="p-6">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h2 className="font-display text-2xl font-semibold text-foreground">
                Day {activities[selectedDay].dayNumber}
              </h2>
              <p className="text-muted-foreground">{activities[selectedDay].date}</p>
            </div>
            <div className="text-right space-y-1">
              <p className="text-sm text-muted-foreground">
                Weather: {activities[selectedDay].weather}
              </p>
              <p className="text-sm text-muted-foreground">
                Walking: {activities[selectedDay].walkingDistance}
              </p>
            </div>
          </div>

          {/* Real-time Timeline */}
          <div className="space-y-4">
            {activities[selectedDay].activities.map((activity, index) => {
              const ActivityIcon = getActivityIcon(activity.type);
              const status = getCurrentActivityStatus(activity, selectedDay);

              return (
                <div key={activity.id} className="relative">
                  {/* Timeline Line */}
                  {index < activities[selectedDay].activities.length - 1 && (
                    <div className={`absolute left-6 top-12 w-0.5 h-16 ${
                      status === 'completed' ? 'bg-primary' : 'bg-border'
                    }`} />
                  )}

                  <Card className="flex items-start gap-4 p-4 interactive-hover">
                    <div className={`flex-shrink-0 w-12 h-12 rounded-full bg-gradient-to-br ${getStatusBgColor(status)} flex items-center justify-center relative`}>
                      <ActivityIcon className={`w-5 h-5 ${getStatusColor(status)}`} />

                      {/* Status indicator */}
                      <button
                        onClick={() => toggleActivityCompletion(selectedDay, activity.id)}
                        className={`absolute -bottom-1 -right-1 w-6 h-6 rounded-full border-2 border-card flex items-center justify-center transition-all ${
                          activity.completed
                            ? 'bg-primary'
                            : status === 'current'
                            ? 'bg-primary animate-pulse'
                            : status === 'overdue'
                            ? 'bg-ai-warning'
                            : 'bg-muted-foreground hover:bg-primary'
                        }`}
                      >
                        {activity.completed ? (
                          <CheckCircle className="w-4 h-4 text-primary-foreground" />
                        ) : status === 'overdue' ? (
                          <AlertTriangle className="w-3 h-3 text-primary-foreground" />
                        ) : (
                          <div className="w-2 h-2 bg-card rounded-full" />
                        )}
                      </button>
                    </div>

                    <div className="flex-1">
                      <div className="flex items-start justify-between mb-2 gap-4">
                        <div>
                          <h3 className={`font-semibold text-foreground ${activity.completed ? 'line-through' : ''}`}>
                            {activity.title}
                          </h3>
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground mt-1">
                            <span className="flex items-center gap-1">
                              <Clock className="w-4 h-4" />
                              <span className={activity.estimatedDelay ? 'line-through' : ''}>
                                {activity.time}
                              </span>
                              {activity.estimatedDelay && (
                                <span className="text-ai-warning ml-1">
                                  (Adjusted: +{activity.estimatedDelay}min)
                                </span>
                              )}
                            </span>
                            <span className="flex items-center gap-1">
                              <MapPin className="w-4 h-4" />
                              <span>{activity.location}</span>
                            </span>
                            <span>Duration: {activity.duration}</span>
                          </div>
                          {activity.actualTime && (
                            <div className="text-xs text-primary mt-1">
                              Completed at: {activity.actualTime}
                            </div>
                          )}
                        </div>

                        <div className="flex flex-col items-end shrink-0">
                          <div className="font-semibold text-foreground">
                            {activity.cost === 0 ? 'Free' : `$${activity.cost}`}
                          </div>
                          <div className="mt-1">
                            <span className="inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold uppercase tracking-wide bg-background text-foreground shadow-sm border-primary/20 text-primary">
                              {activity.type}
                            </span>
                          </div>
                          {status === 'current' && (
                            <div className="text-xs text-primary font-medium animate-pulse mt-1">
                              IN PROGRESS
                            </div>
                          )}
                        </div>
                      </div>

                      {(activity.notes || activity.tips) && (
                        <div className="space-y-2 mt-3">
                          {activity.notes && (
                            <p className="text-sm text-muted-foreground flex items-start gap-2">
                              <CheckCircle className="w-4 h-4 text-primary mt-0.5 flex-shrink-0" />
                              <span>{activity.notes}</span>
                            </p>
                          )}
                          {activity.tips && (
                            <p className="text-sm text-primary flex items-start gap-2">
                              <span className="mt-0.5 flex-shrink-0">💡</span>
                              <span>{activity.tips}</span>
                            </p>
                          )}
                        </div>
                      )}

                      {/* Guide Section */}
                      {activity.type !== 'flight' && activity.type !== 'hotel' && (
                        <div className="mt-4 pt-4 border-t border-border/50">
                          <Button 
                            variant="ghost" 
                            size="sm" 
                            onClick={() => handleLoadGuide(activity)}
                            className="text-primary hover:text-primary hover:bg-primary/10 h-8 px-3"
                          >
                            <BookOpen className="w-4 h-4 mr-2" />
                            {guides[activity.id] ? 'Hide AI Guide' : 'Read AI Guide'}
                          </Button>

                          {guides[activity.id] && (
                            <div className="mt-3 p-4 bg-muted/30 rounded-lg text-sm text-foreground">
                              {guides[activity.id].loading ? (
                                <div className="flex items-center gap-2 text-muted-foreground">
                                  <Loader2 className="w-4 h-4 animate-spin" />
                                  <span>Generating personalized AI guide...</span>
                                </div>
                              ) : guides[activity.id].error ? (
                                <div className="text-destructive">{guides[activity.id].error}</div>
                              ) : (
                                <div className="prose prose-sm dark:prose-invert max-w-none whitespace-pre-wrap">
                                  {guides[activity.id].text}
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </Card>
                </div>
              );
            })}
          </div>
        </Card>
      )}

      {/* Real-time Progress Summary */}
      {isLive && (
        <Card className="p-6">
          <h3 className="font-semibold text-foreground mb-4">Today's Progress</h3>
          <div className="grid grid-cols-3 gap-4 text-center text-sm">
            <div>
              <p className="text-muted-foreground">Completed</p>
              <p className="font-display text-2xl font-bold text-primary">
                {activities[selectedDay]?.activities.filter(a => a.completed).length || 0}
              </p>
            </div>
            <div>
              <p className="text-muted-foreground">Remaining</p>
              <p className="font-display text-2xl font-bold text-foreground">
                {activities[selectedDay]?.activities.filter(a => !a.completed).length || 0}
              </p>
            </div>
            <div>
              <p className="text-muted-foreground">On Schedule</p>
              <p className="font-display text-2xl font-bold text-ai-warning">
                {activities[selectedDay]?.activities.filter(a => !a.estimatedDelay).length || 0}
              </p>
            </div>
          </div>
        </Card>
      )}
    </div>
  );
};

export default RealTimeItinerary;
