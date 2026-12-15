import express from 'express';
import { asyncHandler } from '../utils/errors.js';
import { requireAuth } from '../middleware/authMiddleware.js';
import { validatePositiveInt } from '../utils/validation.js';
import {
  dismissNotification,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  updateNotificationPreferences
} from '../services/notificationService.js';

export function createNotificationRouter({ db }) {
  const router = express.Router();
  router.use(requireAuth);

  router.get(
    '/',
    asyncHandler(async (req, res) => {
      const data = await listNotifications(db, req.session.userId);
      res.json(data);
    })
  );

  router.post(
    '/:id/read',
    asyncHandler(async (req, res) => {
      const id = validatePositiveInt(req.params.id, 'notificationId');
      await markNotificationRead(db, req.session.userId, id);
      const data = await listNotifications(db, req.session.userId);
      res.json(data);
    })
  );

  router.post(
    '/read-all',
    asyncHandler(async (req, res) => {
      await markAllNotificationsRead(db, req.session.userId);
      const data = await listNotifications(db, req.session.userId);
      res.json(data);
    })
  );

  router.post(
    '/:id/dismiss',
    asyncHandler(async (req, res) => {
      const id = validatePositiveInt(req.params.id, 'notificationId');
      await dismissNotification(db, req.session.userId, id);
      const data = await listNotifications(db, req.session.userId);
      res.json(data);
    })
  );

  router.put(
    '/preferences',
    asyncHandler(async (req, res) => {
      const data = await updateNotificationPreferences(db, req.session.userId, req.body || {});
      res.json(data);
    })
  );

  return router;
}
