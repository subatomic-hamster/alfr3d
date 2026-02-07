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

  // Auth0
  auth0Domain: string;
  auth0Audience: string;
  auth0ClientId: string;

  // OpenRouter AI
  openRouterApiKey: string;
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

  // Auth0
  auth0Domain: getEnvVarOptional('AUTH0_DOMAIN', ''),
  auth0Audience: getEnvVarOptional('AUTH0_AUDIENCE', ''),
  auth0ClientId: getEnvVarOptional('AUTH0_CLIENT_ID', ''),

  // OpenRouter AI
  openRouterApiKey: getEnvVarOptional('OPENROUTER_API_KEY', ''),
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

  if (!config.auth0Domain || !config.auth0Audience) {
    warnings.push('AUTH0_DOMAIN or AUTH0_AUDIENCE not set - authentication will be disabled');
  }
  if (!config.openRouterApiKey) {
    warnings.push('OPENROUTER_API_KEY not set - AI features will be disabled');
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
