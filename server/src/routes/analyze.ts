/**
 * Analyze routes for conversation analysis and contact extraction
 * Uses OpenRouter (OpenAI-compatible) to extract structured information from transcripts
 */

import { Router, Request, Response } from 'express';
import OpenAI from 'openai';
 * Uses Gemini to extract structured information from transcripts
 */

import { Router, Request, Response } from 'express';
import { GoogleGenerativeAI, SchemaType } from '@google/generative-ai';
import config from '../config/index.js';
import logger from '../lib/logger.js';
import { optionalAuth, isAuth0Configured } from '../middleware/auth.js';

const router = Router();

const MODEL = 'arcee-ai/trinity-large-preview:free';

// Initialize OpenRouter client
const openrouter = config.openRouterApiKey
  ? new OpenAI({
      baseURL: 'https://openrouter.ai/api/v1',
      apiKey: config.openRouterApiKey,
      defaultHeaders: {
        'HTTP-Referer': 'https://friday.app',
        'X-Title': 'Friday AI Companion',
      },
    })
  : null;

/**
 * Helper to call OpenRouter and get a JSON response
 */
async function callOpenRouterJSON(
  prompt: string,
  schemaDescription: string,
  options: { temperature?: number; maxTokens?: number } = {}
): Promise<{ success: true; text: string } | { success: false; error: string; statusCode: number }> {
  if (!openrouter) {
    return { success: false, error: 'AI service not available', statusCode: 503 };
  }

  const { temperature = 0.3, maxTokens = 2048 } = options;

  try {
    logger.info(`Calling OpenRouter model: ${MODEL}`, {
      promptLength: prompt.length,
      temperature,
      maxTokens,
    });

    const response = await openrouter.chat.completions.create({
      model: MODEL,
      messages: [
        {
          role: 'system',
          content: `You are a JSON extraction assistant. You MUST respond with valid JSON only, no markdown fences, no extra text. ${schemaDescription}`,
        },
        {
          role: 'user',
          content: prompt,
        },
      ],
      temperature,
      max_tokens: maxTokens,
      response_format: { type: 'json_object' },
    });

    const text = response.choices[0]?.message?.content?.trim() || '';

    if (!text) {
      return { success: false, error: 'AI returned no response', statusCode: 500 };
    }

    return { success: true, text };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    const isRateLimit =
      errorMessage.includes('429') ||
      errorMessage.includes('rate limit') ||
      errorMessage.includes('quota');

    logger.warn(`OpenRouter call failed`, {
      error: errorMessage,
      isRateLimit,
    });

    if (isRateLimit) {
      return {
        success: false,
        error: 'AI model is rate limited. Please try again later.',
        statusCode: 429,
      };
    }

    return {
      success: false,
      error: errorMessage || 'AI request failed',
      statusCode: 500,
    };
  }
}

