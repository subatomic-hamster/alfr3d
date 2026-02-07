/**
 * Protected Route component - redirects to login if not authenticated
 */

import { useAuth0 } from '@auth0/auth0-react';
import type { ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { AUTH0_DOMAIN } from './Auth0Provider';

interface ProtectedRouteProps {
  children: ReactNode;
}

export function ProtectedRoute({ children }: ProtectedRouteProps) {
  const { isAuthenticated, isLoading, loginWithRedirect } = useAuth0();
  const location = useLocation();

  // Check if Auth0 is configured
  const isAuth0Configured = !!AUTH0_DOMAIN;

  // If Auth0 is not configured, allow access (development mode)
  if (!isAuth0Configured) {
    return <>{children}</>;
  }

  // Show loading spinner while checking authentication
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

  // If not authenticated, redirect to login
  if (!isAuthenticated) {
    // Save the attempted URL for redirecting after login
    loginWithRedirect({
      appState: { returnTo: location.pathname },
    });
    return null;
  }

  return <>{children}</>;
}

export default ProtectedRoute;
