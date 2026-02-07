/**
 * REST API Integration Tests
 *
 * Tests the HTTP endpoints for:
 * - Conversations CRUD
 * - Users CRUD
 * - Health check
 */

import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { createServer, Server as HttpServer } from 'http';
import express, { Express } from 'express';
import request from 'supertest';
import type { User, Conversation, ApiResponse } from '../src/types/index.js';

// Mock mongoose
vi.mock('mongoose', () => ({
  default: {
    connect: vi.fn().mockResolvedValue(undefined),
    connection: { readyState: 1 },
  },
}));

// Mock data stores
const mockUsers = new Map<string, { _id: string; auth0Id: string; email: string; name: string; createdAt: Date; updatedAt: Date; picture?: string; phoneNumber?: string; preferences?: object }>();
const mockConversations = new Map<string, { _id: string; userId: string; title: string; messages: unknown[]; startedAt: Date; source: string }>();

// Mock models
vi.mock('../src/models/index.js', () => ({
  User: {
    findOne: vi.fn().mockImplementation(({ auth0Id }) => ({
      lean: () => {
        for (const user of mockUsers.values()) {
          if (user.auth0Id === auth0Id) return Promise.resolve(user);
        }
        return Promise.resolve(null);
      },
    })),
    findById: vi.fn().mockImplementation((id) => ({
      lean: () => Promise.resolve(mockUsers.get(id) || null),
    })),
    findOneAndUpdate: vi.fn().mockImplementation(({ auth0Id }, update, options) => {
      let user = null;
      for (const u of mockUsers.values()) {
        if (u.auth0Id === auth0Id) {
          user = u;
          break;
        }
      }
      if (!user && options?.upsert) {
        const newId = `user-${Date.now()}`;
        user = { _id: newId, auth0Id, ...update, createdAt: new Date(), updatedAt: new Date() };
        mockUsers.set(newId, user);
      }
      return Promise.resolve(user);
    }),
    findByIdAndUpdate: vi.fn().mockImplementation((id, updates, options) => ({
      lean: () => {
        const user = mockUsers.get(id);
        if (user) {
          Object.assign(user, updates, { updatedAt: new Date() });
          return Promise.resolve(user);
        }
        return Promise.resolve(null);
      },
    })),
    findByIdAndDelete: vi.fn(),
  },
  Conversation: {
    find: vi.fn().mockImplementation(({ userId }) => ({
      sort: () => ({
        skip: () => ({
          limit: () => ({
            lean: () => {
              const convs = [];
              for (const c of mockConversations.values()) {
                if (c.userId === userId) convs.push(c);
              }
              return Promise.resolve(convs);
            },
          }),
        }),
      }),
    })),
    findOne: vi.fn().mockImplementation(({ _id, userId }) => ({
      lean: () => {
        const conv = mockConversations.get(_id);
        if (conv && conv.userId === userId) return Promise.resolve(conv);
        return Promise.resolve(null);
      },
    })),
    findById: vi.fn(),
    findByIdAndUpdate: vi.fn(),
    deleteOne: vi.fn().mockImplementation(({ _id, userId }) => {
      const conv = mockConversations.get(_id);
      if (conv && conv.userId === userId) {
        mockConversations.delete(_id);
        return Promise.resolve({ deletedCount: 1 });
      }
      return Promise.resolve({ deletedCount: 0 });
    }),
    prototype: {
      save: vi.fn(),
    },
  },
  DesktopAgent: {
    find: vi.fn().mockResolvedValue([]),
  },
}));

vi.mock('../src/lib/logger.js', () => ({
  default: {
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    debug: vi.fn(),
  },
}));

// Mock auth middleware - simulates authenticated requests
vi.mock('../src/middleware/auth.js', () => ({
  jwtCheck: (req: express.Request, _res: express.Response, next: express.NextFunction) => {
    // Simulate authenticated user from Authorization header
    const authHeader = req.headers.authorization;
    if (authHeader?.startsWith('Bearer test-token-')) {
      const userId = authHeader.replace('Bearer test-token-', '');
      (req as express.Request & { auth: { payload: { sub: string } } }).auth = {
        payload: { sub: `auth0|${userId}` },
      };
    }
    next();
  },
  optionalAuth: (req: express.Request, _res: express.Response, next: express.NextFunction) => {
    next();
  },
  getUserFromRequest: (req: express.Request) => {
    const auth = (req as express.Request & { auth?: { payload: { sub: string } } }).auth;
    if (auth?.payload?.sub) {
      return { auth0Id: auth.payload.sub };
    }
    return null;
  },
  verifyToken: vi.fn().mockResolvedValue(null),
  isAuth0Configured: () => true,
}));

