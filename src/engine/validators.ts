/**
 * Computes base-2 Shannon entropy (bits per character) for secret detection.
 */
export function shannonEntropy(input: string): number {
  if (!input.length) return 0;
  const counts = new Map<string, number>();
  for (const ch of input) {
    counts.set(ch, (counts.get(ch) ?? 0) + 1);
  }
  let entropy = 0;
  const len = input.length;
  for (const count of counts.values()) {
    const p = count / len;
    entropy -= p * Math.log2(p);
  }
  return Number(entropy.toFixed(2));
}

/**
 * Validates payment card numbers using the standard Luhn mod-10 checksum.
 */
export function isValidLuhn(raw: string): boolean {
  const digits = raw.replace(/[\s-]/g, '');
  if (!/^\d{13,19}$/.test(digits)) return false;
  if (/^(\d)\1+$/.test(digits)) return false;

  let sum = 0;
  let doubleDigit = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let d = Number(digits[i]);
    if (doubleDigit) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
    doubleDigit = !doubleDigit;
  }
  return sum % 10 === 0;
}

/**
 * Validates International Bank Account Numbers (IBAN) via ISO 13616 MOD-97.
 */
export function isValidIban(raw: string): boolean {
  const cleaned = raw.replace(/\s+/g, '').toUpperCase();
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(cleaned)) return false;

  const rearranged = cleaned.slice(4) + cleaned.slice(0, 4);
  let remainder = 0;
  for (const ch of rearranged) {
    const code = ch.charCodeAt(0);
    if (code >= 48 && code <= 57) {
      remainder = (remainder * 10 + (code - 48)) % 97;
    } else {
      const expanded = code - 55; // A=10 .. Z=35
      remainder = (remainder * 100 + expanded) % 97;
    }
  }
  return remainder === 1;
}

/**
 * Heuristic check to prevent normal camelCase identifiers, URLs, or CSS classes
 * from triggering Shannon-entropy secret detection.
 */
export function isLikelySecretToken(
  token: string,
  minEntropy: number
): { match: boolean; entropy: number } {
  if (token.length < 18 || token.length > 160) {
    return { match: false, entropy: 0 };
  }
  // Skip standard placeholder tokens like [API_KEY_1]
  if (/^\[?[A-Z_]+_\d+\]?$/.test(token)) {
    return { match: false, entropy: 0 };
  }
  // Skip standard UUIDs (handled explicitly by Strict mode UUID rule)
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(token)) {
    return { match: false, entropy: 0 };
  }
  // Skip file paths or domain names with dots/slashes unless very long random tokens
  if ((token.includes('/') || token.includes('.')) && !/^[A-Za-z0-9+/=_-]+$/.test(token)) {
    return { match: false, entropy: 0 };
  }
  // Skip pure camelCase/PascalCase English code identifiers (no digits or symbols)
  if (/^[A-Za-z]+$/.test(token) && token.length < 32) {
    return { match: false, entropy: 0 };
  }
  // Must contain at least 2 distinct character classes (e.g. digits + letters)
  const hasLower = /[a-z]/.test(token);
  const hasUpper = /[A-Z]/.test(token);
  const hasDigit = /\d/.test(token);
  const hasSymbol = /[_+/=-]/.test(token);
  const classCount = [hasLower, hasUpper, hasDigit, hasSymbol].filter(Boolean).length;
  if (classCount < 2 || (!hasDigit && !hasSymbol)) {
    return { match: false, entropy: 0 };
  }

  const entropy = shannonEntropy(token);
  return { match: entropy >= minEntropy, entropy };
}
