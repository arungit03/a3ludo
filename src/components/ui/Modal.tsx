import { useEffect, useId, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { motion } from 'framer-motion';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  description?: string;
  children: ReactNode;
  maxWidthClass?: string;
  closeOnBackdrop?: boolean;
}

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  maxWidthClass = 'max-w-lg',
  closeOnBackdrop = true,
}: ModalProps) {
  const uid = useId();
  const titleId = `modal-title-${uid}`;
  const descId = `modal-desc-${uid}`;
  const panelRef = useRef<HTMLDivElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open) return;
    previousFocusRef.current = document.activeElement as HTMLElement | null;
    document.body.style.overflow = 'hidden';

    const focusTimer = window.setTimeout(() => {
      panelRef.current?.focus();
    }, 10);

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onCloseRef.current();
        return;
      }

      if (event.key === 'Tab') {
        const focusable = panelRef.current?.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        );
        const first = focusable?.[0];
        const last = focusable ? focusable[focusable.length - 1] : undefined;

        if (!first || !last) {
          event.preventDefault();
          panelRef.current?.focus();
        } else if (!panelRef.current?.contains(document.activeElement)) {
          event.preventDefault();
          (event.shiftKey ? last : first).focus();
        } else if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = '';
      previousFocusRef.current?.focus();
    };
  }, [open]);

  if (!open) return null;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
      className="fixed inset-0 z-[50] flex items-center justify-center p-3 sm:p-4 bg-[#070114]/86 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby={title ? titleId : description ? descId : undefined}
      aria-label={!title && !description ? 'Dialog' : undefined}
      aria-describedby={description ? descId : undefined}
      onClick={(e) => {
        if (closeOnBackdrop && e.target === e.currentTarget) onClose();
      }}
    >
      <motion.div
        initial={{ y: 20, opacity: 0, scale: 0.95 }}
        animate={{ y: 0, opacity: 1, scale: 1 }}
        exit={{ y: 20, opacity: 0, scale: 0.95 }}
        transition={{ type: 'spring', stiffness: 400, damping: 28 }}
        ref={panelRef}
        tabIndex={-1}
        className={`w-full max-w-[calc(100vw-1.5rem)] ${maxWidthClass} glass-card rounded-2xl p-4 sm:p-6 text-white border border-violet-300/30 shadow-[inset_0_1px_0_rgba(254,240,138,0.22),0_28px_72px_-24px_rgba(4,1,14,0.98),0_0_48px_-16px_rgba(147,51,234,0.58)] outline-none max-h-[calc(100dvh_-_1.5rem)] overflow-y-auto`}
      >
        {title || description ? (
          <div className="flex items-start justify-between gap-3 border-b border-violet-300/15 pb-4 mb-5">
            <div className="min-w-0">
              {title && (
                <h2 id={titleId} className="font-display text-lg sm:text-xl font-extrabold tracking-tight text-white">
                  {title}
                </h2>
              )}
              {description && (
                <p id={descId} className="mt-1 text-xs sm:text-sm text-violet-100/90 leading-relaxed">
                  {description}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close modal"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-violet-300/25 bg-[#1B0740]/85 text-violet-100 hover:border-amber-300/55 hover:bg-violet-500/25 hover:text-white active:scale-95 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        ) : null}
        {children}
      </motion.div>
    </motion.div>
  );
}
