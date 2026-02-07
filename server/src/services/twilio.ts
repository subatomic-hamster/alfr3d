import twilio from 'twilio';
import config from '../config/index.js';
import logger from '../lib/logger.js';

const VoiceResponse = twilio.twiml.VoiceResponse;

class TwilioService {
  private client: twilio.Twilio | null = null;
  private initialized: boolean;

  constructor() {
    if (config.twilioAccountSid && config.twilioAuthToken) {
      this.client = twilio(config.twilioAccountSid, config.twilioAuthToken);
      this.initialized = true;
      logger.info('Twilio service initialized');
    } else {
      this.initialized = false;
      logger.warn('Twilio credentials not configured - phone features disabled');
    }
  }

  isAvailable(): boolean {
    return this.initialized && this.client !== null;
  }

  async makeCall(to: string, webhookUrl: string): Promise<string> {
    if (!this.client) {
      throw new Error('Twilio service not available');
    }

    try {
      const call = await this.client.calls.create({
        to,
        from: config.twilioPhoneNumber,
        url: webhookUrl,
        method: 'POST',
        statusCallback: `${webhookUrl}/status`,
        statusCallbackMethod: 'POST',
        statusCallbackEvent: ['initiated', 'ringing', 'answered', 'completed'],
      });

      logger.info(`Call initiated: ${call.sid}`);
      return call.sid;
    } catch (error) {
      logger.error('Failed to make call', error);
      throw error;
    }
  }

  async endCall(callSid: string): Promise<void> {
    if (!this.client) {
      throw new Error('Twilio service not available');
    }

    try {
      await this.client.calls(callSid).update({ status: 'completed' });
      logger.info(`Call ended: ${callSid}`);
    } catch (error) {
      logger.error('Failed to end call', error);
      throw error;
    }
  }

  async getCallStatus(callSid: string): Promise<string> {
    if (!this.client) {
      throw new Error('Twilio service not available');
    }

    try {
      const call = await this.client.calls(callSid).fetch();
      return call.status;
    } catch (error) {
      logger.error('Failed to get call status', error);
      throw error;
    }
  }

  // Generate TwiML for initial greeting
  generateGreetingTwiml(message: string): string {
    const response = new VoiceResponse();
    response.say(
      {
        voice: 'Polly.Matthew',
        language: 'en-US',
      },
      message
    );
    response.gather({
      input: ['speech'],
      action: '/api/twilio/gather',
      method: 'POST',
      speechTimeout: 'auto',
      language: 'en-US',
    });

    return response.toString();
  }

  // Generate TwiML for AI response
  generateResponseTwiml(message: string, continueListening: boolean = true): string {
    const response = new VoiceResponse();
    response.say(
      {
        voice: 'Polly.Matthew',
        language: 'en-US',
      },
      message
    );

    if (continueListening) {
      response.gather({
        input: ['speech'],
        action: '/api/twilio/gather',
        method: 'POST',
        speechTimeout: 'auto',
        language: 'en-US',
      });
    }

    return response.toString();
  }

  // Generate TwiML for hang up
  generateHangupTwiml(message: string): string {
    const response = new VoiceResponse();
    response.say(
      {
        voice: 'Polly.Matthew',
        language: 'en-US',
      },
      message
    );
    response.hangup();

    return response.toString();
  }

  // Verify webhook signature
  validateRequest(
    signature: string,
    url: string,
    params: Record<string, string>
  ): boolean {
    if (!config.twilioAuthToken) {
      return false;
    }

    return twilio.validateRequest(
      config.twilioAuthToken,
      signature,
      url,
      params
    );
  }
}

export const twilioService = new TwilioService();
export default twilioService;
