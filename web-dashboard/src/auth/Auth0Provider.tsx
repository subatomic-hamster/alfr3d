/**
 * Auth0 Provider configuration
 */

import { Auth0Provider } from '@auth0/auth0-react';
import type { Auth0ProviderOptions } from '@auth0/auth0-react';
import type { ReactNode } from 'react';

// Clean up domain - remove protocol and trailing paths if present
const rawDomain = import.meta.env.VITE_AUTH0_DOMAIN || '';
const AUTH0_DOMAIN = rawDomain
  .replace(/^https?:\/\//, '')  // Remove http:// or https://
  .replace(/\/.*$/, '')          // Remove any path after domain
  .trim();

const AUTH0_CLIENT_ID = import.meta.env.VITE_AUTH0_CLIENT_ID || '';
const AUTH0_AUDIENCE = import.meta.env.VITE_AUTH0_AUDIENCE || '';
const AUTH0_CALLBACK_URL = import.meta.env.VITE_AUTH0_CALLBACK_URL || window.location.origin;

interface Auth0ProviderWithConfigProps {
  children: ReactNode;
}

export function Auth0ProviderWithConfig({ children }: Auth0ProviderWithConfigProps) {
  // Check if Auth0 is configured
  const isConfigured = AUTH0_DOMAIN && AUTH0_CLIENT_ID;

  if (!isConfigured) {
    console.warn('Auth0 not configured. Set VITE_AUTH0_DOMAIN and VITE_AUTH0_CLIENT_ID environment variables.');
    // Return children without auth wrapper for development without Auth0
    return <>{children}</>;
  }

  const providerConfig: Auth0ProviderOptions = {
    domain: AUTH0_DOMAIN,
    clientId: AUTH0_CLIENT_ID,
    authorizationParams: {
      redirect_uri: AUTH0_CALLBACK_URL,
      audience: AUTH0_AUDIENCE || undefined,
      scope: 'openid profile email',
    },
    cacheLocation: 'localstorage',
    useRefreshTokens: true,
  };

  return <Auth0Provider {...providerConfig}>{children}</Auth0Provider>;
}

export { AUTH0_DOMAIN, AUTH0_CLIENT_ID, AUTH0_AUDIENCE };
