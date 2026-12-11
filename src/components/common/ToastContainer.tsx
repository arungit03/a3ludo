import { AnimatePresence, motion } from 'framer-motion';
import { AlertCircle, CheckCircle2, Info, TriangleAlert, X } from 'lucide-react';
import { useToastStore } from '@/stores/toastStore';

const variantStyles = {
  info: {
    border: 'border-violet-300/32 bg-[#160636]/96 shadow-[inset_0_1px_0_rgba(255,255,255,0.16),0_18px_38px_-14px_rgba(147,51,234,0.55)]',
    Icon: Info,
    iconBg: 'bg-violet-500/22 border-violet-300/35',
    iconColor: 'text-violet-200',
  },
  success: {
    border: 'border-emerald-400/38 bg-[#0E2421]/96 shadow-[inset_0_1px_0_rgba(255,255,255,0.14),0_18px_38px_-14px_rgba(34,197,94,0.38)]',
    Icon: CheckCircle2,
    iconBg: 'bg-emerald-500/20 border-emerald-400/40',
    iconColor: 'text-emerald-300',
  },
  warning: {
    border: 'border-amber-300/42 bg-[#25150E]/96 shadow-[inset_0_1px_0_rgba(254,240,138,0.2),0_18px_38px_-14px_rgba(251,191,36,0.38)]',
    Icon: TriangleAlert,
    iconBg: 'bg-amber-400/20 border-amber-300/45',
    iconColor: 'text-amber-300',
  },
  error: {
    border: 'border-rose-400/40 bg-[#2A0D25]/96 shadow-[inset_0_1px_0_rgba(255,255,255,0.14),0_18px_38px_-14px_rgba(244,63,94,0.45)]',
    Icon: AlertCircle,
    iconBg: 'bg-rose-500/22 border-rose-400/40',
    iconColor: 'text-rose-200',
  },
};

export function ToastContainer() {
  const toasts = useToastStore((s) => s.toasts);
  const dismissToast = useToastStore((s) => s.dismissToast);

  return (
    <div
      className="fixed top-[calc(4.35rem_+_env(safe-area-inset-top))] left-3 right-3 z-[70] flex max-w-[calc(100vw-1.5rem)] sm:max-w-sm flex-col gap-2 pointer-events-none md:top-auto md:bottom-5 md:left-auto md:right-5"
      aria-live="polite"
      aria-atomic="true"
    >
      <AnimatePresence initial={false}>
        {toasts.map((toast) => {
          const cfg = variantStyles[toast.variant];
          const Icon = cfg.Icon;
          return (
            <motion.div
              key={toast.id}
              role="status"
              initial={{ opacity: 0, y: -8, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -6, scale: 0.98 }}
              transition={{ duration: 0.16, ease: 'easeOut' }}
              className={`pointer-events-auto flex items-start gap-3 rounded-2xl border p-3.5 backdrop-blur-xl ${cfg.border}`}
            >
              <span
                className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border ${cfg.iconBg}`}
                aria-hidden="true"
              >
                <Icon className={`h-4 w-4 ${cfg.iconColor}`} />
              </span>
              <div className="min-w-0 flex-1 pt-0.5">
                <p className="text-sm font-bold text-white leading-snug">{toast.title}</p>
                {toast.description && (
                  <p className="mt-0.5 text-xs text-violet-100/90 leading-relaxed">{toast.description}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                aria-label="Dismiss notification"
                className="inline-flex h-11 w-11 -mr-1.5 -mt-1.5 shrink-0 items-center justify-center rounded-xl text-violet-200 hover:text-white hover:bg-violet-500/25 active:scale-95 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
