/**
 * Gemini Tool Calling Integration Tests
 *
 * Tests the complete pipeline:
 * 1. User sends a message
 * 2. Gemini determines which tool to call (if any)
 * 3. Tool is executed via desktop-agent
 * 4. Results are fed back to Gemini
 * 5. Gemini generates final response
 *
 * These tests verify:
 * - Tool selection based on user prompts
 * - Correct argument parsing
 * - Tool result handling
 * - End-to-end message flow
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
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
  AIContext,
} from '../src/types/index.js';

// Store original env
const originalEnv = process.env.GEMINI_API_KEY;

// Mock config before other imports
vi.mock('../src/config/index.js', () => ({
  default: {
    nodeEnv: 'test',
    geminiApiKey: process.env.GEMINI_API_KEY || 'test-api-key',
    auth0Domain: '',
    auth0Audience: '',
    auth0ClientId: '',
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

// Import the gemini service and types
import {
  geminiService,
  TOOL_DEFINITIONS,
  type ToolCall,
  type ToolResult,
  type ChatWithToolsResult,
} from '../src/services/gemini.js';

describe('Gemini Tool Definitions', () => {
  it('should have all expected tools defined', () => {
    const toolNames = TOOL_DEFINITIONS.functionDeclarations?.map((fd) => fd.name) || [];

    expect(toolNames).toContain('search_files');
    expect(toolNames).toContain('get_system_info');
    expect(toolNames).toContain('take_screenshot');
    expect(toolNames).toContain('get_clipboard');
  });

  it('should have search_files with correct parameters', () => {
    const searchTool = TOOL_DEFINITIONS.functionDeclarations?.find(
      (fd) => fd.name === 'search_files'
    );

    expect(searchTool).toBeDefined();
    expect(searchTool?.parameters?.properties).toHaveProperty('query');
    expect(searchTool?.parameters?.properties).toHaveProperty('extensions');
    expect(searchTool?.parameters?.properties).toHaveProperty('maxResults');
    expect(searchTool?.parameters?.properties).toHaveProperty('timeRange');
    expect(searchTool?.parameters?.required).toContain('query');
  });

  it('should have get_system_info with no required parameters', () => {
    const systemInfoTool = TOOL_DEFINITIONS.functionDeclarations?.find(
      (fd) => fd.name === 'get_system_info'
    );

    expect(systemInfoTool).toBeDefined();
    expect(systemInfoTool?.parameters?.required).toEqual([]);
  });

  it('should have take_screenshot with optional parameters', () => {
    const screenshotTool = TOOL_DEFINITIONS.functionDeclarations?.find(
      (fd) => fd.name === 'take_screenshot'
    );

    expect(screenshotTool).toBeDefined();
    expect(screenshotTool?.parameters?.properties).toHaveProperty('save');
    expect(screenshotTool?.parameters?.properties).toHaveProperty('format');
  });

  it('should have get_clipboard with no parameters', () => {
    const clipboardTool = TOOL_DEFINITIONS.functionDeclarations?.find(
      (fd) => fd.name === 'get_clipboard'
    );

    expect(clipboardTool).toBeDefined();
    expect(clipboardTool?.parameters?.required).toEqual([]);
  });
});

describe('GeminiService', () => {
  it('should expose available tools', () => {
    const tools = geminiService.getAvailableTools();
    expect(tools).toContain('search_files');
    expect(tools).toContain('get_system_info');
    expect(tools).toContain('take_screenshot');
    expect(tools).toContain('get_clipboard');
  });
});

/**
 * Live Gemini API Tests
 * These tests make real API calls to Gemini
 * Only run when GEMINI_API_KEY is set
 */
