import { AppError } from '../utils/errors.js';

export function requireAuth(req, _res, next) {
  if (!req.session || !req.session.userId) {
    return next(new AppError(401, 'UNAUTHORIZED', 'Please sign in to access this farm workspace.'));
  }
  return next();
}
