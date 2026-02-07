import { Server, Socket } from 'socket.io';
import { v4 as uuidv4 } from 'uuid';
import logger from '../lib/logger.js';
import { isDatabaseConnected } from '../lib/database.js';
import { Conversation, User, DesktopAgent } from '../models/index.js';
import { geminiService, elevenLabsService, twilioService } from '../services/index.js';
import type { ToolCall, ToolResult } from '../services/gemini.js';
import { routeToAgent, getActiveAgents } from './desktopAgent.js';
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
// Store pending tool requests: requestId -> { resolve, reject, toolName }
const pendingToolRequests = new Map<string, { 
  resolve: (result: unknown) => void; 
  reject: (error: Error) => void;
  toolName: string;
  timeout: NodeJS.Timeout;
}>();

/**
 * Check if user has an online desktop agent
 */
function hasDesktopAgent(io: TypedServer, userId: string): boolean {
  const room = io.sockets.adapter.rooms.get(`user:${userId}`);
  if (!room) return false;
  
  for (const socketId of room) {
    const socket = io.sockets.sockets.get(socketId);
    if (socket?.data.type === 'desktop') {
      return true;
    }
  }
  return false;
}

/**
 * Execute a tool by routing to the desktop agent and waiting for response
 */
async function executeToolOnAgent(
  io: TypedServer,
  userId: string,
  webSocketId: string,
  toolCall: ToolCall
): Promise<ToolResult> {
  return new Promise((resolve, reject) => {
    const requestId = uuidv4();
    const TOOL_TIMEOUT = 30000; // 30 seconds

    // Set up timeout
    const timeout = setTimeout(() => {
      pendingToolRequests.delete(requestId);
      resolve({
        name: toolCall.name,
        result: null,
        error: 'Tool execution timed out - desktop agent did not respond',
      });
    }, TOOL_TIMEOUT);

    // Store pending request
    pendingToolRequests.set(requestId, {
      resolve: (result: unknown) => {
        clearTimeout(timeout);
        pendingToolRequests.delete(requestId);
        resolve({
          name: toolCall.name,
          result,
        });
      },
      reject: (error: Error) => {
        clearTimeout(timeout);
        pendingToolRequests.delete(requestId);
        resolve({
          name: toolCall.name,
          result: null,
          error: error.message,
        });
      },
      toolName: toolCall.name,
      timeout,
    });

    // Map Gemini tool names to desktop agent events
    const toolEventMap: Record<string, string> = {
      'search_files': 'search_request',
      'get_system_info': 'get_system_info',
      'take_screenshot': 'take_screenshot',
      'get_clipboard': 'get_clipboard',
    };

    const event = toolEventMap[toolCall.name];
    if (!event) {
      clearTimeout(timeout);
      pendingToolRequests.delete(requestId);
      resolve({
        name: toolCall.name,
        result: null,
        error: `Unknown tool: ${toolCall.name}`,
      });
      return;
    }

    // Send to desktop agent
    const payload = { ...toolCall.args, requestId };
    io.to(`user:${userId}`).emit(event as keyof ServerToClientEvents, payload as any);
    
    logger.info(`Sent tool request to desktop agent`, { 
      tool: toolCall.name, 
      event, 
      requestId,
      args: toolCall.args 
    });
  });
}

/**
 * Format tool results into a human-readable response
 */
