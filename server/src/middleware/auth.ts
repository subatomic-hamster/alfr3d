/**
 * Auth0 JWT authentication middleware
 */

import { auth, requiredScopes } from 'express-oauth2-jwt-bearer';
import { Request, Response, NextFunction } from 'express';
import { JwtPayload } from 'jsonwebtoken';
import jwksClient from 'jwks-rsa';
import jwt from 'jsonwebtoken';
import config from '../config/index.js';
import logger from '../lib/logger.js';

// Auth payload interface
export interface AuthPayload {
  sub: string;
  email?: string;
  name?: string;
  picture?: string;
  [key: string]: unknown;
}

// Auth info attached to request
export interface AuthInfo {
  payload: AuthPayload;
  token: string;
}

// Check if Auth0 is configured
export const isAuth0Configured = (): boolean => {
  return !!(config.auth0Domain && config.auth0Audience);
};

// Create JWT validator middleware
const createJwtCheck = () => {
  if (!isAuth0Configured()) {
    // Return a pass-through middleware when Auth0 is not configured
    return (req: Request, res: Response, next: NextFunction) => {
      logger.warn('Auth0 not configured - skipping authentication');
      next();
    };
  }

  return auth({
    audience: config.auth0Audience,
    issuerBaseURL: `https://${config.auth0Domain}/`,
    tokenSigningAlg: 'RS256',
  });
};

export const jwtCheck = createJwtCheck();

/**
 * Middleware to check required scopes (for future use with API permissions)
 */
export const checkScopes = (scopes: string[]) => {
  if (!isAuth0Configured()) {
    return (_req: Request, _res: Response, next: NextFunction) => next();
  }
  return requiredScopes(scopes);
};

/**
 * Optional auth middleware - doesn't fail if no token, but extracts user info if present
 */
export const optionalAuth = (req: Request, res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return next();
  }

  // If there's a token, try to validate it
  jwtCheck(req, res, (err) => {
    if (err) {
      // Log but don't fail - token was invalid but auth is optional
      logger.debug('Optional auth token validation failed', { error: err.message });
    }
    next();
  });
};

/**
 * JWKS client for verifying Socket.IO tokens
 */
const jwksClientInstance = isAuth0Configured()
  ? jwksClient({
      jwksUri: `https://${config.auth0Domain}/.well-known/jwks.json`,
      cache: true,
      cacheMaxAge: 86400000, // 24 hours
    })
  : null;

/**
 * Verify a JWT token (for Socket.IO authentication)
 */
export async function verifyToken(token: string): Promise<JwtPayload | null> {
  if (!isAuth0Configured() || !jwksClientInstance) {
    logger.warn('Auth0 not configured - skipping token verification');
    return null;
  }

  try {
    // Decode the token header to get the key ID
    const decodedToken = jwt.decode(token, { complete: true });
    if (!decodedToken || typeof decodedToken === 'string') {
      throw new Error('Invalid token format');
    }

    const kid = decodedToken.header.kid;
    if (!kid) {
      throw new Error('Token missing key ID');
    }

    // Get the signing key from JWKS
    const key = await jwksClientInstance.getSigningKey(kid);
    const signingKey = key.getPublicKey();

    // Verify the token
    const verified = jwt.verify(token, signingKey, {
      algorithms: ['RS256'],
      audience: config.auth0Audience,
      issuer: `https://${config.auth0Domain}/`,
    });

    return verified as JwtPayload;
  } catch (error) {
    logger.error('Token verification failed', { error });
    return null;
  }
}

/**
 * Extract user info from request (after jwtCheck middleware)
 */
export function getUserFromRequest(req: Request): {
  auth0Id: string;
  email?: string;
  name?: string;
  picture?: string;
} | null {
  // Access auth payload from the request (set by express-oauth2-jwt-bearer)
  const authReq = req as any;
  const payload = authReq.auth?.payload;
  
  if (!payload?.sub) {
    return null;
  }

  const audience = config.auth0Audience;
  return {
    auth0Id: payload.sub as string,
    email: (payload.email || payload[`${audience}/email`]) as string | undefined,
    name: (payload.name || payload[`${audience}/name`]) as string | undefined,
    picture: (payload.picture || payload[`${audience}/picture`]) as string | undefined,
  };
}

export default {
  jwtCheck,
  checkScopes,
  optionalAuth,
  verifyToken,
  getUserFromRequest,
  isAuth0Configured,
};
