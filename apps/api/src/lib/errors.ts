/** Errors carry an Arabic message for the shopper and a machine code for logs. */
export class HttpError extends Error {
  readonly statusCode: number;
  readonly code: string;

  constructor(statusCode: number, message: string, code = "REQUEST_FAILED") {
    super(message);
    this.name = "HttpError";
    this.statusCode = statusCode;
    this.code = code;
  }
}

export const badRequest = (message: string, code = "BAD_REQUEST") =>
  new HttpError(400, message, code);

export const unauthorized = (
  message = "الجلسة انتهت، سجّلي الدخول من جديد",
  code = "UNAUTHORIZED",
) => new HttpError(401, message, code);

export const forbidden = (
  message = "لا تملك هذه الصلاحية",
  code = "FORBIDDEN",
) => new HttpError(403, message, code);

export const notFound = (message = "غير موجود", code = "NOT_FOUND") =>
  new HttpError(404, message, code);

export const conflict = (message: string, code = "CONFLICT") =>
  new HttpError(409, message, code);

export const tooMany = (
  message = "محاولات كثيرة، انتظري قليلًا",
  code = "TOO_MANY_REQUESTS",
) => new HttpError(429, message, code);
