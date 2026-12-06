import { AnimatePresence, motion } from 'framer-motion';
import { AlertCircle, CheckCircle2, Info, TriangleAlert, X } from 'lucide-react';
import { useToastStore } from '@/stores/toastStore';

const variantStyles = {
  info: {
    border: 'border-violet-300/25 bg-[#171B29]/96',
    Icon: Info,
    iconColor: 'text-violet-300',
  },
  success: {
    border: 'border-emerald-400/30 bg-[#14241F]/96',
    Icon: CheckCircle2,
    iconColor: 'text-emerald-300',
  },
  warning: {
    border: 'border-amber-300/35 bg-[#272216]/96',
    Icon: TriangleAlert,
    iconColor: 'text-amber-300',
  },
  error: {
    border: 'border-rose-400/35 bg-[#291923]/96',
    Icon: AlertCircle,
    iconColor: 'text-rose-300',
  },
};

export function ToastContainer() {
  const toasts = useToastStore((s) => s.toasts);
  const dismissToast = useToastStore((s) => s.dismissToast);

  return (
    <div
      className="fixed top-[calc(4.25rem_+_env(safe-area-inset-top))] left-3 right-3 z-[70] flex max-w-sm flex-col gap-2 pointer-events-none md:top-auto md:bottom-5 md:left-auto md:right-5"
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
              className={`pointer-events-auto flex items-start gap-3 rounded-2xl border p-3.5 shadow-xl backdrop-blur-xl ${cfg.border}`}
            >
              <Icon className={`h-5 w-5 shrink-0 mt-0.5 ${cfg.iconColor}`} aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold text-white">{toast.title}</p>
                {toast.description && (
                  <p className="mt-0.5 text-xs text-violet-100/80 leading-relaxed">{toast.description}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                aria-label="Dismiss notification"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-violet-200 hover:text-white hover:bg-violet-500/25 cursor-pointer"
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
