import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

// Load .env file
const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

interface Config {
  // Server
  port: number;
  nodeEnv: string;
  corsOrigins: string[];

  // MongoDB
  mongodbUri: string;

  // Gemini AI
  geminiApiKey: string;

  // ElevenLabs
  elevenLabsApiKey: string;
  elevenLabsVoiceId: string;

  // Twilio
  twilioAccountSid: string;
  twilioAuthToken: string;
  twilioPhoneNumber: string;

  // File storage
  uploadDir: string;
  maxFileSize: number; // in bytes
}

function getEnvVar(key: string, defaultValue?: string): string {
  const value = process.env[key] ?? defaultValue;
  if (value === undefined) {
    throw new Error(`Missing required environment variable: ${key}`);
  }
  return value;
}

function getEnvVarOptional(key: string, defaultValue: string): string {
  return process.env[key] ?? defaultValue;
}

export const config: Config = {
  // Server
  port: parseInt(getEnvVarOptional('PORT', '3001'), 10),
  nodeEnv: getEnvVarOptional('NODE_ENV', 'development'),
  corsOrigins: getEnvVarOptional('CORS_ORIGINS', 'http://localhost:5173,http://localhost:3000').split(','),

  // MongoDB
  mongodbUri: getEnvVar('MONGODB_URI', 'mongodb://localhost:27017/alfr3d'),

  // Gemini AI
  geminiApiKey: getEnvVarOptional('GEMINI_API_KEY', ''),

  // ElevenLabs
  elevenLabsApiKey: getEnvVarOptional('ELEVENLABS_API_KEY', ''),
  elevenLabsVoiceId: getEnvVarOptional('ELEVENLABS_VOICE_ID', 'EXAVITQu4vr4xnSDxMaL'), // Default: Sarah

  // Twilio
  twilioAccountSid: getEnvVarOptional('TWILIO_ACCOUNT_SID', ''),
  twilioAuthToken: getEnvVarOptional('TWILIO_AUTH_TOKEN', ''),
  twilioPhoneNumber: getEnvVarOptional('TWILIO_PHONE_NUMBER', ''),

  // File storage
  uploadDir: getEnvVarOptional('UPLOAD_DIR', './uploads'),
  maxFileSize: parseInt(getEnvVarOptional('MAX_FILE_SIZE', '104857600'), 10), // 100MB default
};

export function validateConfig(): void {
  const warnings: string[] = [];

  if (!config.geminiApiKey) {
    warnings.push('GEMINI_API_KEY not set - AI features will be disabled');
  }
  if (!config.elevenLabsApiKey) {
    warnings.push('ELEVENLABS_API_KEY not set - TTS features will be disabled');
  }
  if (!config.twilioAccountSid || !config.twilioAuthToken) {
    warnings.push('Twilio credentials not set - phone call features will be disabled');
  }

  if (warnings.length > 0) {
    console.warn('\n⚠️  Configuration warnings:');
    warnings.forEach((w) => console.warn(`   - ${w}`));
    console.warn('');
  }
}

export default config;
