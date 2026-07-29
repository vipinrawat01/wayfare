import React from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { useNavigate } from 'react-router-dom';
import { MapPin, Brain, ArrowRight, Compass, PlaneTakeoff } from 'lucide-react';

const agents = [
  {
    icon: MapPin,
    title: 'The Master Planner',
    description:
      'Designs your overarching itinerary, balancing travel time, sightseeing, and relaxation for a perfectly paced trip.',
  },
  {
    icon: Compass,
    title: 'The Local Expert',
    description:
      'Hunts down hidden gems, authentic restaurants, and cultural experiences that tourists usually miss.',
  },
  {
    icon: Brain,
    title: 'The Smart Analyst',
    description:
      'Constantly tracks your budget, optimizes flight prices, and finds the best value hotels in your desired areas.',
  },
];

const LandingPage: React.FC = () => {
  const navigate = useNavigate();

  return (
    <div className="flex flex-col bg-background">
      {/* Hero */}
      <section className="relative overflow-hidden border-b border-border/70">
        <div
          className="absolute inset-0 -z-10 opacity-[0.35]"
          style={{
            backgroundImage:
              'radial-gradient(circle at 1px 1px, hsl(var(--foreground) / 0.18) 1px, transparent 0)',
            backgroundSize: '28px 28px',
          }}
        />
        <div className="absolute top-[-15%] right-[-8%] w-[45%] h-[55%] bg-gold/20 rounded-full blur-3xl -z-10" />
        <div className="absolute bottom-[-20%] left-[-10%] w-[50%] h-[55%] bg-moss/10 rounded-full blur-3xl -z-10" />

        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-24 lg:py-36 text-center">
          <div className="inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/5 px-4 py-1.5 text-sm font-medium text-primary mb-8">
            <PlaneTakeoff className="w-3.5 h-3.5" />
            AI-Powered Travel Planning
          </div>

          <h1 className="font-display text-5xl md:text-7xl font-semibold leading-[1.05] text-foreground text-balance">
            Your dream trip,
            <br />
            <span className="text-primary">planned in seconds.</span>
          </h1>

          <p className="mt-8 text-lg md:text-xl text-muted-foreground max-w-2xl mx-auto leading-relaxed text-balance">
            Meet your personal AI agents. They collaborate in real time to craft the
            perfect itinerary, find the best flights, and book top-rated hotels
            tailored just for you.
          </p>

          <div className="mt-10 flex flex-col sm:flex-row items-center justify-center gap-4">
            <Button size="lg" onClick={() => navigate('/plan')} className="w-full sm:w-auto">
              Start Planning Now
              <ArrowRight className="ml-1 w-4 h-4" />
            </Button>
            <Button size="lg" variant="outline" onClick={() => navigate('/login')} className="w-full sm:w-auto rounded-full">
              Sign In
            </Button>
          </div>

          <div className="mt-16 flex items-center justify-center gap-8 text-sm text-muted-foreground">
            <div className="flex flex-col items-center gap-1">
              <span className="font-display text-2xl font-semibold text-foreground">120+</span>
              Countries covered
            </div>
            <div className="h-8 w-px bg-border" />
            <div className="flex flex-col items-center gap-1">
              <span className="font-display text-2xl font-semibold text-foreground">4.9/5</span>
              Traveler rating
            </div>
            <div className="h-8 w-px bg-border" />
            <div className="flex flex-col items-center gap-1">
              <span className="font-display text-2xl font-semibold text-foreground">2 min</span>
              Avg. plan time
            </div>
          </div>
        </div>
      </section>

      {/* Agents */}
      <section className="py-24 px-4">
        <div className="max-w-6xl mx-auto">
          <div className="text-center mb-16 max-w-2xl mx-auto">
            <span className="text-sm font-medium text-primary uppercase tracking-wide">
              How it works
            </span>
            <h2 className="mt-3 font-display text-3xl md:text-4xl font-semibold tracking-tight text-foreground">
              Meet your travel team
            </h2>
            <p className="mt-4 text-muted-foreground text-lg">
              Three specialized AI agents work together seamlessly to handle every
              aspect of your journey.
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-6">
            {agents.map(({ icon: Icon, title, description }, i) => (
              <Card
                key={title}
                className="group hover:shadow-lift hover:-translate-y-1 transition-all duration-300"
              >
                <CardContent className="pt-10 px-8 pb-10">
                  <div className="w-12 h-12 rounded-full bg-primary/10 text-primary flex items-center justify-center mb-6 group-hover:bg-primary group-hover:text-primary-foreground transition-colors duration-300">
                    <Icon className="w-6 h-6" />
                  </div>
                  <div className="text-xs font-semibold text-muted-foreground mb-2">
                    Agent {String(i + 1).padStart(2, '0')}
                  </div>
                  <h3 className="font-display text-xl font-semibold mb-3 text-foreground">
                    {title}
                  </h3>
                  <p className="text-muted-foreground leading-relaxed">
                    {description}
                  </p>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="px-4 pb-24">
        <div className="max-w-6xl mx-auto">
          <div className="relative overflow-hidden rounded-3xl bg-secondary text-secondary-foreground px-8 py-16 md:px-16 text-center">
            <div className="absolute -top-20 -right-20 w-64 h-64 bg-primary/20 rounded-full blur-3xl" />
            <div className="absolute -bottom-24 -left-16 w-72 h-72 bg-gold/10 rounded-full blur-3xl" />
            <h2 className="relative font-display text-3xl md:text-4xl font-semibold tracking-tight text-balance">
              Ready to see your next trip come together?
            </h2>
            <p className="relative mt-4 text-secondary-foreground/70 text-lg max-w-xl mx-auto">
              No spreadsheets, no forty open tabs. Just tell us where you want to go.
            </p>
            <Button
              size="lg"
              onClick={() => navigate('/plan')}
              className="relative mt-8 bg-primary hover:bg-primary/90"
            >
              Plan My Trip
              <ArrowRight className="ml-1 w-4 h-4" />
            </Button>
          </div>
        </div>
      </section>
    </div>
  );
};

export default LandingPage;
