import {
  AlertTriangle,
  ArrowRight,
  Check,
  ClipboardPaste,
  Copy,
  Download,
  Eye,
  Lock,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  ScanSearch,
  ShieldCheck,
  Sparkles,
  Wand2,
  X,
} from 'lucide-react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AirlockPipeline } from './components/AirlockPipeline';
import { CommandPalette, type CommandItem } from './components/CommandPalette';
import { FloatingTokenTooltip, type TooltipAnchor } from './components/FloatingTokenTooltip';
import { HeaderBar } from './components/HeaderBar';
import { SpotlightCard } from './components/SpotlightCard';
import { VaultDrawer } from './components/VaultDrawer';
import { ZeroTrustModal } from './components/ZeroTrustModal';
import { DEMO_PRESETS, type DemoPreset } from './engine/demos';
import { restoreText } from './engine/restorer';
import { scrubText } from './engine/scanner';
import {
  CATEGORY_META,
  type CustomTerm,
  type DetectionSpan,
  type EntityCategory,
  type ScanMode,
  type VaultEntry,
} from './engine/types';

const SCAN_MODES: Array<{ id: ScanMode; label: string; hint: string }> = [
  { id: 'balanced', label: 'Balanced', hint: 'Secrets, PII, URLs, Amounts & Custom' },
  { id: 'code_sql', label: 'Code & SQL', hint: '+ SQL table names & JSON sensitive keys' },
  { id: 'strict', label: 'Strict', hint: 'Lower entropy threshold for aggressive masking' },
];

const QUICK_CUSTOM_CATEGORIES: EntityCategory[] = ['ORG', 'PERSON', 'PROJECT', 'SECRET'];

const MARQUEE_PILLS = [
  '0 BYTES PERSISTED',
  'SHANNON ENTROPY',
  'LUHN CHECKSUM',
  'SQL & JSON AWARE',
  'RAM-ONLY ISOLATION',
  'ZERO EXTENSION',
];

const RISK_BUCKETS: Array<{
  id: string;
  label: string;
  colorClass: string;
  categories: EntityCategory[];
}> = [
  {
    id: 'secrets',
    label: 'Secrets',
    colorClass: 'bg-emerald-400',
    categories: ['API_KEY', 'SECRET', 'DB_URI', 'JWT', 'PRIVATE_KEY'],
  },
  {
    id: 'pii',
    label: 'PII',
    colorClass: 'bg-cyan-400',
    categories: ['EMAIL', 'PHONE', 'CARD', 'GOV_ID', 'AMOUNT'],
  },
  {
    id: 'infra',
    label: 'Infra & SQL',
    colorClass: 'bg-teal-300',
    categories: ['IP', 'INTERNAL_URL', 'TABLE'],
  },
  {
    id: 'custom',
    label: 'Entities',
    colorClass: 'bg-lime-300',
    categories: ['ORG', 'PERSON', 'PROJECT', 'CUSTOM'],
  },
];

interface RawSegment {
  text: string;
  span?: DetectionSpan;
  token?: string;
}

function buildRawXraySegments(
  rawText: string,
  spans: DetectionSpan[],
  vault: VaultEntry[]
): RawSegment[] {
  if (!rawText) return [];
  if (spans.length === 0) return [{ text: rawText }];

  const tokenByValue = new Map<string, string>();
  for (const entry of vault) {
    const keyVal = entry.source === 'manual' ? entry.rawValue.toLowerCase() : entry.rawValue;
    tokenByValue.set(`${entry.category}::${keyVal}`, entry.token);
  }

  const segments: RawSegment[] = [];
  let cursor = 0;
  for (const span of spans) {
    if (span.start > cursor) {
      segments.push({ text: rawText.slice(cursor, span.start) });
    }
    const spanKeyVal = span.source === 'manual' ? span.value.toLowerCase() : span.value;
    segments.push({
      text: rawText.slice(span.start, span.end),
      span,
      token: tokenByValue.get(`${span.category}::${spanKeyVal}`),
    });
    cursor = span.end;
  }
  if (cursor < rawText.length) {
    segments.push({ text: rawText.slice(cursor) });
  }
  return segments;
}

