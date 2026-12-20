import { randomInt } from 'node:crypto';

// Crockford Base32 without I, L, O, U (same alphabet as Question.publicCode, PRD D.1).
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

/** 6-character user reference code for the bKash reference (PRD D.5). Caller retries on a unique violation. */
export function generateReferenceCode(): string {
  let out = '';
  for (let i = 0; i < 6; i++) out += ALPHABET[randomInt(ALPHABET.length)] as string;
  return out;
}

export const REFERENCE_CODE_PATTERN = /^[0-9A-HJKMNP-TV-Z]{6}$/;
