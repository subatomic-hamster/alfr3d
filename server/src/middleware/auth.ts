/**
 * Auth0 JWT authentication middleware
 * 
 * Supports two modes:
 * 1. With audience: Uses express-oauth2-jwt-bearer for full API token validation
 * 2. Without audience: Uses manual JWKS verification for ID token validation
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

// Check if Auth0 is configured (only domain is required)
export const isAuth0Configured = (): boolean => {
  return !!config.auth0Domain;
};

// Check if full Auth0 API validation is configured (requires audience)
const isFullAuth0Configured = (): boolean => {
  return !!(config.auth0Domain && config.auth0Audience);
};

/**
 * JWKS client for verifying tokens
 */
const jwksClientInstance = isAuth0Configured()
  ? jwksClient({
      jwksUri: `https://${config.auth0Domain}/.well-known/jwks.json`,
      cache: true,
      cacheMaxAge: 86400000, // 24 hours
    })
  : null;

/**
 * Manual JWT verification middleware (used when no audience is configured)
 */
const createManualJwtCheck = () => {
  return async (req: Request, res: Response, next: NextFunction) => {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'No token provided' });
    }

    const token = authHeader.split(' ')[1];

    try {
      const payload = await verifyToken(token);
      if (!payload) {
        return res.status(401).json({ error: 'Invalid token' });
      }

      // Attach auth info to request (mimics express-oauth2-jwt-bearer)
      (req as any).auth = { payload };
      next();
    } catch (error) {
      logger.error('JWT verification failed', { error });
      return res.status(401).json({ error: 'Token verification failed' });
    }
  };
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

  // If audience is configured, use express-oauth2-jwt-bearer
  if (isFullAuth0Configured()) {
    return auth({
      audience: config.auth0Audience,
      issuerBaseURL: `https://${config.auth0Domain}/`,
      tokenSigningAlg: 'RS256',
    });
  }

  // Otherwise, use manual verification (for ID tokens without audience)
  logger.info('Auth0 configured without audience - using manual token verification');
  return createManualJwtCheck();
};

export const jwtCheck = createJwtCheck();

/**
 * Middleware to check required scopes (for future use with API permissions)
 */
export const checkScopes = (scopes: string[]) => {
  if (!isFullAuth0Configured()) {
    return (_req: Request, _res: Response, next: NextFunction) => next();
  }
  return requiredScopes(scopes);
};

/**
 * Optional auth middleware - doesn't fail if no token, but extracts user info if present
 */
export const optionalAuth = async (req: Request, res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return next();
  }

  // Try to verify the token but don't fail if invalid
  const token = authHeader.split(' ')[1];
  try {
    const payload = await verifyToken(token);
    if (payload) {
      (req as any).auth = { payload };
    }
  } catch (error) {
    logger.debug('Optional auth token validation failed', { error });
  }
  next();
};

/**
 * Verify a JWT token (for Socket.IO authentication and manual verification)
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
      logger.error('Token verification failed: Invalid token format');
      return null;
    }

    // Log token info for debugging (without sensitive data)
    logger.debug('Verifying token', {
      alg: decodedToken.header.alg,
      kid: decodedToken.header.kid,
      iss: (decodedToken.payload as JwtPayload).iss,
      aud: (decodedToken.payload as JwtPayload).aud,
      sub: (decodedToken.payload as JwtPayload).sub,
    });

    const kid = decodedToken.header.kid;
    if (!kid) {
      logger.error('Token verification failed: Token missing key ID (kid)');
      return null;
    }

    // Get the signing key from JWKS
    const key = await jwksClientInstance.getSigningKey(kid);
    const signingKey = key.getPublicKey();

    // Build verify options - audience is optional
    const verifyOptions: jwt.VerifyOptions = {
      algorithms: ['RS256'],
      issuer: `https://${config.auth0Domain}/`,
    };

    if (config.auth0Audience) {
      verifyOptions.audience = config.auth0Audience;
    }

    logger.debug('Token verify options', {
      algorithms: verifyOptions.algorithms,
      issuer: verifyOptions.issuer,
      audience: verifyOptions.audience || '(not set)',
    });

    // Verify the token
    const verified = jwt.verify(token, signingKey, verifyOptions);

    logger.debug('Token verified successfully', { sub: (verified as JwtPayload).sub });
    return verified as JwtPayload;
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    const errorName = error instanceof Error ? error.name : 'Unknown';
    logger.error('Token verification failed', { 
      errorName,
      errorMessage,
      stack: error instanceof Error ? error.stack : undefined,
    });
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
  // Access auth payload from the request (set by express-oauth2-jwt-bearer or manual verification)
  const authReq = req as any;
  const payload = authReq.auth?.payload;
  
  if (!payload?.sub) {
    return null;
  }

  const audience = config.auth0Audience;
  return {
    auth0Id: payload.sub as string,
    email: (payload.email || (audience ? payload[`${audience}/email`] : undefined)) as string | undefined,
    name: (payload.name || (audience ? payload[`${audience}/name`] : undefined)) as string | undefined,
    picture: (payload.picture || (audience ? payload[`${audience}/picture`] : undefined)) as string | undefined,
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
