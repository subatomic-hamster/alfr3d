# AGENTS.md - alfr3d Development Guide

This document provides guidance for AI coding agents working on the alfr3d project.

## Project Overview

alfr3d is a persistent AI companion that lives across devices. It enables users to call their computer remotely, have continuous conversations, and passively learn from everyday moments to create searchable memories and automate environmental tracking.

**Tagline:** "Your AI that remembers everything, so you don't have to."

## Repository Structure

```
alfr3d/
├── desktop-agent/     # Python background service (socket.io, file system)
├── server/            # Node.js/Express WebSocket server (Vultr deployment)
├── mobile-app/        # React Native app (iOS + Android)
├── web-dashboard/     # React + Tailwind + Three.js
├── shared/            # Shared types, utilities, constants
└── docs/              # Documentation
```

## Tech Stack

| Component        | Technology                                     |
|-----------------|------------------------------------------------|
| Primary AI      | Gemini API (multimodal, 2M token context)      |
| Voice Interface | ElevenLabs API (TTS, natural voice)            |
| Database        | MongoDB Atlas (flexible schema, vector search) |
| Infrastructure  | Vultr (WebSocket server, file storage)         |
| Phone Calls     | Twilio (voice routing, recording)              |
| Desktop Agent   | Python (socket.io, watchdog)                   |
| Mobile App      | React Native                                   |
| Web Dashboard   | React + Tailwind CSS + Three.js                |
| Face Recognition| face-api.js                                    |

## Build/Lint/Test Commands

### Desktop Agent (Python)

```bash
cd desktop-agent
pip install -r requirements.txt   # Install dependencies
python main.py                    # Run the agent
pytest                            # Run all tests
pytest tests/test_file_search.py  # Run single test file
pytest tests/test_file_search.py::test_search_by_extension -v  # Single test
ruff check . && ruff format .     # Lint and format
mypy .                            # Type check
```

### Server (Node.js)

```bash
cd server
npm install                       # Install dependencies
npm run dev                       # Development server
npm test                          # Run all tests
npm test -- tests/voice.test.js   # Single test file
npm test -- --grep "should route" # Single test by name
npm run lint && npm run format    # Lint and format
npm run typecheck                 # Type check
```

### Mobile App (React Native)

```bash
cd mobile-app
npm install                       # Install dependencies
npm run ios                       # Run iOS
npm run android                   # Run Android
npm test                          # Run all tests
npm test -- __tests__/CallScreen.test.tsx  # Single test file
npm run lint                      # Lint
```

### Web Dashboard (React)

```bash
cd web-dashboard
npm install                       # Install dependencies
npm run dev                       # Development server
npm run build                     # Production build
npm test                          # Run all tests
npm test -- src/components/Timeline.test.tsx  # Single test file
npm run lint && npm run format    # Lint and format
```

## Code Style Guidelines

### Python (Desktop Agent)
- **Formatter:** Ruff (line length 88)
- **Type hints:** Required for all function signatures
- **Docstrings:** Google style for public functions
- **Imports:** Group by stdlib, third-party, local (Ruff enforces)
- **Async:** Use `asyncio` for I/O operations
- **Naming:** `snake_case` for functions/variables, `PascalCase` for classes

### TypeScript/JavaScript (Server, Web, Mobile)
- **Formatter:** Prettier (printWidth: 100, singleQuote: true)
- **Linter:** ESLint with TypeScript rules
- **Types:** Strict TypeScript, no `any` without justification
- **Imports:** Named imports, absolute paths with aliases
- **Naming:** `camelCase` for functions/variables, `PascalCase` for components/classes
- **Async:** Use async/await over raw promises

### React Components
- **Functional components** with hooks (no class components)
- **Props:** Define interfaces, destructure in signature
- **State:** Use `useState`, `useReducer` for local; context/store for global
- **Effects:** Minimize dependencies, cleanup subscriptions

## Error Handling

### Python
```python
from loguru import logger

try:
    result = await search_files(query)
except FileNotFoundError as e:
    logger.warning(f"File not found: {e}")
    return []
except Exception as e:
    logger.error(f"Unexpected error in file search: {e}")
    raise
```

### TypeScript
```typescript
import { logger } from '@/lib/logger';

try {
  const result = await processCommand(transcript);
  return result;
} catch (error) {
  if (error instanceof ValidationError) {
    logger.warn('Invalid command', { error: error.message });
    return { error: 'Invalid command format' };
  }
  logger.error('Command processing failed', { error });
  throw error;
}
```

## Environment Variables

Required environment variables (use `.env` files, never commit):

```bash
GEMINI_API_KEY=
ELEVENLABS_API_KEY=
ELEVENLABS_VOICE_ID=
MONGODB_URI=
TWILIO_ACCOUNT_SID=
TWILIO_AUTH_TOKEN=
TWILIO_PHONE_NUMBER=
VULTR_SERVER_URL=
```

## API Design Conventions
- **WebSocket events:** `snake_case` (e.g., `search_files`, `voice_command`)
- **REST endpoints:** kebab-case paths, camelCase body fields
- **Response format:** `{ success: boolean, data?: T, error?: string }`

## Database Conventions
- **Collections:** Plural nouns (`users`, `conversations`, `contacts`)
- **Fields:** `camelCase`
- **Timestamps:** Always include `createdAt`, `updatedAt` as ISO strings
- **IDs:** Use MongoDB ObjectId, reference by `userId`, `conversationId`, etc.

## Git Conventions
- **Branch naming:** `feature/description`, `fix/description`, `chore/description`
- **Commits:** Conventional commits (`feat:`, `fix:`, `docs:`, `refactor:`, `test:`)
- **PR titles:** Same as conventional commits format

## Testing Guidelines
- Write tests for business logic and API endpoints
- Mock external services (Gemini, ElevenLabs, Twilio)
- Use descriptive test names: `test_search_files_returns_matching_extensions`
- Integration tests for WebSocket communication between components

## Security Notes
- Never log API keys or user credentials
- Sanitize user input before Gemini prompts
- Validate file paths to prevent directory traversal
- Use short-lived tokens for file sharing links
