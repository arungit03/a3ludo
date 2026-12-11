import { useNavigate } from 'react-router-dom';
import { Bot, CheckCircle2, Gamepad2, RefreshCw, WifiOff, XCircle } from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { Card } from '@/components/common/Card';
import { Button } from '@/components/common/Button';
import { Badge } from '@/components/common/Badge';

export default function OfflinePage() {
  const navigate = useNavigate();

  return (
    <AppShell hideMobileNav>
      <div className="mx-auto max-w-2xl px-4 py-8 sm:py-12 space-y-5">
        {/* Offline Local/Bot Quick-Launch Banner */}
        <Card
          variant="glass"
          className="flex flex-wrap items-center justify-between gap-3 border-emerald-400/45 bg-gradient-to-r from-emerald-500/15 via-[#1C0744]/92 to-amber-400/10 px-4 py-3"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-400 animate-pulse shrink-0" />
            <p className="text-xs font-bold text-emerald-100 truncate">
              Offline Local Engine Cached &mdash; Instant Bot &amp; Pass &amp; Play Ready
            </p>
          </div>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => window.location.reload()}
            leftIcon={<RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}
          >
            Retry Connection
          </Button>
        </Card>

        <Card variant="bezel" padding="lg" className="space-y-6 text-center">
          <div className="mx-auto h-16 w-16 rounded-2xl bg-amber-400/20 border border-amber-300/50 flex items-center justify-center text-amber-300 shadow-[0_0_24px_rgba(251,191,36,0.28)]">
            <WifiOff className="h-8 w-8" aria-hidden="true" />
          </div>

          <div className="space-y-2">
            <Badge tone="amber">PWA Offline Shell</Badge>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-white">
              You Are Currently Offline
            </h1>
            <p className="text-sm text-violet-200 leading-relaxed max-w-xl mx-auto">
              The LUDO ARENA app shell and deterministic local game engine are cached on your device.
              <strong className="text-white"> Online multiplayer, matchmaking, friends, chat, coins, and tournaments</strong>{' '}
              require an active internet connection, while <strong className="text-white">Local Pass &amp; Play</strong> and{' '}
              <strong className="text-white">Computer Bots</strong> work anytime offline.
            </p>
          </div>

          {/* Offline vs Online Matrix */}
          <div className="grid gap-3 sm:grid-cols-2 text-left">
            <div className="rounded-2xl border border-emerald-400/35 bg-emerald-500/10 p-4 space-y-2">
              <p className="text-xs font-extrabold uppercase tracking-wider text-emerald-300">
                Available Offline
              </p>
              <ul className="space-y-1.5 text-xs text-violet-100">
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-300 shrink-0" aria-hidden="true" />
                  <span>Computer Bots (Casual, Tactical, Master)</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-300 shrink-0" aria-hidden="true" />
                  <span>2P–4P Local Pass &amp; Play</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-300 shrink-0" aria-hidden="true" />
                  <span>All 3 Board Themes &amp; Sound FX</span>
                </li>
              </ul>
            </div>

            <div className="rounded-2xl border border-rose-400/30 bg-rose-500/10 p-4 space-y-2">
              <p className="text-xs font-extrabold uppercase tracking-wider text-rose-300">
                Requires Internet
              </p>
              <ul className="space-y-1.5 text-xs text-violet-100">
                <li className="flex items-center gap-2">
                  <XCircle className="h-3.5 w-3.5 text-rose-300 shrink-0" aria-hidden="true" />
                  <span>Online Private Rooms &amp; Matchmaking</span>
                </li>
                <li className="flex items-center gap-2">
                  <XCircle className="h-3.5 w-3.5 text-rose-300 shrink-0" aria-hidden="true" />
                  <span>Live Friends Squad &amp; Tournaments</span>
                </li>
                <li className="flex items-center gap-2">
                  <XCircle className="h-3.5 w-3.5 text-rose-300 shrink-0" aria-hidden="true" />
                  <span>Cloud Coins, XP &amp; Leaderboards</span>
                </li>
              </ul>
            </div>
          </div>

          <div className="flex flex-wrap justify-center gap-3 pt-1">
            <Button
              variant="gold"
              size="lg"
              onClick={() => navigate('/lobby?mode=computer')}
              leftIcon={<Bot className="h-4 w-4" aria-hidden="true" />}
            >
              Play vs Bots Offline
            </Button>
            <Button
              variant="secondary"
              size="lg"
              onClick={() => navigate('/lobby?mode=pass_and_play')}
              leftIcon={<Gamepad2 className="h-4 w-4" aria-hidden="true" />}
            >
              Local Pass &amp; Play
            </Button>
          </div>
        </Card>
      </div>
    </AppShell>
  );
}
