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
      <div className="flex items-center justify-center min-h-screen bg-zinc-950">
        <div className="flex flex-col items-center gap-4">
          <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-blue-500"></div>
          <p className="text-zinc-400">Loading...</p>
        </div>
      </div>
    );
  }

  return (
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
