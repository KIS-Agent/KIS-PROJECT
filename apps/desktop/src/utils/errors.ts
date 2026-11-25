/**
 * Utility to parse, clean, and format application errors into simple, professional English.
 * Strips technical Electron IPC error wrappers like:
 * "Error invoking remote method 'auth:login': Error: Invalid username or password"
 */
export function formatErrorMessage(err: any): string {
  if (!err) return 'An unexpected error occurred. Please try again.';

  let raw = '';
  if (typeof err === 'string') {
    raw = err;
  } else if (err.message && typeof err.message === 'string') {
    raw = err.message;
  } else {
    raw = String(err);
  }

  // Strip Electron IPC wrapper prefixes:
  // e.g. "Error invoking remote method 'auth:login': Error: ..."
  let cleaned = raw.replace(/^Error invoking remote method '[^']+':\s*/i, '');

  // Strip repeated "Error: " prefixes
  while (/^Error:\s*/i.test(cleaned)) {
    cleaned = cleaned.replace(/^Error:\s*/i, '');
  }

  cleaned = cleaned.trim();

  // Known friendly translations
  const lower = cleaned.toLowerCase();

  if (
    lower.includes('invalid username or password') ||
    lower.includes('invalid credentials') ||
    lower.includes('bad credentials')
  ) {
    return 'Username or password was incorrect. Please check your credentials and try again.';
  }

  if (lower.includes('account suspended') || lower.includes('inactive')) {
    return 'This account is deactivated or suspended. Please contact an administrator.';
  }

  if (lower.includes('username') && (lower.includes('already exists') || lower.includes('already in use'))) {
    return 'This username is already taken. Please choose a different username.';
  }

  if (lower.includes('cannot delete') && lower.includes('administrator')) {
    return 'Cannot delete the only remaining Administrator account.';
  }

  if (lower.includes('network') || lower.includes('failed to fetch') || lower.includes('econnrefused')) {
    return 'Unable to reach the server. Please check your network connection and server settings.';
  }

  if (lower.includes('sqlite_constraint') || lower.includes('unique constraint')) {
    return 'A record with these details already exists. Please check your input.';
  }

  // If after stripping it's empty, provide fallback
  if (!cleaned) {
    return 'An unexpected error occurred. Please try again.';
  }

  // Ensure first character is uppercase
  cleaned = cleaned.charAt(0).toUpperCase() + cleaned.slice(1);

  // Ensure sentence ends with punctuation
  if (!cleaned.endsWith('.') && !cleaned.endsWith('!') && !cleaned.endsWith('?')) {
    cleaned += '.';
  }

  return cleaned;
}
