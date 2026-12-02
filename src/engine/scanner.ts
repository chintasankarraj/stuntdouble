import { detectAllSpans } from './detectors';
import type {
  CustomTerm,
  DetectionSpan,
  EntityCategory,
  ScanMode,
  ScrubResult,
  ScrubSegment,
  VaultEntry,
} from './types';

function resolveNonOverlappingSpans(candidates: DetectionSpan[]): DetectionSpan[] {
  const sorted = [...candidates].sort((a, b) => {
    if (b.priority !== a.priority) return b.priority - a.priority;
    if (b.value.length !== a.value.length) return b.value.length - a.value.length;
    return a.start - b.start;
  });

  const accepted: DetectionSpan[] = [];
  for (const span of sorted) {
    const overlaps = accepted.some((existing) => span.start < existing.end && span.end > existing.start);
    if (!overlaps) {
      accepted.push(span);
    }
  }
  return accepted.sort((a, b) => a.start - b.start);
}

/**
 * Scans raw text locally, resolves overlapping spans, assigns bijective Stunt Double
 * tokens, and returns sanitized text + vault mapping.
 */
export function scrubText(
  rawText: string,
  options: {
    mode: ScanMode;
    customTerms: CustomTerm[];
    disabledValues?: Set<string>;
    existingVault?: VaultEntry[];
  }
): ScrubResult {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const disabledValues = options.disabledValues ?? new Set<string>();
  const existingVault = options.existingVault ?? [];

  const candidates = detectAllSpans(rawText, options.mode, options.customTerms);
  const resolved = resolveNonOverlappingSpans(candidates);

  // Preserve previous token numbers for identical (rawValue, category) pairs across edits
  const previousTokenLookup = new Map<string, string>();
  const usedCountsByCategory = new Map<EntityCategory, number>();
  for (const entry of existingVault) {
    const norm = entry.source === 'manual' ? entry.rawValue.toLowerCase() : entry.rawValue;
    previousTokenLookup.set(`${entry.category}::${norm}`, entry.token);
    const match = /_(\d+)\]$/.exec(entry.token);
    if (match) {
      const num = Number(match[1]);
      usedCountsByCategory.set(
        entry.category,
        Math.max(usedCountsByCategory.get(entry.category) ?? 0, num)
      );
    }
  }

  const vaultMap = new Map<string, VaultEntry>();
  const spanEntries: Array<{ span: DetectionSpan; entry: VaultEntry }> = [];

  for (const span of resolved) {
    const normalizedValue = span.source === 'manual' ? span.value.toLowerCase() : span.value;
    const key = `${span.category}::${normalizedValue}`;
    const enabled = !disabledValues.has(span.value) && !disabledValues.has(normalizedValue);
    let entry = vaultMap.get(key);

    if (!entry) {
      let token = previousTokenLookup.get(key);
      if (!token) {
        const nextNum = (usedCountsByCategory.get(span.category) ?? 0) + 1;
        usedCountsByCategory.set(span.category, nextNum);
        token = `[${span.category}_${nextNum}]`;
      }
      entry = {
        token,
        rawValue: span.value,
        category: span.category,
        reason: span.reason,
        count: 0,
        enabled,
        source: span.source,
        entropy: span.entropy,
      };
      vaultMap.set(key, entry);
    }

    entry.count += 1;
    spanEntries.push({ span, entry });
  }

  // Build sanitized segments & final text
  const segments: ScrubSegment[] = [];
  const activeSpans: DetectionSpan[] = [];
  const categories: Partial<Record<EntityCategory, number>> = {};
  let cursor = 0;
  let activeRedactions = 0;

  for (const { span, entry } of spanEntries) {
    if (span.start > cursor) {
      segments.push({ text: rawText.slice(cursor, span.start), isToken: false });
    }
    if (entry.enabled) {
      segments.push({ text: entry.token, isToken: true, entry });
      activeSpans.push(span);
      activeRedactions += 1;
      categories[entry.category] = (categories[entry.category] ?? 0) + 1;
    } else {
      segments.push({ text: span.value, isToken: false, entry });
    }
    cursor = span.end;
  }

  if (cursor < rawText.length) {
    segments.push({ text: rawText.slice(cursor), isToken: false });
  }

  const sanitizedText = segments.map((s) => s.text).join('');
  const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();

  return {
    sanitizedText,
    segments,
    vault: Array.from(vaultMap.values()),
    activeSpans,
    stats: {
      totalDetections: resolved.length,
      activeRedactions,
      categories,
      scanMs: Number((t1 - t0).toFixed(2)),
    },
  };
}
