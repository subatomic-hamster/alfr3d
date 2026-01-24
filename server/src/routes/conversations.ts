import { Router, Request, Response } from 'express';
import { Conversation, User } from '../models/index.js';
import logger from '../lib/logger.js';
import type { ApiResponse, Conversation as ConversationType } from '../types/index.js';

const router = Router();

// Get all conversations for a user
router.get('/:userId', async (req: Request, res: Response) => {
  try {
    const { userId } = req.params;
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
    logger.error('Get conversations error', error);
    res.status(500).json({ success: false, error: 'Failed to get conversations' });
  }
});

// Get single conversation
router.get('/:userId/:conversationId', async (req: Request, res: Response) => {
  try {
    const { userId, conversationId } = req.params;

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
    logger.error('Get conversation error', error);
    res.status(500).json({ success: false, error: 'Failed to get conversation' });
  }
});

// Create new conversation
router.post('/', async (req: Request, res: Response) => {
  try {
    const { userId, source = 'web' } = req.body;

    if (!userId) {
      res.status(400).json({ success: false, error: 'userId required' });
      return;
    }

    const conversation = new Conversation({
      userId,
      title: 'New Conversation',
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
    logger.error('Create conversation error', error);
    res.status(500).json({ success: false, error: 'Failed to create conversation' });
  }
});

// Delete conversation
router.delete('/:userId/:conversationId', async (req: Request, res: Response) => {
  try {
    const { userId, conversationId } = req.params;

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
    logger.error('Delete conversation error', error);
    res.status(500).json({ success: false, error: 'Failed to delete conversation' });
  }
});

export default router;
