import type { RestoreResult, RestoreSegment, VaultEntry } from './types';

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Restores masked Stunt Double tokens in an AI response back to original raw values.
 * Handles canonical tokens ([API_KEY_1]), whitespace-padded ([ API_KEY_1 ]),
 * case-shifted ([api_key_1]), and bracketless forms (API_KEY_1).
 */
export function restoreText(aiOutput: string, vault: VaultEntry[]): RestoreResult {
  if (!aiOutput) {
    return {
      restoredText: '',
      segments: [],
      matchedCount: 0,
      uniqueTokensMatched: 0,
      unmatchedTokens: [],
    };
  }

  const activeEntries = vault.filter((v) => v.enabled);
  if (activeEntries.length === 0) {
    return {
      restoredText: aiOutput,
      segments: [{ text: aiOutput, isRestored: false }],
      matchedCount: 0,
      uniqueTokensMatched: 0,
      unmatchedTokens: findUnmatchedPlaceholders(aiOutput, new Set()),
    };
  }

  const entryByCore = new Map<string, VaultEntry>();
  const coreNames: string[] = [];

  for (const entry of activeEntries) {
    const core = entry.token.replace(/^\[|\]$/g, '').toUpperCase();
    entryByCore.set(core, entry);
    coreNames.push(escapeRegExp(core));
  }

  // Longest core names first so e.g. API_KEY_10 matches before API_KEY_1
  coreNames.sort((a, b) => b.length - a.length);
  const alternation = coreNames.join('|');
  // Match either bracketed `[ TOKEN ]` or standalone word-bounded `TOKEN`
  const tokenRegex = new RegExp(
    `(?:\\[\\s*(${alternation})\\s*\\]|\\b(${alternation})\\b)`,
    'gi'
  );

  const segments: RestoreSegment[] = [];
  const matchedTokenSet = new Set<string>();
  let matchedCount = 0;
  let cursor = 0;

  let match: RegExpExecArray | null;
  while ((match = tokenRegex.exec(aiOutput)) !== null) {
    const coreMatched = (match[1] ?? match[2] ?? '').toUpperCase();
    const entry = entryByCore.get(coreMatched);
    if (!entry) continue;

    if (match.index > cursor) {
      segments.push({ text: aiOutput.slice(cursor, match.index), isRestored: false });
    }

    segments.push({
      text: entry.rawValue,
      isRestored: true,
      token: entry.token,
      category: entry.category,
      rawValue: entry.rawValue,
    });

    matchedCount += 1;
    matchedTokenSet.add(entry.token);
    cursor = match.index + match[0].length;
  }

  if (cursor < aiOutput.length) {
    segments.push({ text: aiOutput.slice(cursor), isRestored: false });
  }

  const restoredText = segments.map((s) => s.text).join('');
  const unmatchedTokens = findUnmatchedPlaceholders(restoredText, matchedTokenSet);

  return {
    restoredText,
    segments,
    matchedCount,
    uniqueTokensMatched: matchedTokenSet.size,
    unmatchedTokens,
  };
}

const KNOWN_TOKEN_PREFIXES =
  'API_KEY|SECRET|DB_URI|JWT|PRIVATE_KEY|EMAIL|PHONE|CARD|IP|INTERNAL_URL|GOV_ID|AMOUNT|TABLE|ORG|PERSON|PROJECT|CUSTOM';

function findUnmatchedPlaceholders(text: string, known: Set<string>): string[] {
  const placeholderRegex = new RegExp(`\\[(?:${KNOWN_TOKEN_PREFIXES})_\\d+\\]`, 'g');
  const found = new Set<string>();
  let match: RegExpExecArray | null;
  while ((match = placeholderRegex.exec(text)) !== null) {
    if (!known.has(match[0])) {
      found.add(match[0]);
    }
  }
  return Array.from(found);
}
