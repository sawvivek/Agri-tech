export class ApiError extends Error {
  constructor(status, code, message, details = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export async function apiRequest(path, { method = 'GET', body = null, isFormData = false } = {}) {
  const options = {
    method,
    credentials: 'include',
    headers: {}
  };

  if (body !== null && !isFormData) {
    options.headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(body);
  } else if (body !== null && isFormData) {
    options.body = body;
  }

  let response;
  try {
    response = await fetch(path, options);
  } catch (_networkErr) {
    throw new ApiError(0, 'NETWORK_UNAVAILABLE', 'Cannot reach the local backend server. Check that Express is running.');
  }

  const contentType = response.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await response.json() : null;

  if (!response.ok) {
    const errObj = data?.error || {};
    throw new ApiError(
      response.status,
      errObj.code || 'REQUEST_FAILED',
      errObj.message || `Request failed with status ${response.status}`,
      errObj.details || data
    );
  }

  return data;
}