// Log initialization status
logger.info('OpenRouter API initialization', {
  isAvailable: !!openrouter,
  hasApiKey: !!config.openRouterApiKey,
  model: MODEL,
// Initialize Gemini
const genAI = config.geminiApiKey ? new GoogleGenerativeAI(config.geminiApiKey) : null;

// Model names to try in order (fallback chain)
// Note: gemini-1.5-* models are deprecated, using 2.0 and 2.5 series
const GEMINI_MODELS = [
  'gemini-2.0-flash',      // Primary: fast and efficient
  'gemini-2.5-flash',      // Fallback 1: newer, larger context
  'gemini-2.0-flash-exp',  // Fallback 2: experimental variant
];

// Track which model to use (can be updated on rate limit errors)
let currentModelIndex = 0;

/**
 * Get the current model name to use
 */
function getCurrentModel(): string {
  return GEMINI_MODELS[currentModelIndex] || GEMINI_MODELS[0];
}

/**
 * Try the next model in the fallback chain
 * Returns true if there's another model to try, false if we've exhausted all options
 */
function tryNextModel(): boolean {
  if (currentModelIndex < GEMINI_MODELS.length - 1) {
    currentModelIndex++;
    logger.info(`Switching to fallback model: ${getCurrentModel()}`);
    return true;
  }
  return false;
}

/**
 * Reset to the primary model (call this periodically or on success)
 */
function resetToPreferredModel(): void {
  if (currentModelIndex !== 0) {
    currentModelIndex = 0;
    logger.info(`Reset to preferred model: ${getCurrentModel()}`);
  }
}

/**
 * Check if an error is a rate limit error (429)
 */
function isRateLimitError(error: unknown): boolean {
  if (error instanceof Error) {
    const message = error.message.toLowerCase();
    return message.includes('429') || 
           message.includes('rate limit') || 
           message.includes('quota') ||
           message.includes('resource exhausted');
  }
  return false;
}

/**
 * Helper to call Gemini with automatic model fallback on rate limits
 */
async function callGeminiWithFallback(
  prompt: string,
  schema: typeof CONTACT_EXTRACTION_SCHEMA | typeof QUICK_NAME_SCHEMA | typeof CONVERSATION_SUMMARY_SCHEMA,
  options: { temperature?: number; maxOutputTokens?: number } = {}
): Promise<{ success: true; text: string } | { success: false; error: string; statusCode: number }> {
  if (!genAI) {
    return { success: false, error: 'AI service not available', statusCode: 503 };
  }

  const { temperature = 0.3, maxOutputTokens = 2048 } = options;
  let lastError: Error | null = null;

  // Try each model in the fallback chain
  while (true) {
    const modelName = getCurrentModel();
    
    try {
      logger.info(`Calling Gemini model: ${modelName}`, {
        promptLength: prompt.length,
        temperature,
        maxOutputTokens,
      });

      const model = genAI.getGenerativeModel({
        model: modelName,
        generationConfig: {
          temperature,
          topP: 0.95,
          maxOutputTokens,
          responseMimeType: 'application/json',
          responseSchema: schema,
        },
      });

      const result = await model.generateContent({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
      });

      const response = result.response;
      
      // Check if response was blocked or empty
      if (!response) {
        return { success: false, error: 'AI returned no response', statusCode: 500 };
      }

      // Check for blocked content
      if (response.promptFeedback?.blockReason) {
        return { 
          success: false, 
          error: `Request blocked: ${response.promptFeedback.blockReason}`, 
          statusCode: 400 
        };
      }

      const responseText = response.text().trim();
      
      // Success! Reset to preferred model for next call (if we're on a fallback)
      if (currentModelIndex > 0) {
        logger.info(`Request succeeded with fallback model ${modelName}, will try preferred model next time`);
        // Don't reset immediately - let the preferred model recover
      }

      return { success: true, text: responseText };

    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));
      
      logger.warn(`Gemini call failed with model ${modelName}`, {
        error: lastError.message,
        isRateLimit: isRateLimitError(error),
      });

      // If it's a rate limit error, try the next model
      if (isRateLimitError(error)) {
        const hasNext = tryNextModel();
        if (hasNext) {
          logger.info(`Rate limited on ${modelName}, trying next model: ${getCurrentModel()}`);
          continue; // Try next model
        }
        // All models exhausted
        return { 
          success: false, 
          error: 'All Gemini models are rate limited. Please try again later.', 
          statusCode: 429 
        };
      }

      // Non-rate-limit error, don't retry
      return { 
        success: false, 
        error: lastError.message || 'AI request failed', 
        statusCode: 500 
      };
    }
  }
}

// Log Gemini initialization status
logger.info('Gemini API initialization', {
  isAvailable: !!genAI,
  hasApiKey: !!config.geminiApiKey,
  models: GEMINI_MODELS,
});

/**
 * Interface for detected face context sent from client
 */
interface DetectedFaceContext {
  faceId: string;
  isRecognized: boolean;
  contactName?: string;
  confidence: number;
  speakingProbability?: number;
  speakingProbability?: number; // Based on mouth movement, timing, etc.
}

/**
 * Interface for extracted contact information
 */
interface ExtractedContactInfo {
  name: string;
  confidence: number;
  confidence: number; // 0-1 how confident we are about this extraction
  relationship?: string;
  organization?: string;
  email?: string;
  phone?: string;
  notes?: string;
  tags?: string[];
  associatedFaceId?: string;
  extractionReason: string;
  associatedFaceId?: string; // Which face this info likely belongs to
  extractionReason: string; // Why we think this is valid info
}

/**
 * Interface for conversation analysis result
 */
interface ConversationAnalysisResult {
  extractedContacts: ExtractedContactInfo[];
  conversationSummary?: string;
  topics?: string[];
  sentiment?: 'positive' | 'neutral' | 'negative';
  actionItems?: string[];
}

/**
 * Schema descriptions for prompting structured JSON output
 */
