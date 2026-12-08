import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { BotDifficulty } from '@/game-engine';

export type BoardTheme = 'ivory' | 'cosmos' | 'emerald';

export const BOARD_THEME_META: Record<
  BoardTheme,
  { label: string; badge: string }
> = {
  ivory: { label: 'Royal Ivory', badge: 'Classic Pearl' },
  cosmos: { label: 'Midnight Cosmos', badge: 'Dark Neon' },
  emerald: { label: 'Emerald Club', badge: 'Table Velvet' },
};

const BOARD_THEME_ORDER: BoardTheme[] = ['ivory', 'cosmos', 'emerald'];

interface SettingsState {
  soundEnabled: boolean;
  musicEnabled: boolean;
  volume: number;
  animationsEnabled: boolean;
  hapticsEnabled: boolean;
  boardTheme: BoardTheme;
  botDifficulty: BotDifficulty;
  autoMoveSingle: boolean;
  setSoundEnabled: (enabled: boolean) => void;
  setMusicEnabled: (enabled: boolean) => void;
  setVolume: (volume: number) => void;
  setAnimationsEnabled: (enabled: boolean) => void;
  setHapticsEnabled: (enabled: boolean) => void;
  setBoardTheme: (theme: BoardTheme) => void;
  setBotDifficulty: (difficulty: BotDifficulty) => void;
  setAutoMoveSingle: (enabled: boolean) => void;
  cycleBoardTheme: () => void;
  toggleSound: () => void;
  toggleMusic: () => void;
  toggleAutoMoveSingle: () => void;
}

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      soundEnabled: true,
      musicEnabled: false,
      volume: 0.7,
      animationsEnabled: true,
      hapticsEnabled: true,
      boardTheme: 'ivory',
      botDifficulty: 'tactical',
      autoMoveSingle: true,
      setSoundEnabled: (soundEnabled) => set({ soundEnabled }),
      setMusicEnabled: (musicEnabled) => set({ musicEnabled }),
      setVolume: (volume) => set({ volume: Math.max(0, Math.min(1, volume)) }),
      setAnimationsEnabled: (animationsEnabled) => set({ animationsEnabled }),
      setHapticsEnabled: (hapticsEnabled) => set({ hapticsEnabled }),
      setBoardTheme: (boardTheme) => set({ boardTheme }),
      setBotDifficulty: (botDifficulty) => set({ botDifficulty }),
      setAutoMoveSingle: (autoMoveSingle) => set({ autoMoveSingle }),
      cycleBoardTheme: () =>
        set((s) => {
          const idx = BOARD_THEME_ORDER.indexOf(s.boardTheme);
          return { boardTheme: BOARD_THEME_ORDER[(idx + 1) % BOARD_THEME_ORDER.length]! };
        }),
      toggleSound: () => set((s) => ({ soundEnabled: !s.soundEnabled })),
      toggleMusic: () => set((s) => ({ musicEnabled: !s.musicEnabled })),
      toggleAutoMoveSingle: () => set((s) => ({ autoMoveSingle: !s.autoMoveSingle })),
    }),
    {
      name: 'ludo-arena-settings',
    }
  )
);
