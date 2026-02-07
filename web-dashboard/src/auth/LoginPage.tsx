/**
 * Login page component
 */

import { useAuth0 } from '@auth0/auth0-react';
import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { AUTH0_DOMAIN } from './Auth0Provider';

export function LoginPage() {
  const { isAuthenticated, isLoading, loginWithRedirect } = useAuth0();
  const navigate = useNavigate();

  // Check if Auth0 is configured
  const isAuth0Configured = !!AUTH0_DOMAIN;

  useEffect(() => {
    // If Auth0 is not configured, redirect to home
    if (!isAuth0Configured) {
      navigate('/');
      return;
    }

    // If already authenticated, redirect to home
    if (isAuthenticated && !isLoading) {
      navigate('/');
    }
  }, [isAuthenticated, isLoading, navigate, isAuth0Configured]);

  const handleLogin = () => {
    loginWithRedirect();
  };

  const handleSignUp = () => {
    loginWithRedirect({
      authorizationParams: {
        screen_hint: 'signup',
      },
    });
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-background">
        <div className="flex flex-col items-center gap-4">
          <div className="w-12 h-12 rounded-xl border-2 border-primary/30 border-t-primary animate-spin" />
          <p className="text-muted-foreground text-sm" style={{ fontFamily: "'DM Sans', sans-serif" }}>Loading...</p>
      <div className="flex items-center justify-center min-h-screen bg-zinc-950">
        <div className="flex flex-col items-center gap-4">
          <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-blue-500"></div>
          <p className="text-zinc-400">Loading...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex items-center justify-center min-h-screen bg-background p-4 relative overflow-hidden">
      {/* Background ambient effects */}
      <div className="absolute inset-0 pointer-events-none">
        <div className="absolute top-1/4 left-1/2 -translate-x-1/2 w-[800px] h-[800px] bg-primary/[0.03] rounded-full blur-[150px]" />
        <div className="absolute bottom-0 left-0 w-[400px] h-[400px] bg-info/[0.02] rounded-full blur-[100px]" />
      </div>

      <div className="w-full max-w-md relative z-10 animate-fade-up">
        {/* Logo and branding */}
        <div className="text-center mb-10">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-primary/10 border border-primary/20 mb-6 glow-primary">
            <span className="text-primary text-2xl font-bold" style={{ fontFamily: "'DM Sans', sans-serif" }}>Fr</span>
          </div>
          <h1 className="text-5xl text-primary text-glow mb-3">Friday</h1>
          <p className="text-muted-foreground text-[13px] tracking-wide" style={{ fontFamily: "'DM Sans', sans-serif" }}>
            Your AI companion that remembers everything
          </p>
        </div>

        {/* Login card */}
        <div className="glass-panel rounded-2xl p-8 relative overflow-hidden">
          {/* Card highlight gradient */}
          <div className="absolute top-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-primary/30 to-transparent" />
          <div className="glass-panel-highlight absolute inset-0 rounded-2xl pointer-events-none" />

          <div className="relative z-10">
            <h2 className="text-2xl text-foreground text-center mb-2">Welcome</h2>
            
            <p className="text-muted-foreground text-center text-[13px] mb-8" style={{ fontFamily: "'DM Sans', sans-serif" }}>
              Sign in to access your AI companion across all your devices.
            </p>

            <div className="space-y-3 stagger-children">
              <button
                onClick={handleLogin}
                className="w-full bg-primary hover:bg-primary/90 text-primary-foreground font-medium py-3 px-4 rounded-xl transition-all duration-200 glow-primary-sm hover:glow-primary text-[14px]"
                style={{ fontFamily: "'DM Sans', sans-serif" }}
              >
                Sign In
              </button>

              <button
                onClick={handleSignUp}
                className="w-full bg-secondary hover:bg-secondary/80 text-secondary-foreground font-medium py-3 px-4 rounded-xl transition-all duration-200 border border-border/60 hover:border-border text-[14px]"
                style={{ fontFamily: "'DM Sans', sans-serif" }}
              >
                Create Account
              </button>
            </div>

            <p className="text-muted-foreground/60 text-[11px] text-center mt-6" style={{ fontFamily: "'DM Sans', sans-serif" }}>
              By signing in, you agree to our Terms of Service and Privacy Policy.
            </p>
          </div>
        </div>

        {/* Features */}
        <div className="mt-10 grid grid-cols-3 gap-3 stagger-children">
          {[
            { icon: '📱', label: 'Call from anywhere' },
            { icon: '🧠', label: 'AI memory' },
            { icon: '🔍', label: 'File search' },
          ].map((feature) => (
            <div key={feature.label} className="glass-panel rounded-xl p-4 text-center group hover:border-primary/20 transition-all duration-300">
              <div className="text-2xl mb-2 group-hover:scale-110 transition-transform duration-300">{feature.icon}</div>
              <p className="text-muted-foreground text-[11px]" style={{ fontFamily: "'DM Sans', sans-serif" }}>{feature.label}</p>
            </div>
          ))}
    <div className="flex items-center justify-center min-h-screen bg-zinc-950 p-4">
      <div className="w-full max-w-md">
        {/* Logo and branding */}
        <div className="text-center mb-8">
          <h1 className="text-4xl font-bold text-white mb-2">alfr3d</h1>
          <p className="text-zinc-400">Your AI that remembers everything</p>
        </div>

        {/* Login card */}
        <div className="bg-zinc-900 rounded-2xl p-8 shadow-xl border border-zinc-800">
          <h2 className="text-2xl font-semibold text-white text-center mb-6">
            Welcome
          </h2>
          
          <p className="text-zinc-400 text-center mb-8">
            Sign in to access your AI companion across all your devices.
          </p>

          <div className="space-y-4">
            <button
              onClick={handleLogin}
              className="w-full bg-blue-600 hover:bg-blue-700 text-white font-medium py-3 px-4 rounded-lg transition-colors"
            >
              Sign In
            </button>

            <button
              onClick={handleSignUp}
              className="w-full bg-zinc-800 hover:bg-zinc-700 text-white font-medium py-3 px-4 rounded-lg transition-colors border border-zinc-700"
            >
              Create Account
            </button>
          </div>

          <p className="text-zinc-500 text-sm text-center mt-6">
            By signing in, you agree to our Terms of Service and Privacy Policy.
          </p>
        </div>

        {/* Features */}
        <div className="mt-8 grid grid-cols-3 gap-4 text-center">
          <div className="p-4">
            <div className="text-2xl mb-2">📱</div>
            <p className="text-zinc-400 text-sm">Call from anywhere</p>
          </div>
          <div className="p-4">
            <div className="text-2xl mb-2">🧠</div>
            <p className="text-zinc-400 text-sm">AI memory</p>
          </div>
          <div className="p-4">
            <div className="text-2xl mb-2">🔍</div>
            <p className="text-zinc-400 text-sm">File search</p>
          </div>
        </div>
      </div>
    </div>
  );
}

export default LoginPage;
