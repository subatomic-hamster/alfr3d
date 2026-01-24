/**
 * Analyze routes for conversation analysis and contact extraction
 * Uses Gemini to extract structured information from transcripts
 */

import { Router, Request, Response } from 'express';
import { GoogleGenerativeAI } from '@google/generative-ai';
import config from '../config/index.js';
import logger from '../lib/logger.js';
import { jwtCheck } from '../middleware/auth.js';

const router = Router();

// Initialize Gemini
const genAI = config.geminiApiKey ? new GoogleGenerativeAI(config.geminiApiKey) : null;

/**
 * Interface for detected face context sent from client
 */
interface DetectedFaceContext {
  faceId: string;
  isRecognized: boolean;
  contactName?: string;
  confidence: number;
  speakingProbability?: number; // Based on mouth movement, timing, etc.
}

/**
 * Interface for extracted contact information
 */
interface ExtractedContactInfo {
  name: string;
  confidence: number; // 0-1 how confident we are about this extraction
  relationship?: string;
  organization?: string;
  email?: string;
  phone?: string;
  notes?: string;
  tags?: string[];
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
 * The prompt for Gemini to extract contact information
 */
const CONTACT_EXTRACTION_PROMPT = `You are an AI assistant helping to extract contact information from conversation transcripts.

Your task is to analyze the transcript and extract any mentioned people's information. Look for:
1. Names (introduced, mentioned, or addressed)
2. Relationships (friend, colleague, family member, etc.)
3. Organizations or workplaces
4. Contact details if mentioned (email, phone)
5. Relevant notes about the person
6. Any tags that might help categorize them

Context about faces currently detected:
{faceContext}

Transcript to analyze:
{transcript}

IMPORTANT RULES:
- Only extract information that is explicitly mentioned or strongly implied
- Assign a confidence score (0-1) based on how clear the information is
- If a name is directly introduced ("This is John", "Meet Sarah"), confidence should be high (0.8-1.0)
- If a name is just mentioned in passing, confidence should be lower (0.4-0.6)
- Try to associate extracted names with detected faces based on context clues
- If someone is speaking about themselves, their info should be associated with the speaking face
- Extract relationship context from phrases like "my friend", "my colleague", "my brother"

Respond ONLY with a valid JSON object in this exact format (no markdown, no explanation):
{
  "extractedContacts": [
    {
      "name": "string",
      "confidence": number,
      "relationship": "string or null",
      "organization": "string or null",
      "email": "string or null",
      "phone": "string or null",
      "notes": "string or null",
      "tags": ["array", "of", "strings"],
      "associatedFaceId": "string or null",
      "extractionReason": "string explaining why this was extracted"
    }
  ],
  "conversationSummary": "Brief summary of what was discussed",
  "topics": ["topic1", "topic2"],
  "sentiment": "positive|neutral|negative",
  "actionItems": ["any action items mentioned"]
}

If no contacts can be extracted, return:
{
  "extractedContacts": [],
  "conversationSummary": "summary here",
  "topics": [],
  "sentiment": "neutral",
  "actionItems": []
}`;

/**
 * POST /api/analyze/conversation
 * Analyze a conversation transcript to extract contact information
 */
router.post(
  '/conversation',
  jwtCheck,
  async (req: Request, res: Response): Promise<void> => {
    try {
      const { transcript, faces, existingContacts } = req.body as {
        transcript: string;
        faces?: DetectedFaceContext[];
        existingContacts?: { id: string; name: string }[];
      };

      if (!transcript || typeof transcript !== 'string') {
        res.status(400).json({
          success: false,
          error: 'Transcript is required',
        });
        return;
      }

      if (transcript.trim().length < 10) {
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

      // Call Gemini
      const model = genAI.getGenerativeModel({
        model: 'gemini-2.0-flash',
        generationConfig: {
          temperature: 0.3, // Lower temperature for more consistent extraction
          topP: 0.95,
          maxOutputTokens: 2048,
        },
      });

      const result = await model.generateContent({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
      });

      const responseText = result.response.text().trim();

      // Parse JSON response
      let analysisResult: ConversationAnalysisResult;
      try {
        // Remove potential markdown code blocks
        const jsonText = responseText
          .replace(/```json\n?/g, '')
          .replace(/```\n?/g, '')
          .trim();
        analysisResult = JSON.parse(jsonText);
      } catch (parseError) {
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

      // Filter out low-confidence extractions (below 0.3)
      analysisResult.extractedContacts = analysisResult.extractedContacts.filter(
        (contact) => contact.confidence >= 0.3
      );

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
  jwtCheck,
  async (req: Request, res: Response): Promise<void> => {
    try {
      const { phrase, context } = req.body as {
        phrase: string;
        context?: string;
      };

      if (!phrase || typeof phrase !== 'string') {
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

      const prompt = `Extract the person's name from this phrase. The phrase is likely an introduction.

Phrase: "${phrase}"
${context ? `Additional context: ${context}` : ''}

Rules:
- Only extract actual names, not pronouns or common words
- If multiple names are present, return the most likely person being introduced
- If no valid name is found, return null

Respond with ONLY a JSON object:
{
  "name": "extracted name or null",
  "confidence": 0.0 to 1.0,
  "relationship": "if mentioned, e.g. 'friend', 'colleague', or null"
}`;

      const model = genAI.getGenerativeModel({
        model: 'gemini-2.0-flash',
        generationConfig: {
          temperature: 0.1,
          maxOutputTokens: 256,
        },
      });

      const result = await model.generateContent({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
      });

      const responseText = result.response.text().trim();

      try {
        const jsonText = responseText
          .replace(/```json\n?/g, '')
          .replace(/```\n?/g, '')
          .trim();
        const parsed = JSON.parse(jsonText);

        res.json({
          success: true,
          data: {
            name: parsed.name,
            confidence: parsed.confidence || 0,
            relationship: parsed.relationship || null,
          },
        });
      } catch {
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
  jwtCheck,
  async (req: Request, res: Response): Promise<void> => {
    try {
      const { transcript, date, participants } = req.body as {
        transcript: string;
        date?: string;
        participants?: string[];
      };

      if (!transcript || typeof transcript !== 'string') {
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

      const prompt = `Summarize this conversation for a personal journal entry.

${date ? `Date: ${date}` : ''}
${participants?.length ? `Participants: ${participants.join(', ')}` : ''}

Transcript:
${transcript}

Create a summary that captures:
1. The main topics discussed
2. Key decisions or conclusions
3. Memorable moments or quotes
4. Any action items or follow-ups mentioned

Respond with ONLY a JSON object:
{
  "title": "Short descriptive title for the conversation",
  "summary": "2-3 sentence summary",
  "highlights": ["key moment 1", "key moment 2"],
  "topics": ["topic1", "topic2"],
  "actionItems": ["action 1", "action 2"],
  "mood": "overall mood/tone of conversation"
}`;

      const model = genAI.getGenerativeModel({
        model: 'gemini-2.0-flash',
        generationConfig: {
          temperature: 0.5,
          maxOutputTokens: 1024,
        },
      });

      const result = await model.generateContent({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
      });

      const responseText = result.response.text().trim();

      try {
        const jsonText = responseText
          .replace(/```json\n?/g, '')
          .replace(/```\n?/g, '')
          .trim();
        const parsed = JSON.parse(jsonText);

        res.json({
          success: true,
          data: parsed,
        });
      } catch {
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
      res.status(500).json({
        success: false,
        error: 'Summary generation failed',
      });
    }
  }
);

export default router;
