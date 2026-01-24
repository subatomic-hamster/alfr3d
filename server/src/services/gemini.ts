import { GoogleGenerativeAI, GenerativeModel, Content } from '@google/generative-ai';
import config from '../config/index.js';
import logger from '../lib/logger.js';
import type { AIMessage, AIContext } from '../types/index.js';

const SYSTEM_PROMPT = `You are alfr3d, a helpful AI assistant and personal companion. You have access to the user's computer through a desktop agent, which allows you to:

- Search for files on their computer
- View system information (CPU, memory, disk usage)
- Take screenshots
- Access clipboard content

You are friendly, concise, and helpful. You remember previous conversations and can reference past interactions. When users ask you to find files or check their computer, you'll use the available tools to help them.

Keep responses conversational and natural. You're like a knowledgeable friend who happens to have access to their computer.`;

class GeminiService {
  private model: GenerativeModel | null = null;
  private initialized = false;

  constructor() {
    this.initialize();
  }

  private initialize(): void {
    if (!config.geminiApiKey) {
      logger.warn('Gemini API key not configured - AI features disabled');
      return;
    }

    try {
      const genAI = new GoogleGenerativeAI(config.geminiApiKey);
      this.model = genAI.getGenerativeModel({
        model: 'gemini-1.5-flash',
        generationConfig: {
          temperature: 0.7,
          topP: 0.95,
          topK: 40,
          maxOutputTokens: 2048,
        },
      });
      this.initialized = true;
      logger.info('Gemini AI service initialized');
    } catch (error) {
      logger.error('Failed to initialize Gemini AI', error);
    }
  }

  isAvailable(): boolean {
    return this.initialized && this.model !== null;
  }

  async chat(context: AIContext, userMessage: string): Promise<string> {
    if (!this.model) {
      throw new Error('Gemini AI service not available');
    }

    try {
      // Build conversation history
      const contents: Content[] = [];

      // Add system prompt as first user message
      contents.push({
        role: 'user',
        parts: [{ text: context.systemPrompt || SYSTEM_PROMPT }],
      });
      contents.push({
        role: 'model',
        parts: [{ text: "I understand. I'm alfr3d, your AI companion. How can I help you today?" }],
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
        role: 'user',
        parts: [{ text: userMessage }],
      });

      // Generate response
      const result = await this.model.generateContent({
        contents,
      });

      const response = result.response;
      const text = response.text();

      return text;
    } catch (error) {
      logger.error('Gemini chat error', error);
      throw error;
    }
  }

  async generateTitle(messages: AIMessage[]): Promise<string> {
    if (!this.model) {
      return 'Conversation';
    }

    try {
      const conversationText = messages
        .slice(0, 4)
        .map((m) => `${m.role}: ${m.parts[0].text}`)
        .join('\n');

      const result = await this.model.generateContent({
        contents: [
          {
            role: 'user',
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
      logger.error('Failed to generate conversation title', error);
      return 'Conversation';
    }
  }

  async summarize(text: string): Promise<string> {
    if (!this.model) {
      throw new Error('Gemini AI service not available');
    }

    try {
      const result = await this.model.generateContent({
        contents: [
          {
            role: 'user',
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
      logger.error('Summarization error', error);
      throw error;
    }
  }
}

export const geminiService = new GeminiService();
export default geminiService;
