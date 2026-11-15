/**
 * Collision-resistant Document Identifiers & UUID Utilities
 */

export function generateUUID(): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  // Fallback RFC4122 v4 UUID generator
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export type DocumentPrefix = 'PUR' | 'SAL' | 'PAY' | 'REC' | 'EXP' | 'ADJ';

export function formatDocumentNumber(
  prefix: DocumentPrefix,
  deviceCode: string,
  sequenceNumber: number
): string {
  const sanitizedDevice = deviceCode.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 8) || 'PC01';
  const paddedSeq = sequenceNumber.toString().padStart(6, '0');
  return `${prefix}-${sanitizedDevice}-${paddedSeq}`;
}

export function parseDocumentNumber(docNo: string): {
  prefix: string;
  deviceCode: string;
  sequence: number;
} | null {
  const parts = docNo.split('-');
  if (parts.length !== 3) return null;
  const seq = parseInt(parts[2], 10);
  if (isNaN(seq)) return null;
  return {
    prefix: parts[0],
    deviceCode: parts[1],
    sequence: seq,
  };
}