function formatToolResults(toolResults: ToolResult[]): string {
  const parts: string[] = [];

  for (const result of toolResults) {
    if (result.error) {
      parts.push(`**${result.name}**: Error - ${result.error}`);
      continue;
    }

    switch (result.name) {
      case 'get_system_info': {
        const data = result.result as any;
        if (data?.data) {
          const info = data.data;
          parts.push(`**System Status:**
- **CPU**: ${info.cpuPercent?.toFixed(1) || 'N/A'}% usage
- **Memory**: ${info.memoryPercent?.toFixed(1) || 'N/A'}% used (${formatBytes(info.memoryUsed)} / ${formatBytes(info.memoryTotal)})
- **Disk**: ${info.diskPercent?.toFixed(1) || 'N/A'}% used (${formatBytes(info.diskUsed)} / ${formatBytes(info.diskTotal)})
- **Uptime**: ${formatUptime(info.uptime)}
- **Platform**: ${info.platform || 'Unknown'}`);
        }
        break;
      }
      case 'search_files': {
        const data = result.result as any;
        if (data?.files && data.files.length > 0) {
          const fileList = data.files.slice(0, 10).map((f: any) => 
            `  - ${f.name} (${formatBytes(f.size)}) - ${f.path}`
          ).join('\n');
          parts.push(`**Found ${data.totalFound} file(s)** in ${data.searchTimeMs}ms:\n${fileList}`);
          if (data.totalFound > 10) {
            parts.push(`  ... and ${data.totalFound - 10} more`);
          }
        } else {
          parts.push(`**No files found** matching your search.`);
        }
        break;
      }
      case 'take_screenshot': {
        const data = result.result as any;
        if (data?.success) {
          parts.push(`**Screenshot captured** successfully${data.filePath ? ` and saved to: ${data.filePath}` : ''}`);
        }
        break;
      }
      case 'get_clipboard': {
        const data = result.result as any;
        if (data?.success && data.text) {
          const preview = data.text.length > 200 ? data.text.substring(0, 200) + '...' : data.text;
          parts.push(`**Clipboard contents:**\n\`\`\`\n${preview}\n\`\`\``);
        } else {
          parts.push(`**Clipboard is empty** or couldn't be read.`);
        }
        break;
      }
      default:
        parts.push(`**${result.name}**: ${JSON.stringify(result.result)}`);
    }
  }

  return parts.join('\n\n');
}

function formatBytes(bytes: number | undefined): string {
  if (bytes === undefined || bytes === null) return 'N/A';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let i = 0;
  while (bytes >= 1024 && i < units.length - 1) {
    bytes /= 1024;
    i++;
  }
  return `${bytes.toFixed(1)} ${units[i]}`;
}

function formatUptime(seconds: number | undefined): string {
  if (seconds === undefined || seconds === null) return 'N/A';
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  
  const parts = [];
  if (days > 0) parts.push(`${days}d`);
  if (hours > 0) parts.push(`${hours}h`);
  if (minutes > 0) parts.push(`${minutes}m`);
  return parts.join(' ') || '< 1m';
}

