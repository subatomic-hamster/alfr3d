import { Router, Request, Response } from 'express';
import { Server } from 'socket.io';
import logger from '../lib/logger.js';
import { twilioService, geminiService } from '../services/index.js';
import { broadcastCallStatus } from '../handlers/webClient.js';
import type { TwilioWebhookData, CallState } from '../types/index.js';

const router = Router();

// Store conversation context per call
const callConversations = new Map<string, { history: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }> }>();

export function createTwilioRoutes(io: Server): Router {
  // Incoming call webhook
  router.post('/voice', (req: Request, res: Response) => {
    const { CallSid, From, To } = req.body as TwilioWebhookData;

    logger.info(`Incoming call: ${CallSid} from ${From}`);

    // Initialize conversation for this call
    callConversations.set(CallSid, { history: [] });

    // Generate greeting TwiML
    const twiml = twilioService.generateGreetingTwiml(
      "Hello! I'm Friday, your AI assistant. How can I help you today?"
      "Hello! I'm alfr3d, your AI assistant. How can I help you today?"
    );

    res.type('text/xml');
    res.send(twiml);
  });

  // Speech gathering webhook
  router.post('/gather', async (req: Request, res: Response) => {
    const { CallSid, SpeechResult } = req.body as TwilioWebhookData;

    logger.info(`Speech from ${CallSid}: ${SpeechResult}`);

    if (!SpeechResult) {
      const twiml = twilioService.generateResponseTwiml(
        "I didn't catch that. Could you please repeat?"
      );
      res.type('text/xml');
      res.send(twiml);
      return;
    }

    // Check for goodbye/end call
    const lowerSpeech = SpeechResult.toLowerCase();
    if (
      lowerSpeech.includes('goodbye') ||
      lowerSpeech.includes('bye') ||
      lowerSpeech.includes('hang up') ||
      lowerSpeech.includes('end call')
    ) {
      callConversations.delete(CallSid);
      const twiml = twilioService.generateHangupTwiml(
        "Goodbye! Have a great day!"
      );
      res.type('text/xml');
      res.send(twiml);
      return;
    }

    try {
      // Get or create conversation context
      let context = callConversations.get(CallSid);
      if (!context) {
        context = { history: [] };
        callConversations.set(CallSid, context);
      }

      // Get AI response
      let aiResponse: string;
      if (geminiService.isAvailable()) {
        aiResponse = await geminiService.chat(
          {
            userId: 'phone',
            conversationId: CallSid,
            history: context.history,
          },
          SpeechResult
        );

        // Update history
        context.history.push({ role: 'user', parts: [{ text: SpeechResult }] });
        context.history.push({ role: 'model', parts: [{ text: aiResponse }] });
      } else {
        aiResponse = "I'm sorry, but I'm having trouble processing your request right now. Please try again later.";
      }

      // Broadcast transcript to web clients
      // Note: We'd need to map CallSid to userId to know who to notify
      
      const twiml = twilioService.generateResponseTwiml(aiResponse);
      res.type('text/xml');
      res.send(twiml);
    } catch (error) {
      logger.error('Gather processing error', error);
      const twiml = twilioService.generateResponseTwiml(
        "I encountered an error. Let me try again. What did you say?"
      );
      res.type('text/xml');
      res.send(twiml);
    }
  });

  // Call status webhook
  router.post('/status', (req: Request, res: Response) => {
    const { CallSid, CallStatus } = req.body as TwilioWebhookData;

    logger.info(`Call ${CallSid} status: ${CallStatus}`);

    // Map Twilio status to our status
    const statusMap: Record<string, CallState['status']> = {
      queued: 'connecting',
      ringing: 'ringing',
      'in-progress': 'active',
      completed: 'ended',
      busy: 'ended',
      failed: 'ended',
      'no-answer': 'ended',
      canceled: 'ended',
    };

    const status: CallState = {
      status: statusMap[CallStatus] || 'ended',
      callSid: CallSid,
    };

    if (status.status === 'ended') {
      callConversations.delete(CallSid);

      // Add error for failed calls
      if (['busy', 'failed', 'no-answer', 'canceled'].includes(CallStatus)) {
        status.error = `Call ${CallStatus}`;
      }
    }

    // Broadcast to web clients
    broadcastCallStatus(io, CallSid, status);

    res.sendStatus(200);
  });

  return router;
}

export default createTwilioRoutes;
