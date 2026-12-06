import { Command, Info, Trash2 } from 'lucide-react';
import { motion } from 'motion/react';
import { BrandMark } from './BrandMark';

interface HeaderBarProps {
  activeRedactions: number;
  scanMs: number;
  hasContent: boolean;
  onPanicWipe: () => void;
  onOpenAudit: () => void;
  onOpenPalette: () => void;
}

export function HeaderBar({
  activeRedactions,
  scanMs,
  hasContent,
  onPanicWipe,
  onOpenAudit,
  onOpenPalette,
}: HeaderBarProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-white/[0.08] bg-[#09090B]/85 backdrop-blur-xl">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6 lg:px-8">
        <div className="flex items-center gap-3">
          <BrandMark className="h-9 w-9 shrink-0" />
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-base font-bold tracking-[-0.02em] text-zinc-50 sm:text-lg">
              StuntDouble
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              {['Zero-Server', '100% Local', '2-Way Airlock'].map((badge) => (
                <span
                  key={badge}
                  className="inline-flex rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 font-mono text-[10px] font-medium text-emerald-300 sm:px-2.5 sm:text-[11px]"
                >
                  {badge}
                </span>
              ))}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <motion.button
            type="button"
            whileHover={{ scale: 1.01 }}
            whileTap={{ scale: 0.98 }}
            onClick={onOpenAudit}
            className="group inline-flex items-center gap-2 rounded-full border border-emerald-500/25 bg-emerald-500/[0.08] px-3.5 py-1.5 font-mono text-[11px] font-medium text-emerald-300 transition hover:border-emerald-400/50 hover:bg-emerald-500/[0.14]"
            title="Inspect live zero-storage & zero-network guarantees"
          >
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
            </span>
            <span>RAM-ONLY · 0 NETWORK CALLS</span>
            <Info className="h-3.5 w-3.5 text-emerald-300/70 transition group-hover:text-emerald-200" />
          </motion.button>

          {activeRedactions > 0 && (
            <div className="hidden items-center gap-1.5 rounded-full border border-white/[0.08] bg-[#18181B] px-3 py-1.5 font-mono text-[11px] tabular-nums text-zinc-300 md:inline-flex">
              <span className="font-semibold text-emerald-400">{activeRedactions}</span>
              <span className="text-zinc-400">shielded · {scanMs}ms</span>
            </div>
          )}

          <motion.button
            type="button"
            whileHover={{ scale: 1.01 }}
            whileTap={{ scale: 0.98 }}
            onClick={onOpenPalette}
            className="hidden items-center gap-1.5 rounded-xl border border-white/[0.08] bg-[#18181B] px-2.5 py-1.5 text-xs font-medium text-zinc-300 transition hover:border-white/[0.18] hover:text-white sm:inline-flex"
            title="Open quick command palette (Ctrl+K / Cmd+K)"
          >
            <Command className="h-3.5 w-3.5 text-emerald-400" />
            <span>Commands</span>
            <kbd className="rounded border border-white/[0.1] bg-[#09090B] px-1.5 py-0.5 font-mono text-[10px] text-zinc-400">
              ⌘K
            </kbd>
          </motion.button>

          <motion.button
            type="button"
            whileHover={hasContent ? { scale: 1.01 } : undefined}
            whileTap={hasContent ? { scale: 0.98 } : undefined}
            onClick={onPanicWipe}
            disabled={!hasContent}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.08] bg-[#18181B] px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:border-rose-500/40 hover:bg-rose-500/10 hover:text-rose-200 disabled:cursor-not-allowed disabled:opacity-35"
            title="Wipe all inputs, outputs, and RAM token mappings (Esc)"
          >
            <Trash2 className="h-3.5 w-3.5 text-rose-400" />
            <span>Panic Wipe</span>
            <kbd className="hidden rounded border border-white/[0.1] bg-[#09090B] px-1.5 py-0.5 font-mono text-[10px] text-zinc-400 sm:inline">
              Esc
            </kbd>
          </motion.button>
        </div>
      </div>
    </header>
  );
}
