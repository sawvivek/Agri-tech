import express from 'express';
import multer from 'multer';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { asyncHandler, AppError } from '../utils/errors.js';
import { requireAuth } from '../middleware/authMiddleware.js';
import { validatePositiveInt } from '../utils/validation.js';
import {
  createCropHealthObservation,
  createLedgerTransaction,
  createOperationAndOptionalLedger,
  getOperationsAndLedger,
  updateLedgerTransaction
} from '../services/operationsLedgerService.js';
import { parseVoiceDiaryTranscript, synthesizeSpeechWithGroq, transcribeAudioWithGroq } from '../services/voiceService.js';
import { answerFarmerQuestion } from '../services/assistantService.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const uploadsDir = path.resolve(__dirname, '../../uploads');

const ALLOWED_IMAGE_MIME = new Set(['image/jpeg', 'image/png', 'image/webp', 'application/pdf']);

const receiptUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, uploadsDir),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname || '').toLowerCase().replace(/[^.a-z0-9]/g, '') || '.bin';
      cb(null, `${Date.now()}-${crypto.randomUUID().slice(0, 8)}${ext}`);
    }
  }),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_IMAGE_MIME.has(file.mimetype)) return cb(null, true);
    return cb(new AppError(400, 'INVALID_FILE_TYPE', 'Only JPEG, PNG, WEBP images or PDF files are allowed.'));
  }
});

const audioUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 }
});

export function createOperationsRouter({ db, env }) {
  const router = express.Router();
  router.use(requireAuth);

  router.get(
    '/',
    asyncHandler(async (req, res) => {
      const data = await getOperationsAndLedger(db, req.session.userId);
      res.json(data);
    })
  );

  router.post(
    '/operations',
    asyncHandler(async (req, res) => {
      const data = await createOperationAndOptionalLedger(db, req.session.userId, req.body || {});
      res.status(201).json(data);
    })
  );

  router.post(
    '/crop-health',
    asyncHandler(async (req, res) => {
      const data = await createCropHealthObservation(db, req.session.userId, req.body || {});
      res.status(201).json(data);
    })
  );

  router.post(
    '/ledger',
    asyncHandler(async (req, res) => {
      const data = await createLedgerTransaction(db, req.session.userId, req.body || {});
      res.status(201).json(data);
    })
  );

  router.put(
    '/ledger/:id',
    asyncHandler(async (req, res) => {
      const id = validatePositiveInt(req.params.id, 'transactionId');
      const data = await updateLedgerTransaction(db, req.session.userId, id, req.body || {});
      res.json(data);
    })
  );

  router.post(
    '/upload',
    receiptUpload.single('file'),
    asyncHandler(async (req, res) => {
      if (!req.file) throw new AppError(400, 'NO_FILE', 'Please select a file to upload.');
      res.status(201).json({ path: `/uploads/${req.file.filename}` });
    })
  );

  router.post(
    '/voice/transcribe',
    audioUpload.single('audio'),
    asyncHandler(async (req, res) => {
      if (!req.file) throw new AppError(400, 'NO_AUDIO', 'No audio recording was uploaded.');
      const stt = await transcribeAudioWithGroq({
        buffer: req.file.buffer,
        filename: req.file.originalname || 'diary.webm',
        mimeType: req.file.mimetype || 'audio/webm',
        language: req.body?.language || null,
        env
      });
      if (!stt.transcribed) {
        return res.status(200).json(stt);
      }
      const plots = await db.query('SELECT id, plot_name FROM plots WHERE user_id = ? AND is_archived = 0', [req.session.userId]);
      const cropAssignments = await db.query('SELECT plot_id, crop_name FROM crop_assignments WHERE user_id = ?', [req.session.userId]);
      const parsed = parseVoiceDiaryTranscript(stt.transcript, { plots, cropAssignments });
      return res.json({ ...stt, parsed });
    })
  );

  router.post(
    '/voice/speak',
    asyncHandler(async (req, res) => {
      const tts = await synthesizeSpeechWithGroq({
        text: req.body?.text,
        voice: req.body?.voice || 'troy',
        env
      });
      if (!tts.synthesized) {
        return res.status(200).json(tts);
      }
      res.set('Content-Type', tts.contentType);
      return res.send(tts.audioBuffer);
    })
  );

  router.post(
    '/voice/parse',
    asyncHandler(async (req, res) => {
      const transcript = req.body?.transcript || '';
      const plots = await db.query('SELECT id, plot_name FROM plots WHERE user_id = ? AND is_archived = 0', [req.session.userId]);
      const cropAssignments = await db.query('SELECT plot_id, crop_name FROM crop_assignments WHERE user_id = ?', [req.session.userId]);
      const parsed = parseVoiceDiaryTranscript(transcript, { plots, cropAssignments });
      res.json(parsed);
    })
  );

  router.post(
    '/assistant',
    asyncHandler(async (req, res) => {
      const reply = await answerFarmerQuestion(db, req.session.userId, {
        question: req.body?.question,
        language: req.body?.language || null,
        env
      });
      res.json(reply);
    })
  );

  return router;
}