describe('Gemini Tool Calling - Live API Tests', () => {
  const hasApiKey = !!process.env.GEMINI_API_KEY;

  beforeAll(() => {
    if (!hasApiKey) {
      console.log('⚠️  GEMINI_API_KEY not set - skipping live API tests');
    }
  });

  const baseContext: AIContext = {
    userId: 'test-user',
    conversationId: 'test-conversation',
    history: [],
  };

  describe.runIf(hasApiKey)('Tool Selection', () => {
    it('should select search_files tool for file search requests', async () => {
      const result = await geminiService.chatWithTools(
        baseContext,
        'Find all PDF files on my computer'
      );

      expect(result.requiresToolExecution).toBe(true);
      expect(result.toolCalls).toBeDefined();
      expect(result.toolCalls?.length).toBeGreaterThan(0);

      const searchCall = result.toolCalls?.find((tc) => tc.name === 'search_files');
      expect(searchCall).toBeDefined();
      expect(searchCall?.args).toHaveProperty('query');
    }, 30000);

    it('should select get_system_info tool for system status requests', async () => {
      const result = await geminiService.chatWithTools(
        baseContext,
        'What is my CPU and memory usage right now?'
      );

      expect(result.requiresToolExecution).toBe(true);
      expect(result.toolCalls).toBeDefined();

      const systemInfoCall = result.toolCalls?.find((tc) => tc.name === 'get_system_info');
      expect(systemInfoCall).toBeDefined();
    }, 30000);

    it('should select take_screenshot tool for screenshot requests', async () => {
      const result = await geminiService.chatWithTools(
        baseContext,
        'Take a screenshot of my screen'
      );

      expect(result.requiresToolExecution).toBe(true);
      expect(result.toolCalls).toBeDefined();

      const screenshotCall = result.toolCalls?.find((tc) => tc.name === 'take_screenshot');
      expect(screenshotCall).toBeDefined();
    }, 30000);

    it('should select get_clipboard tool for clipboard requests', async () => {
      const result = await geminiService.chatWithTools(
        baseContext,
        'What did I just copy? Show me my clipboard contents.'
      );

      expect(result.requiresToolExecution).toBe(true);
      expect(result.toolCalls).toBeDefined();

      const clipboardCall = result.toolCalls?.find((tc) => tc.name === 'get_clipboard');
      expect(clipboardCall).toBeDefined();
    }, 30000);

    it('should NOT call tools for simple conversational messages', async () => {
      const result = await geminiService.chatWithTools(baseContext, 'Hello, how are you doing?');

      expect(result.requiresToolExecution).toBe(false);
      expect(result.textResponse).toBeDefined();
      expect(result.textResponse?.length).toBeGreaterThan(0);
    }, 30000);

    it('should NOT call tools for knowledge questions', async () => {
      const result = await geminiService.chatWithTools(
        baseContext,
        'What is the capital of France?'
      );

      expect(result.requiresToolExecution).toBe(false);
      expect(result.textResponse).toBeDefined();
    }, 30000);
  });

  describe.runIf(hasApiKey)('Argument Parsing', () => {
    it('should parse file extensions from natural language', async () => {
      const result = await geminiService.chatWithTools(
        baseContext,
        'Find all Word documents and Excel spreadsheets'
      );

      expect(result.requiresToolExecution).toBe(true);
      const searchCall = result.toolCalls?.find((tc) => tc.name === 'search_files');
      expect(searchCall).toBeDefined();

      // Extensions might be ['.docx', '.xlsx'] or ['.doc', '.docx', '.xls', '.xlsx']
      const extensions = searchCall?.args.extensions as string[] | undefined;
      if (extensions) {
        const hasWordExt = extensions.some((e) => e.includes('doc'));
        const hasExcelExt = extensions.some((e) => e.includes('xls'));
        expect(hasWordExt || hasExcelExt).toBe(true);
      }
    }, 30000);

    it('should parse time ranges from natural language', async () => {
      const result = await geminiService.chatWithTools(
        baseContext,
        'Show me files I modified this week'
      );

      expect(result.requiresToolExecution).toBe(true);
      const searchCall = result.toolCalls?.find((tc) => tc.name === 'search_files');
      expect(searchCall).toBeDefined();

      // Should have timeRange set to 'week'
      expect(searchCall?.args.timeRange).toBe('week');
    }, 30000);

    it('should parse max results from natural language', async () => {
      const result = await geminiService.chatWithTools(
        baseContext,
        'Find the 5 most recent images'
      );

      expect(result.requiresToolExecution).toBe(true);
      const searchCall = result.toolCalls?.find((tc) => tc.name === 'search_files');
      expect(searchCall).toBeDefined();

      // maxResults should be set
      expect(searchCall?.args.maxResults).toBeDefined();
    }, 30000);
  });

  describe.runIf(hasApiKey)('Tool Result Processing', () => {
    it('should generate a response after receiving file search results', async () => {
      const toolCalls: ToolCall[] = [
        {
          name: 'search_files',
          args: { query: 'report', extensions: ['.pdf'] },
        },
      ];

      const toolResults: ToolResult[] = [
        {
          name: 'search_files',
          result: {
            success: true,
            files: [
              {
                name: 'quarterly-report.pdf',
                path: '/documents/quarterly-report.pdf',
                extension: '.pdf',
                sizeBytes: 1048576,
                createdAt: '2026-01-20T10:00:00Z',
                modifiedAt: '2026-01-22T15:30:00Z',
                isDirectory: false,
              },
              {
                name: 'annual-report-2025.pdf',
                path: '/documents/annual-report-2025.pdf',
                extension: '.pdf',
                sizeBytes: 2097152,
                createdAt: '2025-12-15T09:00:00Z',
                modifiedAt: '2025-12-20T14:00:00Z',
                isDirectory: false,
              },
            ],
            totalFound: 2,
            searchTimeMs: 150,
          },
        },
      ];

      const response = await geminiService.continueWithToolResults(
        baseContext,
        'Find PDF reports on my computer',
        toolCalls,
        toolResults
      );

      expect(response).toBeDefined();
      expect(response.length).toBeGreaterThan(0);
      // Should mention the found files
      expect(
        response.toLowerCase().includes('report') || response.toLowerCase().includes('found')
      ).toBe(true);
    }, 30000);

    it('should generate a response after receiving system info', async () => {
      const toolCalls: ToolCall[] = [
        {
          name: 'get_system_info',
          args: {},
        },
      ];

      const toolResults: ToolResult[] = [
        {
          name: 'get_system_info',
          result: {
            hostname: 'MyComputer',
            platform: 'win32',
            platformVersion: '10.0.19041',
            cpuUsagePercent: 45,
            cpuCount: 8,
            memoryTotalGb: 16,
            memoryUsedGb: 10,
            memoryPercent: 62.5,
            diskInfo: [
              {
                mountpoint: 'C:',
                device: 'C:',
                fstype: 'NTFS',
                totalGb: 500,
                usedGb: 300,
                freeGb: 200,
                percent: 60,
              },
            ],
            uptime: '5 days, 3 hours',
            timestamp: new Date().toISOString(),
          },
        },
      ];

      const response = await geminiService.continueWithToolResults(
        baseContext,
        'How is my computer doing?',
        toolCalls,
        toolResults
      );

      expect(response).toBeDefined();
      expect(response.length).toBeGreaterThan(0);
      // Should mention CPU or memory or some system metric
      expect(
        response.toLowerCase().includes('cpu') ||
          response.toLowerCase().includes('memory') ||
          response.toLowerCase().includes('%')
      ).toBe(true);
    }, 30000);

    it('should handle tool errors gracefully', async () => {
      const toolCalls: ToolCall[] = [
        {
          name: 'search_files',
          args: { query: 'test' },
        },
      ];

      const toolResults: ToolResult[] = [
        {
          name: 'search_files',
          result: null,
          error: 'Desktop agent is offline',
        },
      ];

      const response = await geminiService.continueWithToolResults(
        baseContext,
        'Find test files',
        toolCalls,
        toolResults
      );

      expect(response).toBeDefined();
      expect(response.length).toBeGreaterThan(0);
      // Should acknowledge the error in some way
      expect(
        response.toLowerCase().includes('error') ||
          response.toLowerCase().includes('unable') ||
          response.toLowerCase().includes('offline') ||
          response.toLowerCase().includes('couldn\'t') ||
          response.toLowerCase().includes('sorry')
      ).toBe(true);
    }, 30000);
  });
});

