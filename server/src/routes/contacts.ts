import { Router, Request, Response } from 'express';
import { Contact, User } from '../models/index.js';
import logger from '../lib/logger.js';
import { isDatabaseConnected } from '../lib/database.js';
import { jwtCheck, getUserFromRequest } from '../middleware/auth.js';
import type { ApiResponse, Contact as ContactType, FaceMatchResult } from '../types/index.js';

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
      error: 'Database unavailable. Please try again later.',
    });
    return;
  }
  next();
}

/**
 * Helper to format contact document to API response
 */
function formatContact(contact: any): ContactType {
  return {
    id: contact._id.toString(),
    userId: contact.userId.toString(),
    name: contact.name,
    relationship: contact.relationship,
    notes: contact.notes,
    faceDescriptors: contact.faceDescriptors.map((fd: any) => ({
      descriptor: fd.descriptor,
      capturedAt: fd.capturedAt.toISOString(),
      confidence: fd.confidence,
      imageUrl: fd.imageUrl,
    })),
    lastSeenAt: contact.lastSeenAt?.toISOString(),
    seenCount: contact.seenCount,
    metadata: contact.metadata,
    createdAt: contact.createdAt.toISOString(),
    updatedAt: contact.updatedAt.toISOString(),
  };
}

/**
 * Calculate Euclidean distance between two face descriptors
 */
function euclideanDistance(a: number[], b: number[]): number {
  if (a.length !== b.length) {
    throw new Error('Descriptors must have same length');
  }
  let sum = 0;
  for (let i = 0; i < a.length; i++) {
    sum += (a[i] - b[i]) ** 2;
  }
  return Math.sqrt(sum);
}

/**
 * GET /api/contacts
 * Get all contacts for the authenticated user
 */
router.get('/', jwtCheck, requireDatabase, async (req: Request, res: Response) => {
  try {
    const authUser = getUserFromRequest(req);

    if (!authUser) {
      res.status(401).json({ success: false, error: 'Not authenticated' });
      return;
    }

    // Get user from database to get MongoDB _id
    const user = await User.findOne({ auth0Id: authUser.auth0Id }).lean();
    if (!user) {
      res.status(404).json({ success: false, error: 'User not found' });
      return;
    }

    const { relationship, search, limit = 50, skip = 0 } = req.query;

    // Build query
    const query: any = { userId: user._id };
    if (relationship) {
      query.relationship = relationship;
    }
    if (search) {
      query.name = { $regex: search, $options: 'i' };
    }

    const contacts = await Contact.find(query)
      .sort({ lastSeenAt: -1, name: 1 })
      .skip(Number(skip))
      .limit(Number(limit))
      .lean();

    const total = await Contact.countDocuments(query);

    const response: ApiResponse<{ contacts: ContactType[]; total: number }> = {
      success: true,
      data: {
        contacts: contacts.map(formatContact),
        total,
      },
    };

    res.json(response);
  } catch (error) {
    logger.error('Get contacts error', serializeError(error));
    res.status(500).json({ success: false, error: 'Failed to get contacts' });
  }
});

/**
 * GET /api/contacts/:contactId
 * Get a specific contact
 */
router.get('/:contactId', jwtCheck, requireDatabase, async (req: Request, res: Response) => {
  try {
    const authUser = getUserFromRequest(req);

    if (!authUser) {
      res.status(401).json({ success: false, error: 'Not authenticated' });
      return;
    }

    const user = await User.findOne({ auth0Id: authUser.auth0Id }).lean();
    if (!user) {
      res.status(404).json({ success: false, error: 'User not found' });
      return;
    }

    const { contactId } = req.params;
    const contact = await Contact.findOne({ _id: contactId, userId: user._id }).lean();

    if (!contact) {
      res.status(404).json({ success: false, error: 'Contact not found' });
      return;
    }

    const response: ApiResponse<ContactType> = {
      success: true,
      data: formatContact(contact),
    };

    res.json(response);
  } catch (error) {
    logger.error('Get contact error', serializeError(error));
    res.status(500).json({ success: false, error: 'Failed to get contact' });
  }
});

/**
 * POST /api/contacts
 * Create a new contact
 */
router.post('/', jwtCheck, requireDatabase, async (req: Request, res: Response) => {
  try {
    const authUser = getUserFromRequest(req);

    if (!authUser) {
      res.status(401).json({ success: false, error: 'Not authenticated' });
      return;
    }

    const user = await User.findOne({ auth0Id: authUser.auth0Id }).lean();
    if (!user) {
      res.status(404).json({ success: false, error: 'User not found' });
      return;
    }

    const { name, relationship, notes, faceDescriptor, metadata } = req.body;

    if (!name) {
      res.status(400).json({ success: false, error: 'Name is required' });
      return;
    }

    const contactData: any = {
      userId: user._id,
      name,
      relationship,
      notes,
      metadata,
      faceDescriptors: [],
      seenCount: 0,
    };

    // Add initial face descriptor if provided
    if (faceDescriptor && Array.isArray(faceDescriptor.descriptor)) {
      if (faceDescriptor.descriptor.length !== 128) {
        res.status(400).json({ success: false, error: 'Face descriptor must be 128-dimensional' });
        return;
      }
      contactData.faceDescriptors.push({
        descriptor: faceDescriptor.descriptor,
        capturedAt: new Date(),
        confidence: faceDescriptor.confidence || 0.9,
        imageUrl: faceDescriptor.imageUrl,
      });
    }

    const contact = new Contact(contactData);
    await contact.save();

    logger.info('Created new contact', { userId: user._id, contactName: name });

    const response: ApiResponse<ContactType> = {
      success: true,
      data: formatContact(contact),
    };

    res.status(201).json(response);
  } catch (error) {
    logger.error('Create contact error', serializeError(error));
    res.status(500).json({ success: false, error: 'Failed to create contact' });
  }
});

