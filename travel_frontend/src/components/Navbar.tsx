import React from 'react';
import { Button } from '@/components/ui/button';
import { User, MapPin, Bot, Compass, Menu } from 'lucide-react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import {
  Sheet,
  SheetContent,
  SheetTrigger,
} from '@/components/ui/sheet';

const Navbar: React.FC = () => {
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();

  return (
    <nav className="sticky top-0 z-50 border-b border-border/70 bg-background/90 backdrop-blur-md">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between h-16 items-center">
          <Link to="/" className="flex-shrink-0 flex items-center gap-2 group">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary text-primary-foreground transition-transform group-hover:-rotate-12">
              <Compass className="h-4 w-4" />
            </span>
            <h1 className="font-display text-xl font-semibold tracking-tight text-foreground">
              Wayfare
            </h1>
          </Link>

          <div className="hidden md:flex items-center gap-1">
            {isAuthenticated && (
              <>
                <Button variant="ghost" onClick={() => navigate('/my-trips')} className="gap-2 text-foreground/80">
                  <MapPin className="w-4 h-4" />
                  My Trips
                </Button>
                <Button variant="ghost" onClick={() => navigate('/plan')} className="gap-2 text-foreground/80">
                  <Bot className="w-4 h-4" />
                  AI Planner
                </Button>
              </>
            )}

            {!isAuthenticated ? (
              <div className="flex items-center gap-2 pl-2">
                <Button variant="ghost" onClick={() => navigate('/login')}>
                  Login
                </Button>
                <Button onClick={() => navigate('/signup')}>
                  Sign Up
                </Button>
              </div>
            ) : (
              <Button variant="ghost" onClick={() => navigate('/profile')} className="gap-2 pl-2 text-foreground/80">
                <User className="w-4 h-4" />
                Profile
              </Button>
            )}
          </div>

          <div className="md:hidden">
            <Sheet>
              <SheetTrigger asChild>
                <Button variant="ghost" size="icon">
                  <Menu className="h-5 w-5" />
                </Button>
              </SheetTrigger>
              <SheetContent side="right" className="w-72">
                <div className="mt-10 flex flex-col gap-2">
                  {isAuthenticated && (
                    <>
                      <Button variant="ghost" onClick={() => navigate('/my-trips')} className="justify-start gap-2">
                        <MapPin className="w-4 h-4" /> My Trips
                      </Button>
                      <Button variant="ghost" onClick={() => navigate('/plan')} className="justify-start gap-2">
                        <Bot className="w-4 h-4" /> AI Planner
                      </Button>
                      <Button variant="ghost" onClick={() => navigate('/profile')} className="justify-start gap-2">
                        <User className="w-4 h-4" /> Profile
                      </Button>
                    </>
                  )}
                  {!isAuthenticated && (
                    <>
                      <Button variant="ghost" onClick={() => navigate('/login')} className="justify-start">
                        Login
                      </Button>
                      <Button onClick={() => navigate('/signup')} className="justify-start">
                        Sign Up
                      </Button>
                    </>
                  )}
                </div>
              </SheetContent>
            </Sheet>
          </div>
        </div>
      </div>
    </nav>
  );
};

export default Navbar;
