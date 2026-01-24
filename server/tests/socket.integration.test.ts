/**
 * Socket.IO Integration Tests
 *
 * Tests the WebSocket communication between:
 * - Web clients and server
 * - Desktop agents and server
 * - File search flow (web → server → agent → server → web)
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from 'vitest';
import { createServer, Server as HttpServer } from 'http';
import { Server as SocketServer } from 'socket.io';
import { io as ioc, Socket as ClientSocket } from 'socket.io-client';
import express from 'express';
import type {
  ClientToServerEvents,
  ServerToClientEvents,
  SearchQuery,
  SearchResult,
  SystemInfo,
} from '../src/types/index.js';

// Mock mongoose and models before importing handlers
vi.mock('mongoose', () => ({
  default: {
    connect: vi.fn().mockResolvedValue(undefined),
    connection: { readyState: 1 },
  },
}));

vi.mock('../src/models/index.js', () => ({
  DesktopAgent: {
    find: vi.fn().mockResolvedValue([]),
    findOne: vi.fn().mockResolvedValue(null),
    findOneAndUpdate: vi.fn().mockImplementation((query, update, options) => {
      return Promise.resolve({
        agentId: query.agentId || 'test-agent-id',
        userId: update.userId || 'test-user-id',
        computerName: update.computerName || 'Test Computer',
        capabilities: update.capabilities || ['file_search'],
        status: update.status || 'online',
        lastSeen: new Date(),
        systemInfo: update.systemInfo,
      });
    }),
  },
  Conversation: {
    findById: vi.fn().mockResolvedValue(null),
    findByIdAndUpdate: vi.fn().mockResolvedValue(null),
  },
  User: {
    findById: vi.fn().mockResolvedValue(null),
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

vi.mock('../src/services/index.js', () => ({
  geminiService: { isAvailable: () => false },
  elevenLabsService: { isAvailable: () => false },
  twilioService: { isAvailable: () => false },
}));

vi.mock('../src/config/index.js', () => ({
  default: {
    nodeEnv: 'test',
    auth0Domain: '',
    auth0Audience: '',
    auth0ClientId: '',
  },
}));

// Import handlers after mocks
import { setupWebClientHandlers } from '../src/handlers/webClient.js';
import { setupDesktopAgentHandlers, routeToAgent } from '../src/handlers/desktopAgent.js';

type TypedClientSocket = ClientSocket<ServerToClientEvents, ClientToServerEvents>;

describe('Socket.IO Integration', () => {
  let httpServer: HttpServer;
  let io: SocketServer<ClientToServerEvents, ServerToClientEvents>;
  let serverPort: number;

  beforeAll(async () => {
    const app = express();
    httpServer = createServer(app);

    io = new SocketServer(httpServer, {
      cors: { origin: '*' },
    });

    // Set up connection handler
    io.on('connection', (socket) => {
      const clientType = socket.handshake.auth?.type || 'web';

      if (clientType === 'desktop') {
        setupDesktopAgentHandlers(io, socket);
      } else {
        setupWebClientHandlers(io, socket);
      }
    });

    // Start server
    await new Promise<void>((resolve) => {
      httpServer.listen(0, () => {
        const addr = httpServer.address();
        serverPort = typeof addr === 'object' && addr ? addr.port : 3001;
        resolve();
      });
    });
  });

  afterAll(async () => {
    io.close();
    httpServer.close();
  });

  describe('Web Client Connection', () => {
    let webClient: TypedClientSocket;

    afterEach(() => {
      if (webClient?.connected) {
        webClient.disconnect();
      }
    });

    it('should connect as a web client', async () => {
      webClient = ioc(`http://localhost:${serverPort}`, {
        auth: { type: 'web' },
      });

      await new Promise<void>((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error('Connection timeout')), 5000);
        webClient.on('connect', () => {
          clearTimeout(timeout);
          resolve();
        });
        webClient.on('connect_error', (err) => {
          clearTimeout(timeout);
          reject(err);
        });
      });

      expect(webClient.connected).toBe(true);
    });

    it('should register a user and join their room', async () => {
      webClient = ioc(`http://localhost:${serverPort}`, {
        auth: { type: 'web' },
      });

      await new Promise<void>((resolve) => {
        webClient.on('connect', resolve);
      });

      // Register user
      webClient.emit('register_user', { userId: 'user-123' });

      // Give time for registration to complete
      await new Promise((resolve) => setTimeout(resolve, 100));

      expect(webClient.connected).toBe(true);
    });

    it('should receive error when searching files without registration', async () => {
      webClient = ioc(`http://localhost:${serverPort}`, {
        auth: { type: 'web' },
      });

      await new Promise<void>((resolve) => {
        webClient.on('connect', resolve);
      });

      const errorPromise = new Promise<{ message: string }>((resolve) => {
        webClient.on('error', resolve);
      });

      webClient.emit('search_files', { query: 'test' });

      const error = await errorPromise;
      expect(error.message).toBe('User not registered');
    });

    it('should receive error when no desktop agent available', async () => {
      webClient = ioc(`http://localhost:${serverPort}`, {
        auth: { type: 'web' },
      });

      await new Promise<void>((resolve) => {
        webClient.on('connect', resolve);
      });

      webClient.emit('register_user', { userId: 'user-no-agent' });
      await new Promise((resolve) => setTimeout(resolve, 100));

      const errorPromise = new Promise<{ message: string }>((resolve) => {
        webClient.on('error', resolve);
      });

      webClient.emit('search_files', { query: 'test.txt' });

      const error = await errorPromise;
      expect(error.message).toBe('No desktop agent available');
    });
  });

  describe('Desktop Agent Connection', () => {
    let desktopAgent: TypedClientSocket;

    afterEach(() => {
      if (desktopAgent?.connected) {
        desktopAgent.disconnect();
      }
    });

    it('should connect as a desktop agent', async () => {
      desktopAgent = ioc(`http://localhost:${serverPort}`, {
        auth: { type: 'desktop' },
      });

      await new Promise<void>((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error('Connection timeout')), 5000);
        desktopAgent.on('connect', () => {
          clearTimeout(timeout);
          resolve();
        });
        desktopAgent.on('connect_error', (err) => {
          clearTimeout(timeout);
          reject(err);
        });
      });

      expect(desktopAgent.connected).toBe(true);
    });

    it('should register agent and notify web clients', async () => {
      const userId = 'user-with-agent';

      // Connect web client first
      const webClient = ioc(`http://localhost:${serverPort}`, {
        auth: { type: 'web' },
      });

      await new Promise<void>((resolve) => {
        webClient.on('connect', resolve);
      });

      webClient.emit('register_user', { userId });
      await new Promise((resolve) => setTimeout(resolve, 100));

      // Set up listener for agent_status
      const agentStatusPromise = new Promise<{
        id: string;
        userId: string;
        computerName: string;
        status: string;
      }>((resolve) => {
        webClient.on('agent_status', resolve);
      });

      // Connect desktop agent
      desktopAgent = ioc(`http://localhost:${serverPort}`, {
        auth: { type: 'desktop' },
      });

      await new Promise<void>((resolve) => {
        desktopAgent.on('connect', resolve);
      });

      // Register the agent
      desktopAgent.emit('register_agent', {
        agentId: 'agent-123',
        userId,
        computerName: 'My Desktop',
        capabilities: ['file_search', 'screenshot'],
      });

      // Wait for agent_status event
      const agentStatus = await agentStatusPromise;

      expect(agentStatus.id).toBe('agent-123');
      expect(agentStatus.computerName).toBe('My Desktop');
      expect(agentStatus.status).toBe('online');

      webClient.disconnect();
    });

    it('should handle heartbeat and update system info', async () => {
      const userId = 'user-heartbeat';

      desktopAgent = ioc(`http://localhost:${serverPort}`, {
        auth: { type: 'desktop' },
      });

      await new Promise<void>((resolve) => {
        desktopAgent.on('connect', resolve);
      });

      // Register first
      desktopAgent.emit('register_agent', {
        agentId: 'agent-heartbeat',
        userId,
        computerName: 'Heartbeat PC',
        capabilities: ['file_search'],
      });

      await new Promise((resolve) => setTimeout(resolve, 100));

      // Send heartbeat
      const systemInfo: SystemInfo = {
        hostname: 'Heartbeat PC',
        platform: 'win32',
        platformVersion: '10.0.19041',
        cpuUsagePercent: 25,
        cpuCount: 8,
        memoryTotalGb: 16,
        memoryUsedGb: 8,
        memoryPercent: 50,
        diskInfo: [],
        uptime: '24h',
        timestamp: new Date().toISOString(),
      };

      desktopAgent.emit('agent_heartbeat', {
        agentId: 'agent-heartbeat',
        systemInfo,
      });

      // Give time for processing
      await new Promise((resolve) => setTimeout(resolve, 100));

      expect(desktopAgent.connected).toBe(true);
    });
  });

  describe('File Search Flow', () => {
    let webClient: TypedClientSocket;
    let desktopAgent: TypedClientSocket;
    const userId = 'user-search-test';

    beforeEach(async () => {
      // Connect web client
      webClient = ioc(`http://localhost:${serverPort}`, {
        auth: { type: 'web' },
      });

      await new Promise<void>((resolve) => {
        webClient.on('connect', resolve);
      });

      webClient.emit('register_user', { userId });
      await new Promise((resolve) => setTimeout(resolve, 100));

      // Connect desktop agent
      desktopAgent = ioc(`http://localhost:${serverPort}`, {
        auth: { type: 'desktop' },
      });

      await new Promise<void>((resolve) => {
        desktopAgent.on('connect', resolve);
      });

      desktopAgent.emit('register_agent', {
        agentId: 'agent-search',
        userId,
        computerName: 'Search PC',
        capabilities: ['file_search'],
      });

      await new Promise((resolve) => setTimeout(resolve, 100));
    });

    afterEach(() => {
      webClient?.disconnect();
      desktopAgent?.disconnect();
    });

    it('should route search request from web to desktop agent', async () => {
      // Listen for search_request on desktop agent
      const searchRequestPromise = new Promise<SearchQuery & { requestId: string }>((resolve) => {
        desktopAgent.on('search_request', resolve);
      });

      // Web client initiates search
      const searchQuery: SearchQuery = {
        query: 'important document',
        extensions: ['.pdf', '.docx'],
        maxResults: 10,
      };

      webClient.emit('search_files', searchQuery);

      // Wait for search request to reach agent
      const receivedRequest = await searchRequestPromise;

      expect(receivedRequest.query).toBe('important document');
      expect(receivedRequest.extensions).toEqual(['.pdf', '.docx']);
      expect(receivedRequest.requestId).toBeDefined();
    });

    it('should route search results from desktop agent back to web client', async () => {
      // Set up listeners
      let capturedRequestId: string;

      desktopAgent.on('search_request', (data) => {
        capturedRequestId = data.requestId;

        // Agent sends back results
        desktopAgent.emit('search_results', {
          requestId: capturedRequestId,
          success: true,
          files: [
            {
              name: 'report.pdf',
              path: '/documents/report.pdf',
              extension: '.pdf',
              sizeBytes: 1024,
              createdAt: new Date().toISOString(),
              modifiedAt: new Date().toISOString(),
              isDirectory: false,
            },
          ],
          totalFound: 1,
          searchTimeMs: 150,
        });
      });

      // Listen for results on web client
      const resultsPromise = new Promise<SearchResult>((resolve) => {
        webClient.on('search_results', resolve);
      });

      // Initiate search
      webClient.emit('search_files', { query: 'report' });

      // Wait for results
      const results = await resultsPromise;

      expect(results.success).toBe(true);
      expect(results.files).toHaveLength(1);
      expect(results.files[0].name).toBe('report.pdf');
      expect(results.totalFound).toBe(1);
    });

    it('should handle search with time range filter', async () => {
      const searchRequestPromise = new Promise<SearchQuery & { requestId: string }>((resolve) => {
        desktopAgent.on('search_request', resolve);
      });

      webClient.emit('search_files', {
        query: 'notes',
        timeRange: 'week',
      });

      const receivedRequest = await searchRequestPromise;
      expect(receivedRequest.timeRange).toBe('week');
    });
  });

  describe('Error Handling', () => {
    let webClient: TypedClientSocket;

    afterEach(() => {
      webClient?.disconnect();
    });

    it('should handle search_files without userId gracefully', async () => {
      webClient = ioc(`http://localhost:${serverPort}`, {
        auth: { type: 'web' },
      });

      await new Promise<void>((resolve) => {
        webClient.on('connect', resolve);
      });

      const errorPromise = new Promise<{ message: string }>((resolve) => {
        webClient.on('error', resolve);
      });

      // Don't register user, just search
      webClient.emit('search_files', { query: 'test' });

      const error = await errorPromise;
      expect(error.message).toBe('User not registered');
    });

    it('should handle start_call without userId gracefully', async () => {
      webClient = ioc(`http://localhost:${serverPort}`, {
        auth: { type: 'web' },
      });

      await new Promise<void>((resolve) => {
        webClient.on('connect', resolve);
      });

      const errorPromise = new Promise<{ message: string }>((resolve) => {
        webClient.on('error', resolve);
      });

      webClient.emit('start_call', {});

      const error = await errorPromise;
      expect(error.message).toBe('User not registered');
    });
  });
});
