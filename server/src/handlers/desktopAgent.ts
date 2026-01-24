import { Server, Socket } from 'socket.io';
import { v4 as uuidv4 } from 'uuid';
import logger from '../lib/logger.js';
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

    try {
      // Update socket data
      socket.data.agentId = agentId;
      socket.data.type = 'desktop';

      // Join agent-specific room
      socket.join(`agent:${agentId}`);
      socket.join(`user:${userId}`);

      // Store active agent
      activeAgents.set(agentId, socket.id);

      // Update or create agent in database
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
      logger.error('Agent registration error', error);
      socket.emit('error', { message: 'Failed to register agent' });
    }
  });

  // Heartbeat from desktop agent with system info
  socket.on('agent_heartbeat', async (data) => {
    const { agentId, systemInfo } = data;

    try {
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
      logger.error('Heartbeat error', error);
    }
  });

  // Search results from desktop agent
  socket.on('search_results', (data) => {
    const { requestId, ...results } = data;

    const pending = pendingRequests.get(requestId);
    if (pending) {
      // Forward results to the requesting web client
      io.to(pending.webSocketId).emit('search_results', results as SearchResult);
      pendingRequests.delete(requestId);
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

  // Handle disconnect
  socket.on('disconnect', async () => {
    const agentId = socket.data.agentId;

    if (agentId) {
      activeAgents.delete(agentId);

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
        logger.error('Agent disconnect error', error);
      }
    }
  });
}

// Helper function to route request to desktop agent
export function routeToAgent(
  io: TypedServer,
  userId: string,
  event: 'search_request' | 'file_request' | 'take_screenshot' | 'get_clipboard',
  data: object,
  webSocketId: string
): string | null {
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
