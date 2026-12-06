import { useNavigate } from 'react-router-dom';
import { Bot, Gamepad2, WifiOff } from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { Card } from '@/components/common/Card';
import { Button } from '@/components/common/Button';
import { Badge } from '@/components/common/Badge';

export default function OfflinePage() {
  const navigate = useNavigate();

  return (
    <AppShell hideMobileNav>
      <div className="mx-auto max-w-2xl px-4 py-12">
        <Card variant="glass" padding="lg" className="space-y-5 text-center">
          <div className="mx-auto h-14 w-14 rounded-2xl bg-amber-400/20 border border-amber-400/50 flex items-center justify-center text-amber-300">
            <WifiOff className="h-7 w-7" aria-hidden="true" />
          </div>
          <Badge tone="amber">PWA Offline Shell</Badge>
          <h1 className="font-display text-2xl font-extrabold text-white">
            You Are Currently Offline
          </h1>
          <p className="text-sm text-violet-200 leading-relaxed">
            The LUDO ARENA app shell and deterministic local game engine are cached on your device.
            <strong className="text-white"> Online multiplayer, matchmaking, friends, chat, coins, and tournaments</strong>{' '}
            require an active internet connection, while <strong className="text-white">Local Pass &amp; Play</strong> and{' '}
            <strong className="text-white">Computer Bots</strong> work anytime offline.
          </p>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <Button
              variant="primary"
              onClick={() => navigate('/lobby?mode=computer')}
              leftIcon={<Bot className="h-4 w-4" aria-hidden="true" />}
            >
              Play vs Bots Offline
            </Button>
            <Button
              variant="secondary"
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
