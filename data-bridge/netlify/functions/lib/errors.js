export class HttpError extends Error {
  constructor(status, code, message) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    this.code = code;
  }
}

export function requireValue(condition, status, code, message) {
  if (!condition) throw new HttpError(status, code, message);
}