const CONTACT_EXTRACTION_SCHEMA_DESC = `Respond with a JSON object matching this schema:
{
  "extractedContacts": [{ "name": string, "confidence": number (0-1), "relationship": string|null, "organization": string|null, "email": string|null, "phone": string|null, "notes": string|null, "tags": string[], "associatedFaceId": string|null, "extractionReason": string }],
  "conversationSummary": string,
  "topics": string[],
  "sentiment": "positive"|"neutral"|"negative",
  "actionItems": string[]
}`;

const QUICK_NAME_SCHEMA_DESC = `Respond with a JSON object matching this schema:
{
  "name": string|null,
  "confidence": number (0-1),
  "relationship": string|null
}`;

const CONVERSATION_SUMMARY_SCHEMA_DESC = `Respond with a JSON object matching this schema:
{
  "title": string,
  "summary": string,
  "highlights": string[],
  "topics": string[],
  "actionItems": string[],
  "mood": string
}`;

/**
 * The prompt for extracting contact information
 * JSON Schema for Gemini structured output - Contact Extraction
 */
const CONTACT_EXTRACTION_SCHEMA = {
  type: SchemaType.OBJECT,
  properties: {
    extractedContacts: {
      type: SchemaType.ARRAY,
      items: {
        type: SchemaType.OBJECT,
        properties: {
          name: { type: SchemaType.STRING, description: 'Full name of the person' },
          confidence: { type: SchemaType.NUMBER, description: 'Confidence score 0-1' },
          relationship: { type: SchemaType.STRING, description: 'Relationship to the speaker', nullable: true },
          organization: { type: SchemaType.STRING, description: 'Company or organization', nullable: true },
          email: { type: SchemaType.STRING, description: 'Email address if mentioned', nullable: true },
          phone: { type: SchemaType.STRING, description: 'Phone number if mentioned', nullable: true },
          notes: { type: SchemaType.STRING, description: 'Additional notes about the person', nullable: true },
          tags: { type: SchemaType.ARRAY, items: { type: SchemaType.STRING }, description: 'Tags for categorization' },
          associatedFaceId: { type: SchemaType.STRING, description: 'Face ID to associate with', nullable: true },
          extractionReason: { type: SchemaType.STRING, description: 'Why this contact was extracted' },
        },
        required: ['name', 'confidence', 'extractionReason'],
      },
    },
    conversationSummary: { type: SchemaType.STRING, description: 'Brief summary of the conversation' },
    topics: { type: SchemaType.ARRAY, items: { type: SchemaType.STRING }, description: 'Main topics discussed' },
    sentiment: { type: SchemaType.STRING, enum: ['positive', 'neutral', 'negative'], description: 'Overall sentiment' },
    actionItems: { type: SchemaType.ARRAY, items: { type: SchemaType.STRING }, description: 'Action items mentioned' },
  },
  required: ['extractedContacts', 'conversationSummary', 'topics', 'sentiment', 'actionItems'],
};

/**
 * JSON Schema for Gemini structured output - Quick Name
 */
const QUICK_NAME_SCHEMA = {
  type: SchemaType.OBJECT,
  properties: {
    name: { type: SchemaType.STRING, description: 'Extracted name or null', nullable: true },
    confidence: { type: SchemaType.NUMBER, description: 'Confidence score 0-1' },
    relationship: { type: SchemaType.STRING, description: 'Relationship if mentioned', nullable: true },
  },
  required: ['confidence'],
};

/**
 * JSON Schema for Gemini structured output - Conversation Summary
 */
const CONVERSATION_SUMMARY_SCHEMA = {
  type: SchemaType.OBJECT,
  properties: {
    title: { type: SchemaType.STRING, description: 'Short descriptive title' },
    summary: { type: SchemaType.STRING, description: '2-3 sentence summary' },
    highlights: { type: SchemaType.ARRAY, items: { type: SchemaType.STRING }, description: 'Key moments' },
    topics: { type: SchemaType.ARRAY, items: { type: SchemaType.STRING }, description: 'Topics discussed' },
    actionItems: { type: SchemaType.ARRAY, items: { type: SchemaType.STRING }, description: 'Action items' },
    mood: { type: SchemaType.STRING, description: 'Overall mood/tone' },
  },
  required: ['title', 'summary', 'highlights', 'topics', 'actionItems', 'mood'],
};

/**
 * The prompt for Gemini to extract contact information
 */
