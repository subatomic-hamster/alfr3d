import { Router, Request, Response } from 'express';
import { Conversation, User } from '../models/index.js';
import logger from '../lib/logger.js';
import { isDatabaseConnected } from '../lib/database.js';
import { jwtCheck, getUserFromRequest } from '../middleware/auth.js';
import type { ApiResponse, Conversation as ConversationType } from '../types/index.js';

const router = Router();

/**
 * Helper to serialize error for logging
 */
function serializeError(error: unknown): { message: string; name?: string } {
  if (error instanceof Error) {
    return { message: error.message, name: error.name };
  }
  return { message: String(error) };
}

/**
 * Middleware to check database availability
 */
function requireDatabase(req: Request, res: Response, next: () => void) {
  if (!isDatabaseConnected()) {
    res.status(503).json({ 
      success: false, 
      error: 'Database unavailable. Please try again later.' 
    });
    return;
  }
  next();
}

/**
 * Helper to get user's MongoDB ID from Auth0 ID
 */
async function getUserIdFromAuth(req: Request): Promise<string | null> {
  const authUser = getUserFromRequest(req);
  if (!authUser) return null;

  const user = await User.findOne({ auth0Id: authUser.auth0Id }).lean();
  return user?._id.toString() || null;
}

/**
 * GET /api/conversations
 * Get all conversations for the authenticated user
 */
router.get('/', jwtCheck, requireDatabase, async (req: Request, res: Response) => {
  try {
    const userId = await getUserIdFromAuth(req);
    if (!userId) {
      res.status(401).json({ success: false, error: 'Not authenticated' });
      return;
    }

    const { limit = 20, offset = 0 } = req.query;

    const conversations = await Conversation.find({ userId })
      .sort({ startedAt: -1 })
      .skip(Number(offset))
      .limit(Number(limit))
      .lean();

    const response: ApiResponse<ConversationType[]> = {
      success: true,
      data: conversations.map((c) => ({
        id: c._id.toString(),
        userId: c.userId.toString(),
        title: c.title,
        summary: c.summary,
        messages: c.messages.map((m) => ({
          id: m.id,
          conversationId: c._id.toString(),
          role: m.role,
          content: m.content,
          timestamp: m.timestamp.toISOString(),
          metadata: m.metadata,
        })),
        startedAt: c.startedAt.toISOString(),
        endedAt: c.endedAt?.toISOString(),
        source: c.source,
      })),
    };

    res.json(response);
  } catch (error) {
    logger.error('Get conversations error', serializeError(error));
    res.status(500).json({ success: false, error: 'Failed to get conversations' });
  }
});

/**
 * GET /api/conversations/:conversationId
 * Get single conversation (requires ownership)
 */
router.get('/:conversationId', jwtCheck, requireDatabase, async (req: Request, res: Response) => {
  try {
    const userId = await getUserIdFromAuth(req);
    if (!userId) {
      res.status(401).json({ success: false, error: 'Not authenticated' });
      return;
    }

    const { conversationId } = req.params;

    const conversation = await Conversation.findOne({
      _id: conversationId,
      userId,
    }).lean();

    if (!conversation) {
      res.status(404).json({ success: false, error: 'Conversation not found' });
      return;
    }

    const response: ApiResponse<ConversationType> = {
      success: true,
      data: {
        id: conversation._id.toString(),
        userId: conversation.userId.toString(),
        title: conversation.title,
        summary: conversation.summary,
        messages: conversation.messages.map((m) => ({
          id: m.id,
          conversationId: conversation._id.toString(),
          role: m.role,
          content: m.content,
          timestamp: m.timestamp.toISOString(),
          metadata: m.metadata,
        })),
        startedAt: conversation.startedAt.toISOString(),
        endedAt: conversation.endedAt?.toISOString(),
        source: conversation.source,
      },
    };

    res.json(response);
  } catch (error) {
    logger.error('Get conversation error', serializeError(error));
    res.status(500).json({ success: false, error: 'Failed to get conversation' });
  }
});

/**
 * POST /api/conversations
 * Create new conversation for authenticated user
 */
router.post('/', jwtCheck, requireDatabase, async (req: Request, res: Response) => {
  try {
    const userId = await getUserIdFromAuth(req);
    if (!userId) {
      res.status(401).json({ success: false, error: 'Not authenticated' });
      return;
    }

    const { source = 'web', title } = req.body;

    const conversation = new Conversation({
      userId,
      title: title || 'New Conversation',
      messages: [],
      source,
      startedAt: new Date(),
    });

    await conversation.save();

    const response: ApiResponse<ConversationType> = {
      success: true,
      data: {
        id: conversation._id.toString(),
        userId: conversation.userId.toString(),
        title: conversation.title,
        summary: conversation.summary,
        messages: [],
        startedAt: conversation.startedAt.toISOString(),
        endedAt: undefined,
        source: conversation.source,
      },
    };

    res.status(201).json(response);
  } catch (error) {
    logger.error('Create conversation error', serializeError(error));
    res.status(500).json({ success: false, error: 'Failed to create conversation' });
  }
});

/**
 * DELETE /api/conversations/:conversationId
 * Delete conversation (requires ownership)
 */
router.delete('/:conversationId', jwtCheck, requireDatabase, async (req: Request, res: Response) => {
  try {
    const userId = await getUserIdFromAuth(req);
    if (!userId) {
      res.status(401).json({ success: false, error: 'Not authenticated' });
      return;
    }

    const { conversationId } = req.params;

    const result = await Conversation.deleteOne({
      _id: conversationId,
      userId,
    });

    if (result.deletedCount === 0) {
      res.status(404).json({ success: false, error: 'Conversation not found' });
      return;
    }

    res.json({ success: true });
  } catch (error) {
    logger.error('Delete conversation error', serializeError(error));
    res.status(500).json({ success: false, error: 'Failed to delete conversation' });
  }
});

// ============ Legacy endpoints (for backward compatibility) ============

/**
 * GET /api/conversations/user/:userId
 * Get all conversations for a specific user (legacy - requires auth)
 */
router.get('/user/:userId', jwtCheck, requireDatabase, async (req: Request, res: Response) => {
  try {
    const authUserId = await getUserIdFromAuth(req);
    const { userId } = req.params;

    // Verify ownership
    if (authUserId !== userId) {
      res.status(403).json({ success: false, error: 'Not authorized' });
      return;
    }

    const { limit = 20, offset = 0 } = req.query;

    const conversations = await Conversation.find({ userId })
      .sort({ startedAt: -1 })
      .skip(Number(offset))
      .limit(Number(limit))
      .lean();

    const response: ApiResponse<ConversationType[]> = {
      success: true,
      data: conversations.map((c) => ({
        id: c._id.toString(),
        userId: c.userId.toString(),
        title: c.title,
        summary: c.summary,
        messages: c.messages.map((m) => ({
          id: m.id,
          conversationId: c._id.toString(),
          role: m.role,
          content: m.content,
          timestamp: m.timestamp.toISOString(),
          metadata: m.metadata,
        })),
        startedAt: c.startedAt.toISOString(),
        endedAt: c.endedAt?.toISOString(),
        source: c.source,
      })),
    };

    res.json(response);
  } catch (error) {
    logger.error('Get conversations error', serializeError(error));
    res.status(500).json({ success: false, error: 'Failed to get conversations' });
  }
});

export default router;
