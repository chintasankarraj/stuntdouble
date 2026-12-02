export type EntityCategory =
  | 'API_KEY'
  | 'SECRET'
  | 'DB_URI'
  | 'JWT'
  | 'PRIVATE_KEY'
  | 'EMAIL'
  | 'PHONE'
  | 'CARD'
  | 'IP'
  | 'INTERNAL_URL'
  | 'GOV_ID'
  | 'AMOUNT'
  | 'TABLE'
  | 'ORG'
  | 'PERSON'
  | 'PROJECT'
  | 'CUSTOM';

export type ScanMode = 'balanced' | 'strict' | 'code_sql';

export interface CustomTerm {
  id: string;
  term: string;
  category: EntityCategory;
}

export interface DetectionSpan {
  start: number;
  end: number;
  value: string;
  category: EntityCategory;
  reason: string;
  priority: number;
  entropy?: number;
  source: 'auto' | 'manual';
}

export interface VaultEntry {
  token: string;
  rawValue: string;
  category: EntityCategory;
  reason: string;
  count: number;
  enabled: boolean;
  source: 'auto' | 'manual';
  entropy?: number;
}

export interface ScrubSegment {
  text: string;
  isToken: boolean;
  entry?: VaultEntry;
}

export interface ScrubResult {
  sanitizedText: string;
  segments: ScrubSegment[];
  vault: VaultEntry[];
  activeSpans: DetectionSpan[];
  stats: {
    totalDetections: number;
    activeRedactions: number;
    categories: Partial<Record<EntityCategory, number>>;
    scanMs: number;
  };
}

export interface RestoreSegment {
  text: string;
  isRestored: boolean;
  token?: string;
  category?: EntityCategory;
  rawValue?: string;
}

export interface RestoreResult {
  restoredText: string;
  segments: RestoreSegment[];
  matchedCount: number;
  uniqueTokensMatched: number;
  unmatchedTokens: string[];
}

export interface CategoryMeta {
  label: string;
  badgeClass: string;
  highlightClass: string;
}

export const CATEGORY_META: Record<EntityCategory, CategoryMeta> = {
  API_KEY: {
    label: 'API Key',
    badgeClass: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
    highlightClass: 'bg-rose-500/20 text-rose-200 ring-1 ring-rose-500/40',
  },
  SECRET: {
    label: 'Secret',
    badgeClass: 'bg-red-500/15 text-red-300 border-red-500/30',
    highlightClass: 'bg-red-500/20 text-red-200 ring-1 ring-red-500/40',
  },
  DB_URI: {
    label: 'DB URI',
    badgeClass: 'bg-orange-500/15 text-orange-300 border-orange-500/30',
    highlightClass: 'bg-orange-500/20 text-orange-200 ring-1 ring-orange-500/40',
  },
  JWT: {
    label: 'JWT Token',
    badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    highlightClass: 'bg-amber-500/20 text-amber-200 ring-1 ring-amber-500/40',
  },
  PRIVATE_KEY: {
    label: 'Private Key',
    badgeClass: 'bg-rose-600/20 text-rose-200 border-rose-500/40',
    highlightClass: 'bg-rose-600/25 text-rose-100 ring-1 ring-rose-500/50',
  },
  EMAIL: {
    label: 'Email',
    badgeClass: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
    highlightClass: 'bg-sky-500/20 text-sky-200 ring-1 ring-sky-500/40',
  },
  PHONE: {
    label: 'Phone',
    badgeClass: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30',
    highlightClass: 'bg-cyan-500/20 text-cyan-200 ring-1 ring-cyan-500/40',
  },
  CARD: {
    label: 'Card (Luhn)',
    badgeClass: 'bg-fuchsia-500/15 text-fuchsia-300 border-fuchsia-500/30',
    highlightClass: 'bg-fuchsia-500/20 text-fuchsia-200 ring-1 ring-fuchsia-500/40',
  },
  IP: {
    label: 'IP Address',
    badgeClass: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30',
    highlightClass: 'bg-indigo-500/20 text-indigo-200 ring-1 ring-indigo-500/40',
  },
  INTERNAL_URL: {
    label: 'Internal URL',
    badgeClass: 'bg-violet-500/15 text-violet-300 border-violet-500/30',
    highlightClass: 'bg-violet-500/20 text-violet-200 ring-1 ring-violet-500/40',
  },
  GOV_ID: {
    label: 'Gov / Tax ID',
    badgeClass: 'bg-pink-500/15 text-pink-300 border-pink-500/30',
    highlightClass: 'bg-pink-500/20 text-pink-200 ring-1 ring-pink-500/40',
  },
  AMOUNT: {
    label: 'Amount',
    badgeClass: 'bg-lime-500/15 text-lime-300 border-lime-500/30',
    highlightClass: 'bg-lime-500/20 text-lime-200 ring-1 ring-lime-500/40',
  },
  TABLE: {
    label: 'SQL Table',
    badgeClass: 'bg-teal-500/15 text-teal-300 border-teal-500/30',
    highlightClass: 'bg-teal-500/20 text-teal-200 ring-1 ring-teal-500/40',
  },
  ORG: {
    label: 'Organization',
    badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    highlightClass: 'bg-emerald-500/20 text-emerald-200 ring-1 ring-emerald-500/40',
  },
  PERSON: {
    label: 'Person',
    badgeClass: 'bg-blue-500/15 text-blue-300 border-blue-500/30',
    highlightClass: 'bg-blue-500/20 text-blue-200 ring-1 ring-blue-500/40',
  },
  PROJECT: {
    label: 'Project',
    badgeClass: 'bg-purple-500/15 text-purple-300 border-purple-500/30',
    highlightClass: 'bg-purple-500/20 text-purple-200 ring-1 ring-purple-500/40',
  },
  CUSTOM: {
    label: 'Custom',
    badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    highlightClass: 'bg-emerald-500/20 text-emerald-200 ring-1 ring-emerald-500/40',
  },
};
