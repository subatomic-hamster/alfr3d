import express from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';
import cors from 'cors';

import config, { validateConfig } from './config/index.js';
import logger from './lib/logger.js';
import { connectDatabase } from './lib/database.js';
import { setupDesktopAgentHandlers } from './handlers/desktopAgent.js';
import { setupWebClientHandlers } from './handlers/webClient.js';
import {
  conversationsRouter,
  usersRouter,
  filesRouter,
  createTwilioRoutes,
} from './routes/index.js';
import type {
  ClientToServerEvents,
  ServerToClientEvents,
  InterServerEvents,
  SocketData,
} from './types/index.js';

async function main() {
  // Validate configuration
  validateConfig();

  // Create Express app
  const app = express();
  const httpServer = createServer(app);

  // Middleware
  app.use(cors({
    origin: config.corsOrigins,
    methods: ['GET', 'POST', 'PATCH', 'DELETE'],
    credentials: true,
  }));
  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));

  // Create Socket.IO server
  const io = new Server<
    ClientToServerEvents,
    ServerToClientEvents,
    InterServerEvents,
    SocketData
  >(httpServer, {
    cors: {
      origin: config.corsOrigins,
      methods: ['GET', 'POST'],
      credentials: true,
    },
    pingTimeout: 60000,
    pingInterval: 25000,
  });

  // REST API routes
  app.use('/api/conversations', conversationsRouter);
  app.use('/api/users', usersRouter);
  app.use('/api/files', filesRouter);
  app.use('/api/twilio', createTwilioRoutes(io));

  // Health check endpoint
  app.get('/health', (req, res) => {
    res.json({
      status: 'ok',
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
    });
  });

  // Socket.IO connection handler
  io.on('connection', (socket) => {
    logger.info(`Client connected: ${socket.id}`);

    // Determine client type based on initial handshake or wait for registration
    socket.data.type = 'web'; // Default, will be updated on registration

    // Set up handlers for both types
    setupDesktopAgentHandlers(io, socket);
    setupWebClientHandlers(io, socket);

    socket.on('disconnect', (reason) => {
      logger.info(`Client disconnected: ${socket.id} (${reason})`);
    });

    socket.on('error', (error) => {
      logger.error(`Socket error: ${socket.id}`, error);
    });
  });

  // Connect to database
  try {
    await connectDatabase();
  } catch (error) {
    logger.error('Failed to connect to database', error);
    process.exit(1);
  }

  // Start server
  httpServer.listen(config.port, () => {
    logger.info(`
╔═══════════════════════════════════════════════════════╗
║                                                       ║
║   🤖 alfr3d server started                            ║
║                                                       ║
║   HTTP:      http://localhost:${config.port.toString().padEnd(24)}║
║   WebSocket: ws://localhost:${config.port.toString().padEnd(26)}║
║   Mode:      ${config.nodeEnv.padEnd(42)}║
║                                                       ║
╚═══════════════════════════════════════════════════════╝
    `);
  });

  // Graceful shutdown
  process.on('SIGTERM', () => {
    logger.info('SIGTERM received, shutting down...');
    httpServer.close(() => {
      logger.info('Server closed');
      process.exit(0);
    });
  });

  process.on('SIGINT', () => {
    logger.info('SIGINT received, shutting down...');
    httpServer.close(() => {
      logger.info('Server closed');
      process.exit(0);
    });
  });
}

main().catch((error) => {
  logger.error('Failed to start server', error);
  process.exit(1);
});
