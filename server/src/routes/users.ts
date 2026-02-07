import { Router, Request, Response } from 'express';
import { User } from '../models/index.js';
import logger from '../lib/logger.js';
import { isDatabaseConnected } from '../lib/database.js';
import { jwtCheck, getUserFromRequest, isAuth0Configured } from '../middleware/auth.js';
import type { ApiResponse, User as UserType } from '../types/index.js';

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
 * Helper to format user document to API response
 */
function formatUser(user: any): UserType {
  return {
    id: user._id.toString(),
    auth0Id: user.auth0Id,
    email: user.email,
    name: user.name,
    picture: user.picture,
    phoneNumber: user.phoneNumber,
    preferences: user.preferences,
    createdAt: user.createdAt.toISOString(),
    updatedAt: user.updatedAt.toISOString(),
  };
}

/**
 * GET /api/users/me
 * Get or create the current authenticated user
 * This is the primary endpoint for user authentication
 */
router.get('/me', jwtCheck, async (req: Request, res: Response) => {
  try {
    const authUser = getUserFromRequest(req);

    if (!authUser) {
      res.status(401).json({ success: false, error: 'Not authenticated' });
      return;
    }

    // If database is unavailable, return a stub user from Auth0 profile
    if (!isDatabaseConnected()) {
      logger.warn('Database unavailable - returning stub user from Auth0', { auth0Id: authUser.auth0Id });
      const stubUser: UserType = {
        id: authUser.auth0Id, // Use auth0Id as id when DB unavailable
        auth0Id: authUser.auth0Id,
        email: authUser.email || `${authUser.auth0Id}@placeholder.com`,
        name: authUser.name || 'User',
        picture: authUser.picture,
        preferences: { theme: 'dark', notifications: true },
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      res.json({ success: true, data: stubUser });
      return;
    }

    // Try to find existing user by auth0Id
    let user = await User.findOne({ auth0Id: authUser.auth0Id }).lean();

    if (!user) {
      // Create new user from Auth0 profile
      const newUser = new User({
        auth0Id: authUser.auth0Id,
        email: authUser.email || `${authUser.auth0Id}@placeholder.com`,
        name: authUser.name || 'User',
        picture: authUser.picture,
        preferences: {
          theme: 'dark',
          notifications: true,
        },
      });

      await newUser.save();
      user = await User.findOne({ auth0Id: authUser.auth0Id }).lean();
      logger.info('Created new user from Auth0', { auth0Id: authUser.auth0Id, email: authUser.email });
    } else {
      // Update user info from Auth0 if changed
      const updates: any = {};
      if (authUser.email && authUser.email !== user.email) {
        updates.email = authUser.email;
      }
      if (authUser.name && authUser.name !== user.name) {
        updates.name = authUser.name;
      }
      if (authUser.picture && authUser.picture !== user.picture) {
        updates.picture = authUser.picture;
      }

      if (Object.keys(updates).length > 0) {
        user = await User.findByIdAndUpdate(user._id, updates, { new: true }).lean();
        logger.info('Updated user from Auth0', { auth0Id: authUser.auth0Id, updates });
      }
    }

    const response: ApiResponse<UserType> = {
      success: true,
      data: formatUser(user),
    };

    res.json(response);
  } catch (error) {
    logger.error('Get current user error', serializeError(error));
    res.status(500).json({ success: false, error: 'Failed to get user' });
  }
});

/**
 * PATCH /api/users/me
 * Update the current authenticated user
 */
router.patch('/me', jwtCheck, requireDatabase, async (req: Request, res: Response) => {
  try {
    const authUser = getUserFromRequest(req);

    if (!authUser) {
      res.status(401).json({ success: false, error: 'Not authenticated' });
      return;
    }

    const { name, phoneNumber, preferences } = req.body;

    const update: any = {};
    if (name) update.name = name;
    if (phoneNumber !== undefined) update.phoneNumber = phoneNumber;
    if (preferences) {
      update.preferences = preferences;
    }

    const user = await User.findOneAndUpdate(
      { auth0Id: authUser.auth0Id },
      update,
      { new: true }
    ).lean();

    if (!user) {
      res.status(404).json({ success: false, error: 'User not found' });
      return;
    }

    const response: ApiResponse<UserType> = {
      success: true,
      data: formatUser(user),
    };

    res.json(response);
  } catch (error) {
    logger.error('Update user error', serializeError(error));
    res.status(500).json({ success: false, error: 'Failed to update user' });
  }
});

/**
 * DELETE /api/users/me
 * Delete the current authenticated user account
 */
router.delete('/me', jwtCheck, requireDatabase, async (req: Request, res: Response) => {
  try {
    const authUser = getUserFromRequest(req);

    if (!authUser) {
      res.status(401).json({ success: false, error: 'Not authenticated' });
      return;
    }

    const user = await User.findOneAndDelete({ auth0Id: authUser.auth0Id });

    if (!user) {
      res.status(404).json({ success: false, error: 'User not found' });
      return;
    }

    logger.info('Deleted user account', { auth0Id: authUser.auth0Id });

    res.json({ success: true });
  } catch (error) {
    logger.error('Delete user error', serializeError(error));
    res.status(500).json({ success: false, error: 'Failed to delete user' });
  }
});

// ============ Legacy endpoints (for backward compatibility) ============

/**
 * GET /api/users/:userId
 * Get user by MongoDB ID (requires auth)
 */
router.get('/:userId', jwtCheck, requireDatabase, async (req: Request, res: Response) => {
  try {
    const { userId } = req.params;

    const user = await User.findById(userId).lean();

    if (!user) {
      res.status(404).json({ success: false, error: 'User not found' });
      return;
    }

    // Check if the authenticated user is accessing their own data
    const authUser = getUserFromRequest(req);
    if (authUser && user.auth0Id !== authUser.auth0Id) {
      res.status(403).json({ success: false, error: 'Not authorized to access this user' });
      return;
    }

    const response: ApiResponse<UserType> = {
      success: true,
      data: formatUser(user),
    };

    res.json(response);
  } catch (error) {
    logger.error('Get user error', serializeError(error));
    res.status(500).json({ success: false, error: 'Failed to get user' });
  }
});

/**
 * POST /api/users
 * Create user - now requires authentication (creates/links with Auth0)
 */
router.post('/', jwtCheck, requireDatabase, async (req: Request, res: Response) => {
  try {
    const authUser = getUserFromRequest(req);
    const { email, name, phoneNumber } = req.body;

    if (!authUser) {
      res.status(401).json({ success: false, error: 'Authentication required' });
      return;
    }

    // Check if user already exists
    const existing = await User.findOne({ auth0Id: authUser.auth0Id });
    if (existing) {
      res.status(409).json({ success: false, error: 'User already exists' });
      return;
    }

    const user = new User({
      auth0Id: authUser.auth0Id,
      email: email?.toLowerCase() || authUser.email,
      name: name || authUser.name || 'User',
      phoneNumber,
      picture: authUser.picture,
      preferences: {
        theme: 'dark',
        notifications: true,
      },
    });

    await user.save();

    const response: ApiResponse<UserType> = {
      success: true,
      data: formatUser(user),
    };

    res.status(201).json(response);
  } catch (error) {
    logger.error('Create user error', serializeError(error));
    res.status(500).json({ success: false, error: 'Failed to create user' });
  }
});

/**
 * PATCH /api/users/:userId
 * Update user - requires auth and ownership
 */
router.patch('/:userId', jwtCheck, requireDatabase, async (req: Request, res: Response) => {
  try {
    const { userId } = req.params;
    const { name, phoneNumber, preferences } = req.body;

    // Verify ownership
    const authUser = getUserFromRequest(req);
    const existingUser = await User.findById(userId).lean();

    if (!existingUser) {
      res.status(404).json({ success: false, error: 'User not found' });
      return;
    }

    if (authUser && existingUser.auth0Id !== authUser.auth0Id) {
      res.status(403).json({ success: false, error: 'Not authorized to update this user' });
      return;
    }

    const update: any = {};
    if (name) update.name = name;
    if (phoneNumber !== undefined) update.phoneNumber = phoneNumber;
    if (preferences) update.preferences = preferences;

    const user = await User.findByIdAndUpdate(userId, update, { new: true }).lean();

    const response: ApiResponse<UserType> = {
      success: true,
      data: formatUser(user!),
    };

    res.json(response);
  } catch (error) {
    logger.error('Update user error', serializeError(error));
    res.status(500).json({ success: false, error: 'Failed to update user' });
  }
});

/**
 * POST /api/users/lookup
 * Get user by email - requires authentication
 */
router.post('/lookup', jwtCheck, requireDatabase, async (req: Request, res: Response) => {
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

    // Verify the authenticated user is looking up their own email
    const authUser = getUserFromRequest(req);
    if (authUser && user.auth0Id !== authUser.auth0Id) {
      res.status(403).json({ success: false, error: 'Not authorized to access this user' });
      return;
    }

    const response: ApiResponse<UserType> = {
      success: true,
      data: formatUser(user),
    };

    res.json(response);
  } catch (error) {
    logger.error('Lookup user error', serializeError(error));
    res.status(500).json({ success: false, error: 'Failed to lookup user' });
  }
});

export default router;
