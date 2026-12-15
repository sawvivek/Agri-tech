export class AppError extends Error {
  constructor(statusCode, code, message, details = null) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export function asyncHandler(fn) {
  return function wrapped(req, res, next) {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

export function safeLog(level, message, meta = {}) {
  const sanitized = {};
  for (const [key, val] of Object.entries(meta)) {
    if (/password|secret|token|key|cookie|auth/i.test(key)) {
      sanitized[key] = '[REDACTED]';
    } else {
      sanitized[key] = val;
    }
  }
  const line = JSON.stringify({
    ts: new Date().toISOString(),
    level,
    message,
    ...sanitized
  });
  if (level === 'error') {
    console.error(line);
  } else {
    console.log(line);
  }
}

export function errorMiddleware(err, req, res, _next) {
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({
      error: {
        code: err.code,
        message: err.message,
        details: err.details
      }
    });
  }

  if (err?.code === 'ECONNREFUSED' || err?.code === 'ER_ACCESS_DENIED_ERROR' || err?.code === 'PROTOCOL_CONNECTION_LOST') {
    safeLog('error', 'Database connection failure', { code: err.code, path: req.path });
    return res.status(503).json({
      error: {
        code: 'DB_UNAVAILABLE',
        message: 'MySQL database is not connected or credentials are incomplete. Please check setup instructions.'
      }
    });
  }

  safeLog('error', 'Unhandled request error', {
    path: req.path,
    method: req.method,
    code: err?.code || 'INTERNAL_ERROR',
    detail: err?.message
  });

  return res.status(500).json({
    error: {
      code: 'INTERNAL_ERROR',
      message: 'An unexpected server error occurred.'
    }
  });
}
