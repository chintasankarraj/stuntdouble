import { Eye, EyeOff, Lock, ToggleLeft, ToggleRight } from 'lucide-react';
import { motion } from 'motion/react';
import { useState } from 'react';
import { CATEGORY_META, type VaultEntry } from '../engine/types';
import { SpotlightCard } from './SpotlightCard';

interface VaultDrawerProps {
  vault: VaultEntry[];
  hoveredToken: string | null;
  onHoverToken: (token: string | null) => void;
  onToggleEntry: (rawValue: string) => void;
  onEnableAll: () => void;
  delay?: number;
}

export function VaultDrawer({
  vault,
  hoveredToken,
  onHoverToken,
  onToggleEntry,
  onEnableAll,
  delay = 0.28,
}: VaultDrawerProps) {
  const [hideSecrets, setHideSecrets] = useState(false);

  const enabledCount = vault.filter((v) => v.enabled).length;
  const hasDisabled = enabledCount < vault.length;

  return (
    <SpotlightCard delay={delay} className="flex h-full w-full flex-col overflow-hidden rounded-2xl p-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] pb-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl border border-emerald-500/25 bg-emerald-500/10">
            <Lock className="h-4 w-4 text-emerald-400" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold tracking-[-0.02em] text-zinc-50">
                In-Memory Stunt Vault
              </h2>
              <span className="rounded-full border border-white/[0.08] bg-[#0F0F12] px-2 py-0.5 font-mono text-[11px] tabular-nums text-zinc-300">
                {enabledCount}/{vault.length}
              </span>
            </div>
            <p className="text-xs text-zinc-400">
              Volatile RAM lookup · Hover row to trace across panels
            </p>
          </div>
        </div>

        {vault.length > 0 && (
          <div className="flex items-center gap-2">
            {hasDisabled && (
              <motion.button
                type="button"
                whileHover={{ scale: 1.01 }}
                whileTap={{ scale: 0.98 }}
                onClick={onEnableAll}
                className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 text-[11px] font-medium text-emerald-300 transition hover:bg-emerald-500/20"
              >
                Re-mask all
              </motion.button>
            )}
            <motion.button
              type="button"
              whileHover={{ scale: 1.01 }}
              whileTap={{ scale: 0.98 }}
              onClick={() => setHideSecrets((prev) => !prev)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.08] bg-[#0F0F12] px-3 py-1.5 text-xs font-medium text-zinc-300 transition hover:border-white/[0.18] hover:text-white"
              title="Blur real values when screen-sharing or recording a demo"
            >
              {hideSecrets ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
              <span>{hideSecrets ? 'Reveal' : 'Blur'}</span>
            </motion.button>
          </div>
        )}
      </div>

      <div className="mt-4 flex-1 overflow-hidden rounded-xl border border-white/[0.08] bg-[#0F0F12]">
        {vault.length === 0 ? (
          <div className="flex h-full min-h-[260px] items-center justify-center px-5 py-8 text-center text-xs text-zinc-400">
            No sensitive entities mapped yet. Paste code, `.env`, SQL, or client emails above.
          </div>
        ) : (
          <div className="h-full max-h-[380px] overflow-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead className="sticky top-0 z-10 bg-[#141418]/95 font-mono text-[10px] uppercase tracking-wider text-zinc-400 backdrop-blur">
                <tr className="border-b border-white/[0.08]">
                  <th className="px-3.5 py-2.5 font-medium">Token</th>
                  <th className="px-3 py-2.5 font-medium">Real Value</th>
                  <th className="hidden px-3 py-2.5 font-medium sm:table-cell">Type</th>
                  <th className="px-3.5 py-2.5 text-right font-medium">Mask</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {vault.map((entry) => {
                  const meta = CATEGORY_META[entry.category];
                  const isLinked = hoveredToken === entry.token;
                  const dimmedByOther = hoveredToken !== null && !isLinked;
                  return (
                    <motion.tr
                      key={`${entry.category}::${entry.rawValue}`}
                      layout="position"
                      onMouseEnter={() => onHoverToken(entry.token)}
                      onMouseLeave={() => onHoverToken(null)}
                      title={`${entry.reason} (${entry.count} hit${entry.count === 1 ? '' : 's'})`}
                      className={`transition-all duration-150 ${
                        isLinked
                          ? 'bg-emerald-500/[0.12] ring-1 ring-inset ring-emerald-400/40'
                          : !entry.enabled
                            ? 'opacity-40 hover:opacity-75'
                            : dimmedByOther
                              ? 'opacity-45'
                              : 'hover:bg-white/[0.03]'
                      }`}
                    >
                      <td className="px-3.5 py-2.5 font-mono font-semibold text-emerald-300">
                        {entry.token}
                      </td>
                      <td className="max-w-[165px] truncate px-3 py-2.5 font-mono text-zinc-200">
                        <span className={hideSecrets ? 'select-none blur-sm transition' : 'transition'}>
                          {entry.rawValue}
                        </span>
                      </td>
                      <td className="hidden px-3 py-2.5 sm:table-cell">
                        <span
                          className={`inline-flex items-center rounded-md border px-2 py-0.5 font-mono text-[10px] font-medium ${meta.badgeClass}`}
                        >
                          {meta.label}
                        </span>
                      </td>
                      <td className="px-3.5 py-2.5 text-right">
                        <motion.button
                          type="button"
                          whileTap={{ scale: 0.92 }}
                          onClick={() => onToggleEntry(entry.rawValue)}
                          className="inline-flex items-center text-zinc-300 transition hover:text-white"
                          title={
                            entry.enabled
                              ? 'Click to unmask this value (false positive override)'
                              : 'Click to mask this value again'
                          }
                        >
                          {entry.enabled ? (
                            <ToggleRight className="h-5 w-5 text-emerald-400" />
                          ) : (
                            <ToggleLeft className="h-5 w-5 text-zinc-500" />
                          )}
                        </motion.button>
                      </td>
                    </motion.tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </SpotlightCard>
  );
}
