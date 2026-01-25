import { Server, Socket } from 'socket.io';
import { v4 as uuidv4 } from 'uuid';
import logger from '../lib/logger.js';
import { isDatabaseConnected } from '../lib/database.js';
import { Conversation, User, DesktopAgent } from '../models/index.js';
import { geminiService, elevenLabsService, twilioService } from '../services/index.js';
import { routeToAgent } from './desktopAgent.js';
import config from '../config/index.js';
import type {
  ClientToServerEvents,
  ServerToClientEvents,
  InterServerEvents,
  SocketData,
  AIMessage,
  SearchQuery,
  CallState,
} from '../types/index.js';

type TypedSocket = Socket<ClientToServerEvents, ServerToClientEvents, InterServerEvents, SocketData>;
type TypedServer = Server<ClientToServerEvents, ServerToClientEvents, InterServerEvents, SocketData>;

/**
 * Helper to serialize error for logging
 */
function serializeError(error: unknown): { message: string; name?: string } {
  if (error instanceof Error) {
    return { message: error.message, name: error.name };
  }
  return { message: String(error) };
}

// Store active conversations per user
const activeConversations = new Map<string, { conversationId: string; history: AIMessage[] }>();
// Store active calls
const activeCalls = new Map<string, { userId: string; callSid: string }>();

