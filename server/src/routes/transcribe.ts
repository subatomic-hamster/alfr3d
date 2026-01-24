/**
 * Transcription routes using ElevenLabs Scribe v2
 * 
 * Provides speech-to-text functionality for real-time audio transcription
 */

import { Router, Request, Response } from 'express';
import { optionalAuth, getUserFromRequest, isAuth0Configured } from '../middleware/auth.js';
import { elevenLabsService, TranscriptionOptions } from '../services/elevenlabs.js';
import logger from '../lib/logger.js';

const router = Router();

// Check if transcription service is available
router.get('/status', (req: Request, res: Response) => {
  const available = elevenLabsService.isSTTAvailable();
  res.json({
    success: true,
    data: {
      available,
      provider: 'elevenlabs',
      model: 'scribe_v2',
    },
  });
});

/**
 * POST /api/transcribe
 * Transcribe audio file to text
 * 
 * Request body (JSON):
 * - audio: base64 encoded audio data (required)
 * - filename: original filename for format detection (optional, default: 'audio.webm')
 * - languageCode: ISO language code (optional, auto-detected)
 * - diarize: enable speaker diarization (optional, default: false)
 * - numSpeakers: hint for number of speakers (optional)
 * - tagAudioEvents: tag non-speech sounds (optional, default: true)
 * 
 * Response:
 * - text: transcribed text
 * - language_code: detected language
 * - words: array of words with timing info
 */
router.post('/', optionalAuth, async (req: Request, res: Response) => {
  try {
    // In dev mode without Auth0, allow unauthenticated requests
    const user = getUserFromRequest(req);
    if (isAuth0Configured() && !user) {
      return res.status(401).json({ 
        success: false, 
        error: 'Authentication required' 
      });
    }

    // Check service availability
    if (!elevenLabsService.isSTTAvailable()) {
      return res.status(503).json({
        success: false,
        error: 'Transcription service not available. ElevenLabs API key not configured.',
      });
    }

    const { 
      audio, 
      filename = 'audio.webm',
      languageCode,
      diarize = false,
      numSpeakers,
      tagAudioEvents = true,
    } = req.body;

    if (!audio) {
      return res.status(400).json({
        success: false,
        error: 'Audio data is required. Provide base64 encoded audio in the "audio" field.',
      });
    }

    // Validate audio is base64
    if (typeof audio !== 'string') {
      return res.status(400).json({
        success: false,
        error: 'Audio must be a base64 encoded string.',
      });
    }

    // Basic validation - check if it looks like base64
    const base64Regex = /^[A-Za-z0-9+/]+=*$/;
    const cleanAudio = audio.replace(/^data:audio\/[^;]+;base64,/, '');
    
    if (!base64Regex.test(cleanAudio.replace(/\s/g, '').slice(0, 100))) {
      return res.status(400).json({
        success: false,
        error: 'Invalid base64 audio data.',
      });
    }

    logger.info('Transcription request received', {
      userId: user?.auth0Id || 'anonymous',
      filename,
      audioLength: cleanAudio.length,
      diarize,
    });

    const options: TranscriptionOptions = {
      languageCode,
      diarize,
      numSpeakers,
      tagAudioEvents,
      timestampsGranularity: 'word',
    };

    const result = await elevenLabsService.speechToText(cleanAudio, filename, options);

    logger.info('Transcription completed', {
      userId: user?.auth0Id || 'anonymous',
      textLength: result.text.length,
      language: result.language_code,
    });

    return res.json({
      success: true,
      data: result,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    logger.error('Transcription error', { error: message });
    
    return res.status(500).json({
      success: false,
      error: `Transcription failed: ${message}`,
    });
  }
});

/**
 * POST /api/transcribe/chunk
 * Transcribe a small audio chunk (optimized for real-time use)
 * Same as /transcribe but with smaller payload expectations
 * 
 * This is useful for streaming-like transcription where you send
 * audio chunks periodically rather than waiting for complete sentences.
 */
router.post('/chunk', optionalAuth, async (req: Request, res: Response) => {
  try {
    // In dev mode without Auth0, allow unauthenticated requests
    const user = getUserFromRequest(req);
    if (isAuth0Configured() && !user) {
      return res.status(401).json({ 
        success: false, 
        error: 'Authentication required' 
      });
    }

    if (!elevenLabsService.isSTTAvailable()) {
      return res.status(503).json({
        success: false,
        error: 'Transcription service not available.',
      });
    }

    const { audio, filename = 'chunk.webm' } = req.body;

    if (!audio) {
      return res.status(400).json({
        success: false,
        error: 'Audio data is required.',
      });
    }

    const cleanAudio = typeof audio === 'string' 
      ? audio.replace(/^data:audio\/[^;]+;base64,/, '')
      : audio;

    // For chunks, we use minimal options for speed
    const result = await elevenLabsService.speechToText(cleanAudio, filename, {
      tagAudioEvents: false,
      timestampsGranularity: 'word',
    });

    return res.json({
      success: true,
      data: {
        text: result.text,
        words: result.words,
        language_code: result.language_code,
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    logger.error('Chunk transcription error', { error: message });
    
    return res.status(500).json({
      success: false,
      error: `Transcription failed: ${message}`,
    });
  }
});

export default router;
