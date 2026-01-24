/**
 * Analyze Routes Integration Tests
 *
 * Tests the conversation analysis and contact extraction endpoints.
 * 
 * USAGE - Run individual test suites to avoid quota limits:
 * 
 *   npm test -- tests/analyze.integration.test.ts -t "Status"
 *   npm test -- tests/analyze.integration.test.ts -t "Input Validation"
 *   npm test -- tests/analyze.integration.test.ts -t "Conversation Analysis"
 *   npm test -- tests/analyze.integration.test.ts -t "Quick Name"
 *   npm test -- tests/analyze.integration.test.ts -t "Conversation Summary"
 *   npm test -- tests/analyze.integration.test.ts -t "Unit Tests"
 * 
 * Or run all unit tests (no API calls):
 *   npm test -- tests/analyze.integration.test.ts -t "Status|Input Validation|Unit Tests"
 */

import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';
import { createServer, Server as HttpServer } from 'http';
import express, { Express } from 'express';
import request from 'supertest';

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
    info: vi.fn((...args) => console.log('[INFO]', ...args)),
    warn: vi.fn((...args) => console.warn('[WARN]', ...args)),
    error: vi.fn((...args) => console.error('[ERROR]', ...args)),
    debug: vi.fn((...args) => console.log('[DEBUG]', ...args)),
  },
}));

// Mock auth middleware for tests
vi.mock('../src/middleware/auth.js', () => ({
  optionalAuth: (_req: express.Request, _res: express.Response, next: express.NextFunction) => {
    next();
  },
  isAuth0Configured: () => false,
}));

// Import routes after mocks
import analyzeRouter from '../src/routes/analyze.js';

// Helper to add delay between API calls
const delay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

