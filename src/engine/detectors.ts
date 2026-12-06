import type { CustomTerm, DetectionSpan, EntityCategory, ScanMode } from './types';
import { isLikelySecretToken, isValidIban, isValidLuhn, shannonEntropy } from './validators';

interface RegexRule {
  category: EntityCategory;
  reason: string;
  priority: number;
  pattern: RegExp;
  captureGroup?: number;
  validate?: (value: string, fullMatch: string) => boolean;
  computeEntropy?: boolean;
}

const REGEX_RULES: RegexRule[] = [
  {
    category: 'PRIVATE_KEY',
    reason: 'PEM private key block',
    priority: 100,
    pattern: /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z0-9 ]*PRIVATE KEY-----/g,
  },
  {
    category: 'DB_URI',
    reason: 'Database connection string',
    priority: 96,
    pattern: /\b(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?|redis|rediss|mssql|amqp):\/\/[^\s"'`<>]+/gi,
  },
  {
    category: 'JWT',
    reason: 'JSON Web Token (JWT)',
    priority: 94,
    pattern: /\beyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g,
  },
  {
    category: 'API_KEY',
    reason: 'Known provider key prefix',
    priority: 92,
    pattern:
      /\b(?:sk-(?:ant-[A-Za-z0-9_-]{16,}|proj-[A-Za-z0-9_-]{16,}|live-[A-Za-z0-9_-]{16,}|test-[A-Za-z0-9_-]{16,}|[A-Za-z0-9_-]{20,})|pk_(?:live|test)_[A-Za-z0-9]{16,}|rk_(?:live|test)_[A-Za-z0-9]{16,}|AKIA[0-9A-Z]{16}|ASIA[0-9A-Z]{16}|gh[pousr]_[A-Za-z0-9_]{20,}|github_pat_[A-Za-z0-9_]{20,}|glpat-[A-Za-z0-9_-]{18,}|hf_[A-Za-z0-9]{20,}|npm_[A-Za-z0-9]{20,}|pypi-[A-Za-z0-9_-]{20,}|sbp_[A-Za-z0-9]{20,}|xox[baprs]-[A-Za-z0-9-]{16,}|AIza[0-9A-Za-z_-]{35}|SG\.[A-Za-z0-9_-]{16,}\.[A-Za-z0-9_-]{16,}|whsec_[A-Za-z0-9]{16,})\b/g,
    computeEntropy: true,
  },
  {
    category: 'SECRET',
    reason: 'Auth Bearer / Basic token',
    priority: 90,
    pattern: /\b(?:Bearer|Basic)\s+([A-Za-z0-9._~+/=-]{14,})/g,
    captureGroup: 1,
    computeEntropy: true,
  },
  {
    category: 'SECRET',
    reason: 'Env / config credential assignment',
    priority: 86,
    pattern:
      /(?:^|[\s,{])(?:[A-Z0-9_]*(?:SECRET|PASSWORD|PASSWD|DB_PASS|API_KEY|ACCESS_KEY|AUTH_TOKEN|ACCESS_TOKEN|REFRESH_TOKEN|ENCRYPTION_KEY|PRIVATE_KEY|SIGNING_KEY|WEBHOOK_SECRET|CLIENT_SECRET|_TOKEN)[A-Z0-9_]*)\s*[:=]\s*(?:"([^"\r\n]{4,})"|'([^'\r\n]{4,})'|([^\s"'`,;}\]]{6,}))/gim,
    validate: (val) =>
      !/^\[[A-Z_]+_\d+\]$/.test(val) &&
      !/^\d{1,8}$/.test(val) &&
      val !== 'undefined' &&
      val !== 'null' &&
      val !== 'true' &&
      val !== 'false',
    computeEntropy: true,
  },
  {
    category: 'EMAIL',
    reason: 'Email address',
    priority: 84,
    pattern: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g,
  },
  {
    category: 'CARD',
    reason: 'Payment card (Luhn verified)',
    priority: 82,
    pattern: /\b(?:\d[ -]?){13,18}\d\b/g,
    validate: (val) => isValidLuhn(val),
  },
  {
    category: 'GOV_ID',
    reason: 'US SSN / Tax ID pattern',
    priority: 81,
    pattern: /\b(?!000|666|9\d{2})\d{3}-(?!00)\d{2}-(?!0000)\d{4}\b/g,
  },
  {
    category: 'GOV_ID',
    reason: 'Indian PAN identifier',
    priority: 81,
    pattern: /\b[A-Z]{5}\d{4}[A-Z]\b/g,
  },
  {
    category: 'GOV_ID',
    reason: 'IBAN bank account (MOD-97 verified)',
    priority: 81,
    pattern: /\b[A-Z]{2}\d{2}(?:[ ]?[A-Z0-9]){11,30}\b/g,
    validate: (val) => isValidIban(val),
  },
  {
    category: 'INTERNAL_URL',
    reason: 'Internal / private corporate URL',
    priority: 83,
    pattern:
      /\bhttps?:\/\/(?:[a-z0-9-]+\.)*(?:internal|local|corp|intranet|staging|prod|dev|localhost)(?::\d+)?(?:\/[^\s"'`<>)]*)?/gi,
  },
  {
    category: 'IP',
    reason: 'IPv4 address',
    priority: 74,
    pattern: /\b(?:(?:25[0-5]|2[0-4]\d|1\d{2}|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d{2}|[1-9]?\d)\b/g,
    validate: (val) => !val.startsWith('0.') && val !== '127.0.0.1' && val !== '0.0.0.0',
  },
  {
    category: 'IP',
    reason: 'IPv6 address',
    priority: 74,
    pattern:
      /(?<![:\w])(?:(?:[0-9a-fA-F]{1,4}:){7}[0-9a-fA-F]{1,4}|(?:[0-9a-fA-F]{1,4}:){1,7}:|(?:[0-9a-fA-F]{1,4}:){1,6}:[0-9a-fA-F]{1,4}|(?:[0-9a-fA-F]{1,4}:){1,5}(?::[0-9a-fA-F]{1,4}){1,2}|(?:[0-9a-fA-F]{1,4}:){1,4}(?::[0-9a-fA-F]{1,4}){1,3}|(?:[0-9a-fA-F]{1,4}:){1,3}(?::[0-9a-fA-F]{1,4}){1,4}|(?:[0-9a-fA-F]{1,4}:){1,2}(?::[0-9a-fA-F]{1,4}){1,5}|[0-9a-fA-F]{1,4}:(?::[0-9a-fA-F]{1,4}){1,6}|:(?::[0-9a-fA-F]{1,4}){1,7})(?![:\w])/g,
    validate: (val) => val !== '::1' && val !== '::',
  },
  {
    category: 'PHONE',
    reason: 'Phone number',
    priority: 70,
    pattern:
      /(?<!\w)(?:\+\d{1,3}[\s.-]?(?:\(?\d{2,5}\)?[\s.-]?){2,4}\d{2,4}|(?:\(\d{3}\)[\s.-]?|\d{3}[\s.-])\d{3}[\s.-]\d{4})(?!\w)/g,
    validate: (val) => {
      const digits = val.replace(/\D/g, '');
      return digits.length >= 10 && digits.length <= 15;
    },
  },
  {
    category: 'PERSON',
    reason: 'Local OS user path',
    priority: 71,
    pattern:
      /(?<![A-Za-z0-9:/])(?:[A-Za-z]:\\Users\\|\/Users\/|\/home\/)([A-Za-z0-9._-]{2,32})(?=[\\/])/g,
    captureGroup: 1,
    validate: (val) => val !== 'runner' && val !== 'ubuntu' && val !== 'Public',
  },
  {
    category: 'AMOUNT',
    reason: 'Monetary amount',
    priority: 64,
    pattern: /(?:[$€£₹¥]\s?\d[\d,]*(?:\.\d{1,2})?(?:\s?[kKmMbB])?|\b\d[\d,]*(?:\.\d{1,2})?\s?(?:USD|INR|EUR|GBP)\b)/g,
    validate: (val) => {
      const numeric = val.replace(/[^\d]/g, '');
      return numeric.length >= 2;
    },
  },
];

const SQL_KEYWORDS = new Set([
  'SELECT',
  'FROM',
  'WHERE',
  'JOIN',
  'INNER',
  'LEFT',
  'RIGHT',
  'FULL',
  'CROSS',
  'ON',
  'AS',
  'INTO',
  'VALUES',
  'SET',
  'UPDATE',
  'DELETE',
  'CREATE',
  'ALTER',
  'DROP',
  'TABLE',
  'IF',
  'NOT',
  'EXISTS',
  'AND',
  'OR',
  'NULL',
  'TRUE',
  'FALSE',
  'DUAL',
  'LATERAL',
  'UNNEST',
  'GROUP',
  'ORDER',
  'BY',
  'HAVING',
  'LIMIT',
  'OFFSET',
  'UNION',
  'ALL',
  'DISTINCT',
  'WITH',
  'CASE',
  'WHEN',
  'THEN',
  'ELSE',
  'END',
]);

const JSON_SENSITIVE_KEY_PATTERN =
  /"([A-Za-z0-9_]*(?:secret|token|password|passwd|apiKey|api_key|privateKey|ssn|pan|card|accountNumber|clientName|customerName|companyName|orgName|phone|mobile)[A-Za-z0-9_]*)"\s*:\s*"([^"\\]{2,})"/gi;

function collectRuleMatches(text: string, mode: ScanMode): DetectionSpan[] {
  const spans: DetectionSpan[] = [];
  for (const rule of REGEX_RULES) {
    const regex = new RegExp(rule.pattern.source, rule.pattern.flags);
    let match: RegExpExecArray | null;
    while ((match = regex.exec(text)) !== null) {
      const fullMatch = match[0];
      const captured = rule.captureGroup
        ? match[rule.captureGroup]
        : match.slice(1).find((g) => g !== undefined) ?? fullMatch;
      if (!captured || /^\[[A-Z_]+_\d+\]$/.test(captured)) continue;

      const offsetInFull =
        rule.captureGroup || match.slice(1).some((g) => g !== undefined)
          ? fullMatch.lastIndexOf(captured)
          : 0;
      const start = match.index + Math.max(0, offsetInFull);
      const end = start + captured.length;

      if (rule.validate && !rule.validate(captured, fullMatch)) {
        continue;
      }

      spans.push({
        start,
        end,
        value: captured,
        category: rule.category,
        reason: rule.reason,
        priority: rule.priority,
        entropy: rule.computeEntropy ? shannonEntropy(captured) : undefined,
        source: 'auto',
      });
    }
  }

  // Strict mode also catches UUIDs and query-bearing URLs that may carry tenant/session IDs
  if (mode === 'strict') {
    const uuidRegex = /\b[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\b/gi;
    let uuidMatch: RegExpExecArray | null;
    while ((uuidMatch = uuidRegex.exec(text)) !== null) {
      spans.push({
        start: uuidMatch.index,
        end: uuidMatch.index + uuidMatch[0].length,
        value: uuidMatch[0],
        category: 'SECRET',
        reason: 'UUID identifier (Strict mode)',
        priority: 73,
        source: 'auto',
      });
    }
  }

  return spans;
}

function collectEntropyMatches(text: string, mode: ScanMode): DetectionSpan[] {
  const spans: DetectionSpan[] = [];
  const minEntropy = mode === 'strict' ? 3.55 : 3.9;
  const tokenRegex = /\b[A-Za-z0-9_+/=-]{18,160}\b/g;
  let match: RegExpExecArray | null;
  while ((match = tokenRegex.exec(text)) !== null) {
    const val = match[0];
    const check = isLikelySecretToken(val, minEntropy);
    if (check.match) {
      spans.push({
        start: match.index,
        end: match.index + val.length,
        value: val,
        category: 'SECRET',
        reason: `High-entropy secret (${check.entropy} bits/char)`,
        priority: 72,
        entropy: check.entropy,
        source: 'auto',
      });
    }
  }
  return spans;
}

function collectCodeAndSqlMatches(text: string, mode: ScanMode): DetectionSpan[] {
  const spans: DetectionSpan[] = [];
  const hasSqlCue = /\b(?:SELECT|INSERT\s+INTO|UPDATE|DELETE\s+FROM|CREATE\s+TABLE|ALTER\s+TABLE)\b/i.test(text);

  if (mode === 'code_sql' || mode === 'strict' || hasSqlCue) {
    // Match SQL table names (supports optional schema prefix like analytics.prod_ledger)
    const tableRegex =
      /\b(?:FROM|JOIN|INTO|UPDATE|CREATE\s+TABLE(?:\s+IF\s+NOT\s+EXISTS)?|ALTER\s+TABLE|TRUNCATE(?:\s+TABLE)?)\s+(?:`|"|\[)?([a-zA-Z_][a-zA-Z0-9_]*(?:\.[a-zA-Z_][a-zA-Z0-9_]*)?)(?:`|"|\])?/gi;
    let match: RegExpExecArray | null;
    while ((match = tableRegex.exec(text)) !== null) {
      const tableName = match[1];
      if (
        !tableName ||
        SQL_KEYWORDS.has(tableName.toUpperCase()) ||
        /^[A-Z_]+_\d+$/.test(tableName)
      ) {
        continue;
      }
      const start = match.index + match[0].lastIndexOf(tableName);
      spans.push({
        start,
        end: start + tableName.length,
        value: tableName,
        category: 'TABLE',
        reason: 'SQL table / schema identifier',
        priority: 68,
        source: 'auto',
      });
    }

    // Also catch comma-joined legacy SQL tables (e.g. FROM orders o, customers c)
    const fromClauseRegex =
      /\bFROM\s+((?:`|"|\[)?[a-zA-Z_][a-zA-Z0-9_.]*(?:`|"|\])?(?:\s+(?:AS\s+)?[a-zA-Z_][a-zA-Z0-9_]*)?(?:\s*,\s*(?:`|"|\[)?[a-zA-Z_][a-zA-Z0-9_.]*(?:`|"|\])?(?:\s+(?:AS\s+)?[a-zA-Z_][a-zA-Z0-9_]*)?)+)/gi;
    let fromMatch: RegExpExecArray | null;
    while ((fromMatch = fromClauseRegex.exec(text)) !== null) {
      const listStart = fromMatch.index + fromMatch[0].indexOf(fromMatch[1]);
      const commaParts = fromMatch[1].split(',');
      let offset = 0;
      for (let i = 0; i < commaParts.length; i++) {
        const part = commaParts[i];
        const partOffset = fromMatch[1].indexOf(part, offset);
        offset = partOffset + part.length;
        if (i === 0) continue; // First table already matched by tableRegex
        const idMatch = /^\s*(?:`|"|\[)?([a-zA-Z_][a-zA-Z0-9_]*(?:\.[a-zA-Z_][a-zA-Z0-9_]*)?)(?:`|"|\])?/.exec(part);
        const tbl = idMatch?.[1];
        if (!tbl || SQL_KEYWORDS.has(tbl.toUpperCase()) || /^[A-Z_]+_\d+$/.test(tbl)) continue;
        const start = listStart + partOffset + part.indexOf(tbl);
        spans.push({
          start,
          end: start + tbl.length,
          value: tbl,
          category: 'TABLE',
          reason: 'SQL comma-joined table',
          priority: 68,
          source: 'auto',
        });
      }
    }
  }

  // JSON sensitive string fields (all modes)
  const jsonRegex = new RegExp(JSON_SENSITIVE_KEY_PATTERN.source, JSON_SENSITIVE_KEY_PATTERN.flags);
  let jsonMatch: RegExpExecArray | null;
  while ((jsonMatch = jsonRegex.exec(text)) !== null) {
    const keyName = jsonMatch[1];
    const val = jsonMatch[2];
    if (!val || /^\[[A-Z_]+_\d+\]$/.test(val)) continue;
    const start = jsonMatch.index + jsonMatch[0].lastIndexOf(val);
    const isPerson = /name/i.test(keyName) && !/company|org/i.test(keyName);
    const isOrg = /company|org/i.test(keyName);
    const category: EntityCategory = isOrg ? 'ORG' : isPerson ? 'PERSON' : 'SECRET';
    spans.push({
      start,
      end: start + val.length,
      value: val,
      category,
      reason: `Sensitive JSON field "${keyName}"`,
      priority: 79,
      source: 'auto',
    });
  }

  return spans;
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function collectCustomTermMatches(text: string, customTerms: CustomTerm[]): DetectionSpan[] {
  const spans: DetectionSpan[] = [];
  for (const item of customTerms) {
    const trimmed = item.term.trim();
    if (trimmed.length < 2) continue;
    const escaped = escapeRegExp(trimmed);
    // Use word boundaries if term starts/ends with alphanumeric characters
    const prefix = /^\w/.test(trimmed) ? '\\b' : '';
    const suffix = /\w$/.test(trimmed) ? '\\b' : '';
    const regex = new RegExp(`${prefix}${escaped}${suffix}`, 'gi');
    let match: RegExpExecArray | null;
    while ((match = regex.exec(text)) !== null) {
      spans.push({
        start: match.index,
        end: match.index + match[0].length,
        value: match[0],
        category: item.category,
        reason: 'Custom Stunt Double rule',
        priority: 80, // Beats prose/JSON/SQL heuristics without splitting atomic credentials/emails/URIs
        source: 'manual',
      });
    }
  }
  return spans;
}

const ORG_SUFFIX_PATTERN =
  /\b([A-Z][A-Za-z0-9&'-]*(?:[ \t]+[A-Z][A-Za-z0-9&'-]*){0,3}[ \t]+(?:Pvt\.?[ \t]+Ltd\.?|Private[ \t]+Limited|Limited|Ltd\.?|Inc\.?|LLC|LLP|Corp\.?|Corporation|GmbH|PLC|Technologies|Systems|Solutions|Logistics|Ventures|Labs|Financial|Bank))\b/g;

const ORG_PREFIX_STOPWORDS = new Set([
  'The',
  'A',
  'An',
  'Our',
  'Your',
  'My',
  'His',
  'Her',
  'Their',
  'This',
  'That',
  'All',
  'Any',
  'Some',
  'At',
  'For',
  'From',
  'With',
  'By',
  'In',
  'On',
]);

const SALUTATION_PERSON_PATTERN =
  /(?:^|\n)[ \t]*(?:Hi|Hello|Dear|Hey|Attn:?|From:|To:)[ \t]+([A-Z][a-z]{1,20}(?:[ \t]+[A-Z][a-z]{1,20}){1,2})(?=[ \t]*[,:\n])/gm;

const SIGNOFF_PERSON_PATTERN =
  /(?:Best[ \t]+regards|Warm[ \t]+regards|Kind[ \t]+regards|Regards|Thanks(?:[ \t]+and[ \t]+regards)?|Sincerely|Cheers)[,!]?[ \t]*\n[ \t]*([A-Z][a-z]{1,20}[ \t]+[A-Z][a-z]{1,20})\b/gm;

const NON_PERSON_GREETINGS = new Set(['Team', 'All', 'Everyone', 'Support', 'Admin', 'Sir', 'Madam']);

function collectContextualEntityMatches(text: string): DetectionSpan[] {
  const spans: DetectionSpan[] = [];

  // Corporate suffix organizations (e.g. "Vanguard Logistics", "Our Horizon Cloud Systems" -> "Horizon Cloud Systems")
  const orgRegex = new RegExp(ORG_SUFFIX_PATTERN.source, ORG_SUFFIX_PATTERN.flags);
  let match: RegExpExecArray | null;
  while ((match = orgRegex.exec(text)) !== null) {
    let val = match[1];
    let trimOffset = 0;
    while (val) {
      const prefixMatch = /^([A-Za-z0-9&'-]+)[ \t]+/.exec(val);
      if (!prefixMatch || !ORG_PREFIX_STOPWORDS.has(prefixMatch[1])) break;
      trimOffset += prefixMatch[0].length;
      val = val.slice(prefixMatch[0].length);
    }
    // Require at least one company word + suffix (e.g. "Horizon Systems", never bare "Bank")
    if (!val || val.length < 4 || !/[ \t]/.test(val)) continue;
    const start = match.index + match[0].indexOf(match[1]) + trimOffset;
    spans.push({
      start,
      end: start + val.length,
      value: val,
      category: 'ORG',
      reason: 'Organization suffix context',
      priority: 75,
      source: 'auto',
    });
  }

  // Salutation & sign-off person names
  for (const [pattern, reason] of [
    [SALUTATION_PERSON_PATTERN, 'Email greeting person name'],
    [SIGNOFF_PERSON_PATTERN, 'Email sign-off person name'],
  ] as const) {
    const personRegex = new RegExp(pattern.source, pattern.flags);
    while ((match = personRegex.exec(text)) !== null) {
      const val = match[1];
      if (!val || NON_PERSON_GREETINGS.has(val.split(/\s+/)[0])) continue;
      const start = match.index + match[0].lastIndexOf(val);
      spans.push({
        start,
        end: start + val.length,
        value: val,
        category: 'PERSON',
        reason,
        priority: 75,
        source: 'auto',
      });
    }
  }

  return spans;
}

export function detectAllSpans(
  text: string,
  mode: ScanMode,
  customTerms: CustomTerm[]
): DetectionSpan[] {
  if (!text) return [];
  return [
    ...collectCustomTermMatches(text, customTerms),
    ...collectRuleMatches(text, mode),
    ...collectCodeAndSqlMatches(text, mode),
    ...collectContextualEntityMatches(text),
    ...collectEntropyMatches(text, mode),
  ];
}
