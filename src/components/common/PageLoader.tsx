import { motion } from 'framer-motion';

interface PageLoaderProps {
  label?: string;
}

export function PageLoader({ label = 'Preparing Arena...' }: PageLoaderProps) {
  return (
    <div
      className="min-h-[60dvh] flex flex-col items-center justify-center gap-5 px-6 text-center"
      role="status"
      aria-live="polite"
    >
      <motion.div
        animate={{ rotate: 360 }}
        transition={{ repeat: Infinity, duration: 2.2, ease: 'linear' }}
        className="relative grid h-16 w-16 grid-cols-2 gap-1.5 rounded-2xl bg-[#220E50] p-2.5 border-2 border-violet-400/70 shadow-[0_12px_36px_rgba(139,92,246,0.45)]"
        aria-hidden="true"
      >
        <span className="rounded-md bg-red-500" />
        <span className="rounded-md bg-green-500" />
        <span className="rounded-md bg-blue-500" />
        <span className="rounded-md bg-amber-400" />
      </motion.div>
      <div>
        <p className="font-display text-sm font-bold tracking-widest text-white uppercase">
          {label}
        </p>
        <p className="mt-1 text-xs text-violet-200">Synchronizing board assets &amp; engine</p>
      </div>
    </div>
  );
}