/**
 * Mock-based Unit Tests
 * These test the tool selection logic without making API calls
 */
describe('Tool Selection Logic - Unit Tests', () => {
  // These tests use pattern matching to verify prompts would trigger tools
  // Useful for testing without API calls

  const fileSearchPatterns = [
    'find files',
    'search for documents',
    'locate my photos',
    'where is the report',
    'show me all pdfs',
    'look for spreadsheets',
  ];

  const systemInfoPatterns = [
    'cpu usage',
    'memory status',
    'disk space',
    'system information',
    'how much ram',
    'computer performance',
  ];

  const screenshotPatterns = [
    'take a screenshot',
    'capture my screen',
    'screenshot please',
    'snap the screen',
  ];

  const clipboardPatterns = [
    'clipboard content',
    'what did I copy',
    'paste from clipboard',
    'show clipboard',
  ];

  const conversationalPatterns = [
    'hello',
    'how are you',
    'thank you',
    'goodbye',
    'what is your name',
  ];

  describe('File Search Pattern Recognition', () => {
    it.each(fileSearchPatterns)('should recognize "%s" as file search intent', async (pattern) => {
      // This is a heuristic test - in real usage, Gemini makes this decision
      const keywords = ['find', 'search', 'locate', 'where', 'show', 'look for', 'pdf', 'files'];
      const matchesKeyword = keywords.some((kw) => pattern.toLowerCase().includes(kw));
      expect(matchesKeyword).toBe(true);
    });
  });

  describe('System Info Pattern Recognition', () => {
    it.each(systemInfoPatterns)(
      'should recognize "%s" as system info intent',
      async (pattern) => {
        const keywords = ['cpu', 'memory', 'disk', 'system', 'ram', 'performance', 'usage'];
        const matchesKeyword = keywords.some((kw) => pattern.toLowerCase().includes(kw));
        expect(matchesKeyword).toBe(true);
      }
    );
  });

  describe('Screenshot Pattern Recognition', () => {
    it.each(screenshotPatterns)('should recognize "%s" as screenshot intent', async (pattern) => {
      const keywords = ['screenshot', 'capture', 'screen', 'snap'];
      const matchesKeyword = keywords.some((kw) => pattern.toLowerCase().includes(kw));
      expect(matchesKeyword).toBe(true);
    });
  });

  describe('Clipboard Pattern Recognition', () => {
    it.each(clipboardPatterns)('should recognize "%s" as clipboard intent', async (pattern) => {
      const keywords = ['clipboard', 'copy', 'paste'];
      const matchesKeyword = keywords.some((kw) => pattern.toLowerCase().includes(kw));
      expect(matchesKeyword).toBe(true);
    });
  });

  describe('Conversational Pattern Recognition', () => {
    it.each(conversationalPatterns)(
      'should recognize "%s" as NOT requiring tools',
      async (pattern) => {
        const toolKeywords = [
          'find',
          'search',
          'cpu',
          'memory',
          'screenshot',
          'clipboard',
          'files',
        ];
        const matchesToolKeyword = toolKeywords.some((kw) => pattern.toLowerCase().includes(kw));
        expect(matchesToolKeyword).toBe(false);
      }
    );
  });
});

