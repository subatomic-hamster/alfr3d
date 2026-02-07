/**
 * Authentication middleware tests
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { Request, Response, NextFunction } from 'express';

// Mock the config module
vi.mock('../src/config/index.js', () => ({
  default: {
    auth0Domain: 'test.auth0.com',
    auth0Audience: 'https://api.alfr3d.dev',
    auth0ClientId: 'test-client-id',
  },
  config: {
    auth0Domain: 'test.auth0.com',
    auth0Audience: 'https://api.alfr3d.dev',
    auth0ClientId: 'test-client-id',
  },
}));

// Mock the logger
vi.mock('../src/lib/logger.js', () => ({
  default: {
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    debug: vi.fn(),
  },
}));

describe('Auth Middleware', () => {
  let mockRequest: Partial<Request>;
  let mockResponse: Partial<Response>;
  let nextFunction: NextFunction;

  beforeEach(() => {
    mockRequest = {
      headers: {},
    };
    mockResponse = {
      status: vi.fn().mockReturnThis(),
      json: vi.fn().mockReturnThis(),
    };
    nextFunction = vi.fn();
  });

  describe('isAuth0Configured', () => {
    it('should return true when Auth0 is configured', async () => {
      const { isAuth0Configured } = await import('../src/middleware/auth.js');
      expect(isAuth0Configured()).toBe(true);
    });
  });

  describe('getUserFromRequest', () => {
    it('should return null when no auth payload', async () => {
      const { getUserFromRequest } = await import('../src/middleware/auth.js');
      const result = getUserFromRequest(mockRequest as Request);
      expect(result).toBeNull();
    });

    it('should extract user info from auth payload', async () => {
      const { getUserFromRequest } = await import('../src/middleware/auth.js');
      mockRequest.auth = {
        payload: {
          sub: 'auth0|12345',
          email: 'test@example.com',
          name: 'Test User',
          picture: 'https://example.com/avatar.png',
        },
        token: 'test-token',
      };

      const result = getUserFromRequest(mockRequest as Request);
      expect(result).toEqual({
        auth0Id: 'auth0|12345',
        email: 'test@example.com',
        name: 'Test User',
        picture: 'https://example.com/avatar.png',
      });
    });
  });

  describe('optionalAuth', () => {
    it('should call next when no authorization header', async () => {
      const { optionalAuth } = await import('../src/middleware/auth.js');
      optionalAuth(mockRequest as Request, mockResponse as Response, nextFunction);
      expect(nextFunction).toHaveBeenCalled();
    });

    it('should call next when authorization header does not start with Bearer', async () => {
      const { optionalAuth } = await import('../src/middleware/auth.js');
      mockRequest.headers = { authorization: 'Basic token' };
      optionalAuth(mockRequest as Request, mockResponse as Response, nextFunction);
      expect(nextFunction).toHaveBeenCalled();
    });
  });
});

describe('Auth Integration', () => {
  describe('Token verification', () => {
    it('should return null for invalid tokens', async () => {
      const { verifyToken } = await import('../src/middleware/auth.js');
      const result = await verifyToken('invalid-token');
      expect(result).toBeNull();
    });

    it('should return null for malformed tokens', async () => {
      const { verifyToken } = await import('../src/middleware/auth.js');
      const result = await verifyToken('not.a.jwt');
      expect(result).toBeNull();
    });
  });
});