export function setupWebClientHandlers(io: TypedServer, socket: TypedSocket): void {
  // Handle tool responses from desktop agents (these come to the server, not directly to web client)
  // We need to listen for these on all sockets and route them appropriately
  socket.on('system_info' as any, (data: any) => {
    const requestId = data.requestId;
    if (requestId && pendingToolRequests.has(requestId)) {
      const pending = pendingToolRequests.get(requestId)!;
      if (data.success) {
        pending.resolve(data);
      } else {
        pending.reject(new Error(data.error || 'Unknown error'));
      }
    }
  });

  socket.on('search_results' as any, (data: any) => {
    const requestId = data.requestId;
    if (requestId && pendingToolRequests.has(requestId)) {
      const pending = pendingToolRequests.get(requestId)!;
      if (data.success) {
        pending.resolve(data);
      } else {
        pending.reject(new Error(data.error || 'Search failed'));
      }
    }
  });

  socket.on('screenshot_result' as any, (data: any) => {
    const requestId = data.requestId;
    if (requestId && pendingToolRequests.has(requestId)) {
      const pending = pendingToolRequests.get(requestId)!;
      if (data.success) {
        pending.resolve(data);
      } else {
        pending.reject(new Error(data.error || 'Screenshot failed'));
      }
    }
  });

  socket.on('clipboard_content' as any, (data: any) => {
    const requestId = data.requestId;
    if (requestId && pendingToolRequests.has(requestId)) {
      const pending = pendingToolRequests.get(requestId)!;
      if (data.success) {
        pending.resolve(data);
      } else {
        pending.reject(new Error(data.error || 'Clipboard read failed'));
      }
    }
  });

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

  // Face verification request
  socket.on('verify_face', (data: { image: string; clientRequestId?: string }) => {
    const userId = socket.data.userId;
    logger.info('verify_face received from web client', { userId, clientRequestId: data.clientRequestId, imageLen: data.image?.length });

    if (!userId) {
      socket.emit('error', { message: 'User not registered' });
      return;
    }

    // Route to desktop agent
    const requestId = routeToAgent(io, userId, 'verify_face', data, socket.id);
    logger.info('verify_face routed to agent', { requestId, userId });

    if (!requestId) {
      // If no agent, we can't verify (unless we had a fallback, but we don't for now)
      logger.warn('No desktop agent available for face verification');
      socket.emit('face_verified', { 
        success: false, 
        error: 'No desktop agent available for verification' 
      });
    }
  });

  // Face registration request
  socket.on('register_face', (data: { image: string; name: string; clientRequestId?: string }) => {
    const userId = socket.data.userId;

    if (!userId) {
      socket.emit('error', { message: 'User not registered' });
      return;
    }

    // Route to desktop agent
    const requestId = routeToAgent(io, userId, 'register_face', data, socket.id);

    if (!requestId) {
      socket.emit('face_registered', { 
        success: false, 
        error: 'No desktop agent available for registration' 
      });
    }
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

      // Check if user has a desktop agent connected for tool calls
      const agentAvailable = hasDesktopAgent(io, userId);

      // Use chatWithTools to allow Gemini to call desktop agent functions
      const chatResult = await geminiService.chatWithTools(
        {
          userId,
          conversationId: context.conversationId,
          history: context.history.slice(0, -1), // Exclude current message
        },
        content
      );

      let aiResponse: string;

      if (chatResult.requiresToolExecution && chatResult.toolCalls) {
        // Gemini wants to call tools
        logger.info('Gemini requested tool calls', { 
          tools: chatResult.toolCalls.map(t => t.name),
          agentAvailable 
        });

        if (!agentAvailable) {
          // No desktop agent - inform user
          aiResponse = `I'd like to help you with that, but I need your desktop agent to be connected to access your computer. Please make sure the Friday desktop agent is running.
          aiResponse = `I'd like to help you with that, but I need your desktop agent to be connected to access your computer. Please make sure the alfr3d desktop agent is running.

The tools I wanted to use: ${chatResult.toolCalls.map(t => t.name).join(', ')}`;
        } else {
          // Execute tools on desktop agent
          const toolResults: ToolResult[] = [];
          
          for (const toolCall of chatResult.toolCalls) {
            logger.info(`Executing tool: ${toolCall.name}`, { args: toolCall.args });
            const result = await executeToolOnAgent(io, userId, socket.id, toolCall);
            toolResults.push(result);
            logger.info(`Tool result for ${toolCall.name}`, { 
              success: !result.error,
              error: result.error 
            });
          }

          // Get final response from Gemini with tool results
          try {
            aiResponse = await geminiService.continueWithToolResults(
              {
                userId,
                conversationId: context.conversationId,
                history: context.history.slice(0, -1),
              },
              content,
              chatResult.toolCalls,
              toolResults
            );

            // If Gemini returns empty, format results ourselves
            if (!aiResponse || aiResponse.trim() === '') {
              aiResponse = formatToolResults(toolResults);
            }
          } catch (continueError) {
            // If continuing fails, format results ourselves
            logger.error('Failed to continue with tool results', serializeError(continueError));
            aiResponse = formatToolResults(toolResults);
          }
        }
      } else {
        // No tools needed, use the text response
        aiResponse = chatResult.textResponse || '';
      }

      // Validate AI response - don't emit empty responses
      if (!aiResponse || aiResponse.trim() === '') {
        logger.warn('Gemini returned empty response');
        socket.emit('ai_response', {
          text: "I apologize, but I couldn't generate a response. Please try again.",
        });
        return;
      }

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