/**
 * PATCH /api/contacts/:contactId
 * Update a contact
 */
router.patch('/:contactId', jwtCheck, requireDatabase, async (req: Request, res: Response) => {
  try {
    const authUser = getUserFromRequest(req);

    if (!authUser) {
      res.status(401).json({ success: false, error: 'Not authenticated' });
      return;
    }

    const user = await User.findOne({ auth0Id: authUser.auth0Id }).lean();
    if (!user) {
      res.status(404).json({ success: false, error: 'User not found' });
      return;
    }

    const { contactId } = req.params;
    const { name, relationship, notes, metadata } = req.body;

    const update: any = {};
    if (name) update.name = name;
    if (relationship !== undefined) update.relationship = relationship;
    if (notes !== undefined) update.notes = notes;
    if (metadata) update.metadata = metadata;

    const contact = await Contact.findOneAndUpdate(
      { _id: contactId, userId: user._id },
      update,
      { new: true }
    ).lean();

    if (!contact) {
      res.status(404).json({ success: false, error: 'Contact not found' });
      return;
    }

    const response: ApiResponse<ContactType> = {
      success: true,
      data: formatContact(contact),
    };

    res.json(response);
  } catch (error) {
    logger.error('Update contact error', serializeError(error));
    res.status(500).json({ success: false, error: 'Failed to update contact' });
  }
});

/**
 * DELETE /api/contacts/:contactId
 * Delete a contact
 */
router.delete('/:contactId', jwtCheck, requireDatabase, async (req: Request, res: Response) => {
  try {
    const authUser = getUserFromRequest(req);

    if (!authUser) {
      res.status(401).json({ success: false, error: 'Not authenticated' });
      return;
    }

    const user = await User.findOne({ auth0Id: authUser.auth0Id }).lean();
    if (!user) {
      res.status(404).json({ success: false, error: 'User not found' });
      return;
    }

    const { contactId } = req.params;
    const contact = await Contact.findOneAndDelete({ _id: contactId, userId: user._id });

    if (!contact) {
      res.status(404).json({ success: false, error: 'Contact not found' });
      return;
    }

    logger.info('Deleted contact', { userId: user._id, contactId });

    res.json({ success: true });
  } catch (error) {
    logger.error('Delete contact error', serializeError(error));
    res.status(500).json({ success: false, error: 'Failed to delete contact' });
  }
});

/**
 * POST /api/contacts/:contactId/face
 * Add a face descriptor to an existing contact
 */
router.post('/:contactId/face', jwtCheck, requireDatabase, async (req: Request, res: Response) => {
  try {
    const authUser = getUserFromRequest(req);

    if (!authUser) {
      res.status(401).json({ success: false, error: 'Not authenticated' });
      return;
    }

    const user = await User.findOne({ auth0Id: authUser.auth0Id }).lean();
    if (!user) {
      res.status(404).json({ success: false, error: 'User not found' });
      return;
    }

    const { contactId } = req.params;
    const { descriptor, confidence, imageUrl } = req.body;

    if (!descriptor || !Array.isArray(descriptor) || descriptor.length !== 128) {
      res.status(400).json({ success: false, error: 'Valid 128-dimensional descriptor required' });
      return;
    }

    const contact = await Contact.findOneAndUpdate(
      { _id: contactId, userId: user._id },
      {
        $push: {
          faceDescriptors: {
            descriptor,
            capturedAt: new Date(),
            confidence: confidence || 0.9,
            imageUrl,
          },
        },
      },
      { new: true }
    ).lean();

    if (!contact) {
      res.status(404).json({ success: false, error: 'Contact not found' });
      return;
    }

    logger.info('Added face descriptor to contact', { userId: user._id, contactId });

    const response: ApiResponse<ContactType> = {
      success: true,
      data: formatContact(contact),
    };

    res.json(response);
  } catch (error) {
    logger.error('Add face descriptor error', serializeError(error));
    res.status(500).json({ success: false, error: 'Failed to add face descriptor' });
  }
});

/**
 * DELETE /api/contacts/:contactId/face/:faceIndex
 * Remove a face descriptor from a contact
 */
