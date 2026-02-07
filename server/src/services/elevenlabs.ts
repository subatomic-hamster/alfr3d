import config from '../config/index.js';
import logger from '../lib/logger.js';

const ELEVENLABS_API_URL = 'https://api.elevenlabs.io/v1';

interface VoiceSettings {
  stability: number;
  similarity_boost: number;
  style?: number;
  use_speaker_boost?: boolean;
}

// Speech-to-Text types
export interface TranscriptionWord {
  text: string;
  start: number | null;
  end: number | null;
  type: 'word' | 'spacing' | 'audio_event';
  speaker_id?: string | null;
  confidence?: number;
}

export interface TranscriptionResult {
  text: string;
  language_code: string;
  language_probability: number;
  words: TranscriptionWord[];
  transcription_id?: string;
}

export interface TranscriptionOptions {
  /** Language code (ISO-639-1 or ISO-639-3), auto-detected if not provided */
  languageCode?: string;
  /** Enable speaker diarization */
  diarize?: boolean;
  /** Number of speakers (helps accuracy, max 32) */
  numSpeakers?: number;
  /** Tag audio events like (laughter), (footsteps) */
  tagAudioEvents?: boolean;
  /** Timestamps granularity: 'none', 'word', or 'character' */
  timestampsGranularity?: 'none' | 'word' | 'character';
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
    // Optimized settings for more natural, expressive speech
    const voiceSettings: VoiceSettings = {
      stability: 0.35,        // Lower stability for more expressive/varied intonation
      similarity_boost: 0.8,  // Higher for better voice clarity
      style: 0.65,            // Higher style for more emotion and natural pacing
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
            model_id: 'eleven_turbo_v2_5',  // Fast model with good quality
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
              stability: 0.35,       // More expressive
              similarity_boost: 0.8, // Better clarity
              style: 0.65,           // More natural emotion
              use_speaker_boost: true,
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

  /**
   * Transcribe audio using ElevenLabs Scribe v2
   * @param audioData - Audio file as Buffer or base64 string
   * @param filename - Original filename (helps with format detection)
   * @param options - Transcription options
   * @returns Transcription result with text and word-level timing
   */
  async speechToText(
    audioData: Buffer | string,
    filename: string = 'audio.webm',
    options: TranscriptionOptions = {}
  ): Promise<TranscriptionResult> {
    if (!this.initialized) {
      throw new Error('ElevenLabs service not available');
    }

    const {
      languageCode,
      diarize = false,
      numSpeakers,
      tagAudioEvents = true,
      timestampsGranularity = 'word',
    } = options;

    try {
      // Convert base64 to Buffer if necessary
      const buffer = typeof audioData === 'string' 
        ? Buffer.from(audioData, 'base64')
        : audioData;

      // Determine MIME type from filename
      const ext = filename.split('.').pop()?.toLowerCase() || 'webm';
      const mimeTypes: Record<string, string> = {
        'webm': 'audio/webm',
        'wav': 'audio/wav',
        'mp3': 'audio/mpeg',
        'mp4': 'audio/mp4',
        'm4a': 'audio/mp4',
        'ogg': 'audio/ogg',
        'flac': 'audio/flac',
      };
      const mimeType = mimeTypes[ext] || 'audio/webm';

      // Create FormData for multipart request
      const formData = new FormData();
      formData.append('model_id', 'scribe_v2');
      formData.append('file', new Blob([buffer], { type: mimeType }), filename);
      
      if (languageCode) {
        formData.append('language_code', languageCode);
      }
      formData.append('tag_audio_events', String(tagAudioEvents));
      formData.append('timestamps_granularity', timestampsGranularity);
      formData.append('diarize', String(diarize));
      
      if (numSpeakers !== undefined) {
        formData.append('num_speakers', String(numSpeakers));
      }

      logger.debug('Sending audio to ElevenLabs STT', {
        filename,
        mimeType,
        bufferSize: buffer.length,
        diarize,
        tagAudioEvents,
      });

      const response = await fetch(`${ELEVENLABS_API_URL}/speech-to-text`, {
        method: 'POST',
        headers: {
          'xi-api-key': this.apiKey,
        },
        body: formData,
      });

      if (!response.ok) {
        const errorText = await response.text();
        logger.error('ElevenLabs STT API error', { 
          status: response.status, 
          error: errorText 
        });
        throw new Error(`ElevenLabs STT error: ${response.status} - ${errorText}`);
      }

      const result = await response.json() as TranscriptionResult;
      
      logger.info('ElevenLabs STT completed', {
        textLength: result.text.length,
        wordCount: result.words?.length || 0,
        language: result.language_code,
        languageProbability: result.language_probability,
      });

      return result;
    } catch (error) {
      logger.error('ElevenLabs STT error', error);
      throw error;
    }
  }

  /**
   * Check if STT is available (same as TTS - requires API key)
   */
  isSTTAvailable(): boolean {
    return this.initialized;
  }
}

export const elevenLabsService = new ElevenLabsService();
export default elevenLabsService;
