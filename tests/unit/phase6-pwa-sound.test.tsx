import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import OfflinePage from '@/pages/OfflinePage';
import LandingPage from '@/pages/LandingPage';
import { InstallGuideModal } from '@/components/common/InstallGuideModal';
import { useInstallStore } from '@/stores/installStore';
import { useSettingsStore } from '@/stores/settingsStore';
import { soundEngine } from '@/utils/soundEngine';

describe('Phase 6 — Sound Engine, Settings & Offline PWA Shell', () => {
  beforeEach(() => {
    useSettingsStore.setState({
      soundEnabled: true,
      musicEnabled: false,
      volume: 0.7,
      animationsEnabled: true,
      hapticsEnabled: true,
    });
  });

  it('invokes sound engine primitives safely in browser/jsdom environments and respects toggles', () => {
    expect(() => {
      soundEngine.playButtonTap();
      soundEngine.playDiceRoll();
      soundEngine.playTokenMove();
      soundEngine.playTokenCapture();
      soundEngine.playVictory();
    }).not.toThrow();

    useSettingsStore.getState().toggleSound();
    expect(useSettingsStore.getState().soundEnabled).toBe(false);

    useSettingsStore.getState().setVolume(0.35);
    expect(useSettingsStore.getState().volume).toBe(0.35);
  });

  it('renders OfflinePage clearly distinguishing offline local/bot play from online features', () => {
    render(
      <MemoryRouter>
        <OfflinePage />
      </MemoryRouter>
    );

    expect(screen.getByRole('heading', { name: /you are currently offline/i })).toBeInTheDocument();
    expect(screen.getByText(/online multiplayer, matchmaking, friends/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /play vs bots offline/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /local pass & play/i })).toBeInTheDocument();
  });

  it('supports both Web/PWA install (native prompt + fallback modal) and verified Android APK download at website bottom', async () => {
    useInstallStore.setState({
      deferredPrompt: null,
      dismissedBanner: false,
      isInstalled: false,
      isNativeApp: false,
      isDownloadingApk: false,
      guideOpen: false,
      guideTab: 'pwa',
    });

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(null, {
        status: 200,
        headers: { 'content-type': 'application/vnd.android.package-archive' },
      })
    );

    render(
      <MemoryRouter>
        <LandingPage />
        <InstallGuideModal />
      </MemoryRouter>
    );

    // Both Web/PWA Install & Android APK buttons exist in bottom download card and website footer
    expect(screen.getByRole('button', { name: /install web app/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /download android apk/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^install app$/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^android apk$/i })).toBeInTheDocument();

    // Without beforeinstallprompt, clicking Install App opens the fallback guide modal instead of silently failing
    fireEvent.click(screen.getByRole('button', { name: /^install app$/i }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /web \/ pwa app/i })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /android apk/i })).toBeInTheDocument();

    // Verify APK HEAD check runs and succeeds from the bottom Download Android APK button
    fireEvent.click(screen.getByRole('button', { name: /download android apk/i }));
    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledWith('/downloads/ludo-arena.apk', {
        method: 'HEAD',
        cache: 'no-store',
      });
    });

    // When beforeinstallprompt is captured, Install triggers native prompt and marks installed on acceptance
    const mockPrompt = vi.fn().mockResolvedValue(undefined);
    useInstallStore.setState({
      isInstalled: false,
      guideOpen: false,
      deferredPrompt: {
        prompt: mockPrompt,
        userChoice: Promise.resolve({ outcome: 'accepted' }),
      } as unknown as Event & {
        prompt: () => Promise<void>;
        userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
      },
    });

    fireEvent.click(screen.getByRole('button', { name: /install web app/i }));
    await waitFor(() => {
      expect(mockPrompt).toHaveBeenCalledTimes(1);
      expect(useInstallStore.getState().isInstalled).toBe(true);
    });

    fetchSpy.mockRestore();
  });
});
