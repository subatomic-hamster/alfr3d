import { Router, Request, Response } from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { v4 as uuidv4 } from 'uuid';
import config from '../config/index.js';
import logger from '../lib/logger.js';
import { jwtCheck, optionalAuth, getUserFromRequest } from '../middleware/auth.js';
import type { ApiResponse } from '../types/index.js';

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

// Ensure upload directory exists
const uploadDir = path.resolve(config.uploadDir);
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

// Configure multer for file uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const uniqueName = `${uuidv4()}-${file.originalname}`;
    cb(null, uniqueName);
  },
});

const upload = multer({
  storage,
  limits: {
    fileSize: config.maxFileSize,
  },
});

/**
 * POST /api/files/upload
 * Upload file (requires authentication)
 */
router.post('/upload', jwtCheck, upload.single('file'), (req: Request, res: Response) => {
  try {
    if (!req.file) {
      res.status(400).json({ success: false, error: 'No file provided' });
      return;
    }

    const authUser = getUserFromRequest(req);
    const fileUrl = `/api/files/download/${req.file.filename}`;

    const response: ApiResponse<{ url: string; filename: string; size: number }> = {
      success: true,
      data: {
        url: fileUrl,
        filename: req.file.originalname,
        size: req.file.size,
      },
    };

    logger.info(`File uploaded: ${req.file.filename}`, { 
      user: authUser?.auth0Id,
      originalName: req.file.originalname 
    });
    res.json(response);
  } catch (error) {
    logger.error('File upload error', serializeError(error));
    res.status(500).json({ success: false, error: 'Failed to upload file' });
  }
});

/**
 * GET /api/files/download/:filename
 * Download file (public access for shared files)
 */
router.get('/download/:filename', optionalAuth, (req: Request, res: Response) => {
  try {
    const filename = req.params.filename as string;
    const filePath = path.join(uploadDir, filename);

    if (!fs.existsSync(filePath)) {
      res.status(404).json({ success: false, error: 'File not found' });
      return;
    }

    res.download(filePath);
  } catch (error) {
    logger.error('File download error', serializeError(error));
    res.status(500).json({ success: false, error: 'Failed to download file' });
  }
});

/**
 * DELETE /api/files/:filename
 * Delete file (requires authentication)
 */
router.delete('/:filename', jwtCheck, (req: Request, res: Response) => {
  try {
    const filename = req.params.filename as string;
    const filePath = path.join(uploadDir, filename);

    if (!fs.existsSync(filePath)) {
      res.status(404).json({ success: false, error: 'File not found' });
      return;
    }

    const authUser = getUserFromRequest(req);
    
    fs.unlinkSync(filePath);
    logger.info(`File deleted: ${filename}`, { user: authUser?.auth0Id });
    res.json({ success: true });
  } catch (error) {
    logger.error('File delete error', serializeError(error));
    res.status(500).json({ success: false, error: 'Failed to delete file' });
  }
});

export default router;
