import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  Activity,
  Ban,
  CheckCircle2,
  ClipboardList,
  Flag,
  Plus,
  Settings,
  ShieldAlert,
  Trophy,
  Users,
} from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { Card } from '@/components/common/Card';
import { Button } from '@/components/common/Button';
import { Badge } from '@/components/common/Badge';
import { useToastStore } from '@/stores/toastStore';
import { isSupabaseConfigured } from '@/services/supabase';
import {
  adminCreateTournament,
  adminResolveReport,
  adminToggleBan,
  adminUpdatePlatformSetting,
  fetchAdminOverview,
  type AdminOverviewData,
} from '@/services/economy';

type AdminTab = 'users' | 'reports' | 'tournaments' | 'settings' | 'rooms' | 'audit';

export default function AdminPage() {
  const pushToast = useToastStore((s) => s.pushToast);
  const [tab, setTab] = useState<AdminTab>('users');
  const [overview, setOverview] = useState<AdminOverviewData | null>(null);
  const [loading, setLoading] = useState(false);

  // Tournament form
  const [tTitle, setTTitle] = useState('');
  const [tDesc, setTDesc] = useState('');
  const [tMaxPlayers, setTMaxPlayers] = useState(8);
  const [tPrize, setTPrize] = useState(500);
  const [tPreset, setTPreset] = useState<'classic' | 'quick'>('classic');

  // Reward config
  const [dailyCoins, setDailyCoins] = useState(100);
  const [winCoins, setWinCoins] = useState(150);

  const loadOverview = useCallback(async () => {
    if (!isSupabaseConfigured) return;
    setLoading(true);
    try {
      const data = await fetchAdminOverview();
      setOverview(data);
      const rewardSetting = data.settings.find((s) => s.key === 'rewards')?.value;
      if (rewardSetting) {
        if (typeof rewardSetting.daily_login_coins === 'number') {
          setDailyCoins(rewardSetting.daily_login_coins);
        }
        if (typeof rewardSetting.match_win_coins === 'number') {
          setWinCoins(rewardSetting.match_win_coins);
        }
      }
    } catch (err) {
      pushToast({
        title: 'Admin overview denied or unavailable',
        description: err instanceof Error ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [pushToast]);

  useEffect(() => {
    void Promise.resolve().then(() => loadOverview());
  }, [loadOverview]);

  const handleCreateTournament = async (e: FormEvent) => {
    e.preventDefault();
    if (tTitle.trim().length < 3) {
      pushToast({ title: 'Tournament title must be at least 3 characters.', variant: 'warning' });
      return;
    }
    try {
      await adminCreateTournament({
        title: tTitle.trim(),
        description: tDesc.trim() || 'Official LUDO ARENA free-entry tournament.',
        maxPlayers: tMaxPlayers,
        prizePoolCoins: tPrize,
        rulePreset: tPreset,
      });
      pushToast({ title: 'Tournament created!', variant: 'success' });
      setTTitle('');
      setTDesc('');
      await loadOverview();
    } catch (err) {
      pushToast({
        title: 'Creation failed',
        description: err instanceof Error ? err.message : undefined,
        variant: 'error',
      });
    }
  };

  const handleSaveSettings = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await adminUpdatePlatformSetting('rewards', {
        daily_login_coins: dailyCoins,
        match_win_coins: winCoins,
        match_completion_coins: 35,
      });
      pushToast({ title: 'Reward configuration saved', variant: 'success' });
      await loadOverview();
    } catch (err) {
      pushToast({
        title: 'Save failed',
        description: err instanceof Error ? err.message : undefined,
        variant: 'error',
      });
    }
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <Badge tone="amber">
              <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Admin Governance</span>
            </Badge>
            <h1 className="mt-2 font-display text-2xl sm:text-3xl font-extrabold text-white">
              LUDO ARENA Admin Console
            </h1>
          </div>
          <Button variant="secondary" size="sm" isLoading={loading} onClick={() => void loadOverview()}>
            Refresh Telemetry
          </Button>
        </div>

        {/* Analytics KPIs */}
        <div className="grid gap-4 grid-cols-2 sm:grid-cols-3 lg:grid-cols-6">
          {[
            { label: 'Total Users', value: overview?.metrics.totalUsers ?? 0 },
            { label: 'Active (24h)', value: overview?.metrics.activeUsers24h ?? 0 },
            { label: 'Total Matches', value: overview?.metrics.totalMatches ?? 0 },
            { label: 'Completed', value: overview?.metrics.completedMatches ?? 0 },
            { label: 'Active Rooms', value: overview?.metrics.activeRoomsCount ?? 0 },
            { label: 'Open Reports', value: overview?.metrics.openReportsCount ?? 0 },
          ].map((kpi) => (
            <Card key={kpi.label} variant="glass" padding="sm">
              <p className="text-[11px] font-bold uppercase text-violet-300">{kpi.label}</p>
              <p className="mt-1 font-display text-2xl font-extrabold text-white">{kpi.value}</p>
            </Card>
          ))}
        </div>

        {/* Section Tabs */}
        <div className="flex flex-wrap gap-2">
          {[
            { id: 'users', label: 'Users', Icon: Users },
            { id: 'reports', label: 'Reports', Icon: Flag },
            { id: 'tournaments', label: 'Tournaments', Icon: Trophy },
            { id: 'settings', label: 'Reward Settings', Icon: Settings },
            { id: 'rooms', label: 'Active Rooms', Icon: Activity },
            { id: 'audit', label: 'Audit Logs', Icon: ClipboardList },
          ].map(({ id, label, Icon }) => (
            <Button
              key={id}
              size="sm"
              variant={tab === id ? 'primary' : 'secondary'}
              onClick={() => setTab(id as AdminTab)}
              leftIcon={<Icon className="h-4 w-4" aria-hidden="true" />}
            >
              {label}
            </Button>
          ))}
        </div>

        {tab === 'users' && (
          <Card variant="glass" className="space-y-4">
            <h2 className="font-display text-lg font-bold text-white">User Management</h2>
            <div className="space-y-2.5">
              {(overview?.users ?? []).map((u) => (
                <div
                  key={u.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#1F0B4A]/90 border border-violet-400/30 px-4 py-3 text-xs shadow-sm"
                >
                  <div>
                    <p className="font-bold text-white">
                      {u.display_name} (@{u.username}) &bull; {u.role}
                    </p>
                    <p className="text-violet-300 font-medium">
                      {u.player_code} &bull; Lv.{u.level} &bull; {u.coins} coins
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge tone={u.is_banned ? 'red' : 'emerald'}>
                      {u.is_banned ? 'Banned' : 'Active'}
                    </Badge>
                    {u.role !== 'admin' && (
                      <Button
                        size="sm"
                        variant={u.is_banned ? 'secondary' : 'danger'}
                        onClick={async () => {
                          await adminToggleBan(u.id, !u.is_banned);
                          pushToast({
                            title: u.is_banned ? 'User unbanned' : 'User banned',
                            variant: 'info',
                          });
                          await loadOverview();
                        }}
                        leftIcon={<Ban className="h-3.5 w-3.5" aria-hidden="true" />}
                      >
                        {u.is_banned ? 'Unban' : 'Ban'}
                      </Button>
                    )}
                  </div>
                </div>
              ))}
              {(overview?.users ?? []).length === 0 && (
                <p className="text-xs text-violet-200">No user records loaded.</p>
              )}
            </div>
          </Card>
        )}

        {tab === 'reports' && (
          <Card variant="glass" className="space-y-4">
            <h2 className="font-display text-lg font-bold text-white">Moderation Queue</h2>
            <div className="space-y-3">
              {(overview?.reports ?? []).map((r) => (
                <div
                  key={r.id}
                  className="rounded-xl bg-[#1F0B4A]/90 border border-violet-400/30 p-4 space-y-2 text-xs shadow-sm"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-white capitalize">
                      Reason: {r.reason.replace(/_/g, ' ')}
                    </span>
                    <Badge tone={r.status === 'open' ? 'amber' : 'slate'}>{r.status}</Badge>
                  </div>
                  <p className="text-violet-200">{r.details}</p>
                  {r.status === 'open' && (
                    <div className="flex gap-2 pt-1">
                      <Button
                        size="sm"
                        variant="primary"
                        onClick={async () => {
                          await adminResolveReport(r.id, 'resolved', 'Actioned by admin');
                          await loadOverview();
                        }}
                        leftIcon={<CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />}
                      >
                        Mark Resolved
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={async () => {
                          await adminResolveReport(r.id, 'dismissed', 'Insufficient evidence');
                          await loadOverview();
                        }}
                      >
                        Dismiss
                      </Button>
                    </div>
                  )}
                </div>
              ))}
              {(overview?.reports ?? []).length === 0 && (
                <p className="text-xs text-violet-200">No player reports in queue.</p>
              )}
            </div>
          </Card>
        )}

        {tab === 'tournaments' && (
          <Card variant="glass" className="max-w-xl space-y-4">
            <h2 className="font-display text-lg font-bold text-white">Launch Free Tournament</h2>
            <form onSubmit={handleCreateTournament} className="space-y-4">
              <div>
                <label htmlFor="t-title" className="block text-xs font-bold text-violet-100 mb-1">
                  Title
                </label>
                <input
                  id="t-title"
                  type="text"
                  value={tTitle}
                  onChange={(e) => setTTitle(e.target.value)}
                  placeholder="Weekend Championship Cup"
                  className="w-full min-h-[44px] rounded-xl bg-[#160738]/90 border border-violet-400/40 px-3 text-sm text-white placeholder:text-violet-300/60 focus:border-violet-300 focus:outline-none focus:ring-2 focus:ring-violet-500/30"
                />
              </div>
              <div>
                <label htmlFor="t-desc" className="block text-xs font-bold text-violet-100 mb-1">
                  Description
                </label>
                <textarea
                  id="t-desc"
                  rows={2}
                  value={tDesc}
                  onChange={(e) => setTDesc(e.target.value)}
                  className="w-full rounded-xl bg-[#160738]/90 border border-violet-400/40 p-3 text-sm text-white focus:border-violet-300 focus:outline-none focus:ring-2 focus:ring-violet-500/30"
                />
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label htmlFor="t-cap" className="block text-xs font-bold text-violet-100 mb-1">
                    Capacity
                  </label>
                  <select
                    id="t-cap"
                    value={tMaxPlayers}
                    onChange={(e) => setTMaxPlayers(Number(e.target.value))}
                    className="w-full min-h-[44px] rounded-xl bg-[#160738] border border-violet-400/40 px-2 text-xs text-white focus:border-violet-300 focus:outline-none"
                  >
                    <option value={4}>4 Players</option>
                    <option value={8}>8 Players</option>
                    <option value={16}>16 Players</option>
                    <option value={32}>32 Players</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="t-prize" className="block text-xs font-bold text-violet-100 mb-1">
                    Prize Pool
                  </label>
                  <input
                    id="t-prize"
                    type="number"
                    min={0}
                    value={tPrize}
                    onChange={(e) => setTPrize(Number(e.target.value))}
                    className="w-full min-h-[44px] rounded-xl bg-[#160738]/90 border border-violet-400/40 px-3 text-xs text-white focus:border-violet-300 focus:outline-none focus:ring-2 focus:ring-violet-500/30"
                  />
                </div>
                <div>
                  <label htmlFor="t-preset" className="block text-xs font-bold text-violet-100 mb-1">
                    Preset
                  </label>
                  <select
                    id="t-preset"
                    value={tPreset}
                    onChange={(e) => setTPreset(e.target.value as 'classic' | 'quick')}
                    className="w-full min-h-[44px] rounded-xl bg-[#160738] border border-violet-400/40 px-2 text-xs text-white focus:border-violet-300 focus:outline-none"
                  >
                    <option value="classic">Classic</option>
                    <option value="quick">Quick</option>
                  </select>
                </div>
              </div>
              <Button
                type="submit"
                variant="primary"
                leftIcon={<Plus className="h-4 w-4" aria-hidden="true" />}
              >
                Publish Tournament
              </Button>
            </form>
          </Card>
        )}

        {tab === 'settings' && (
          <Card variant="glass" className="max-w-lg space-y-4">
            <h2 className="font-display text-lg font-bold text-white">Reward Configuration</h2>
            <form onSubmit={handleSaveSettings} className="space-y-4">
              <div>
                <label htmlFor="set-daily" className="block text-xs font-bold text-violet-100 mb-1">
                  Daily Login Coins
                </label>
                <input
                  id="set-daily"
                  type="number"
                  min={10}
                  max={5000}
                  value={dailyCoins}
                  onChange={(e) => setDailyCoins(Number(e.target.value))}
                  className="w-full min-h-[44px] rounded-xl bg-[#160738]/90 border border-violet-400/40 px-3 text-sm text-white focus:border-violet-300 focus:outline-none focus:ring-2 focus:ring-violet-500/30"
                />
              </div>
              <div>
                <label htmlFor="set-win" className="block text-xs font-bold text-violet-100 mb-1">
                  Match Win Bonus Coins
                </label>
                <input
                  id="set-win"
                  type="number"
                  min={10}
                  max={5000}
                  value={winCoins}
                  onChange={(e) => setWinCoins(Number(e.target.value))}
                  className="w-full min-h-[44px] rounded-xl bg-[#160738]/90 border border-violet-400/40 px-3 text-sm text-white focus:border-violet-300 focus:outline-none focus:ring-2 focus:ring-violet-500/30"
                />
              </div>
              <Button type="submit" variant="primary">
                Save Reward Config
              </Button>
            </form>
          </Card>
        )}

        {tab === 'rooms' && (
          <Card variant="glass" className="space-y-3">
            <h2 className="font-display text-lg font-bold text-white">Active Rooms Monitor</h2>
            {(overview?.activeRooms ?? []).length === 0 ? (
              <p className="text-xs text-violet-200">No active online rooms right now.</p>
            ) : (
              <div className="space-y-2">
                {overview?.activeRooms.map((room) => (
                  <div
                    key={room.id}
                    className="flex items-center justify-between rounded-xl bg-[#1F0B4A]/90 border border-violet-400/30 px-4 py-2.5 text-xs shadow-sm"
                  >
                    <span className="font-mono-code font-bold text-white">{room.room_code}</span>
                    <span className="text-violet-200 capitalize">{room.mode.replace(/_/g, ' ')}</span>
                    <Badge tone="indigo">{room.status}</Badge>
                  </div>
                ))}
              </div>
            )}
          </Card>
        )}

        {tab === 'audit' && (
          <Card variant="glass" className="space-y-3">
            <h2 className="font-display text-lg font-bold text-white">Admin Audit Logs</h2>
            {(overview?.auditLogs ?? []).length === 0 ? (
              <p className="text-xs text-violet-200">No audit entries logged yet.</p>
            ) : (
              <div className="space-y-2">
                {overview?.auditLogs.map((log) => (
                  <div
                    key={log.id}
                    className="flex items-center justify-between rounded-xl bg-[#1F0B4A]/90 border border-violet-400/30 px-4 py-2.5 text-xs shadow-sm"
                  >
                    <span className="font-bold text-white">{log.action}</span>
                    <span className="text-violet-300 font-medium">
                      {log.target_type} &bull; {new Date(log.created_at).toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </Card>
        )}
      </div>
    </AppShell>
  );
}