export function setupWebClientHandlers(io: TypedServer, socket: TypedSocket): void {
  // User registration
  socket.on('register_user', async (data) => {
    const { userId } = data;

    try {
      socket.data.userId = userId;
      socket.data.type = 'web';

      // Join user-specific room
      socket.join(`user:${userId}`);

      // Get user's desktop agents (if DB available)
      if (isDatabaseConnected()) {
        const agents = await DesktopAgent.find({ userId });

        // Notify client about agent statuses
        for (const agent of agents) {
          socket.emit('agent_status', {
            id: agent.agentId,
            userId: agent.userId.toString(),
            computerName: agent.computerName,
            status: agent.status,
            lastSeen: agent.lastSeen.toISOString(),
            capabilities: agent.capabilities,
            systemInfo: agent.systemInfo,
          });
        }
      }

      logger.info(`Web client registered for user: ${userId}`);
    } catch (error) {
      logger.error('User registration error', serializeError(error));
      socket.emit('error', { message: 'Failed to register user' });
    }
  });

  // File search request
  socket.on('search_files', (data: SearchQuery) => {
    const userId = socket.data.userId;

    if (!userId) {
      socket.emit('error', { message: 'User not registered' });
      return;
    }

    // Route to desktop agent
    const requestId = routeToAgent(io, userId, 'search_request', data, socket.id);

    if (!requestId) {
      socket.emit('error', { message: 'No desktop agent available' });
    }

    logger.info(`File search request from ${userId}: ${data.query}`);
  });

  // Send message (chat)
  socket.on('send_message', async (data) => {
    const userId = socket.data.userId;

    if (!userId) {
      socket.emit('error', { message: 'User not registered' });
      return;
    }

    const { conversationId, content } = data;

    try {
      // Get or create conversation context
      let context = activeConversations.get(userId);

      if (!context || context.conversationId !== conversationId) {
        // Check if DB is available for conversation persistence
        if (isDatabaseConnected()) {
          // Load conversation from database or create new
          let conversation = await Conversation.findById(conversationId);

          if (!conversation) {
            conversation = new Conversation({
              userId,
              title: 'New Conversation',
              messages: [],
              source: 'web',
              startedAt: new Date(),
            });
            await conversation.save();
          }

          // Build history from messages
          const history: AIMessage[] = conversation.messages.map((m) => ({
            role: m.role === 'assistant' ? 'model' : 'user',
            parts: [{ text: m.content }],
          }));

          context = {
            conversationId: conversation._id.toString(),
            history,
          };
        } else {
          // DB not available - use in-memory conversation
          context = {
            conversationId: conversationId || uuidv4(),
            history: [],
          };
          logger.warn('Database unavailable - conversation will not be persisted');
        }
        activeConversations.set(userId, context);
      }

      // Add user message to history
      context.history.push({
        role: 'user',
        parts: [{ text: content }],
      });

      // Get AI response
      if (!geminiService.isAvailable()) {
        socket.emit('ai_response', {
          text: "I'm sorry, but AI services are currently unavailable. Please check your configuration.",
        });
        return;
      }

      const aiResponse = await geminiService.chat(
        {
          userId,
          conversationId: context.conversationId,
          history: context.history.slice(0, -1), // Exclude current message
        },
        content
      );

      // Add AI response to history
      context.history.push({
        role: 'model',
        parts: [{ text: aiResponse }],
      });

      // Save messages to database (if available)
      if (isDatabaseConnected()) {
        const messageId = uuidv4();
        const aiMessageId = uuidv4();

        await Conversation.findByIdAndUpdate(context.conversationId, {
          $push: {
            messages: [
              {
                id: messageId,
                role: 'user',
                content,
                timestamp: new Date(),
              },
              {
                id: aiMessageId,
                role: 'assistant',
                content: aiResponse,
                timestamp: new Date(),
              },
            ],
          },
        });
      }

      // Generate TTS if available
      let audioData: string | undefined;
      if (elevenLabsService.isAvailable()) {
        try {
          const audioBuffer = await elevenLabsService.textToSpeech(aiResponse);
          // Convert buffer to base64 for transmission over websocket
          audioData = audioBuffer.toString('base64');
          logger.debug('Generated TTS audio', { size: audioBuffer.length });
        } catch (ttsError) {
          logger.error('TTS generation failed', serializeError(ttsError));
        }
      }

      // Send response
      socket.emit('ai_response', {
        text: aiResponse,
        audioData, // Send base64 audio data instead of URL
      });

      // Update conversation title if this is the first exchange (and DB available)
      if (context.history.length <= 2 && isDatabaseConnected()) {
        const title = await geminiService.generateTitle(context.history);
        await Conversation.findByIdAndUpdate(context.conversationId, { title });
      }
    } catch (error) {
      logger.error('Chat error', serializeError(error));
      socket.emit('error', { message: 'Failed to process message' });
    }
  });

  // Start phone call
  socket.on('start_call', async (data) => {
    const userId = socket.data.userId;

    if (!userId) {
      socket.emit('error', { message: 'User not registered' });
      return;
    }

    if (!twilioService.isAvailable()) {
      socket.emit('call_status', {
        status: 'ended',
        error: 'Phone call service not available',
      });
      return;
    }

    try {
      // Get user's phone number
      let phoneNumber = data.phoneNumber;

      if (!phoneNumber && isDatabaseConnected()) {
        const user = await User.findById(userId);
        phoneNumber = user?.phoneNumber;
      }

      if (!phoneNumber) {
        socket.emit('call_status', {
          status: 'ended',
          error: 'No phone number provided',
        });
        return;
      }

      // Update status to connecting
      socket.emit('call_status', { status: 'connecting' });

      // Determine webhook URL based on environment
      const webhookUrl = `${config.nodeEnv === 'production' ? 'https://your-server.com' : 'https://your-ngrok-url.ngrok.io'}/api/twilio/voice`;

      // Make call
      const callSid = await twilioService.makeCall(phoneNumber, webhookUrl);

      // Store active call
      activeCalls.set(callSid, { userId, callSid });

      // Update status
      socket.emit('call_status', {
        status: 'ringing',
        callSid,
        startedAt: new Date().toISOString(),
      });

      logger.info(`Call started for user ${userId}: ${callSid}`);
    } catch (error) {
      logger.error('Start call error', serializeError(error));
      socket.emit('call_status', {
        status: 'ended',
        error: 'Failed to start call',
      });
    }
  });

  // End phone call
  socket.on('end_call', async (data) => {
    const { callSid } = data;

    try {
      await twilioService.endCall(callSid);
      activeCalls.delete(callSid);

      socket.emit('call_status', {
        status: 'ended',
        callSid,
      });

      logger.info(`Call ended: ${callSid}`);
    } catch (error) {
      logger.error('End call error', serializeError(error));
      socket.emit('error', { message: 'Failed to end call' });
    }
  });

  // Voice command (from web microphone)
  socket.on('voice_command', async (data) => {
    const userId = socket.data.userId;

    if (!userId) {
      socket.emit('error', { message: 'User not registered' });
      return;
    }

    const { command, params, timestamp } = data;

    logger.info(`Voice command from ${userId}: ${command}`);

    // Process as a chat message by triggering the send_message handler logic
    // We can't emit to ourselves, so we directly process it
    const conversationId = activeConversations.get(userId)?.conversationId || 'new';
    
    // Trigger the send_message logic by emitting internally
    // For now, just log - the actual chat processing happens in send_message handler
    logger.info(`Processing voice command as message for conversation: ${conversationId}`);
  });

  // Handle disconnect
  socket.on('disconnect', () => {
    const userId = socket.data.userId;

    if (userId) {
      logger.info(`Web client disconnected: ${userId}`);
      // Keep conversation context for reconnection
    }
  });
}

// Helper to broadcast call status updates (called from Twilio webhooks)
export function broadcastCallStatus(io: TypedServer, callSid: string, status: CallState): void {
  const call = activeCalls.get(callSid);

  if (call) {
    io.to(`user:${call.userId}`).emit('call_status', status);

    if (status.status === 'ended') {
      activeCalls.delete(callSid);
    }
  }
}

export function getActiveCalls(): Map<string, { userId: string; callSid: string }> {
  return activeCalls;
}

export default { setupWebClientHandlers, broadcastCallStatus, getActiveCalls };
