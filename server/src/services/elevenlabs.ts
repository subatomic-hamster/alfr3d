import config from '../config/index.js';
import logger from '../lib/logger.js';

const ELEVENLABS_API_URL = 'https://api.elevenlabs.io/v1';

interface VoiceSettings {
  stability: number;
  similarity_boost: number;
  style?: number;
  use_speaker_boost?: boolean;
}

class ElevenLabsService {
  private apiKey: string;
  private voiceId: string;
  private initialized: boolean;

  constructor() {
    this.apiKey = config.elevenLabsApiKey;
    this.voiceId = config.elevenLabsVoiceId;
    this.initialized = !!this.apiKey;

    if (!this.initialized) {
      logger.warn('ElevenLabs API key not configured - TTS features disabled');
    } else {
      logger.info('ElevenLabs TTS service initialized');
    }
  }

  isAvailable(): boolean {
    return this.initialized;
  }

  async textToSpeech(
    text: string,
    voiceId?: string,
    settings?: Partial<VoiceSettings>
  ): Promise<Buffer> {
    if (!this.initialized) {
      throw new Error('ElevenLabs service not available');
    }

    const voice = voiceId || this.voiceId;
    const voiceSettings: VoiceSettings = {
      stability: 0.5,
      similarity_boost: 0.75,
      style: 0.5,
      use_speaker_boost: true,
      ...settings,
    };

    try {
      const response = await fetch(
        `${ELEVENLABS_API_URL}/text-to-speech/${voice}`,
        {
          method: 'POST',
          headers: {
            'Accept': 'audio/mpeg',
            'Content-Type': 'application/json',
            'xi-api-key': this.apiKey,
          },
          body: JSON.stringify({
            text,
            model_id: 'eleven_turbo_v2_5',
            voice_settings: voiceSettings,
          }),
        }
      );

      if (!response.ok) {
        const error = await response.text();
        throw new Error(`ElevenLabs API error: ${response.status} - ${error}`);
      }

      const arrayBuffer = await response.arrayBuffer();
      return Buffer.from(arrayBuffer);
    } catch (error) {
      logger.error('ElevenLabs TTS error', error);
      throw error;
    }
  }

  async streamTextToSpeech(
    text: string,
    voiceId?: string
  ): Promise<ReadableStream<Uint8Array> | null> {
    if (!this.initialized) {
      throw new Error('ElevenLabs service not available');
    }

    const voice = voiceId || this.voiceId;

    try {
      const response = await fetch(
        `${ELEVENLABS_API_URL}/text-to-speech/${voice}/stream`,
        {
          method: 'POST',
          headers: {
            'Accept': 'audio/mpeg',
            'Content-Type': 'application/json',
            'xi-api-key': this.apiKey,
          },
          body: JSON.stringify({
            text,
            model_id: 'eleven_turbo_v2_5',
            voice_settings: {
              stability: 0.5,
              similarity_boost: 0.75,
            },
          }),
        }
      );

      if (!response.ok) {
        const error = await response.text();
        throw new Error(`ElevenLabs stream error: ${response.status} - ${error}`);
      }

      return response.body;
    } catch (error) {
      logger.error('ElevenLabs streaming error', error);
      throw error;
    }
  }

  async getVoices(): Promise<unknown[]> {
    if (!this.initialized) {
      throw new Error('ElevenLabs service not available');
    }

    try {
      const response = await fetch(`${ELEVENLABS_API_URL}/voices`, {
        headers: {
          'xi-api-key': this.apiKey,
        },
      });

      if (!response.ok) {
        throw new Error(`Failed to fetch voices: ${response.status}`);
      }

      const data = await response.json() as { voices: unknown[] };
      return data.voices;
    } catch (error) {
      logger.error('Failed to get ElevenLabs voices', error);
      throw error;
    }
  }
}

export const elevenLabsService = new ElevenLabsService();
export default elevenLabsService;
