import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import OfflinePage from '@/pages/OfflinePage';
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
});