const CONTACT_EXTRACTION_PROMPT = `Analyze this conversation transcript and extract contact information.

Context about faces currently detected:
{faceContext}

Transcript to analyze:
{transcript}

EXTRACTION RULES:
- Only extract names that are explicitly introduced or mentioned
- For direct introductions ("This is John", "My name is Sarah"), use confidence 0.8-1.0
- For passing mentions, use confidence 0.4-0.6
- Extract relationships from phrases like "my friend", "my colleague", "my brother"
- If someone introduces themselves, associate with any detected unknown face
- Include extraction reason explaining why each contact was identified

Return an empty extractedContacts array if no contacts can be confidently identified.`;

/**
 * The prompt for quick name extraction
 */
const QUICK_NAME_PROMPT = `Extract the person's name from this introduction phrase.

Phrase: "{phrase}"
{context}

RULES:
- Only extract actual names, not pronouns or common words
- If multiple names are present, return the most likely person being introduced
- If no valid name is found, return null for name`;

/**
 * The prompt for conversation summary
 */
const CONVERSATION_SUMMARY_PROMPT = `Summarize this conversation for a personal journal entry.

{dateInfo}
{participantsInfo}

Transcript:
{transcript}

Create a summary capturing:
1. Main topics discussed
2. Key decisions or conclusions
3. Memorable moments
4. Action items or follow-ups`;

/**
 * POST /api/analyze/conversation
 * Analyze a conversation transcript to extract contact information
 */
