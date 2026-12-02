import { Lock, RotateCcw, ScanSearch, ShieldCheck } from 'lucide-react';
import { motion } from 'motion/react';

interface AirlockPipelineProps {
  activeRedactions: number;
  restoredCount: number;
  isStreamingAi: boolean;
  isScanning: boolean;
  rawViewMode: 'edit' | 'xray';
  onToggleXray: () => void;
  onSimulateAi: () => void;
  hasRawInput: boolean;
}

export function AirlockPipeline({
  activeRedactions,
  restoredCount,
  isStreamingAi,
  isScanning,
  rawViewMode,
  onToggleXray,
  onSimulateAi,
  hasRawInput,
}: AirlockPipelineProps) {
  const hasSecrets = activeRedactions > 0;
  const hasRestored = restoredCount > 0;

  return (
    <div className="hidden items-center justify-between gap-2 rounded-xl border border-white/[0.08] bg-[#0F0F12] px-3.5 py-2.5 sm:flex">
      {/* Node 1: Exposed Secrets */}
      <motion.button
        type="button"
        whileHover={{ scale: 1.01 }}
        whileTap={{ scale: 0.98 }}
        onClick={onToggleXray}
        className={`flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left transition ${
          rawViewMode === 'xray'
            ? 'bg-white/[0.05] ring-1 ring-white/[0.12]'
            : 'hover:bg-white/[0.04]'
        }`}
        title="Toggle X-Ray Highlights on Raw Input"
      >
        <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/[0.08] bg-[#18181B] text-zinc-300">
          <ScanSearch className="h-3.5 w-3.5" />
        </span>
        <div>
          <div className="text-[11px] font-semibold text-zinc-100">
            Raw Input {rawViewMode === 'xray' ? '· X-Ray' : ''}
          </div>
          <div className="font-mono text-[10px] tabular-nums text-zinc-400">
            {hasSecrets ? `${activeRedactions} caught` : 'Idle'}
          </div>
        </div>
      </motion.button>

      <ConduitConnector active={hasSecrets} fast={isScanning} />

      {/* Center Gate: RAM Airlock */}
      <motion.div
        animate={isScanning ? { scale: [1, 1.05, 1] } : {}}
        transition={{ duration: 0.55 }}
        className="flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5"
      >
        <Lock className="h-3.5 w-3.5 text-emerald-400" />
        <span className="font-mono text-[10px] font-semibold tracking-wider text-emerald-300">
          AIRLOCK
        </span>
      </motion.div>

      <ConduitConnector active={hasSecrets} fast={isScanning} />

      {/* Node 2: Safe Stunt Doubles */}
      <div className="flex items-center gap-2.5 rounded-lg px-2 py-1.5">
        <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-emerald-500/25 bg-emerald-500/10 text-emerald-300">
          <ShieldCheck className="h-3.5 w-3.5" />
        </span>
        <div>
          <div className="text-[11px] font-semibold text-zinc-100">Stunt Doubles</div>
          <div className="font-mono text-[10px] text-zinc-400">
            {hasSecrets ? 'AI-safe' : 'Ready'}
          </div>
        </div>
      </div>

      <ConduitConnector active={isStreamingAi || hasRestored} fast={isStreamingAi} />

      {/* Node 3: Restored Locally */}
      <motion.button
        type="button"
        whileHover={hasRawInput ? { scale: 1.01 } : undefined}
        whileTap={hasRawInput ? { scale: 0.98 } : undefined}
        onClick={onSimulateAi}
        disabled={!hasRawInput}
        className={`flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left transition disabled:opacity-40 ${
          isStreamingAi || hasRestored
            ? 'bg-emerald-500/[0.08] ring-1 ring-emerald-500/25'
            : 'hover:bg-white/[0.04]'
        }`}
        title="Click to simulate live AI response restoration"
      >
        <span
          className={`flex h-7 w-7 items-center justify-center rounded-lg border border-emerald-500/25 bg-emerald-500/10 text-emerald-300 ${
            isStreamingAi ? 'animate-spin' : ''
          }`}
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </span>
        <div>
          <div className="text-[11px] font-semibold text-zinc-100">
            {isStreamingAi ? 'Snapping...' : 'Restored'}
          </div>
          <div className="font-mono text-[10px] tabular-nums text-zinc-400">
            {hasRestored ? `${restoredCount} restored` : 'Simulate AI'}
          </div>
        </div>
      </motion.button>
    </div>
  );
}

function ConduitConnector({ active, fast }: { active: boolean; fast?: boolean }) {
  return (
    <div className="relative flex flex-1 items-center px-1">
      <svg className="h-3 w-full overflow-visible" viewBox="0 0 100 12" preserveAspectRatio="none">
        <line
          x1="0"
          y1="6"
          x2="100"
          y2="6"
          stroke="rgba(255,255,255,0.1)"
          strokeWidth="1.25"
        />
        {active && (
          <line
            x1="0"
            y1="6"
            x2="100"
            y2="6"
            stroke="#10b981"
            strokeOpacity="0.65"
            strokeWidth="1.75"
            className="animate-conduit-flow"
            style={fast ? { animationDuration: '420ms' } : undefined}
          />
        )}
      </svg>
      {active && (
        <motion.span
          className="absolute h-1.5 w-1.5 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]"
          animate={{ left: ['4%', '92%'], opacity: [0, 1, 1, 0] }}
          transition={{
            duration: fast ? 0.7 : 1.9,
            repeat: Infinity,
            ease: 'easeInOut',
          }}
        />
      )}
    </div>
  );
}
