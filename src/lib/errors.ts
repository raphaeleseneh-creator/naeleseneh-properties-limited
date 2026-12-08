import { ConvexError } from 'convex/values';

const AUTH_MESSAGES: Record<string, string> = {
  USER_NOT_FOUND: 'No password account uses this email yet. Create an account, or use Continue with Google.',
  INVALID_CREDENTIALS: 'That password is incorrect.',
  EMAIL_TAKEN: 'This email already has an account. Sign in instead.',
  EMAIL_NOT_FOUND: 'No password account uses this email.',
  PASSWORD_TOO_SHORT: 'Use a password with at least 8 characters.',
  RATE_LIMITED: 'Too many attempts. Wait a moment and try again.',
};

export function readableError(error: unknown): string {
  if (error instanceof ConvexError && typeof error.data === 'string') return error.data;
  if (error instanceof Error) {
    const serverMessage = error.message.match(/Uncaught Error:\s*([^\n]+)/)?.[1];
    return (serverMessage ?? error.message).replace(/\s+at handler.*$/, '');
  }
  if (typeof error === 'object' && error && 'error' in error) {
    const code = String((error as { error: unknown }).error);
    return AUTH_MESSAGES[code] ?? code.replaceAll('_', ' ').toLowerCase();
  }
  return 'Something went wrong. Please try again.';
}