router.delete(
  '/:contactId/face/:faceIndex',
  jwtCheck,
  requireDatabase,
  async (req: Request, res: Response) => {
    try {
      const authUser = getUserFromRequest(req);

      if (!authUser) {
        res.status(401).json({ success: false, error: 'Not authenticated' });
        return;
      }

      const user = await User.findOne({ auth0Id: authUser.auth0Id }).lean();
      if (!user) {
        res.status(404).json({ success: false, error: 'User not found' });
        return;
      }

      const { contactId, faceIndex } = req.params;
      const index = parseInt(String(faceIndex), 10);

      if (isNaN(index) || index < 0) {
        res.status(400).json({ success: false, error: 'Invalid face index' });
        return;
      }

      const contact = await Contact.findOne({ _id: contactId, userId: user._id });

      if (!contact) {
        res.status(404).json({ success: false, error: 'Contact not found' });
        return;
      }

      if (index >= contact.faceDescriptors.length) {
        res.status(400).json({ success: false, error: 'Face index out of range' });
        return;
      }

      contact.faceDescriptors.splice(index, 1);
      await contact.save();

      logger.info('Removed face descriptor from contact', { userId: user._id, contactId, faceIndex: index });

      const response: ApiResponse<ContactType> = {
        success: true,
        data: formatContact(contact),
      };

      res.json(response);
    } catch (error) {
      logger.error('Remove face descriptor error', serializeError(error));
      res.status(500).json({ success: false, error: 'Failed to remove face descriptor' });
    }
  }
);

/**
 * POST /api/contacts/match
 * Find matching contacts for a given face descriptor
 */
router.post('/match', jwtCheck, requireDatabase, async (req: Request, res: Response) => {
  try {
    const authUser = getUserFromRequest(req);

    if (!authUser) {
      res.status(401).json({ success: false, error: 'Not authenticated' });
      return;
    }

    const user = await User.findOne({ auth0Id: authUser.auth0Id }).lean();
    if (!user) {
      res.status(404).json({ success: false, error: 'User not found' });
      return;
    }

    const { descriptor, threshold = 0.6, limit = 5 } = req.body;

    if (!descriptor || !Array.isArray(descriptor) || descriptor.length !== 128) {
      res.status(400).json({ success: false, error: 'Valid 128-dimensional descriptor required' });
      return;
    }

    // Get all contacts with face descriptors
    const contacts = await Contact.find({
      userId: user._id,
      'faceDescriptors.0': { $exists: true },
    }).lean();

    // Calculate distances and find matches
    const matches: FaceMatchResult[] = [];

    for (const contact of contacts) {
      let bestDistance = Infinity;

      // Find the best matching descriptor for this contact
      for (const fd of contact.faceDescriptors) {
        const distance = euclideanDistance(descriptor, fd.descriptor);
        if (distance < bestDistance) {
          bestDistance = distance;
        }
      }

      // Only include if below threshold
      // face-api.js typically uses 0.6 as threshold (lower = more similar)
      if (bestDistance < threshold) {
        // Convert distance to confidence score (0.6 threshold -> 0% confidence, 0 distance -> 100%)
        const confidence = Math.max(0, Math.min(1, 1 - bestDistance / threshold));

        matches.push({
          contact: formatContact(contact),
          distance: bestDistance,
          confidence,
        });
      }
    }

    // Sort by distance (best matches first) and limit
    matches.sort((a, b) => a.distance - b.distance);
    const topMatches = matches.slice(0, Number(limit));

    const response: ApiResponse<{ matches: FaceMatchResult[]; searched: number }> = {
      success: true,
      data: {
        matches: topMatches,
        searched: contacts.length,
      },
    };

    res.json(response);
  } catch (error) {
    logger.error('Match faces error', serializeError(error));
    res.status(500).json({ success: false, error: 'Failed to match faces' });
  }
});

/**
 * POST /api/contacts/:contactId/seen
 * Record that a contact was seen (updates lastSeenAt and increments seenCount)
 */
router.post('/:contactId/seen', jwtCheck, requireDatabase, async (req: Request, res: Response) => {
  try {
    const authUser = getUserFromRequest(req);

    if (!authUser) {
      res.status(401).json({ success: false, error: 'Not authenticated' });
      return;
    }

    const user = await User.findOne({ auth0Id: authUser.auth0Id }).lean();
    if (!user) {
      res.status(404).json({ success: false, error: 'User not found' });
      return;
    }

    const { contactId } = req.params;

    const contact = await Contact.findOneAndUpdate(
      { _id: contactId, userId: user._id },
      {
        $set: { lastSeenAt: new Date() },
        $inc: { seenCount: 1 },
      },
      { new: true }
    ).lean();

    if (!contact) {
      res.status(404).json({ success: false, error: 'Contact not found' });
      return;
    }

    const response: ApiResponse<ContactType> = {
      success: true,
      data: formatContact(contact),
    };

    res.json(response);
  } catch (error) {
    logger.error('Record contact seen error', serializeError(error));
    res.status(500).json({ success: false, error: 'Failed to record contact seen' });
  }
});

export default router;
