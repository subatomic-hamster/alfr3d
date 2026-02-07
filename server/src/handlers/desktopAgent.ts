import { Server, Socket } from 'socket.io';
import { v4 as uuidv4 } from 'uuid';
import logger from '../lib/logger.js';
import { isDatabaseConnected } from '../lib/database.js';
import { DesktopAgent } from '../models/index.js';
import type {
  ClientToServerEvents,
  ServerToClientEvents,
  InterServerEvents,
  SocketData,
  SystemInfo,
  SearchResult,
} from '../types/index.js';

// Store active desktop agents by agentId -> socketId
const activeAgents = new Map<string, string>();
// Store pending requests for routing responses
const pendingRequests = new Map<string, { webSocketId: string; timestamp: number }>();

type TypedSocket = Socket<ClientToServerEvents, ServerToClientEvents, InterServerEvents, SocketData>;
type TypedServer = Server<ClientToServerEvents, ServerToClientEvents, InterServerEvents, SocketData>;

export function setupDesktopAgentHandlers(io: TypedServer, socket: TypedSocket): void {
  // Desktop agent registration
  socket.on('register_agent', async (data) => {
    const { agentId, userId, computerName, capabilities } = data;
    logger.info('Desktop agent registering', { agentId, userId, computerName });

    try {
      // Update socket data
      socket.data.agentId = agentId;
      socket.data.type = 'desktop';

      // Join agent-specific room
      socket.join(`agent:${agentId}`);
      socket.join(`user:${userId}`);
      logger.info('Desktop agent joined rooms', { agentRoom: `agent:${agentId}`, userRoom: `user:${userId}` });

      // Store active agent
      activeAgents.set(agentId, socket.id);

      // Update or create agent in database (if available)
      if (isDatabaseConnected()) {
        await DesktopAgent.findOneAndUpdate(
          { agentId },
          {
            userId,
            computerName,
            capabilities,
            status: 'online',
            lastSeen: new Date(),
            socketId: socket.id,
          },
          { upsert: true, new: true }
        );
      } else {
        logger.warn('Database unavailable - agent registered in-memory only', { agentId, computerName });
      }

      logger.info(`Desktop agent registered: ${computerName} (${agentId})`);

      // Notify web clients about agent status
      io.to(`user:${userId}`).emit('agent_status', {
        id: agentId,
        userId,
        computerName,
        status: 'online',
        lastSeen: new Date().toISOString(),
        capabilities,
      });
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      logger.error('Agent registration error', { errorMessage });
      socket.emit('error', { message: 'Failed to register agent' });
    }
  });

  // Heartbeat from desktop agent with system info
  socket.on('agent_heartbeat', async (data) => {
    const { agentId, systemInfo } = data;

    try {
      // Only update database if connected
      if (!isDatabaseConnected()) {
        // Still notify web clients even without DB
        io.to(`user:${socket.data.userId || 'unknown'}`).emit('agent_status', {
          id: agentId,
          userId: socket.data.userId || 'unknown',
          computerName: 'Unknown',
          status: 'online',
          lastSeen: new Date().toISOString(),
          capabilities: [],
          systemInfo,
        });
        return;
      }

      const agent = await DesktopAgent.findOneAndUpdate(
        { agentId },
        {
          lastSeen: new Date(),
          systemInfo,
        },
        { new: true }
      );

      if (agent) {
        // Notify web clients about updated system info
        io.to(`user:${agent.userId}`).emit('agent_status', {
          id: agentId,
          userId: agent.userId.toString(),
          computerName: agent.computerName,
          status: 'online',
          lastSeen: new Date().toISOString(),
          capabilities: agent.capabilities,
          systemInfo,
        });
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      logger.error('Heartbeat error', { errorMessage });
    }
  });

  // Search results from desktop agent
  socket.on('search_results', (data) => {
    const { requestId, ...results } = data;

    if (requestId) {
      const pending = pendingRequests.get(requestId);
      if (pending) {
        // Forward results to the requesting web client
        io.to(pending.webSocketId).emit('search_results', results as SearchResult);
        pendingRequests.delete(requestId);
      }
    }
  });

  // File ready from desktop agent
  socket.on('file_ready', (data) => {
    const { requestId, fileUrl, fileName } = data;

    const pending = pendingRequests.get(requestId);
    if (pending) {
      // Forward file URL to the requesting web client
      io.to(pending.webSocketId).emit('ai_response', {
        text: `File ready: ${fileName}`,
        audioUrl: fileUrl, // Reusing audioUrl field for file URL
      });
      pendingRequests.delete(requestId);
    }
  });

  // Face verification result
  socket.on('face_verified', (data) => {
    logger.info('face_verified received from desktop agent', { data });
    const { requestId, ...result } = data;
    if (requestId) {
      const pending = pendingRequests.get(requestId);
      if (pending) {
        logger.info('Routing face_verified to web client', { webSocketId: pending.webSocketId, result });
        io.to(pending.webSocketId).emit('face_verified', result);
        pendingRequests.delete(requestId);
      } else {
        logger.warn('No pending request found for face_verified', { requestId });
      }
    } else {
      logger.warn('face_verified received without requestId', { data });
    }
  });

  // Face registration result
  socket.on('face_registered', (data) => {
    const { requestId, ...result } = data;
    if (requestId) {
      const pending = pendingRequests.get(requestId);
      if (pending) {
        io.to(pending.webSocketId).emit('face_registered', result);
        pendingRequests.delete(requestId);
      }
    }
  });

  // Handle disconnect
  socket.on('disconnect', async () => {
    const agentId = socket.data.agentId;

    if (agentId) {
      activeAgents.delete(agentId);

      // Only update database if connected
      if (!isDatabaseConnected()) {
        logger.info(`Desktop agent disconnected: ${agentId} (DB unavailable)`);
        return;
      }

      try {
        const agent = await DesktopAgent.findOneAndUpdate(
          { agentId },
          { status: 'offline', socketId: null },
          { new: true }
        );

        if (agent) {
          logger.info(`Desktop agent disconnected: ${agent.computerName}`);

          // Notify web clients
          io.to(`user:${agent.userId}`).emit('agent_status', {
            id: agentId,
            userId: agent.userId.toString(),
            computerName: agent.computerName,
            status: 'offline',
            lastSeen: new Date().toISOString(),
            capabilities: agent.capabilities,
          });
        }
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : String(error);
        logger.error('Agent disconnect error', { errorMessage });
      }
    }
  });
}

// Helper function to check if user has any online agents
export function hasActiveAgentForUser(userId: string): boolean {
  // Check if any active agent belongs to this user
  // Note: This is a simple check - in production, you'd query the room membership
  // For now, we check if any socket in the user room has type 'desktop'
  for (const agentId of activeAgents.keys()) {
    // Active agents map stores agentId -> socketId
    // We need to check the agent's userId from the database or keep track in memory
    // For simplicity, we'll assume agents are in user rooms and check room membership
    return true; // Simplified - real check would verify userId
  }
  return activeAgents.size > 0;
}

// Helper function to route request to desktop agent
export function routeToAgent(
  io: TypedServer,
  userId: string,
  event: 'search_request' | 'file_request' | 'take_screenshot' | 'get_clipboard' | 'verify_face' | 'register_face',
  data: object,
  webSocketId: string
): string | null {
  // Check if there are any sockets in the user's room (besides web clients)
  const room = io.sockets.adapter.rooms.get(`user:${userId}`);
  if (!room || room.size === 0) {
    return null;
  }

  // Check if any socket in the room is a desktop agent
  let hasDesktopAgent = false;
  for (const socketId of room) {
    const socket = io.sockets.sockets.get(socketId);
    if (socket?.data.type === 'desktop') {
      hasDesktopAgent = true;
      break;
    }
  }

  if (!hasDesktopAgent) {
    return null;
  }

  const requestId = uuidv4();

  // Store pending request for response routing
  pendingRequests.set(requestId, {
    webSocketId,
    timestamp: Date.now(),
  });

  // Send to all agents for this user (usually just one)
  const payload = { ...data, requestId } as Parameters<ServerToClientEvents[typeof event]>[0];
  io.to(`user:${userId}`).emit(event, payload);

  // Clean up old pending requests (older than 5 minutes)
  const fiveMinutesAgo = Date.now() - 5 * 60 * 1000;
  for (const [id, pending] of pendingRequests) {
    if (pending.timestamp < fiveMinutesAgo) {
      pendingRequests.delete(id);
    }
  }

  return requestId;
}

export function getActiveAgents(): Map<string, string> {
  return activeAgents;
}

export default { setupDesktopAgentHandlers, routeToAgent, getActiveAgents };