export function App() {
  const initialPreset = DEMO_PRESETS[0];

  const [rawInput, setRawInput] = useState<string>(initialPreset.rawInput);
  const [aiReply, setAiReply] = useState<string>('');
  const [mode, setMode] = useState<ScanMode>(initialPreset.mode);
  const [customTerms, setCustomTerms] = useState<CustomTerm[]>(initialPreset.customTerms);
  const [disabledValues, setDisabledValues] = useState<Set<string>>(() => new Set());
  const [activePresetId, setActivePresetId] = useState<string | null>(initialPreset.id);

  // Interactive & motion UI state
  const [rawViewMode, setRawViewMode] = useState<'edit' | 'xray'>('xray');
  const [selectedSnippet, setSelectedSnippet] = useState<string>('');
  const [newTermText, setNewTermText] = useState<string>('');
  const [newTermCategory, setNewTermCategory] = useState<EntityCategory>('ORG');
  const [safeViewMode, setSafeViewMode] = useState<'highlighted' | 'plain'>('highlighted');
  const [restoredHighlight, setRestoredHighlight] = useState<boolean>(true);
  const [copiedSafe, setCopiedSafe] = useState<boolean>(false);
  const [copiedRestored, setCopiedRestored] = useState<boolean>(false);
  const [auditOpen, setAuditOpen] = useState<boolean>(false);
  const [paletteOpen, setPaletteOpen] = useState<boolean>(false);
  const [hoveredToken, setHoveredToken] = useState<string | null>(null);
  const [tooltipInfo, setTooltipInfo] = useState<TooltipAnchor | null>(null);
  const [scanPulseKey, setScanPulseKey] = useState<number>(1);
  const [isScanning, setIsScanning] = useState<boolean>(false);
  const [isStreamingAi, setIsStreamingAi] = useState<boolean>(false);
  const [wipeBanner, setWipeBanner] = useState<boolean>(false);
  const [isDraggingFile, setIsDraggingFile] = useState<boolean>(false);
  const [fileNotice, setFileNotice] = useState<string | null>(null);

  const rawTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const step3Ref = useRef<HTMLDivElement | null>(null);
  const streamTimerRef = useRef<number | null>(null);
  const scanTimerRef = useRef<number | null>(null);
  const wipeTimerRef = useRef<number | null>(null);
  const demoTimerRef = useRef<number | null>(null);
  const copySafeTimerRef = useRef<number | null>(null);
  const copyRestoredTimerRef = useRef<number | null>(null);

  const triggerScanPulse = useCallback(() => {
    setScanPulseKey((k) => k + 1);
    setIsScanning(true);
    if (scanTimerRef.current) window.clearTimeout(scanTimerRef.current);
    scanTimerRef.current = window.setTimeout(() => setIsScanning(false), 750);
  }, []);

  const stopStreaming = useCallback(() => {
    if (streamTimerRef.current) {
      window.clearInterval(streamTimerRef.current);
      streamTimerRef.current = null;
    }
    if (demoTimerRef.current) {
      window.clearTimeout(demoTimerRef.current);
      demoTimerRef.current = null;
    }
    setIsStreamingAi(false);
  }, []);

  useEffect(() => {
    return () => {
      if (streamTimerRef.current) window.clearInterval(streamTimerRef.current);
      if (scanTimerRef.current) window.clearTimeout(scanTimerRef.current);
      if (wipeTimerRef.current) window.clearTimeout(wipeTimerRef.current);
      if (demoTimerRef.current) window.clearTimeout(demoTimerRef.current);
      if (copySafeTimerRef.current) window.clearTimeout(copySafeTimerRef.current);
      if (copyRestoredTimerRef.current) window.clearTimeout(copyRestoredTimerRef.current);
    };
  }, []);

  const scrubResult = useMemo(
    () =>
      scrubText(rawInput, {
        mode,
        customTerms,
        disabledValues,
      }),
    [rawInput, mode, customTerms, disabledValues]
  );

  const rawXraySegments = useMemo(
    () => buildRawXraySegments(rawInput, scrubResult.activeSpans, scrubResult.vault),
    [rawInput, scrubResult.activeSpans, scrubResult.vault]
  );

  const restoreResult = useMemo(
    () => restoreText(aiReply, scrubResult.vault),
    [aiReply, scrubResult.vault]
  );

  const handlePanicWipe = useCallback(() => {
    stopStreaming();
    setRawInput('');
    setAiReply('');
    setCustomTerms([]);
    setDisabledValues(new Set());
    setActivePresetId(null);
    setSelectedSnippet('');
    setNewTermText('');
    setHoveredToken(null);
    setTooltipInfo(null);
    setFileNotice(null);
    setRawViewMode('edit');
    setWipeBanner(true);
    if (wipeTimerRef.current) window.clearTimeout(wipeTimerRef.current);
    wipeTimerRef.current = window.setTimeout(() => setWipeBanner(false), 2200);
  }, [stopStreaming]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
        return;
      }
      if (e.key === 'Escape') {
        if (paletteOpen) {
          setPaletteOpen(false);
        } else if (auditOpen) {
          setAuditOpen(false);
        } else {
          handlePanicWipe();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [auditOpen, paletteOpen, handlePanicWipe]);

  const loadPreset = (preset: DemoPreset) => {
    stopStreaming();
    setRawInput(preset.rawInput);
    setMode(preset.mode);
    setCustomTerms(preset.customTerms);
    setDisabledValues(new Set());
    setAiReply('');
    setActivePresetId(preset.id);
    setSelectedSnippet('');
    setHoveredToken(null);
    setTooltipInfo(null);
    setFileNotice(null);
    setRawViewMode('xray');
    triggerScanPulse();
  };

  const handleModeChange = (nextMode: ScanMode) => {
    setMode(nextMode);
    triggerScanPulse();
  };

  const addCustomTerm = (term: string, category: EntityCategory) => {
    const clean = term.trim();
    if (clean.length < 2) return;
    const exists = customTerms.some(
      (t) => t.term.toLowerCase() === clean.toLowerCase() && t.category === category
    );
    if (exists) return;

    setCustomTerms((prev) => [
      ...prev,
      { id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, term: clean, category },
    ]);
    setNewTermText('');
    setSelectedSnippet('');
    triggerScanPulse();
  };

  const removeCustomTerm = (id: string) => {
    setCustomTerms((prev) => prev.filter((t) => t.id !== id));
  };

  const toggleVaultEntry = (rawValue: string) => {
    setDisabledValues((prev) => {
      const next = new Set(prev);
      if (next.has(rawValue)) {
        next.delete(rawValue);
      } else {
        next.add(rawValue);
      }
      return next;
    });
  };

  const handleTextareaSelect = () => {
    const el = rawTextareaRef.current;
    if (!el) return;
    const selected = rawInput.slice(el.selectionStart, el.selectionEnd).trim();
    if (selected.length >= 2 && selected.length <= 60 && !selected.includes('\n')) {
      setSelectedSnippet(selected);
    } else {
      setSelectedSnippet('');
    }
  };

  const copyToClipboard = async (text: string, which: 'safe' | 'restored') => {
    if (!text) return;
    let copied = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        copied = true;
      }
    } catch {
      copied = false;
    }

    if (!copied) {
      const helper = document.createElement('textarea');
      helper.value = text;
      helper.setAttribute('readonly', '');
      helper.style.position = 'fixed';
      helper.style.opacity = '0';
      document.body.appendChild(helper);
      helper.select();
      try {
        copied = document.execCommand('copy');
      } finally {
        document.body.removeChild(helper);
      }
    }

    if (copied) {
      if (which === 'safe') {
        setCopiedSafe(true);
        if (copySafeTimerRef.current) window.clearTimeout(copySafeTimerRef.current);
        copySafeTimerRef.current = window.setTimeout(() => setCopiedSafe(false), 1800);
      } else {
        setCopiedRestored(true);
        if (copyRestoredTimerRef.current) window.clearTimeout(copyRestoredTimerRef.current);
        copyRestoredTimerRef.current = window.setTimeout(() => setCopiedRestored(false), 1800);
      }
    }
  };

  const pasteFromClipboard = async (target: 'raw' | 'ai') => {
    try {
      const text = await navigator.clipboard?.readText?.();
      if (!text) return;
      if (target === 'raw') {
        stopStreaming();
        setRawInput(text);
        setActivePresetId(null);
        setFileNotice(null);
        setRawViewMode('xray');
        triggerScanPulse();
      } else {
        stopStreaming();
        setAiReply(text);
      }
    } catch {
      // Clipboard read requires browser permission; users can still Ctrl+V directly
    }
  };

  const downloadTextFile = (content: string, filename: string) => {
    if (!content) return;
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleFileDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingFile(false);
    setFileNotice(null);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    if (file.size > 512 * 1024) {
      setFileNotice('File exceeds 512 KB limit — paste the relevant snippet instead.');
      return;
    }
    try {
      const text = await file.text();
      if (!text) return;
      stopStreaming();
      setRawInput(text);
      setActivePresetId(null);
      setAiReply('');
      setRawViewMode('xray');
      triggerScanPulse();
    } catch {
      setFileNotice('Could not read file as plain text.');
    }
  };

  const buildSimulatedReplyText = () => {
    const matchingPreset = DEMO_PRESETS.find((p) => p.id === activePresetId);
    if (matchingPreset && rawInput.trim() === matchingPreset.rawInput.trim()) {
      return matchingPreset.simulatedAiReply;
    }

    const activeTokens = scrubResult.vault.filter((v) => v.enabled).slice(0, 4);
    if (activeTokens.length === 0) {
      return 'No active Stunt Doubles were needed — your prompt already looks safe to send to any AI.';
    }

    const bulletList = activeTokens
      .map(
        (t, idx) =>
          `${idx + 1}. Keep ${t.token} isolated in environment variables / secure storage.`
      )
      .join('\n');
    return `Here is a clean, production-safe recommendation referencing your masked placeholders:\n\n${bulletList}\n\nOnce verified, restore ${activeTokens.map((t) => t.token).join(', ')} back into your local workspace.`;
  };

  const handleSimulateAiReply = () => {
    const fullReply = buildSimulatedReplyText();

    if (isStreamingAi) {
      stopStreaming();
      setAiReply(fullReply);
      return;
    }

    stopStreaming();
    setAiReply('');
    setIsStreamingAi(true);
    step3Ref.current?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' });

    const chunks = fullReply.match(/\[[A-Z0-9_]+_\d+\]|\S+\s*|\s+/g) ?? [fullReply];
    let index = 0;

    streamTimerRef.current = window.setInterval(() => {
      index += 1;
      setAiReply(chunks.slice(0, index).join(''));
      if (index >= chunks.length) {
        stopStreaming();
      }
    }, 18);
  };

  const handleRunAutoDemo = () => {
    stopStreaming();
    const targetPreset =
      DEMO_PRESETS.find((p) => p.id === activePresetId && rawInput === p.rawInput) ??
      DEMO_PRESETS[0];

    if (!rawInput.trim() || activePresetId !== targetPreset.id) {
      setRawInput(targetPreset.rawInput);
      setMode(targetPreset.mode);
      setCustomTerms(targetPreset.customTerms);
      setActivePresetId(targetPreset.id);
    }
    setDisabledValues(new Set());
    setAiReply('');
    setRawViewMode('xray');
    triggerScanPulse();

    demoTimerRef.current = window.setTimeout(() => {
      const reply = rawInput.trim()
        ? buildSimulatedReplyText()
        : targetPreset.simulatedAiReply;
      setIsStreamingAi(true);
      step3Ref.current?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' });

      const chunks = reply.match(/\[[A-Z0-9_]+_\d+\]|\S+\s*|\s+/g) ?? [reply];
      let idx = 0;
      streamTimerRef.current = window.setInterval(() => {
        idx += 1;
        setAiReply(chunks.slice(0, idx).join(''));
        if (idx >= chunks.length) {
          stopStreaming();
        }
      }, 18);
    }, 450);
  };

  const switchToEditAndFocus = () => {
    setRawViewMode('edit');
    setTimeout(() => rawTextareaRef.current?.focus(), 0);
  };

  const vaultByToken = useMemo(() => {
    const map = new Map<string, VaultEntry>();
    for (const entry of scrubResult.vault) {
      map.set(entry.token, entry);
    }
    return map;
  }, [scrubResult.vault]);

  const handleTokenHoverStart = useCallback(
    (token: string, el: HTMLElement) => {
      setHoveredToken(token);
      const entry = vaultByToken.get(token);
      if (!entry) return;
      const rect = el.getBoundingClientRect();
      const placeBelow = rect.top < 120;
      const clampedX = Math.min(Math.max(rect.left + rect.width / 2, 140), window.innerWidth - 140);
      setTooltipInfo({
        token: entry.token,
        rawValue: entry.rawValue,
        category: entry.category,
        reason: entry.reason,
        entropy: entry.entropy,
        x: clampedX,
        y: placeBelow ? rect.bottom + 8 : rect.top - 8,
        placeBelow,
      });
    },
    [vaultByToken]
  );

  const handleTokenHoverEnd = useCallback(() => {
    setHoveredToken(null);
    setTooltipInfo(null);
  }, []);

  const bucketStats = useMemo(() => {
    const total = Math.max(scrubResult.stats.activeRedactions, 1);
    return RISK_BUCKETS.map((bucket) => {
      const count = bucket.categories.reduce(
        (sum, cat) => sum + (scrubResult.stats.categories[cat] ?? 0),
        0
      );
      return {
        ...bucket,
        count,
        pct: Math.round((count / total) * 100),
      };
    });
  }, [scrubResult.stats.activeRedactions, scrubResult.stats.categories]);

  const rawLines = rawInput ? rawInput.split('\n').length : 0;
  const hasContent = Boolean(rawInput || aiReply || customTerms.length > 0);

  const commandItems: CommandItem[] = [
    {
      id: 'cmd-demo',
      label: 'Watch Live Demo',
      group: 'Action',
      hint: 'Run the automated X-Ray → Safe Prompt → Live Snap-Back showcase',
      onSelect: handleRunAutoDemo,
    },
    {
      id: 'cmd-xray',
      label: rawViewMode === 'xray' ? 'Switch Raw Input to Edit Mode' : 'Switch Raw Input to X-Ray',
      group: 'View',
      hint: 'Toggle inline crimson secret highlights',
      onSelect: () => setRawViewMode((prev) => (prev === 'xray' ? 'edit' : 'xray')),
    },
    {
      id: 'cmd-copy-safe',
      label: 'Copy Safe Prompt',
      group: 'Action',
      hint: 'Copy sanitized prompt ready for ChatGPT, Claude, or Gemini',
      onSelect: () => copyToClipboard(scrubResult.sanitizedText, 'safe'),
    },
    {
      id: 'cmd-simulate',
      label: 'Simulate AI Reply',
      group: 'Action',
      hint: 'Stream an AI response and watch secrets snap back live',
      onSelect: handleSimulateAiReply,
    },
    {
      id: 'cmd-audit',
      label: 'Open Zero-Trust Architecture Audit',
      group: 'Security',
      hint: 'Inspect storage, RAM-only, and zero-network guarantees',
      onSelect: () => setAuditOpen(true),
    },
    {
      id: 'cmd-wipe',
      label: 'Panic Wipe (Esc)',
      group: 'Security',
      hint: 'Clear all inputs, outputs, and RAM token mappings',
      onSelect: handlePanicWipe,
    },
    ...SCAN_MODES.map((m) => ({
      id: `mode-${m.id}`,
      label: `Mode: ${m.label}`,
      group: 'Sensitivity',
      hint: m.hint,
      onSelect: () => handleModeChange(m.id),
    })),
    ...DEMO_PRESETS.map((p) => ({
      id: `preset-${p.id}`,
      label: `Scenario: ${p.label}`,
      group: p.badge,
      hint: 'Load realistic example & run X-Ray scan',
      onSelect: () => loadPreset(p),
    })),
  ];
  const topCategories = Object.entries(scrubResult.stats.categories)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4) as Array<[EntityCategory, number]>;

  return (
    <MotionConfig reducedMotion="user">
      <div className="obsidian-canvas obsidian-noise min-h-screen text-zinc-100">
        <HeaderBar
          activeRedactions={scrubResult.stats.activeRedactions}
          scanMs={scrubResult.stats.scanMs}
          hasContent={hasContent}
          onPanicWipe={handlePanicWipe}
          onOpenAudit={() => setAuditOpen(true)}
          onOpenPalette={() => setPaletteOpen(true)}
        />

        <main className="mx-auto max-w-[1440px] space-y-4 px-4 py-4 sm:px-6 lg:px-8">
          {/* Panic Wipe Confirmation Toast */}
          <AnimatePresence>
            {wipeBanner && (
              <motion.div
                initial={{ opacity: 0, y: -12, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -8, scale: 0.98 }}
                transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                className="flex items-center justify-center gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/12 px-4 py-2.5 text-xs font-semibold text-emerald-200"
              >
                <ShieldCheck className="h-4 w-4 text-emerald-400" />
                <span>RAM Wiped Clean · Zero secrets remaining in memory</span>
              </motion.div>
            )}
          </AnimatePresence>

          {/* ASYMMETRIC BENTO GRID */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* BENTO 1 (7 Cols): Hero Command + Animated Conduit + Scenarios */}
            <SpotlightCard
              delay={0}
              topBeam
              className="relative overflow-hidden rounded-2xl p-5 sm:p-6 lg:col-span-7"
            >
              {/* Subtle radial mesh behind hero */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -left-24 -top-24 h-64 w-64 rounded-full bg-emerald-500/[0.08] blur-3xl"
              />

              <div className="relative space-y-4">
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                  <div>
                    <div className="inline-flex items-center gap-1.5 font-mono text-[11px] font-medium uppercase tracking-wider text-emerald-400">
                      <Sparkles className="h-3.5 w-3.5" />
                      <span>2-Way Reversible Prompt Airlock</span>
                    </div>
                    <h1 className="mt-1.5 text-2xl font-bold tracking-[-0.02em] text-zinc-50 sm:text-[28px]">
                      Give AI a stunt double. Keep your real secrets.
                    </h1>
                    <p className="mt-1.5 max-w-xl text-sm text-[#A1A1AA]">
                      Mask API keys, SQL schemas, and client PII in browser RAM before pasting into
                      any LLM — then snap real values back locally in one click.
                    </p>
                  </div>

                  <motion.button
                    type="button"
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.97 }}
                    onClick={handleRunAutoDemo}
                    className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-xl border border-emerald-500/35 bg-emerald-500/12 px-3.5 py-2 text-xs font-semibold text-emerald-200 transition hover:border-emerald-400/60 hover:bg-emerald-500/20"
                    title="Watch the full 2-way airlock run automatically"
                  >
                    <Play className="h-3.5 w-3.5 fill-emerald-300 text-emerald-300" />
                    <span>Watch Live Demo</span>
                  </motion.button>
                </div>

                {/* Animated Live Airlock Conduit */}
                <AirlockPipeline
                  activeRedactions={scrubResult.stats.activeRedactions}
                  restoredCount={restoreResult.matchedCount}
                  isStreamingAi={isStreamingAi}
                  isScanning={isScanning}
                  rawViewMode={rawViewMode}
                  onToggleXray={() =>
                    setRawViewMode((prev) => (prev === 'xray' ? 'edit' : 'xray'))
                  }
                  onSimulateAi={handleSimulateAiReply}
                  hasRawInput={Boolean(scrubResult.sanitizedText)}
                />

                {/* Scenario Selector Pills */}
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <span className="font-mono text-[11px] uppercase tracking-wider text-zinc-400">
                    Scenarios:
                  </span>
                  {DEMO_PRESETS.map((preset) => {
                    const active = activePresetId === preset.id && rawInput === preset.rawInput;
                    return (
                      <motion.button
                        key={preset.id}
                        type="button"
                        whileHover={{ scale: 1.01 }}
                        whileTap={{ scale: 0.98 }}
                        onClick={() => loadPreset(preset)}
                        className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition ${
                          active
                            ? 'border-emerald-500/45 bg-emerald-500/15 text-emerald-200'
                            : 'border-white/[0.08] bg-[#0F0F12] text-zinc-300 hover:border-white/[0.16] hover:text-white'
                        }`}
                      >
                        <span>{preset.label}</span>
                        <span className="rounded bg-white/[0.06] px-1.5 py-0.5 font-mono text-[10px] text-zinc-400">
                          {preset.badge}
                        </span>
                      </motion.button>
                    );
                  })}
                </div>
              </div>
            </SpotlightCard>

            {/* BENTO 2 (5 Cols): Telemetry, Animated Proportion Bar, Marquee & Detection Mode */}
            <SpotlightCard
              delay={0.06}
              className="flex flex-col justify-between gap-4 overflow-hidden rounded-2xl p-5 sm:p-6 lg:col-span-5"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="font-mono text-[11px] uppercase tracking-wider text-zinc-400">
                      Airlock Posture
                    </div>
                    <div className="mt-1 flex items-baseline gap-2.5">
                      <motion.span
                        key={scrubResult.stats.activeRedactions}
                        initial={{ opacity: 0.5, y: 4 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="font-mono text-3xl font-bold tracking-[-0.02em] tabular-nums text-zinc-50"
                      >
                        {scrubResult.stats.activeRedactions}
                      </motion.span>
                      <span className="text-sm text-[#A1A1AA]">
                        secret{scrubResult.stats.activeRedactions === 1 ? '' : 's'} shielded in{' '}
                        <code className="font-mono text-emerald-400">{scrubResult.stats.scanMs}ms</code>
                      </span>
                    </div>
                  </div>

                  {hoveredToken && (
                    <span className="rounded-full border border-emerald-500/35 bg-emerald-500/12 px-2.5 py-1 font-mono text-[11px] font-semibold text-emerald-300">
                      {hoveredToken}
                    </span>
                  )}
                </div>

                {/* Animated Segmented Category Proportion Bar */}
                <div className="space-y-1.5">
                  <div className="flex h-2 w-full overflow-hidden rounded-full border border-white/[0.08] bg-[#0F0F12]">
                    {scrubResult.stats.activeRedactions > 0 ? (
                      bucketStats
                        .filter((b) => b.count > 0)
                        .map((b) => (
                          <motion.div
                            key={b.id}
                            initial={false}
                            animate={{ width: `${b.pct}%` }}
                            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                            className={`h-full ${b.colorClass} border-r border-[#09090B]/60 last:border-r-0`}
                            title={`${b.label}: ${b.count} (${b.pct}%)`}
                          />
                        ))
                    ) : (
                      <div className="h-full w-0" />
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[10px] text-zinc-400">
                    {bucketStats.map((b) => (
                      <span
                        key={b.id}
                        className={`inline-flex items-center gap-1.5 tabular-nums transition ${
                          b.count > 0 ? 'text-zinc-300' : 'opacity-45'
                        }`}
                      >
                        <span className={`h-1.5 w-1.5 rounded-full ${b.colorClass}`} />
                        <span>{b.label}</span>
                        <span className="text-zinc-500">{b.count}</span>
                      </span>
                    ))}
                  </div>
                </div>

                {/* Detected Category Pills */}
                <div className="flex min-h-[26px] flex-wrap items-center gap-1.5">
                  {topCategories.length > 0 ? (
                    topCategories.map(([cat, count]) => (
                      <motion.span
                        key={cat}
                        layout
                        initial={{ opacity: 0, scale: 0.92 }}
                        animate={{ opacity: 1, scale: 1 }}
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-0.5 font-mono text-[11px] font-medium tabular-nums ${CATEGORY_META[cat].badgeClass}`}
                      >
                        <span>{count}</span>
                        <span>{CATEGORY_META[cat].label}</span>
                      </motion.span>
                    ))
                  ) : (
                    <span className="text-xs text-zinc-500">
                      Paste secrets or SQL below to inspect live detections.
                    </span>
                  )}
                </div>
              </div>

              {/* Ambient Continuous Security Marquee */}
              <div className="overflow-hidden rounded-xl border border-white/[0.08] bg-[#0F0F12] py-2">
                <div className="animate-marquee flex items-center gap-6 px-3 font-mono text-[10px] tracking-wider text-zinc-400">
                  {[...MARQUEE_PILLS, ...MARQUEE_PILLS].map((item, idx) => (
                    <span key={idx} className="inline-flex shrink-0 items-center gap-2">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-400/75" />
                      <span>{item}</span>
                    </span>
                  ))}
                </div>
              </div>

              {/* Sliding layoutId Mode Selector */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-zinc-300">Detection Sensitivity</span>
                  <span className="font-mono text-[11px] text-zinc-400">
                    {SCAN_MODES.find((m) => m.id === mode)?.label}
                  </span>
                </div>
                <div className="relative grid grid-cols-3 gap-1 rounded-xl border border-white/[0.08] bg-[#0F0F12] p-1">
                  {SCAN_MODES.map((m) => {
                    const active = mode === m.id;
                    return (
                      <motion.button
                        key={m.id}
                        type="button"
                        whileTap={{ scale: 0.98 }}
                        onClick={() => handleModeChange(m.id)}
                        title={m.hint}
                        className={`relative rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
                          active ? 'text-emerald-300' : 'text-zinc-400 hover:text-zinc-200'
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId="scan-mode-pill"
                            transition={{ type: 'spring', stiffness: 450, damping: 32 }}
                            className="absolute inset-0 rounded-lg border border-emerald-500/30 bg-emerald-500/12"
                          />
                        )}
                        <span className="relative z-10">{m.label}</span>
                      </motion.button>
                    );
                  })}
                </div>
              </div>
            </SpotlightCard>

            {/* BENTO 3 (5 Cols): Step 1 — Raw Input */}
            <SpotlightCard
              delay={0.12}
              className="flex flex-col overflow-hidden rounded-2xl p-6 lg:col-span-5"
            >
              <div className="flex items-center justify-between border-b border-white/[0.08] pb-4">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/[0.08] bg-[#0F0F12] font-mono text-xs font-bold tabular-nums text-zinc-200">
                    01
                  </span>
                  <div>
                    <h2 className="text-sm font-semibold tracking-[-0.02em] text-zinc-50">
                      Raw Input
                    </h2>
                    <p className="text-xs text-[#A1A1AA]">
                      {rawViewMode === 'xray'
                        ? 'Hover secrets to trace · Click blank space to edit'
                        : 'Select any word to mask · Local RAM only'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <div className="relative flex items-center rounded-lg border border-white/[0.08] bg-[#0F0F12] p-0.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setRawViewMode('edit')}
                      className={`relative inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-medium transition ${
                        rawViewMode === 'edit' ? 'text-zinc-50' : 'text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      {rawViewMode === 'edit' && (
                        <motion.span
                          layoutId="raw-view-pill"
                          transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                          className="absolute inset-0 rounded-md bg-white/[0.1]"
                        />
                      )}
                      <Pencil className="relative z-10 h-3 w-3" />
                      <span className="relative z-10">Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setRawViewMode('xray')}
                      className={`relative inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-medium transition ${
                        rawViewMode === 'xray'
                          ? 'text-emerald-300'
                          : 'text-zinc-400 hover:text-zinc-200'
                      }`}
                      title="Highlight exposed secrets directly inside your raw input"
                    >
                      {rawViewMode === 'xray' && (
                        <motion.span
                          layoutId="raw-view-pill"
                          transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                          className="absolute inset-0 rounded-md border border-emerald-500/30 bg-emerald-500/12"
                        />
                      )}
                      <ScanSearch className="relative z-10 h-3 w-3" />
                      <span className="relative z-10">X-Ray</span>
                    </button>
                  </div>

                    <button
                      type="button"
                      onClick={() => pasteFromClipboard('raw')}
                      className="inline-flex items-center gap-1 rounded-lg border border-white/[0.08] bg-[#0F0F12] px-2 py-1 text-[11px] font-medium text-zinc-300 transition hover:border-white/[0.16] hover:text-white"
                      title="Paste directly from clipboard"
                    >
                      <ClipboardPaste className="h-3 w-3" />
                      Paste
                    </button>

                  {rawInput && (
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.96 }}
                      onClick={() => {
                        setRawInput('');
                        setActivePresetId(null);
                        setRawViewMode('edit');
                      }}
                      className="rounded-lg px-2 py-1 text-xs text-zinc-400 transition hover:bg-white/[0.06] hover:text-white"
                    >
                      Clear
                    </motion.button>
                  )}
                </div>
              </div>

              <div
                className={`mt-4 flex flex-1 flex-col rounded-xl transition ${
                  isDraggingFile ? 'ring-2 ring-emerald-400/70' : ''
                }`}
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDraggingFile(true);
                }}
                onDragLeave={() => setIsDraggingFile(false)}
                onDrop={handleFileDrop}
              >
                {rawViewMode === 'edit' ? (
                  <textarea
                    ref={rawTextareaRef}
                    value={rawInput}
                    onChange={(e) => {
                      setRawInput(e.target.value);
                      setActivePresetId(null);
                    }}
                    onSelect={handleTextareaSelect}
                    onMouseUp={handleTextareaSelect}
                    onKeyUp={handleTextareaSelect}
                    placeholder="Paste .env secrets, crash logs, SQL queries, JSON payloads, or drop a file here..."
                    className="min-h-[255px] w-full flex-1 resize-none rounded-xl border border-white/[0.08] bg-[#0F0F12] p-4 font-mono text-xs leading-relaxed text-zinc-200 placeholder:text-zinc-600 focus:border-emerald-500/45 focus:outline-none focus:ring-1 focus:ring-emerald-500/25"
                    spellCheck={false}
                  />
                ) : (
                  <div
                    onClick={switchToEditAndFocus}
                    className="min-h-[255px] flex-1 cursor-text overflow-auto whitespace-pre-wrap break-words rounded-xl border border-white/[0.08] bg-[#0F0F12] p-4 font-mono text-xs leading-relaxed text-zinc-300"
                    title="Click empty text to edit, or click a highlighted secret to unmask/remask"
                  >
                    {!rawInput ? (
                      <span className="text-zinc-600">
                        Nothing to inspect yet — click to paste raw text...
                      </span>
                    ) : (
                      rawXraySegments.map((seg, idx) => {
                        if (!seg.span) return <span key={idx}>{seg.text}</span>;
                        const isLinked = Boolean(seg.token && hoveredToken === seg.token);
                        const dimmed = Boolean(hoveredToken && !isLinked);
                        return (
                          <motion.span
                            key={idx}
                            onMouseEnter={(e) =>
                              seg.token && handleTokenHoverStart(seg.token, e.currentTarget)
                            }
                            onMouseLeave={handleTokenHoverEnd}
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleVaultEntry(seg.span!.value);
                            }}
                            whileHover={{ scale: 1.02 }}
                            className={`mx-0.5 inline-block cursor-pointer rounded px-1.5 py-0.5 font-semibold underline decoration-rose-400/75 decoration-wavy underline-offset-2 transition ${
                              isLinked
                                ? 'bg-rose-500/30 text-white ring-1 ring-rose-400'
                                : dimmed
                                  ? 'bg-rose-500/10 text-rose-200/50 opacity-45'
                                  : 'bg-rose-500/18 text-rose-200 ring-1 ring-rose-500/35'
                            }`}
                          >
                            {seg.text}
                          </motion.span>
                        );
                      })
                    )}
                  </div>
                )}

                {/* IDE Status Gutter */}
                <div className="mt-2 flex items-center justify-between px-1 font-mono text-[10px] tabular-nums text-zinc-500">
                  <span>
                    {rawLines} lines · {rawInput.length} chars
                  </span>
                  <span>Drop .env / .sql / .json / .log</span>
                </div>

                {/* Highlight-to-Mask Animated Context Bar */}
                <AnimatePresence>
                  {selectedSnippet && rawViewMode === 'edit' && (
                    <motion.div
                      initial={{ opacity: 0, y: -6, scale: 0.98 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -6, scale: 0.98 }}
                      className="mt-3 flex flex-wrap items-center gap-1.5 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3 py-2"
                    >
                      <span className="text-[11px] font-medium text-emerald-200">
                        Mask{' '}
                        <code className="rounded bg-[#09090B] px-1.5 py-0.5 font-mono text-emerald-300">
                          {selectedSnippet}
                        </code>{' '}
                        as:
                      </span>
                      {QUICK_CUSTOM_CATEGORIES.map((cat) => (
                        <motion.button
                          key={cat}
                          type="button"
                          whileHover={{ scale: 1.02 }}
                          whileTap={{ scale: 0.97 }}
                          onClick={() => addCustomTerm(selectedSnippet, cat)}
                          className="rounded-lg border border-emerald-400/35 bg-emerald-500/20 px-2 py-0.5 font-mono text-[11px] font-semibold text-emerald-200 transition hover:bg-emerald-500/35"
                        >
                          {cat}
                        </motion.button>
                      ))}
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Custom Term Input + Chips */}
                <div className="mt-3.5 space-y-2.5 border-t border-white/[0.08] pt-3.5">
                  {fileNotice && (
                    <div className="flex items-center justify-between gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-200">
                      <span>{fileNotice}</span>
                      <button
                        type="button"
                        onClick={() => setFileNotice(null)}
                        className="text-amber-300 hover:text-white"
                        aria-label="Dismiss file notice"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  )}
                  <p className="text-[11px] text-zinc-400">
                    Tip: Automated rules catch keys, PII & schemas — highlight any plain-text person
                    or company name in <span className="text-zinc-200">Edit</span> mode to mask it too.
                  </p>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      addCustomTerm(newTermText, newTermCategory);
                    }}
                    className="flex items-center gap-1.5"
                  >
                    <input
                      type="text"
                      value={newTermText}
                      onChange={(e) => setNewTermText(e.target.value)}
                      placeholder="Add company, person, or project name..."
                      className="min-w-0 flex-1 rounded-xl border border-white/[0.08] bg-[#0F0F12] px-3 py-2 text-xs text-zinc-200 placeholder:text-zinc-500 focus:border-emerald-500/45 focus:outline-none"
                    />
                    <select
                      value={newTermCategory}
                      onChange={(e) => setNewTermCategory(e.target.value as EntityCategory)}
                      className="rounded-xl border border-white/[0.08] bg-[#0F0F12] px-2.5 py-2 font-mono text-xs text-zinc-300 focus:border-emerald-500/45 focus:outline-none"
                      aria-label="Custom entity category"
                    >
                      {QUICK_CUSTOM_CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                    <motion.button
                      type="submit"
                      whileHover={{ scale: 1.01 }}
                      whileTap={{ scale: 0.98 }}
                      className="inline-flex items-center gap-1 rounded-xl border border-white/[0.08] bg-[#0F0F12] px-3 py-2 text-xs font-medium text-zinc-200 transition hover:border-white/[0.16] hover:bg-white/[0.06]"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Add
                    </motion.button>
                  </form>

                  <AnimatePresence initial={false}>
                    {customTerms.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {customTerms.map((term) => (
                          <motion.span
                            key={term.id}
                            layout
                            initial={{ opacity: 0, scale: 0.88 }}
                            animate={{ opacity: 1, scale: 1 }}
                            exit={{ opacity: 0, scale: 0.85 }}
                            className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 font-mono text-[11px] text-emerald-200"
                          >
                            <span className="font-semibold text-emerald-300">{term.category}:</span>
                            <span>{term.term}</span>
                            <button
                              type="button"
                              onClick={() => removeCustomTerm(term.id)}
                              className="ml-0.5 rounded-full p-0.5 text-emerald-300/70 hover:bg-emerald-500/20 hover:text-white"
                              aria-label={`Remove ${term.term}`}
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </motion.span>
                        ))}
                      </div>
                    )}
                  </AnimatePresence>
                </div>
              </div>
            </SpotlightCard>

            {/* BENTO 4 (7 Cols): Step 2 — Safe Prompt (Wide Flagship Centerpiece) */}
            <SpotlightCard
              delay={0.18}
              topBeam
              className="flex flex-col overflow-hidden rounded-2xl p-6 lg:col-span-7"
            >
              <div className="flex items-center justify-between border-b border-white/[0.08] pb-4">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-emerald-500/30 bg-emerald-500/12 font-mono text-xs font-bold tabular-nums text-emerald-300">
                    02
                  </span>
                  <div>
                    <h2 className="text-sm font-semibold tracking-[-0.02em] text-zinc-50">
                      Safe Prompt
                    </h2>
                    <p className="text-xs text-[#A1A1AA]">
                      Copy & paste into ChatGPT, Claude, or Gemini with zero exposure
                    </p>
                  </div>
                </div>

                <div className="relative flex items-center rounded-lg border border-white/[0.08] bg-[#0F0F12] p-0.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setSafeViewMode('highlighted')}
                    className={`relative rounded-md px-2.5 py-1 font-medium transition ${
                      safeViewMode === 'highlighted'
                        ? 'text-zinc-50'
                        : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {safeViewMode === 'highlighted' && (
                      <motion.span
                        layoutId="safe-view-pill"
                        transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                        className="absolute inset-0 rounded-md bg-white/[0.1]"
                      />
                    )}
                    <span className="relative z-10">Tokens</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSafeViewMode('plain')}
                    className={`relative rounded-md px-2.5 py-1 font-medium transition ${
                      safeViewMode === 'plain' ? 'text-zinc-50' : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {safeViewMode === 'plain' && (
                      <motion.span
                        layoutId="safe-view-pill"
                        transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                        className="absolute inset-0 rounded-md bg-white/[0.1]"
                      />
                    )}
                    <span className="relative z-10">Plain</span>
                  </button>
                </div>
              </div>

              <div className="mt-4 flex flex-1 flex-col">
                <div className="relative min-h-[255px] flex-1 overflow-auto whitespace-pre-wrap break-words rounded-xl border border-white/[0.08] bg-[#0F0F12] p-4 font-mono text-xs leading-relaxed text-zinc-200">
                  {/* Emerald laser scanline sweep on scan / scenario change */}
                  {isScanning && (
                    <div
                      key={scanPulseKey}
                      className="animate-airlock-sweep pointer-events-none absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-transparent via-emerald-400/20 to-transparent"
                    />
                  )}

                  {!scrubResult.sanitizedText ? (
                    <span className="text-zinc-600">
                      Sanitized prompt with Stunt Double tokens will appear here automatically...
                    </span>
                  ) : safeViewMode === 'plain' ? (
                    scrubResult.sanitizedText
                  ) : (
                    scrubResult.segments.map((seg, idx) => {
                      if (!seg.isToken || !seg.entry) return <span key={idx}>{seg.text}</span>;
                      const isLinked = hoveredToken === seg.entry.token;
                      const dimmed = Boolean(hoveredToken && !isLinked);
                      return (
                        <motion.span
                          key={`${idx}-${seg.text}`}
                          initial={false}
                          animate={{ scale: isLinked ? 1.05 : 1, opacity: dimmed ? 0.45 : 1 }}
                          transition={{ type: 'spring', stiffness: 420, damping: 28 }}
                          onMouseEnter={(e) =>
                            handleTokenHoverStart(seg.entry!.token, e.currentTarget)
                          }
                          onMouseLeave={handleTokenHoverEnd}
                          className={`mx-0.5 inline-block cursor-default rounded-md px-1.5 py-0.5 font-semibold transition ${
                            CATEGORY_META[seg.entry.category].highlightClass
                          } ${isLinked ? 'ring-2 ring-emerald-400' : ''}`}
                        >
                          {seg.text}
                        </motion.span>
                      );
                    })
                  )}
                </div>

                {/* IDE Status Gutter */}
                <div className="mt-2 flex items-center justify-between px-1 font-mono text-[10px] tabular-nums text-zinc-500">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                    0 raw secrets exposed
                  </span>
                  <span>{scrubResult.stats.activeRedactions} stunt doubles active</span>
                </div>

                {/* Primary & Secondary Action Bar */}
                <div className="mt-4 space-y-2.5 border-t border-white/[0.08] pt-4">
                  <div className="flex flex-wrap items-center justify-between gap-2.5">
                    <motion.button
                      type="button"
                      whileHover={scrubResult.sanitizedText ? { scale: 1.01 } : undefined}
                      whileTap={scrubResult.sanitizedText ? { scale: 0.98 } : undefined}
                      onClick={() => copyToClipboard(scrubResult.sanitizedText, 'safe')}
                      disabled={!scrubResult.sanitizedText}
                      className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-bold text-zinc-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      {copiedSafe ? (
                        <>
                          <Check className="h-4 w-4" />
                          Copied Safe Prompt!
                        </>
                      ) : (
                        <>
                          <Copy className="h-4 w-4" />
                          Copy Safe Prompt
                        </>
                      )}
                    </motion.button>

                    <motion.button
                      type="button"
                      whileHover={scrubResult.sanitizedText ? { scale: 1.01 } : undefined}
                      whileTap={scrubResult.sanitizedText ? { scale: 0.98 } : undefined}
                      onClick={() => downloadTextFile(scrubResult.sanitizedText, 'stuntdouble-safe.txt')}
                      disabled={!scrubResult.sanitizedText}
                      className="inline-flex items-center justify-center rounded-xl border border-white/[0.08] bg-[#0F0F12] px-3 py-2.5 text-zinc-300 transition hover:border-white/[0.18] hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
                      title="Download sanitized prompt as .txt"
                      aria-label="Download Safe Prompt"
                    >
                      <Download className="h-4 w-4" />
                    </motion.button>

                    <motion.button
                      type="button"
                      whileHover={scrubResult.sanitizedText ? { scale: 1.01 } : undefined}
                      whileTap={scrubResult.sanitizedText ? { scale: 0.98 } : undefined}
                      onClick={handleSimulateAiReply}
                      disabled={!scrubResult.sanitizedText}
                      className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-4 py-2.5 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-40 ${
                        isStreamingAi
                          ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-200'
                          : 'border-white/[0.08] bg-[#0F0F12] text-zinc-200 hover:border-emerald-500/40 hover:text-emerald-200'
                      }`}
                      title={
                        isStreamingAi
                          ? 'Click to complete stream immediately'
                          : 'Stream a simulated AI reply and watch secrets snap back live'
                      }
                    >
                      <Wand2 className={`h-3.5 w-3.5 ${isStreamingAi ? 'animate-pulse text-emerald-400' : ''}`} />
                      <span>{isStreamingAi ? 'Streaming (Finish)' : 'Simulate AI Reply'}</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </motion.button>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-500">
                    <span>Open AI after copying:</span>
                    <div className="flex items-center gap-2">
                      {[
                        { label: 'ChatGPT', href: 'https://chatgpt.com/' },
                        { label: 'Claude', href: 'https://claude.ai/' },
                        { label: 'Gemini', href: 'https://gemini.google.com/' },
                      ].map((ai) => (
                        <a
                          key={ai.label}
                          href={ai.href}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="rounded-md border border-white/[0.08] bg-[#0F0F12] px-2 py-0.5 font-mono text-[10px] text-zinc-300 transition hover:border-emerald-500/40 hover:text-emerald-300"
                        >
                          {ai.label} ↗
                        </a>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </SpotlightCard>

            {/* BENTO 5 (7 Cols): Step 3 — AI Reply -> Auto-Restored */}
            <div ref={step3Ref} className="flex lg:col-span-7">
              <SpotlightCard
                delay={0.24}
                topBeam
                className={`flex w-full flex-col overflow-hidden rounded-2xl p-6 transition ${
                  isStreamingAi ? 'ring-1 ring-emerald-400/50' : ''
                }`}
              >
              <div className="flex items-center justify-between border-b border-white/[0.08] pb-4">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-emerald-500/30 bg-emerald-500/12 font-mono text-xs font-bold tabular-nums text-emerald-300">
                    03
                  </span>
                  <div>
                    <h2 className="text-sm font-semibold tracking-[-0.02em] text-zinc-50">
                      AI Reply → Auto-Restored
                    </h2>
                    <p className="text-xs text-[#A1A1AA]">
                      {isStreamingAi
                        ? 'Live AI stream snapping Stunt Doubles back...'
                        : 'Paste AI output to snap real secrets back locally'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => pasteFromClipboard('ai')}
                    className="inline-flex items-center gap-1 rounded-lg border border-white/[0.08] bg-[#0F0F12] px-2.5 py-1 text-[11px] font-medium text-zinc-300 transition hover:border-white/[0.16] hover:text-white"
                    title="Paste AI reply directly from clipboard"
                  >
                    <ClipboardPaste className="h-3 w-3" />
                    Paste Reply
                  </button>
                  <motion.button
                    type="button"
                    whileHover={{ scale: 1.01 }}
                    whileTap={{ scale: 0.98 }}
                    onClick={() => setRestoredHighlight((prev) => !prev)}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
                    restoredHighlight
                      ? 'border-emerald-500/35 bg-emerald-500/12 text-emerald-200'
                      : 'border-white/[0.08] bg-[#0F0F12] text-zinc-400'
                  }`}
                  title="Highlight restored tokens inside output"
                >
                  <Eye className="h-3 w-3" />
                  Highlights
                </motion.button>
                </div>
              </div>

              <div className="mt-4 flex flex-1 flex-col gap-3.5">
                <div className="relative">
                  <textarea
                    value={aiReply}
                    onChange={(e) => {
                      stopStreaming();
                      setAiReply(e.target.value);
                    }}
                    placeholder="Paste ChatGPT / Claude / Gemini reply containing [API_KEY_1], [ORG_1], etc. — or click 'Simulate AI Reply' in Step 2..."
                    className={`h-28 w-full resize-none rounded-xl border bg-[#0F0F12] p-3.5 font-mono text-xs leading-relaxed text-zinc-200 placeholder:text-zinc-600 focus:outline-none ${
                      isStreamingAi
                        ? 'border-emerald-400/55 ring-1 ring-emerald-400/25'
                        : 'border-white/[0.08] focus:border-emerald-500/45 focus:ring-1 focus:ring-emerald-500/25'
                    }`}
                    spellCheck={false}
                  />
                  {isStreamingAi && (
                    <span className="animate-caret pointer-events-none absolute bottom-3 left-3.5 inline-flex items-center gap-1 rounded bg-emerald-500/20 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-300">
                      AI streaming...
                    </span>
                  )}
                  {aiReply && !isStreamingAi && (
                    <button
                      type="button"
                      onClick={() => setAiReply('')}
                      className="absolute right-2.5 top-2.5 rounded-md border border-white/[0.08] bg-[#18181B] px-2 py-0.5 text-[10px] font-medium text-zinc-300 hover:text-white"
                    >
                      Clear
                    </button>
                  )}
                </div>

                {/* Restored Output Preview */}
                <div className="flex flex-1 flex-col rounded-xl border border-white/[0.08] bg-[#0F0F12] p-4">
                  <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.06] pb-2 text-[11px]">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-300">
                      <RotateCcw className={`h-3.5 w-3.5 ${isStreamingAi ? 'animate-spin' : ''}`} />
                      Restored Output
                    </span>
                    {aiReply && (
                      <motion.span
                        key={restoreResult.matchedCount}
                        initial={{ scale: 0.92 }}
                        animate={{ scale: 1 }}
                        className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 font-mono tabular-nums text-emerald-300"
                      >
                        <strong>{restoreResult.matchedCount}</strong> token replacement
                        {restoreResult.matchedCount === 1 ? '' : 's'} snapped back
                      </motion.span>
                    )}
                  </div>

                  <div className="min-h-[175px] flex-1 overflow-auto whitespace-pre-wrap break-words font-mono text-xs leading-relaxed text-zinc-200">
                    {!aiReply ? (
                      <span className="text-zinc-600">
                        Restored production-ready code or email will appear here automatically...
                      </span>
                    ) : restoredHighlight ? (
                      restoreResult.segments.map((seg, idx) => {
                        if (!seg.isRestored) return <span key={idx}>{seg.text}</span>;
                        const isLinked = Boolean(seg.token && hoveredToken === seg.token);
                        const dimmed = Boolean(hoveredToken && !isLinked);
                        return (
                          <motion.span
                            key={`${idx}-${seg.token}`}
                            initial={{ scale: 0.86, opacity: 0.4 }}
                            animate={{
                              scale: isLinked ? 1.05 : 1,
                              opacity: dimmed ? 0.45 : 1,
                            }}
                            transition={{ type: 'spring', stiffness: 450, damping: 24 }}
                            onMouseEnter={(e) =>
                              seg.token && handleTokenHoverStart(seg.token, e.currentTarget)
                            }
                            onMouseLeave={handleTokenHoverEnd}
                            className={`mx-0.5 inline-block cursor-default rounded-md bg-emerald-500/20 px-1.5 py-0.5 font-semibold text-emerald-200 transition ${
                              isLinked ? 'ring-2 ring-emerald-400' : 'ring-1 ring-emerald-500/45'
                            }`}
                          >
                            {seg.text}
                          </motion.span>
                        );
                      })
                    ) : (
                      restoreResult.restoredText
                    )}
                  </div>
                </div>

                {restoreResult.unmatchedTokens.length > 0 && !isStreamingAi && (
                  <div className="flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-200">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
                    <span>
                      Unmatched placeholder(s) in AI reply:{' '}
                      <code className="font-mono">{restoreResult.unmatchedTokens.join(', ')}</code>
                    </span>
                  </div>
                )}

                <div className="flex items-center gap-2">
                  <motion.button
                    type="button"
                    whileHover={restoreResult.restoredText ? { scale: 1.01 } : undefined}
                    whileTap={restoreResult.restoredText ? { scale: 0.98 } : undefined}
                    onClick={() => copyToClipboard(restoreResult.restoredText, 'restored')}
                    disabled={!restoreResult.restoredText}
                    className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/12 px-4 py-2.5 text-xs font-semibold text-emerald-200 transition hover:border-emerald-400/55 hover:bg-emerald-500/20 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {copiedRestored ? (
                      <>
                        <Check className="h-4 w-4" />
                        Copied Restored Output!
                      </>
                    ) : (
                      <>
                        <Copy className="h-4 w-4" />
                        Copy Restored Output
                      </>
                    )}
                  </motion.button>

                  <motion.button
                    type="button"
                    whileHover={restoreResult.restoredText ? { scale: 1.01 } : undefined}
                    whileTap={restoreResult.restoredText ? { scale: 0.98 } : undefined}
                    onClick={() => downloadTextFile(restoreResult.restoredText, 'stuntdouble-restored.txt')}
                    disabled={!restoreResult.restoredText}
                    className="inline-flex items-center justify-center rounded-xl border border-white/[0.08] bg-[#0F0F12] px-3 py-2.5 text-zinc-300 transition hover:border-white/[0.18] hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
                    title="Download restored output as .txt"
                    aria-label="Download Restored Output"
                  >
                    <Download className="h-4 w-4" />
                  </motion.button>
                </div>
              </div>
              </SpotlightCard>
            </div>

            {/* BENTO 6 (5 Cols): In-Memory Stunt Vault */}
            <div className="flex lg:col-span-5">
              <VaultDrawer
                vault={scrubResult.vault}
                hoveredToken={hoveredToken}
                onHoverToken={setHoveredToken}
                onToggleEntry={toggleVaultEntry}
                onEnableAll={() => setDisabledValues(new Set())}
                delay={0.3}
              />
            </div>
          </div>

          {/* Subtle Footer */}
          <footer className="flex flex-wrap items-center justify-between gap-2 pb-4 pt-1 text-xs text-zinc-500">
            <div className="flex items-center gap-2">
              <Lock className="h-3.5 w-3.5 text-emerald-500/75" />
              <span>
                Zero install · Zero backend · Built for locked-down corporate & MNC laptops
              </span>
            </div>
            <span className="font-mono text-[11px]">Esc → Panic Wipe</span>
          </footer>
        </main>

        <ZeroTrustModal
          open={auditOpen}
          onClose={() => setAuditOpen(false)}
          vaultSize={scrubResult.vault.length}
          scanMs={scrubResult.stats.scanMs}
        />
        <CommandPalette
          open={paletteOpen}
          onClose={() => setPaletteOpen(false)}
          items={commandItems}
        />
        <FloatingTokenTooltip info={tooltipInfo} />
      </div>
    </MotionConfig>
  );
}

export default App;