vi.mock('../src/config/index.js', () => ({
  default: {
    nodeEnv: 'test',
    auth0Domain: 'test.auth0.com',
    auth0Audience: 'https://api.alfr3d.dev',
    auth0ClientId: 'test-client-id',
  },
}));

// Import routes after mocks
import conversationsRouter from '../src/routes/conversations.js';
import usersRouter from '../src/routes/users.js';

describe('REST API Integration', () => {
  let app: Express;
  let httpServer: HttpServer;

  beforeAll(async () => {
    app = express();
    app.use(express.json());

    // Health check
    app.get('/health', (_req, res) => {
      res.json({ status: 'ok' });
    });

    // Mount routes
    app.use('/api/users', usersRouter);
    app.use('/api/conversations', conversationsRouter);

    httpServer = createServer(app);

    // Set up test data
    const testUserId = 'test-user-id';
    mockUsers.set(testUserId, {
      _id: testUserId,
      auth0Id: 'auth0|test-user-id',
      email: 'test@example.com',
      name: 'Test User',
      createdAt: new Date(),
      updatedAt: new Date(),
      preferences: { theme: 'dark', notifications: true },
    });

    const convId = 'test-conv-id';
    mockConversations.set(convId, {
      _id: convId,
      userId: testUserId,
      title: 'Test Conversation',
      messages: [
        { id: 'msg-1', role: 'user', content: 'Hello', timestamp: new Date() },
        { id: 'msg-2', role: 'assistant', content: 'Hi there!', timestamp: new Date() },
      ],
      startedAt: new Date(),
      source: 'web',
    });
  });

  afterAll(() => {
    httpServer?.close();
  });

  describe('Health Check', () => {
    it('GET /health should return ok', async () => {
      const response = await request(app).get('/health');

      expect(response.status).toBe(200);
      expect(response.body).toEqual({ status: 'ok' });
    });
  });

  describe('Conversations API', () => {
    const authToken = 'test-token-test-user-id';

    it('GET /api/conversations should return user conversations', async () => {
      const response = await request(app)
        .get('/api/conversations')
        .set('Authorization', `Bearer ${authToken}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(Array.isArray(response.body.data)).toBe(true);
    });

    it('GET /api/conversations/:id should return single conversation', async () => {
      const response = await request(app)
        .get('/api/conversations/test-conv-id')
        .set('Authorization', `Bearer ${authToken}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.title).toBe('Test Conversation');
    });

    it('GET /api/conversations/:id should return 404 for non-existent conversation', async () => {
      const response = await request(app)
        .get('/api/conversations/non-existent-id')
        .set('Authorization', `Bearer ${authToken}`);

      expect(response.status).toBe(404);
      expect(response.body.success).toBe(false);
    });

    it('DELETE /api/conversations/:id should delete conversation', async () => {
      // Create a conversation to delete
      const deleteConvId = 'delete-me';
      mockConversations.set(deleteConvId, {
        _id: deleteConvId,
        userId: 'test-user-id',
        title: 'To Delete',
        messages: [],
        startedAt: new Date(),
        source: 'web',
      });

      const response = await request(app)
        .delete(`/api/conversations/${deleteConvId}`)
        .set('Authorization', `Bearer ${authToken}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(mockConversations.has(deleteConvId)).toBe(false);
    });

    it('DELETE /api/conversations/:id should return 404 for non-existent', async () => {
      const response = await request(app)
        .delete('/api/conversations/non-existent')
        .set('Authorization', `Bearer ${authToken}`);

      expect(response.status).toBe(404);
      expect(response.body.success).toBe(false);
    });

    it('should reject requests without authentication', async () => {
      // Without token, getUserFromRequest returns null, which leads to 401
      const response = await request(app).get('/api/conversations');

      expect(response.status).toBe(401);
    });
  });

  describe('Users API', () => {
    it('GET /api/users/me should return current user', async () => {
      const response = await request(app)
        .get('/api/users/me')
        .set('Authorization', 'Bearer test-token-test-user-id');

      // The mock returns the user based on auth0Id
      expect(response.status).toBe(200);
    });

    it('should handle unauthenticated requests to /api/users/me', async () => {
      const response = await request(app).get('/api/users/me');

      expect(response.status).toBe(401);
    });
  });

  describe('Request/Response Format', () => {
    it('should return proper ApiResponse format on success', async () => {
      const response = await request(app)
        .get('/api/conversations')
        .set('Authorization', 'Bearer test-token-test-user-id');

      expect(response.body).toHaveProperty('success', true);
      expect(response.body).toHaveProperty('data');
    });

    it('should return proper ApiResponse format on error', async () => {
      const response = await request(app)
        .get('/api/conversations/non-existent')
        .set('Authorization', 'Bearer test-token-test-user-id');

      expect(response.body).toHaveProperty('success', false);
      expect(response.body).toHaveProperty('error');
    });
  });
});