router.post(
  '/conversation',
  optionalAuth,
  async (req: Request, res: Response): Promise<void> => {
    try {
      // In production with Auth0, require authentication
      if (isAuth0Configured() && !req.auth) {
        res.status(401).json({ success: false, error: 'Authentication required' });
        return;
      }

      const { transcript, faces, existingContacts } = req.body as {
        transcript: string;
        faces?: DetectedFaceContext[];
        existingContacts?: { id: string; name: string }[];
      };

      if (!transcript || typeof transcript !== 'string') {
        res.status(400).json({ success: false, error: 'Transcript is required' });
        res.status(400).json({
          success: false,
          error: 'Transcript is required',
        });
        return;
      }

      if (transcript.trim().length < 10) {
        res.status(400).json({ success: false, error: 'Transcript too short for meaningful analysis' });
        return;
      }

      if (!openrouter) {
        res.status(503).json({ success: false, error: 'AI service not available' });
        res.status(400).json({
          success: false,
          error: 'Transcript too short for meaningful analysis',
        });
        return;
      }

      if (!genAI) {
        res.status(503).json({
          success: false,
          error: 'AI service not available',
        });
        return;
      }

      // Build face context string
      let faceContext = 'No faces currently detected.';
      if (faces && faces.length > 0) {
        const faceDescriptions = faces.map((f, i) => {
          if (f.isRecognized && f.contactName) {
            return `Face ${i + 1} (ID: ${f.faceId}): Known contact "${f.contactName}" (${Math.round(f.confidence * 100)}% match)`;
          }
          return `Face ${i + 1} (ID: ${f.faceId}): Unknown person (${Math.round(f.confidence * 100)}% detection confidence)`;
        });
        faceContext = faceDescriptions.join('\n');

        // Add existing contacts context
        if (existingContacts && existingContacts.length > 0) {
          faceContext += `\n\nExisting contacts in database: ${existingContacts.map(c => c.name).join(', ')}`;
        }
      }

      // Build the prompt
      const prompt = CONTACT_EXTRACTION_PROMPT
        .replace('{faceContext}', faceContext)
        .replace('{transcript}', transcript);

      logger.info('Calling OpenRouter for conversation analysis', {
        transcriptLength: transcript.length,
        facesCount: faces?.length || 0,
        promptLength: prompt.length,
      });

      const result = await callOpenRouterJSON(
        prompt,
        CONTACT_EXTRACTION_SCHEMA_DESC,
        { temperature: 0.3, maxTokens: 2048 }
      );

      if (!result.success) {
        logger.error('OpenRouter call failed', { error: result.error });
        res.status(result.statusCode).json({ success: false, error: result.error });
        return;
      }

      const responseText = result.text;

      logger.info('OpenRouter raw response for conversation analysis', {
      logger.info('Calling Gemini for conversation analysis', {
        transcriptLength: transcript.length,
        facesCount: faces?.length || 0,
        promptLength: prompt.length,
        currentModel: getCurrentModel(),
      });

      // Call Gemini with automatic model fallback
      const geminiResult = await callGeminiWithFallback(
        prompt,
        CONTACT_EXTRACTION_SCHEMA,
        { temperature: 0.3, maxOutputTokens: 2048 }
      );

      if (!geminiResult.success) {
        logger.error('Gemini call failed', { error: geminiResult.error });
        res.status(geminiResult.statusCode).json({
          success: false,
          error: geminiResult.error,
        });
        return;
      }

      const responseText = geminiResult.text;

      // Debug logging to see what Gemini returns
      logger.info('Gemini raw response for conversation analysis', {
        responseTextLength: responseText.length,
        responseTextPreview: responseText.substring(0, 500),
        transcriptPreview: transcript.substring(0, 200),
      });

      // Parse JSON response
      let analysisResult: ConversationAnalysisResult;
      try {
        // Remove potential markdown code blocks
        const jsonText = responseText
          .replace(/```json\n?/g, '')
          .replace(/```\n?/g, '')
          .trim();

        logger.debug('Cleaned JSON text', { jsonText: jsonText.substring(0, 500) });

        analysisResult = JSON.parse(jsonText);

        
        logger.debug('Cleaned JSON text', { jsonText: jsonText.substring(0, 500) });
        
        analysisResult = JSON.parse(jsonText);
        
        logger.info('Parsed analysis result', {
          extractedContactsCount: analysisResult.extractedContacts?.length || 0,
          hasConversationSummary: !!analysisResult.conversationSummary,
          contacts: analysisResult.extractedContacts?.map(c => ({ name: c.name, confidence: c.confidence })),
        });
      } catch (parseError) {
        logger.error('Failed to parse AI response as JSON', { responseText, error: parseError });
        res.status(500).json({ success: false, error: 'Failed to parse AI response' });
        return;
      }

        logger.error('Failed to parse Gemini response as JSON', {
          responseText,
          error: parseError,
        });
        res.status(500).json({
          success: false,
          error: 'Failed to parse AI response',
        });
        return;
      }

      // Validate and sanitize the result
      if (!analysisResult.extractedContacts) {
        analysisResult.extractedContacts = [];
      }

      // Filter out low-confidence extractions
      // Filter out low-confidence extractions (below 0.3)
      analysisResult.extractedContacts = analysisResult.extractedContacts.filter(
        (contact) => contact.confidence >= 0.3
      );

      // Filter out contacts that already exist
      // Filter out contacts that already exist (by name match)
      if (existingContacts && existingContacts.length > 0) {
        const existingNames = new Set(existingContacts.map(c => c.name.toLowerCase()));
        analysisResult.extractedContacts = analysisResult.extractedContacts.filter(
          (contact) => !existingNames.has(contact.name.toLowerCase())
        );
      }

      logger.info('Conversation analysis complete', {
        transcriptLength: transcript.length,
        facesDetected: faces?.length || 0,
        contactsExtracted: analysisResult.extractedContacts.length,
      });

      res.json({ success: true, data: analysisResult });
    } catch (error) {
      logger.error('Conversation analysis failed', { error });
      res.status(500).json({ success: false, error: 'Analysis failed' });
      res.json({
        success: true,
        data: analysisResult,
      });
    } catch (error) {
      logger.error('Conversation analysis failed', { error });
      res.status(500).json({
        success: false,
        error: 'Analysis failed',
      });
    }
  }
);

/**
 * POST /api/analyze/quick-name
 * Quick extraction of just a name from a short phrase
 * Used for real-time "This is [Name]" detection with higher accuracy
 */
router.post(
  '/quick-name',
  optionalAuth,
  async (req: Request, res: Response): Promise<void> => {
    try {
      // In production with Auth0, require authentication
      if (isAuth0Configured() && !req.auth) {
        res.status(401).json({ success: false, error: 'Authentication required' });
        return;
      }

      const { phrase, context } = req.body as {
        phrase: string;
        context?: string;
      };

      if (!phrase || typeof phrase !== 'string') {
        res.status(400).json({ success: false, error: 'Phrase is required' });
        return;
      }

      if (!openrouter) {
        res.status(503).json({ success: false, error: 'AI service not available' });
        res.status(400).json({
          success: false,
          error: 'Phrase is required',
        });
        return;
      }

      if (!genAI) {
        res.status(503).json({
          success: false,
          error: 'AI service not available',
        });
        return;
      }

      const prompt = QUICK_NAME_PROMPT
        .replace('{phrase}', phrase)
        .replace('{context}', context ? `Additional context: ${context}` : '');

      logger.info('Calling OpenRouter for quick-name extraction', { phrase });

      const result = await callOpenRouterJSON(
        prompt,
        QUICK_NAME_SCHEMA_DESC,
        { temperature: 0.1, maxTokens: 256 }
      );

      if (!result.success) {
        logger.warn('OpenRouter call failed for quick-name', { error: result.error });
        res.json({ success: true, data: { name: null, confidence: 0, relationship: null } });
        return;
      }

      const responseText = result.text;

      logger.info('OpenRouter quick-name response', { phrase, responseText });
      logger.info('Calling Gemini for quick-name extraction', { 
        phrase,
        currentModel: getCurrentModel(),
      });

      // Call Gemini with automatic model fallback
      const geminiResult = await callGeminiWithFallback(
        prompt,
        QUICK_NAME_SCHEMA,
        { temperature: 0.1, maxOutputTokens: 256 }
      );

      if (!geminiResult.success) {
        // For quick-name, return empty result on failure rather than error
        logger.warn('Gemini call failed for quick-name', { error: geminiResult.error });
        res.json({
          success: true,
          data: { name: null, confidence: 0, relationship: null },
        });
        return;
      }

      const responseText = geminiResult.text;

      // Debug logging
      logger.info('Gemini quick-name response', {
        phrase,
        responseText,
      });

      try {
        const parsed = JSON.parse(responseText);

        logger.info('Quick name extraction result', {
          name: parsed.name,
          confidence: parsed.confidence,
          relationship: parsed.relationship,
        });

        res.json({
          success: true,
          data: {
            name: parsed.name,
            confidence: parsed.confidence || 0,
            relationship: parsed.relationship || null,
          },
        });
      } catch {
        logger.warn('Failed to parse quick-name response', { responseText });
        res.json({ success: true, data: { name: null, confidence: 0, relationship: null } });
      }
    } catch (error) {
      logger.error('Quick name extraction failed', { error });
      res.status(500).json({ success: false, error: 'Extraction failed' });
        res.json({
          success: true,
          data: { name: null, confidence: 0, relationship: null },
        });
      }
    } catch (error) {
      logger.error('Quick name extraction failed', { error });
      res.status(500).json({
        success: false,
        error: 'Extraction failed',
      });
    }
  }
);

