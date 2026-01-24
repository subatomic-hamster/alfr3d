import { Router, Request, Response } from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { v4 as uuidv4 } from 'uuid';
import config from '../config/index.js';
import logger from '../lib/logger.js';
import type { ApiResponse } from '../types/index.js';

const router = Router();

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

// Upload file
router.post('/upload', upload.single('file'), (req: Request, res: Response) => {
  try {
    if (!req.file) {
      res.status(400).json({ success: false, error: 'No file provided' });
      return;
    }

    const fileUrl = `/api/files/download/${req.file.filename}`;

    const response: ApiResponse<{ url: string; filename: string; size: number }> = {
      success: true,
      data: {
        url: fileUrl,
        filename: req.file.originalname,
        size: req.file.size,
      },
    };

    logger.info(`File uploaded: ${req.file.filename}`);
    res.json(response);
  } catch (error) {
    logger.error('File upload error', error);
    res.status(500).json({ success: false, error: 'Failed to upload file' });
  }
});

// Download file
router.get('/download/:filename', (req: Request, res: Response) => {
  try {
    const filename = req.params.filename as string;
    const filePath = path.join(uploadDir, filename);

    if (!fs.existsSync(filePath)) {
      res.status(404).json({ success: false, error: 'File not found' });
      return;
    }

    res.download(filePath);
  } catch (error) {
    logger.error('File download error', error);
    res.status(500).json({ success: false, error: 'Failed to download file' });
  }
});

// Delete file
router.delete('/:filename', (req: Request, res: Response) => {
  try {
    const filename = req.params.filename as string;
    const filePath = path.join(uploadDir, filename);

    if (!fs.existsSync(filePath)) {
      res.status(404).json({ success: false, error: 'File not found' });
      return;
    }

    fs.unlinkSync(filePath);
    logger.info(`File deleted: ${filename}`);
    res.json({ success: true });
  } catch (error) {
    logger.error('File delete error', error);
    res.status(500).json({ success: false, error: 'Failed to delete file' });
  }
});

export default router;
