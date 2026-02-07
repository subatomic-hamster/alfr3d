/**
 * Custom hook for authentication
 */

import { useAuth0 } from '@auth0/auth0-react';
import { useCallback, useMemo } from 'react';
import { AUTH0_DOMAIN, AUTH0_AUDIENCE } from './Auth0Provider';

export interface AuthUser {
  id?: string;
  auth0Id: string;
  email: string;
  name: string;
  picture?: string;
}

export interface UseAuthReturn {
  user: AuthUser | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: () => void;
  logout: () => void;
  getAccessToken: () => Promise<string | null>;
}

export function useAuth(): UseAuthReturn {
  const auth0 = useAuth0();

  // Check if Auth0 is configured
  const isAuth0Configured = !!AUTH0_DOMAIN;

  // Map Auth0 user to our user format - using useMemo instead of useEffect + useState
  const user = useMemo<AuthUser | null>(() => {
    if (auth0.user) {
      return {
        auth0Id: auth0.user.sub || '',
        email: auth0.user.email || '',
        name: auth0.user.name || auth0.user.nickname || 'User',
        picture: auth0.user.picture,
      };
    } else if (!isAuth0Configured) {
      // Development mode - use mock user
      return {
        auth0Id: 'dev-user-1',
        email: 'dev@example.com',
        name: 'Development User',
      };
    }
    return null;
  }, [auth0.user, isAuth0Configured]);

  const login = useCallback(() => {
    if (isAuth0Configured) {
      auth0.loginWithRedirect();
    }
  }, [auth0, isAuth0Configured]);

  const logout = useCallback(() => {
    if (isAuth0Configured) {
      auth0.logout({
        logoutParams: {
          returnTo: window.location.origin,
        },
      });
    }
  }, [auth0, isAuth0Configured]);

  const getAccessToken = useCallback(async (): Promise<string | null> => {
    if (!isAuth0Configured) {
      // Development mode - return null (server will accept unauthenticated requests)
      return null;
    }

    try {
      // If audience is configured, get an access token (JWT)
      // If not, use the ID token instead (which is always a JWT)
      if (AUTH0_AUDIENCE) {
        const token = await auth0.getAccessTokenSilently({
          authorizationParams: {
            audience: AUTH0_AUDIENCE,
          },
        });
        return token;
      } else {
        // No audience configured - use ID token claims for authentication
        // The ID token is available after login and contains user info
        const claims = await auth0.getIdTokenClaims();
        if (claims?.__raw) {
          return claims.__raw; // __raw is the raw ID token JWT string
        }
        console.warn('No ID token available');
        return null;
      }
    } catch (error) {
      console.error('Failed to get access token:', error);
      return null;
    }
  }, [auth0, isAuth0Configured]);

  return {
    user,
    isAuthenticated: isAuth0Configured ? auth0.isAuthenticated : true, // Always authenticated in dev mode
    isLoading: isAuth0Configured ? auth0.isLoading : false,
    login,
    logout,
    getAccessToken,
  };
}

export default useAuth;