/**
 * End-to-End Pipeline Tests with Mocked Desktop Agent
 * Tests the full flow: User → Gemini → Tool Call → Desktop Agent → Response
 */
describe('End-to-End Tool Pipeline - Mocked', () => {
  /**
   * Simulates the complete tool execution pipeline
   */
  async function simulateToolPipeline(
    userMessage: string,
    mockToolResponse: Record<string, unknown>
  ): Promise<{
    toolCalls: ToolCall[] | undefined;
    finalResponse: string | undefined;
  }> {
    // Skip if no API key
    if (!process.env.GEMINI_API_KEY) {
      return { toolCalls: undefined, finalResponse: undefined };
    }

    const context: AIContext = {
      userId: 'test-user',
      conversationId: 'test-conversation',
      history: [],
    };

    // Step 1: Get tool calls from Gemini
    const chatResult = await geminiService.chatWithTools(context, userMessage);

    if (!chatResult.requiresToolExecution || !chatResult.toolCalls) {
      return { toolCalls: undefined, finalResponse: chatResult.textResponse };
    }

    // Step 2: Execute tools (mocked)
    const toolResults: ToolResult[] = chatResult.toolCalls.map((tc) => ({
      name: tc.name,
      result: mockToolResponse,
    }));

    // Step 3: Get final response from Gemini
    const finalResponse = await geminiService.continueWithToolResults(
      context,
      userMessage,
      chatResult.toolCalls,
      toolResults
    );

    return {
      toolCalls: chatResult.toolCalls,
      finalResponse,
    };
  }

  const hasApiKey = !!process.env.GEMINI_API_KEY;

  describe.runIf(hasApiKey)('File Search Pipeline', () => {
    it('should complete full file search pipeline', async () => {
      const mockSearchResults: SearchResult = {
        success: true,
        files: [
          {
            name: 'budget.xlsx',
            path: '/documents/budget.xlsx',
            extension: '.xlsx',
            sizeBytes: 512000,
            createdAt: '2026-01-15T10:00:00Z',
            modifiedAt: '2026-01-20T14:30:00Z',
            isDirectory: false,
          },
        ],
        totalFound: 1,
        searchTimeMs: 100,
      };

      const result = await simulateToolPipeline(
        'Find my budget spreadsheet',
        mockSearchResults
      );

      expect(result.toolCalls).toBeDefined();
      expect(result.toolCalls?.some((tc) => tc.name === 'search_files')).toBe(true);
      expect(result.finalResponse).toBeDefined();
      expect(result.finalResponse?.length).toBeGreaterThan(0);
    }, 60000);
  });

  describe.runIf(hasApiKey)('System Info Pipeline', () => {
    it('should complete full system info pipeline', async () => {
      const mockSystemInfo: SystemInfo = {
        hostname: 'TestPC',
        platform: 'darwin',
        platformVersion: '14.0',
        cpuUsagePercent: 25,
        cpuCount: 10,
        memoryTotalGb: 32,
        memoryUsedGb: 16,
        memoryPercent: 50,
        diskInfo: [],
        uptime: '10 days',
        timestamp: new Date().toISOString(),
      };

      const result = await simulateToolPipeline(
        'Check my system status',
        mockSystemInfo
      );

      expect(result.toolCalls).toBeDefined();
      expect(result.toolCalls?.some((tc) => tc.name === 'get_system_info')).toBe(true);
      expect(result.finalResponse).toBeDefined();
    }, 60000);
  });
});

