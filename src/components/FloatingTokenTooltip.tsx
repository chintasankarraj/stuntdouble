import { AnimatePresence, motion } from 'motion/react';
import { CATEGORY_META, type EntityCategory } from '../engine/types';

export interface TooltipAnchor {
  token: string;
  rawValue: string;
  category: EntityCategory;
  reason: string;
  entropy?: number;
  x: number;
  y: number;
  placeBelow: boolean;
}

function maskPreview(raw: string): string {
  const clean = raw.replace(/\s+/g, ' ').trim();
  if (clean.length <= 6) return '••••••';
  if (clean.length <= 12) return `${clean.slice(0, 2)}••••${clean.slice(-2)}`;
  return `${clean.slice(0, 5)}••••${clean.slice(-4)}`;
}

export function FloatingTokenTooltip({ info }: { info: TooltipAnchor | null }) {
  return (
    <AnimatePresence>
      {info && (
        <motion.div
          key={info.token}
          initial={{ opacity: 0, scale: 0.94, y: info.placeBelow ? -4 : 4 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96 }}
          transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
          style={{
            position: 'fixed',
            left: info.x,
            top: info.y,
            transform: info.placeBelow ? 'translate(-50%, 0)' : 'translate(-50%, -100%)',
          }}
          className="pointer-events-none z-50 w-64 rounded-xl border border-white/[0.12] bg-[#141418]/95 p-3 shadow-[0_12px_32px_-8px_rgba(0,0,0,0.85)] backdrop-blur-xl"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-xs font-bold text-emerald-300">{info.token}</span>
            <span
              className={`inline-flex items-center rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-medium ${CATEGORY_META[info.category].badgeClass}`}
            >
              {CATEGORY_META[info.category].label}
            </span>
          </div>

          <div className="mt-2 rounded-lg border border-white/[0.08] bg-[#09090B] px-2.5 py-1.5 font-mono text-[11px] text-zinc-200">
            <span className="text-zinc-500">Shields: </span>
            <span>{maskPreview(info.rawValue)}</span>
          </div>

          <div className="mt-1.5 flex items-center justify-between gap-2 text-[10px] text-zinc-400">
            <span className="truncate">{info.reason}</span>
            {info.entropy !== undefined && (
              <span className="shrink-0 font-mono text-emerald-400/90">{info.entropy} b/ch</span>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