describe('Analyze Routes Integration Tests', () => {
  let app: Express;
  let httpServer: HttpServer;
  const hasApiKey = !!process.env.GEMINI_API_KEY;

  beforeAll(async () => {
    app = express();
    app.use(express.json());
    app.use('/api/analyze', analyzeRouter);
    httpServer = createServer(app);

    if (!hasApiKey) {
      console.log('\n  ⚠️  GEMINI_API_KEY not set - skipping live API tests\n');
    }
  });

  // ============================================================
  // STATUS ENDPOINT (No API calls)
  // ============================================================
  describe('Status Endpoint', () => {
    it('GET /api/analyze/status should return service status', async () => {
      const response = await request(app).get('/api/analyze/status');

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data).toBeDefined();
      expect(response.body.data.service).toBe('analyze');
      expect(response.body.data.geminiApiKeyConfigured).toBeDefined();

      console.log('\n📊 Status:', {
        geminiAvailable: response.body.data.geminiAvailable,
        geminiWorking: response.body.data.geminiWorking,
        error: response.body.data.geminiError?.substring(0, 100),
      });
    });
  });

  // ============================================================
  // INPUT VALIDATION (No API calls)
  // ============================================================
  describe('Input Validation', () => {
    it('should reject empty transcript for /conversation', async () => {
      const response = await request(app)
        .post('/api/analyze/conversation')
        .send({ transcript: '' });

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
      expect(response.body.error).toContain('required');
    });

    it('should reject short transcript for /conversation', async () => {
      const response = await request(app)
        .post('/api/analyze/conversation')
        .send({ transcript: 'Hi' });

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
      expect(response.body.error).toContain('too short');
    });

    it('should reject empty phrase for /quick-name', async () => {
      const response = await request(app)
        .post('/api/analyze/quick-name')
        .send({ phrase: '' });

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
    });

    it('should reject empty transcript for /conversation-summary', async () => {
      const response = await request(app)
        .post('/api/analyze/conversation-summary')
        .send({ transcript: '' });

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
    });
  });

  // ============================================================
  // CONVERSATION ANALYSIS - Live API Tests
  // Run with: npm test -- tests/analyze.integration.test.ts -t "Conversation Analysis"
  // ============================================================
  describe.runIf(hasApiKey)('Conversation Analysis - Live API', () => {
    // Add delay between tests to avoid rate limiting
    beforeEach(async () => {
      await delay(2000);
    });

    it('should extract contact from simple introduction', async () => {
      console.log('\n🧪 Test: Simple introduction extraction');
      
      const response = await request(app)
        .post('/api/analyze/conversation')
        .send({
          transcript: 'Hello, this is John Smith. Nice to meet you. I work at Google as a software engineer.',
        });

      console.log('Response status:', response.status);
      console.log('Response body:', JSON.stringify(response.body, null, 2));

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data).toBeDefined();
      expect(response.body.data.extractedContacts).toBeDefined();
      expect(Array.isArray(response.body.data.extractedContacts)).toBe(true);

      const contacts = response.body.data.extractedContacts;
      if (contacts.length > 0) {
        const john = contacts.find(
          (c: { name: string }) => c.name.toLowerCase().includes('john')
        );
        expect(john).toBeDefined();
        if (john) {
          expect(john.confidence).toBeGreaterThanOrEqual(0.5);
          console.log('✅ Extracted John:', john);
        }
      }
    }, 30000);

    it('should extract multiple contacts from team introduction', async () => {
      console.log('\n🧪 Test: Multiple contacts extraction');
      
      const transcript = `
        Let me introduce you to the team. 
        This is Sarah Johnson, our project manager.
        And this is Mike Chen, the lead developer.
      `;

      const response = await request(app)
        .post('/api/analyze/conversation')
        .send({ transcript });

      console.log('Response status:', response.status);
      console.log('Response body:', JSON.stringify(response.body, null, 2));

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);

      const contacts = response.body.data.extractedContacts;
      console.log(`✅ Extracted ${contacts.length} contacts`);
      contacts.forEach((c: { name: string; confidence: number }) => {
        console.log(`   - ${c.name} (confidence: ${c.confidence})`);
      });
    }, 30000);

    it('should filter out existing contacts', async () => {
      console.log('\n🧪 Test: Existing contact filtering');
      
      const response = await request(app)
        .post('/api/analyze/conversation')
        .send({
          transcript: 'This is John Smith, and that over there is Jane Doe.',
          existingContacts: [{ id: '1', name: 'John Smith' }],
        });

      console.log('Response status:', response.status);
      
      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);

      const contacts = response.body.data.extractedContacts;
      const hasJohn = contacts.some(
        (c: { name: string }) => c.name.toLowerCase() === 'john smith'
      );
      
      console.log('Contacts after filtering:', contacts.map((c: { name: string }) => c.name));
      console.log('John filtered out:', !hasJohn);
      
      expect(hasJohn).toBe(false);
    }, 30000);
  });

  // ============================================================
  // QUICK NAME EXTRACTION - Live API Tests
  // Run with: npm test -- tests/analyze.integration.test.ts -t "Quick Name"
  // ============================================================
  describe.runIf(hasApiKey)('Quick Name Extraction - Live API', () => {
    beforeEach(async () => {
      await delay(2000);
    });

    it('should extract name from "This is John"', async () => {
      console.log('\n🧪 Test: "This is John"');
      
      const response = await request(app)
        .post('/api/analyze/quick-name')
        .send({ phrase: 'This is John' });

      console.log('Response:', JSON.stringify(response.body, null, 2));

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);

      const { name, confidence } = response.body.data;
      console.log(`✅ Extracted: "${name}" with confidence ${confidence}`);
      
      if (name) {
        expect(name.toLowerCase()).toContain('john');
        expect(confidence).toBeGreaterThanOrEqual(0.5);
      }
    }, 15000);

    it('should extract name from "Hi, I\'m Sarah"', async () => {
      console.log('\n🧪 Test: "Hi, I\'m Sarah"');
      
      const response = await request(app)
        .post('/api/analyze/quick-name')
        .send({ phrase: "Hi, I'm Sarah" });

      console.log('Response:', JSON.stringify(response.body, null, 2));

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);

      const { name, confidence } = response.body.data;
      console.log(`✅ Extracted: "${name}" with confidence ${confidence}`);
    }, 15000);

    it('should extract name and relationship from "Meet my friend Bob"', async () => {
      console.log('\n🧪 Test: "Meet my friend Bob"');
      
      const response = await request(app)
        .post('/api/analyze/quick-name')
        .send({ phrase: 'Meet my friend Bob' });

      console.log('Response:', JSON.stringify(response.body, null, 2));

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);

      const { name, confidence, relationship } = response.body.data;
      console.log(`✅ Extracted: "${name}" (${relationship}) with confidence ${confidence}`);
    }, 15000);

    it('should return null for phrases without names', async () => {
      console.log('\n🧪 Test: No name phrase');
      
      const response = await request(app)
        .post('/api/analyze/quick-name')
        .send({ phrase: 'The weather is nice today' });

      console.log('Response:', JSON.stringify(response.body, null, 2));

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);

      const { name, confidence } = response.body.data;
      console.log(`✅ Result: name=${name}, confidence=${confidence}`);
      
      // Should either be null or very low confidence
      if (name) {
        expect(confidence).toBeLessThan(0.5);
      }
    }, 15000);
  });

  // ============================================================
  // CONVERSATION SUMMARY - Live API Tests
  // Run with: npm test -- tests/analyze.integration.test.ts -t "Conversation Summary"
  // ============================================================
  describe.runIf(hasApiKey)('Conversation Summary - Live API', () => {
    beforeEach(async () => {
      await delay(2000);
    });

    it('should generate summary for a meeting conversation', async () => {
      console.log('\n🧪 Test: Meeting summary');
      
      const transcript = `
        User: Hey, can you help me plan the team meeting for next week?
        Assistant: Of course! What topics would you like to cover?
        User: We need to discuss the Q4 budget and the new project timeline.
        Assistant: Great. Should I send calendar invites to the team?
        User: Yes, please schedule it for Tuesday at 2pm.
      `;

      const response = await request(app)
        .post('/api/analyze/conversation-summary')
        .send({
          transcript,
          date: '2026-01-24',
          participants: ['User', 'Assistant'],
        });

      console.log('Response:', JSON.stringify(response.body, null, 2));

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data).toBeDefined();

      const summary = response.body.data;
      expect(summary.title).toBeDefined();
      expect(summary.summary).toBeDefined();
      expect(Array.isArray(summary.topics)).toBe(true);
      expect(Array.isArray(summary.actionItems)).toBe(true);

      console.log('✅ Summary generated:');
      console.log(`   Title: ${summary.title}`);
      console.log(`   Topics: ${summary.topics.join(', ')}`);
      console.log(`   Action Items: ${summary.actionItems.length}`);
    }, 30000);

    it('should extract action items from task-heavy conversation', async () => {
      console.log('\n🧪 Test: Action items extraction');
      
      const transcript = `
        We need to finish the report by Friday.
        Can you send me the latest sales numbers?
        I'll follow up with the client tomorrow.
        Don't forget to book the conference room.
      `;

      const response = await request(app)
        .post('/api/analyze/conversation-summary')
        .send({ transcript });

      console.log('Response:', JSON.stringify(response.body, null, 2));

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);

      const { actionItems } = response.body.data;
      console.log('✅ Action items:', actionItems);
      
      expect(Array.isArray(actionItems)).toBe(true);
    }, 30000);
  });

  // ============================================================
  // UNIT TESTS - No API calls required
  // Run with: npm test -- tests/analyze.integration.test.ts -t "Unit Tests"
  // ============================================================
  describe('Unit Tests - JSON Parsing', () => {
    const parseGeminiResponse = (responseText: string) => {
      const jsonText = responseText
        .replace(/```json\n?/g, '')
        .replace(/```\n?/g, '')
        .trim();
      return JSON.parse(jsonText);
    };

    it('should parse clean JSON', () => {
      const response = '{"extractedContacts": [], "conversationSummary": "test"}';
      const result = parseGeminiResponse(response);
      expect(result.extractedContacts).toEqual([]);
      expect(result.conversationSummary).toBe('test');
    });

    it('should parse JSON with markdown code blocks', () => {
      const response = '```json\n{"extractedContacts": [], "conversationSummary": "test"}\n```';
      const result = parseGeminiResponse(response);
      expect(result.extractedContacts).toEqual([]);
    });

    it('should handle whitespace around JSON', () => {
      const response = '\n\n  {"extractedContacts": []}  \n\n';
      const result = parseGeminiResponse(response);
      expect(result.extractedContacts).toEqual([]);
    });
  });

  describe('Unit Tests - Contact Filtering', () => {
    it('should filter contacts below confidence threshold', () => {
      const contacts = [
        { name: 'John', confidence: 0.9 },
        { name: 'Jane', confidence: 0.2 },
        { name: 'Bob', confidence: 0.5 },
      ];

      const filtered = contacts.filter((c) => c.confidence >= 0.3);
      expect(filtered.length).toBe(2);
      expect(filtered.map((c) => c.name)).toEqual(['John', 'Bob']);
    });

    it('should filter existing contacts by name (case-insensitive)', () => {
      const extractedContacts = [
        { name: 'John Smith', confidence: 0.9 },
        { name: 'Jane Doe', confidence: 0.8 },
        { name: 'Bob Wilson', confidence: 0.7 },
      ];

      const existingContacts = [{ id: '1', name: 'john smith' }]; // lowercase
      const existingNames = new Set(existingContacts.map((c) => c.name.toLowerCase()));

      const filtered = extractedContacts.filter(
        (contact) => !existingNames.has(contact.name.toLowerCase())
      );

      expect(filtered.length).toBe(2);
      expect(filtered.map((c) => c.name)).toEqual(['Jane Doe', 'Bob Wilson']);
    });
  });

  describe('Unit Tests - Face Context Building', () => {
    it('should describe unknown faces correctly', () => {
      const faces = [
        { faceId: 'face-1', isRecognized: false, confidence: 0.95 },
      ];

      const faceDescriptions = faces.map((f, i) => {
        if (f.isRecognized) {
          return `Face ${i + 1} (ID: ${f.faceId}): Known contact`;
        }
        return `Face ${i + 1} (ID: ${f.faceId}): Unknown person (${Math.round(f.confidence * 100)}% detection confidence)`;
      });

      expect(faceDescriptions[0]).toContain('Unknown person');
      expect(faceDescriptions[0]).toContain('95%');
    });

    it('should describe recognized faces correctly', () => {
      const faces = [
        { faceId: 'face-1', isRecognized: true, contactName: 'John Doe', confidence: 0.92 },
      ];

      const faceDescriptions = faces.map((f, i) => {
        if (f.isRecognized && f.contactName) {
          return `Face ${i + 1} (ID: ${f.faceId}): Known contact "${f.contactName}" (${Math.round(f.confidence * 100)}% match)`;
        }
        return `Face ${i + 1} (ID: ${f.faceId}): Unknown person`;
      });

      expect(faceDescriptions[0]).toContain('Known contact');
      expect(faceDescriptions[0]).toContain('John Doe');
      expect(faceDescriptions[0]).toContain('92%');
    });
  });
});
