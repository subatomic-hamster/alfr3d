import { Router, Request, Response } from 'express';
import { User } from '../models/index.js';
import logger from '../lib/logger.js';
import type { ApiResponse, User as UserType } from '../types/index.js';

const router = Router();

// Get user by ID
router.get('/:userId', async (req: Request, res: Response) => {
  try {
    const { userId } = req.params;

    const user = await User.findById(userId).lean();

    if (!user) {
      res.status(404).json({ success: false, error: 'User not found' });
      return;
    }

    const response: ApiResponse<UserType> = {
      success: true,
      data: {
        id: user._id.toString(),
        email: user.email,
        name: user.name,
        phoneNumber: user.phoneNumber,
        createdAt: user.createdAt.toISOString(),
        updatedAt: user.updatedAt.toISOString(),
      },
    };

    res.json(response);
  } catch (error) {
    logger.error('Get user error', error);
    res.status(500).json({ success: false, error: 'Failed to get user' });
  }
});

// Create user
router.post('/', async (req: Request, res: Response) => {
  try {
    const { email, name, phoneNumber } = req.body;

    if (!email || !name) {
      res.status(400).json({ success: false, error: 'email and name required' });
      return;
    }

    // Check if user already exists
    const existing = await User.findOne({ email: email.toLowerCase() });
    if (existing) {
      res.status(409).json({ success: false, error: 'User already exists' });
      return;
    }

    const user = new User({
      email: email.toLowerCase(),
      name,
      phoneNumber,
    });

    await user.save();

    const response: ApiResponse<UserType> = {
      success: true,
      data: {
        id: user._id.toString(),
        email: user.email,
        name: user.name,
        phoneNumber: user.phoneNumber,
        createdAt: user.createdAt.toISOString(),
        updatedAt: user.updatedAt.toISOString(),
      },
    };

    res.status(201).json(response);
  } catch (error) {
    logger.error('Create user error', error);
    res.status(500).json({ success: false, error: 'Failed to create user' });
  }
});

// Update user
router.patch('/:userId', async (req: Request, res: Response) => {
  try {
    const { userId } = req.params;
    const { name, phoneNumber } = req.body;

    const update: Partial<UserType> = {};
    if (name) update.name = name;
    if (phoneNumber !== undefined) update.phoneNumber = phoneNumber;

    const user = await User.findByIdAndUpdate(userId, update, { new: true }).lean();

    if (!user) {
      res.status(404).json({ success: false, error: 'User not found' });
      return;
    }

    const response: ApiResponse<UserType> = {
      success: true,
      data: {
        id: user._id.toString(),
        email: user.email,
        name: user.name,
        phoneNumber: user.phoneNumber,
        createdAt: user.createdAt.toISOString(),
        updatedAt: user.updatedAt.toISOString(),
      },
    };

    res.json(response);
  } catch (error) {
    logger.error('Update user error', error);
    res.status(500).json({ success: false, error: 'Failed to update user' });
  }
});

// Get user by email (for login)
router.post('/lookup', async (req: Request, res: Response) => {
  try {
    const { email } = req.body;

    if (!email) {
      res.status(400).json({ success: false, error: 'email required' });
      return;
    }

    const user = await User.findOne({ email: email.toLowerCase() }).lean();

    if (!user) {
      res.status(404).json({ success: false, error: 'User not found' });
      return;
    }

    const response: ApiResponse<UserType> = {
      success: true,
      data: {
        id: user._id.toString(),
        email: user.email,
        name: user.name,
        phoneNumber: user.phoneNumber,
        createdAt: user.createdAt.toISOString(),
        updatedAt: user.updatedAt.toISOString(),
      },
    };

    res.json(response);
  } catch (error) {
    logger.error('Lookup user error', error);
    res.status(500).json({ success: false, error: 'Failed to lookup user' });
  }
});

export default router;