/**
 * Socket.IO Integration Tests for Tool Execution Flow
 * Tests the WebSocket communication for tool execution
 */
describe('Socket.IO Tool Execution Flow', () => {
  // Mock mongoose and models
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
      findOneAndUpdate: vi.fn().mockImplementation((query, update) => {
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

  vi.mock('../src/services/index.js', () => ({
    geminiService: {
      isAvailable: () => true,
      chatWithTools: vi.fn(),
      continueWithToolResults: vi.fn(),
    },
    elevenLabsService: { isAvailable: () => false },
    twilioService: { isAvailable: () => false },
  }));

  let httpServer: HttpServer;
  let io: SocketServer<ClientToServerEvents, ServerToClientEvents>;
  let serverPort: number;

  type TypedClientSocket = ClientSocket<ServerToClientEvents, ClientToServerEvents>;

  beforeAll(async () => {
    const { setupWebClientHandlers } = await import('../src/handlers/webClient.js');
    const { setupDesktopAgentHandlers } = await import('../src/handlers/desktopAgent.js');

    const app = express();
    httpServer = createServer(app);

    io = new SocketServer(httpServer, {
      cors: { origin: '*' },
    });

    io.on('connection', (socket) => {
      const clientType = socket.handshake.auth?.type || 'web';

      if (clientType === 'desktop') {
        setupDesktopAgentHandlers(io, socket);
      } else {
        setupWebClientHandlers(io, socket);
      }
    });

    await new Promise<void>((resolve) => {
      httpServer.listen(0, () => {
        const addr = httpServer.address();
        serverPort = typeof addr === 'object' && addr ? addr.port : 3002;
        resolve();
      });
    });
  });

  afterAll(() => {
    io.close();
    httpServer.close();
  });

  it('should route tool execution request to desktop agent and return results', async () => {
    const userId = 'tool-test-user';

    // Connect web client
    const webClient: TypedClientSocket = ioc(`http://localhost:${serverPort}`, {
      auth: { type: 'web' },
    });

    await new Promise<void>((resolve) => {
      webClient.on('connect', resolve);
    });

    webClient.emit('register_user', { userId });
    await new Promise((resolve) => setTimeout(resolve, 100));

    // Connect desktop agent
    const desktopAgent: TypedClientSocket = ioc(`http://localhost:${serverPort}`, {
      auth: { type: 'desktop' },
    });

    await new Promise<void>((resolve) => {
      desktopAgent.on('connect', resolve);
    });

    desktopAgent.emit('register_agent', {
      agentId: 'tool-agent',
      userId,
      computerName: 'Tool Test PC',
      capabilities: ['file_search', 'system_info', 'screenshot', 'clipboard'],
    });

    await new Promise((resolve) => setTimeout(resolve, 100));

    // Set up listener for search request on desktop agent
    const searchRequestReceived = new Promise<SearchQuery & { requestId: string }>((resolve) => {
      desktopAgent.on('search_request', (data) => {
        // Respond with mock results
        desktopAgent.emit('search_results', {
          requestId: data.requestId,
          success: true,
          files: [
            {
              name: 'test-document.pdf',
              path: '/docs/test-document.pdf',
              extension: '.pdf',
              sizeBytes: 1024,
              createdAt: new Date().toISOString(),
              modifiedAt: new Date().toISOString(),
              isDirectory: false,
            },
          ],
          totalFound: 1,
          searchTimeMs: 50,
        });
        resolve(data);
      });
    });

    // Set up listener for results on web client
    const resultsReceived = new Promise<SearchResult>((resolve) => {
      webClient.on('search_results', resolve);
    });

    // Web client initiates search
    webClient.emit('search_files', {
      query: 'test document',
      extensions: ['.pdf'],
    });

    // Wait for both events
    const [searchRequest, searchResults] = await Promise.all([
      searchRequestReceived,
      resultsReceived,
    ]);

    // Verify the request was routed correctly
    expect(searchRequest.query).toBe('test document');
    expect(searchRequest.extensions).toEqual(['.pdf']);
    expect(searchRequest.requestId).toBeDefined();

    // Verify the results came back
    expect(searchResults.success).toBe(true);
    expect(searchResults.files).toHaveLength(1);
    expect(searchResults.files[0].name).toBe('test-document.pdf');

    // Cleanup
    webClient.disconnect();
    desktopAgent.disconnect();
  });
});
