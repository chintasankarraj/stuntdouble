import { CheckCircle2, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { BrandMark } from './BrandMark';

interface ZeroTrustModalProps {
  open: boolean;
  onClose: () => void;
  vaultSize: number;
  scanMs: number;
}

export function ZeroTrustModal({ open, onClose, vaultSize, scanMs }: ZeroTrustModalProps) {
  const localStorageCount = typeof window !== 'undefined' ? window.localStorage.length : 0;
  const sessionStorageCount = typeof window !== 'undefined' ? window.sessionStorage.length : 0;

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#09090B]/85 p-4 backdrop-blur-md"
          onClick={onClose}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Zero-Trust Architecture Audit"
            initial={{ opacity: 0, scale: 0.95, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 6 }}
            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
            className="bento-card w-full max-w-lg rounded-2xl p-6 sm:p-7"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <BrandMark className="h-10 w-10 shrink-0" />
                <div>
                  <h2 className="text-base font-bold tracking-[-0.02em] text-zinc-50">
                    Zero-Trust Architecture Audit
                  </h2>
                  <p className="text-xs text-zinc-400">
                    Built for locked-down corporate & MNC laptops
                  </p>
                </div>
              </div>
              <motion.button
                type="button"
                whileTap={{ scale: 0.94 }}
                onClick={onClose}
                className="rounded-lg p-1.5 text-zinc-400 transition hover:bg-white/[0.06] hover:text-white"
                aria-label="Close audit modal"
              >
                <X className="h-4 w-4" />
              </motion.button>
            </div>

            <div className="mt-5 space-y-2.5">
              <AuditRow
                title="Zero Browser Extension Required"
                detail="Runs inside a standard tab — works even when corporate IT blocks unapproved Chrome extensions."
              />
              <AuditRow
                title="Zero Network Requests"
                detail="No backend APIs, no telemetry, and fonts are locally bundled. Open DevTools → Network to verify 0 outbound calls."
              />
              <AuditRow
                title={`Zero Disk Persistence (localStorage: ${localStorageCount}, sessionStorage: ${sessionStorageCount})`}
                detail={`Your ${vaultSize} token mapping(s) live strictly in volatile JavaScript RAM. Refreshing or pressing Esc wipes everything.`}
              />
              <AuditRow
                title={`Deterministic + Shannon Entropy Engine (${scanMs}ms)`}
                detail="Combines Luhn card validation, JWT/DB URI/key prefixes, SQL/JSON heuristics, and base-2 Shannon entropy scoring."
              />
            </div>

            <div className="mt-6 flex justify-end">
              <motion.button
                type="button"
                whileHover={{ scale: 1.01 }}
                whileTap={{ scale: 0.98 }}
                onClick={onClose}
                className="rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-zinc-950 transition hover:bg-emerald-400"
              >
                Done
              </motion.button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function AuditRow({ title, detail }: { title: string; detail: string }) {
  return (
    <div className="flex gap-3 rounded-xl border border-white/[0.08] bg-[#0F0F12] p-3.5">
      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
      <div>
        <div className="text-xs font-semibold text-zinc-100">{title}</div>
        <div className="mt-0.5 text-xs leading-relaxed text-zinc-400">{detail}</div>
      </div>
    </div>
  );
}