/**
 * POST /api/analyze/conversation-summary
 * Generate a summary of a conversation for journal/highlights
 */
router.post(
  '/conversation-summary',
  optionalAuth,
  async (req: Request, res: Response): Promise<void> => {
    try {
      // In production with Auth0, require authentication
      if (isAuth0Configured() && !req.auth) {
        res.status(401).json({ success: false, error: 'Authentication required' });
        return;
      }

      const { transcript, date, participants } = req.body as {
        transcript: string;
        date?: string;
        participants?: string[];
      };

      if (!transcript || typeof transcript !== 'string') {
        res.status(400).json({ success: false, error: 'Transcript is required' });
        return;
      }

      if (!openrouter) {
        res.status(503).json({ success: false, error: 'AI service not available' });
        res.status(400).json({
          success: false,
          error: 'Transcript is required',
        });
        return;
      }

      if (!genAI) {
        res.status(503).json({
          success: false,
          error: 'AI service not available',
        });
        return;
      }

      const prompt = CONVERSATION_SUMMARY_PROMPT
        .replace('{dateInfo}', date ? `Date: ${date}` : '')
        .replace('{participantsInfo}', participants?.length ? `Participants: ${participants.join(', ')}` : '')
        .replace('{transcript}', transcript);

      logger.info('Calling OpenRouter for conversation summary', {
        transcriptLength: transcript.length,
      });

      const result = await callOpenRouterJSON(
        prompt,
        CONVERSATION_SUMMARY_SCHEMA_DESC,
        { temperature: 0.5, maxTokens: 1024 }
      );

      if (!result.success) {
        logger.warn('OpenRouter call failed for summary', { error: result.error });
      logger.info('Calling Gemini for conversation summary', {
        transcriptLength: transcript.length,
        currentModel: getCurrentModel(),
      });

      // Call Gemini with automatic model fallback
      const geminiResult = await callGeminiWithFallback(
        prompt,
        CONVERSATION_SUMMARY_SCHEMA,
        { temperature: 0.5, maxOutputTokens: 1024 }
      );

      if (!geminiResult.success) {
        // For summary, return fallback result on failure rather than error
        logger.warn('Gemini call failed for summary', { error: geminiResult.error });
        res.json({
          success: true,
          data: {
            title: 'Conversation',
            summary: transcript.slice(0, 200) + '...',
            highlights: [],
            topics: [],
            actionItems: [],
            mood: 'neutral',
          },
        });
        return;
      }

      const responseText = result.text;

      try {
        const parsed = JSON.parse(responseText);
        res.json({ success: true, data: parsed });
      const responseText = geminiResult.text;

      try {
        const parsed = JSON.parse(responseText);

        res.json({
          success: true,
          data: parsed,
        });
      } catch {
        logger.warn('Failed to parse conversation summary response', { responseText });
        res.json({
          success: true,
          data: {
            title: 'Conversation',
            summary: transcript.slice(0, 200) + '...',
            highlights: [],
            topics: [],
            actionItems: [],
            mood: 'neutral',
          },
        });
      }
    } catch (error) {
      logger.error('Conversation summary failed', { error });
      res.status(500).json({ success: false, error: 'Summary generation failed' });
      res.status(500).json({
        success: false,
        error: 'Summary generation failed',
      });
    }
  }
);

/**
 * GET /api/analyze/status
 * Check the status of the analyze service and AI availability
 * Check the status of the analyze service and Gemini availability
 * Tests each model in the fallback chain
 */
router.get('/status', async (_req: Request, res: Response): Promise<void> => {
  const status = {
    service: 'analyze',
    aiAvailable: !!openrouter,
    apiKeyConfigured: !!config.openRouterApiKey,
    model: MODEL,
    timestamp: new Date().toISOString(),
  };

  if (openrouter) {
    try {
      const testResponse = await openrouter.chat.completions.create({
        model: MODEL,
        messages: [{ role: 'user', content: 'Reply with just the word "ok"' }],
        max_tokens: 10,
      });

      const text = testResponse.choices[0]?.message?.content || '';

      res.json({
        success: true,
        data: {
          ...status,
          modelStatus: { [MODEL]: { working: true, response: text.substring(0, 50) } },
        },
      });
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      logger.warn(`Model status check failed`, { error: errorMessage });

      res.json({
        success: true,
        data: {
          ...status,
          modelStatus: { [MODEL]: { working: false, error: errorMessage.substring(0, 100) } },
        },
      });
    }
    geminiAvailable: !!genAI,
    geminiApiKeyConfigured: !!config.geminiApiKey,
    currentModel: getCurrentModel(),
    currentModelIndex,
    availableModels: GEMINI_MODELS,
    timestamp: new Date().toISOString(),
  };

  // Test each model in the fallback chain
  if (genAI) {
    const modelStatus: Record<string, { working: boolean; response?: string; error?: string }> = {};
    
    for (const modelName of GEMINI_MODELS) {
      try {
        const model = genAI.getGenerativeModel({
          model: modelName,
          generationConfig: {
            maxOutputTokens: 10,
          },
        });
        
        const result = await model.generateContent({
          contents: [{ role: 'user', parts: [{ text: 'Reply with just the word "ok"' }] }],
        });
        
        const response = result.response;
        const text = response?.text?.() || '';
        
        modelStatus[modelName] = {
          working: true,
          response: text.substring(0, 50),
        };
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : 'Unknown error';
        const isRateLimit = isRateLimitError(error);
        
        modelStatus[modelName] = {
          working: false,
          error: isRateLimit ? 'Rate limited (429)' : errorMessage.substring(0, 100),
        };
        
        logger.warn(`Model ${modelName} status check failed`, { 
          error: errorMessage,
          isRateLimit,
        });
      }
    }

    // Find first working model
    const firstWorkingModel = GEMINI_MODELS.find(m => modelStatus[m]?.working);
    
    res.json({
      success: true,
      data: {
        ...status,
        modelStatus,
        recommendedModel: firstWorkingModel || null,
        allModelsRateLimited: !firstWorkingModel,
      },
    });
  } else {
    res.json({
      success: true,
      data: {
        ...status,
        modelStatus: {},
        error: 'OpenRouter API key not configured',
        geminiError: 'Gemini API key not configured',
      },
    });
  }
});

export default router;
