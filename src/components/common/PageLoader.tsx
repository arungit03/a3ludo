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
        animate={{ scale: [1, 1.05, 1] }}
        transition={{ repeat: Infinity, duration: 1.8, ease: 'easeInOut' }}
        className="relative h-20 w-20 rounded-2xl border border-amber-300/50 bg-[#111113] p-1 shadow-[0_0_32px_rgba(251,191,36,0.3)]"
        aria-hidden="true"
      >
        <img
          src="/icons/logo-full.png"
          alt=""
          className="h-full w-full rounded-xl object-cover"
        />
      </motion.div>
      <div>
        <p className="font-display text-sm font-bold tracking-widest text-white uppercase">
          {label}
        </p>
        <p className="mt-1 text-xs text-indigo-200/85">Synchronizing board assets &amp; engine</p>
      </div>
    </div>
  );
}
