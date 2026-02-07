import OpenAI from "openai";
import type {
    ChatCompletionMessageParam,
    ChatCompletionTool,
    ChatCompletionToolMessageParam,
} from "openai/resources/chat/completions";
import {
    GoogleGenerativeAI,
    GenerativeModel,
    Content,
    FunctionDeclarationsTool,
    FunctionCallingMode,
    Part,
    SchemaType,
} from "@google/generative-ai";
import config from "../config/index.js";
import logger from "../lib/logger.js";
import type { AIMessage, AIContext } from "../types/index.js";

const MODEL = "arcee-ai/trinity-large-preview:free";

const SYSTEM_PROMPT = `You are Friday, a helpful AI assistant and personal companion. You have access to the user's computer through a desktop agent, which allows you to:
const SYSTEM_PROMPT = `You are alfr3d, a helpful AI assistant and personal companion. You have access to the user's computer through a desktop agent, which allows you to:

- Search for files on their computer
- View system information (CPU, memory, disk usage)
- Take screenshots
- Access clipboard content

You are friendly, concise, and helpful. You remember previous conversations and can reference past interactions. When users ask you to find files or check their computer, you'll use the available tools to help them.

Keep responses conversational and natural. You're like a knowledgeable friend who happens to have access to their computer.

IMPORTANT: When a user asks to search for files, find documents, or locate anything on their computer, you MUST use the search_files tool. When they ask about system status, memory, CPU, or disk usage, use the get_system_info tool. When they ask for a screenshot, use the take_screenshot tool. When they ask about clipboard content, use the get_clipboard tool.`;

/**
 * Tool definitions in OpenAI function-calling format.
 * These map to desktop-agent capabilities.
 */
export const TOOL_DEFINITIONS: ChatCompletionTool[] = [
    {
        type: "function",
        function: {
 * Tool definitions for Gemini function calling
 * These map to desktop-agent capabilities
 */
export const TOOL_DEFINITIONS: FunctionDeclarationsTool = {
    functionDeclarations: [
        {
            name: "search_files",
            description:
                "Search for files on the user's computer by name, content, or extension. Use this when the user wants to find documents, images, videos, or any files.",
            parameters: {
                type: "object",
                properties: {
                    query: {
                        type: "string",
                type: SchemaType.OBJECT,
                properties: {
                    query: {
                        type: SchemaType.STRING,
                        description:
                            "The search query - can be a filename, partial name, or content to search for",
                    },
                    extensions: {
                        type: "array",
                        items: { type: "string" },
                        type: SchemaType.ARRAY,
                        items: { type: SchemaType.STRING },
                        description:
                            'Optional file extensions to filter by (e.g., [".pdf", ".docx"]). Include the dot.',
                    },
                    maxResults: {
                        type: "number",
                        type: SchemaType.NUMBER,
                        description:
                            "Maximum number of results to return (default: 20)",
                    },
                    timeRange: {
                        type: "string",
                        type: SchemaType.STRING,
                        enum: ["today", "yesterday", "week", "month"],
                        description:
                            "Optional time filter for recently modified files",
                    },
                },
                required: ["query"],
            },
        },
    },
    {
        type: "function",
        function: {
        {
            name: "get_system_info",
            description:
                "Get current system information including CPU usage, memory usage, disk space, and uptime. Use this when the user asks about their computer's status or performance.",
            parameters: {
                type: "object",
                type: SchemaType.OBJECT,
                properties: {},
                required: [],
            },
        },
    },
    {
        type: "function",
        function: {
        {
            name: "take_screenshot",
            description:
                "Capture a screenshot of the user's screen. Use this when the user wants to see what's on their screen or save a screenshot.",
            parameters: {
                type: "object",
                properties: {
                    save: {
                        type: "boolean",
                type: SchemaType.OBJECT,
                properties: {
                    save: {
                        type: SchemaType.BOOLEAN,
                        description:
                            "Whether to save the screenshot to disk (default: false)",
                    },
                    format: {
                        type: "string",
                        type: SchemaType.STRING,
                        enum: ["png", "jpg"],
                        description:
                            "Image format for the screenshot (default: png)",
                    },
                },
                required: [],
            },
        },
    },
    {
        type: "function",
        function: {
        {
            name: "get_clipboard",
            description:
                "Get the current contents of the user's clipboard. Use this when the user asks what they copied or wants to know clipboard content.",
            parameters: {
                type: "object",
                type: SchemaType.OBJECT,
                properties: {},
                required: [],
            },
        },
    },
];

/**
 * Represents a tool call that the model wants to make
    ],
};

/**
 * Represents a tool call that Gemini wants to make
 */
export interface ToolCall {
    name: string;
    args: Record<string, unknown>;
}

/**
 * Result of processing a chat message with potential tool calls
 */
export interface ChatWithToolsResult {
    /** If the model wants to call tools, this contains the tool calls */
    toolCalls?: ToolCall[];
    /** If the model responded with text (no tools needed), this is the response */
    /** If Gemini wants to call tools, this contains the tool calls */
    toolCalls?: ToolCall[];
    /** If Gemini responded with text (no tools needed), this is the response */
    textResponse?: string;
    /** Whether tool execution is required before getting final response */
    requiresToolExecution: boolean;
}

/**
 * Result from executing a tool
 */
export interface ToolResult {
    name: string;
    result: unknown;
    error?: string;
}

/**
 * Convert our AIMessage history (Gemini-style role: user/model) to OpenAI format
 */
function toOpenAIMessages(
    systemPrompt: string,
    history: AIMessage[],
    userMessage?: string,
): ChatCompletionMessageParam[] {
    const messages: ChatCompletionMessageParam[] = [
        { role: "system", content: systemPrompt },
    ];

    for (const msg of history) {
        messages.push({
            role: msg.role === "model" ? "assistant" : "user",
            content: msg.parts.map((p) => p.text).join("\n"),
        });
    }

    if (userMessage) {
        messages.push({ role: "user", content: userMessage });
    }

    return messages;
}

class GeminiService {
    private client: OpenAI | null = null;
class GeminiService {
    private model: GenerativeModel | null = null;
    private modelWithTools: GenerativeModel | null = null;
    private initialized = false;

    constructor() {
        this.initialize();
    }

    private initialize(): void {
        if (!config.openRouterApiKey) {
            logger.warn(
                "OpenRouter API key not configured - AI features disabled",
            );
        if (!config.geminiApiKey) {
            logger.warn("Gemini API key not configured - AI features disabled");
            return;
        }

        try {
            this.client = new OpenAI({
                baseURL: "https://openrouter.ai/api/v1",
                apiKey: config.openRouterApiKey,
                defaultHeaders: {
                    "HTTP-Referer": "https://friday.app",
                    "X-Title": "Friday AI Companion",
            const genAI = new GoogleGenerativeAI(config.geminiApiKey);

            // Model without tools for simple responses
            this.model = genAI.getGenerativeModel({
                model: "gemini-2.5-flash-lite",
                generationConfig: {
                    temperature: 0.7,
                    topP: 0.95,
                    topK: 40,
                    maxOutputTokens: 2048,
                },
            });

            // Model with tools for function calling
            this.modelWithTools = genAI.getGenerativeModel({
                model: "gemini-2.5-flash-lite",
                generationConfig: {
                    temperature: 0.7,
                    topP: 0.95,
                    topK: 40,
                    maxOutputTokens: 2048,
                },
                tools: [TOOL_DEFINITIONS],
                toolConfig: {
                    functionCallingConfig: {
                        mode: FunctionCallingMode.AUTO,
                    },
                },
            });

            this.initialized = true;
            logger.info("OpenRouter AI service initialized", { model: MODEL });
        } catch (error) {
            logger.error("Failed to initialize OpenRouter AI", error);
            logger.info("Gemini AI service initialized");
        } catch (error) {
            logger.error("Failed to initialize Gemini AI", error);
        }
    }

    isAvailable(): boolean {
        return this.initialized && this.client !== null;
    }

    /**
     * Process a user message and determine if tools should be called.
     * This is the main entry point for chat with tool support.
        return this.initialized && this.model !== null;
    }

    /**
     * Process a user message and determine if tools should be called
     * This is the main entry point for chat with tool support
     */
    async chatWithTools(
        context: AIContext,
        userMessage: string,
    ): Promise<ChatWithToolsResult> {
        if (!this.client) {
            throw new Error("AI service not available");
        }

        try {
            const messages = toOpenAIMessages(
                context.systemPrompt || SYSTEM_PROMPT,
                context.history,
                userMessage,
            );

            const response = await this.client.chat.completions.create({
                model: MODEL,
                messages,
                tools: TOOL_DEFINITIONS,
                tool_choice: "auto",
                temperature: 0.7,
                top_p: 0.95,
                max_tokens: 2048,
            });

            const choice = response.choices[0];
            if (!choice?.message) {
                throw new Error("No response from AI model");
            }

            const msg = choice.message;

            // Check for tool calls
            if (msg.tool_calls && msg.tool_calls.length > 0) {
                const toolCalls: ToolCall[] = msg.tool_calls.map((tc) => ({
                    name: tc.function.name,
                    args: JSON.parse(tc.function.arguments || "{}"),
                }));

                logger.info("Model requested tool calls", {
                    tools: toolCalls.map((t) => t.name),
                });

                return {
                    toolCalls,
        if (!this.modelWithTools) {
            throw new Error("Gemini AI service not available");
        }

        try {
            // Build conversation history
            const contents: Content[] = [];

            // Add system prompt as first user message
            contents.push({
                role: "user",
                parts: [{ text: context.systemPrompt || SYSTEM_PROMPT }],
            });
            contents.push({
                role: "model",
                parts: [
                    {
                        text: "I understand. I'm alfr3d, your AI companion. How can I help you today?",
                    },
                ],
            });

            // Add conversation history
            for (const msg of context.history) {
                contents.push({
                    role: msg.role,
                    parts: msg.parts,
                });
            }

            // Add new user message
            contents.push({
                role: "user",
                parts: [{ text: userMessage }],
            });

            // Generate response with potential tool calls
            const result = await this.modelWithTools.generateContent({
                contents,
            });

            const response = result.response;
            const candidate = response.candidates?.[0];

            if (!candidate?.content?.parts) {
                throw new Error("No response from Gemini");
            }

            // Check if there are function calls in the response
            const functionCalls: ToolCall[] = [];
            let textResponse = "";

            for (const part of candidate.content.parts) {
                if ("functionCall" in part && part.functionCall) {
                    functionCalls.push({
                        name: part.functionCall.name,
                        args:
                            (part.functionCall.args as Record<
                                string,
                                unknown
                            >) || {},
                    });
                }
                if ("text" in part && part.text) {
                    textResponse += part.text;
                }
            }

            if (functionCalls.length > 0) {
                logger.info("Gemini requested tool calls", {
                    tools: functionCalls.map((t) => t.name),
                });
                return {
                    toolCalls: functionCalls,
                    requiresToolExecution: true,
                };
            }

            return {
                textResponse: msg.content || "",
                requiresToolExecution: false,
            };
        } catch (error) {
            logger.error("chatWithTools error", error);
                textResponse,
                requiresToolExecution: false,
            };
        } catch (error) {
            logger.error("Gemini chatWithTools error", error);
            throw error;
        }
    }

    /**
     * Continue the conversation after tool execution, providing tool results to get final response
     */
    async continueWithToolResults(
        context: AIContext,
        userMessage: string,
        toolCalls: ToolCall[],
        toolResults: ToolResult[],
    ): Promise<string> {
        if (!this.client) {
            throw new Error("AI service not available");
        }

        try {
            const messages = toOpenAIMessages(
                context.systemPrompt || SYSTEM_PROMPT,
                context.history,
                userMessage,
            );

            // Add the assistant message with tool_calls
            messages.push({
                role: "assistant",
                content: null,
                tool_calls: toolCalls.map((tc, i) => ({
                    id: `call_${i}`,
                    type: "function" as const,
                    function: {
                        name: tc.name,
                        arguments: JSON.stringify(tc.args),
                    },
                })),
            });

            // Add tool results
            for (let i = 0; i < toolResults.length; i++) {
                const tr = toolResults[i];
                const toolMsg: ChatCompletionToolMessageParam = {
                    role: "tool",
                    tool_call_id: `call_${i}`,
                    content: JSON.stringify(
                        tr.error ? { error: tr.error } : tr.result,
                    ),
                };
                messages.push(toolMsg);
            }

            const response = await this.client.chat.completions.create({
                model: MODEL,
                messages,
                temperature: 0.7,
                top_p: 0.95,
                max_tokens: 2048,
            });

            const text = response.choices[0]?.message?.content || "";
            return text;
        } catch (error) {
            logger.error("continueWithToolResults error", error);
        if (!this.modelWithTools) {
            throw new Error("Gemini AI service not available");
        }

        try {
            // Build conversation history
            const contents: Content[] = [];

            // Add system prompt
            contents.push({
                role: "user",
                parts: [{ text: context.systemPrompt || SYSTEM_PROMPT }],
            });
            contents.push({
                role: "model",
                parts: [
                    {
                        text: "I understand. I'm alfr3d, your AI companion. How can I help you today?",
                    },
                ],
            });

            // Add conversation history
            for (const msg of context.history) {
                contents.push({
                    role: msg.role,
                    parts: msg.parts,
                });
            }

            // Add the user message
            contents.push({
                role: "user",
                parts: [{ text: userMessage }],
            });

            // Add the model's function call response
            const functionCallParts: Part[] = toolCalls.map((tc) => ({
                functionCall: {
                    name: tc.name,
                    args: tc.args,
                },
            }));
            contents.push({
                role: "model",
                parts: functionCallParts,
            });

            // Add function results
            const functionResponseParts: Part[] = toolResults.map((tr) => ({
                functionResponse: {
                    name: tr.name,
                    response: {
                        result: tr.error ? { error: tr.error } : tr.result,
                    },
                },
            }));
            contents.push({
                role: "user",
                parts: functionResponseParts,
            });

            // Get final response
            const result = await this.modelWithTools.generateContent({
                contents,
            });

            const response = result.response;
            return response.text();
        } catch (error) {
            logger.error("Gemini continueWithToolResults error", error);
            throw error;
        }
    }

    /**
     * Simple chat without tools (for backward compatibility)
     */
    async chat(context: AIContext, userMessage: string): Promise<string> {
        if (!this.client) {
            throw new Error("AI service not available");
        }

        try {
            const messages = toOpenAIMessages(
                context.systemPrompt || SYSTEM_PROMPT,
                context.history,
                userMessage,
            );

            const response = await this.client.chat.completions.create({
                model: MODEL,
                messages,
                temperature: 0.7,
                top_p: 0.95,
                max_tokens: 2048,
            });

            const text = response.choices[0]?.message?.content || "";

            if (!text.trim()) {
                logger.warn("Model returned empty text response");
        if (!this.model) {
            throw new Error("Gemini AI service not available");
        }

        try {
            // Build conversation history
            const contents: Content[] = [];

            // Add system prompt as first user message
            contents.push({
                role: "user",
                parts: [{ text: context.systemPrompt || SYSTEM_PROMPT }],
            });
            contents.push({
                role: "model",
                parts: [
                    {
                        text: "I understand. I'm alfr3d, your AI companion. How can I help you today?",
                    },
                ],
            });

            // Add conversation history
            for (const msg of context.history) {
                contents.push({
                    role: msg.role,
                    parts: msg.parts,
                });
            }

            // Add new user message
            contents.push({
                role: "user",
                parts: [{ text: userMessage }],
            });

            // Generate response
            const result = await this.model.generateContent({
                contents,
            });

            const response = result.response;
            const text = response.text();

            // Ensure we return a non-empty response
            if (!text || text.trim() === '') {
                logger.warn('Gemini returned empty text response');
                return "I'm sorry, I couldn't generate a response. Please try again.";
            }

            return text;
        } catch (error) {
            logger.error("Chat error", error);
            logger.error("Gemini chat error", error);
            throw error;
        }
    }

    async generateTitle(messages: AIMessage[]): Promise<string> {
        if (!this.client) {
        if (!this.model) {
            return "Conversation";
        }

        try {
            const conversationText = messages
                .slice(0, 4)
                .map((m) => `${m.role}: ${m.parts[0].text}`)
                .join("\n");

            const response = await this.client.chat.completions.create({
                model: MODEL,
                messages: [
                    {
                        role: "user",
                        content: `Generate a short title (3-6 words) for this conversation. Just respond with the title, nothing else.\n\n${conversationText}`,
                    },
                ],
                temperature: 0.7,
                max_tokens: 30,
            });

            return (response.choices[0]?.message?.content || "Conversation").trim();
            const result = await this.model.generateContent({
                contents: [
                    {
                        role: "user",
                        parts: [
                            {
                                text: `Generate a short title (3-6 words) for this conversation. Just respond with the title, nothing else.\n\n${conversationText}`,
                            },
                        ],
                    },
                ],
            });

            return result.response.text().trim();
        } catch (error) {
            logger.error("Failed to generate conversation title", error);
            return "Conversation";
        }
    }

    async summarize(text: string): Promise<string> {
        if (!this.client) {
            throw new Error("AI service not available");
        }

        try {
            const response = await this.client.chat.completions.create({
                model: MODEL,
                messages: [
                    {
                        role: "user",
                        content: `Summarize the following conversation in 2-3 sentences:\n\n${text}`,
                    },
                ],
                temperature: 0.7,
                max_tokens: 256,
            });

            return response.choices[0]?.message?.content || "";
        if (!this.model) {
            throw new Error("Gemini AI service not available");
        }

        try {
            const result = await this.model.generateContent({
                contents: [
                    {
                        role: "user",
                        parts: [
                            {
                                text: `Summarize the following conversation in 2-3 sentences:\n\n${text}`,
                            },
                        ],
                    },
                ],
            });

            return result.response.text();
        } catch (error) {
            logger.error("Summarization error", error);
            throw error;
        }
    }

    /**
     * Get available tool names for external use
     */
    getAvailableTools(): string[] {
        return TOOL_DEFINITIONS.map((td) => td.function.name);
        return (
            TOOL_DEFINITIONS.functionDeclarations?.map((fd) => fd.name) || []
        );
    }
}

export const geminiService = new GeminiService();
export default geminiService;
