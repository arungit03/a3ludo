import { Link } from 'react-router-dom';
import { BrandLogo } from '@/components/common/BrandLogo';

export function Footer() {
  return (
    <footer className="app-footer py-10 px-4 sm:px-6">
      <div className="mx-auto max-w-7xl flex flex-col gap-8 md:flex-row md:items-center md:justify-between">
        <div className="space-y-3 max-w-sm">
          <BrandLogo size="sm" to="/" />
          <p className="text-xs text-violet-200/85 leading-relaxed">
            LUDO ARENA is a real-time multiplayer Ludo platform featuring deterministic server-verified rules, tournaments, virtual coin rewards, and cross-platform Web, PWA, and Android play. Virtual coins carry no cash value.
          </p>
        </div>

        <nav aria-label="Legal and support links" className="grid grid-cols-2 gap-x-10 gap-y-2.5 text-sm font-medium">
          <Link to="/legal/terms" className="text-violet-200 hover:text-white transition-colors">
            Terms of Service
          </Link>
          <Link to="/legal/privacy" className="text-violet-200 hover:text-white transition-colors">
            Privacy Policy
          </Link>
          <Link to="/legal/fair-play" className="text-violet-200 hover:text-white transition-colors">
            Fair Play &amp; RNG
          </Link>
          <Link to="/legal/support" className="text-violet-200 hover:text-white transition-colors">
            Help &amp; Support
          </Link>
        </nav>
      </div>
      <div className="mx-auto mt-8 max-w-7xl border-t border-violet-400/20 pt-5 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-violet-300">
        <span>&copy; {new Date().getFullYear()} LUDO ARENA. All rights reserved.</span>
        <span>Virtual Gameplay Rewards Only &bull; Zero Cash Wagering</span>
      </div>
    </footer>
  );
}
