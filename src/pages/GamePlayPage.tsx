import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import confetti from 'canvas-confetti';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  Bot,
  Crown,
  Film,
  Flag,
  Flame,
  GraduationCap,
  History,
  Medal,
  MessageSquare,
  Music,
  Palette,
  RotateCcw,
  Send,
  ShieldCheck,
  Smile,
  Sparkles,
  Star,
  Swords,
  ThumbsUp,
  Timer,
  Trophy,
  Volume2,
  VolumeX,
  WifiOff,
  Zap,
} from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { Button } from '@/components/common/Button';
import { Modal } from '@/components/common/Modal';
import { Avatar } from '@/components/common/Avatar';
import { LudoBoardSVG } from '@/components/game/LudoBoardSVG';
import { DiceRoller } from '@/components/game/DiceRoller';
import { PlayerHudCard } from '@/components/game/PlayerHudCard';
import { MatchReplayModal } from '@/components/game/MatchReplayModal';
import {
  FINISH_PROGRESS,
  HOME_STRETCH_START,
  MAX_OUTER_PROGRESS,
  TUTORIAL_LESSONS,
  chooseBotMove,
  computeMatchMvpStats,
  isSafeProgress,
  type PlayerColor,
} from '@/game-engine';
import { createQuickDemoMatch, useGameStore } from '@/stores/gameStore';
import { useAuthStore } from '@/stores/authStore';
import { BOARD_THEME_META, useSettingsStore } from '@/stores/settingsStore';
import { useToastStore } from '@/stores/toastStore';
import { chatMessageSchema } from '@/utils/validation';
import { soundEngine } from '@/utils/soundEngine';
import { triggerHaptic } from '@/services/nativeBridge';
import {
  createActionId,
  fetchMatchSnapshot,
  moveOnlineToken,
  rollOnlineDice,
  sendMatchChat,
  subscribeMatchChannel,
  timeoutOnlineTurn,
} from '@/services/multiplayer';

interface DisplayChatMsg {
  id: string;
  sender: string;
  content: string;
  timestamp: string;
}

const DICE_ROLL_DURATION_MS = 1000;
const DICE_RESULT_HOLD_MS = 2000;

const QUICK_REACTIONS = [
  { label: 'Nice!', phrase: 'Nice roll!', Icon: ThumbsUp, tone: 'text-amber-300' },
  { label: 'Watch out!', phrase: 'Watch out!', Icon: Smile, tone: 'text-amber-300' },
  { label: 'GG!', phrase: 'GG!', Icon: Crown, tone: 'text-yellow-300' },
];

const EMOJI_REACTIONS = [
  { emoji: '👑', label: 'Send Crown reaction' },
  { emoji: '🔥', label: 'Send Fire reaction' },
  { emoji: '⚡', label: 'Send Lightning reaction' },
  { emoji: '🎯', label: 'Send Bullseye reaction' },
  { emoji: '👏', label: 'Send Clap reaction' },
];

export default function GamePlayPage() {
  const { matchId } = useParams();
  const navigate = useNavigate();

  const profile = useAuthStore((s) => s.profile);
  const matchState = useGameStore((s) => s.matchState);
  const mode = useGameStore((s) => s.mode);
  const isOnline = useGameStore((s) => s.isOnline);
  const mySeatIndex = useGameStore((s) => s.mySeatIndex);
  const legalMoves = useGameStore((s) => s.legalMoves);
  const replayFrames = useGameStore((s) => s.replayFrames);
  const isTutorial = useGameStore((s) => s.isTutorial);
  const tutorialStepIndex = useGameStore((s) => s.tutorialStepIndex);
  const isRolling = useGameStore((s) => s.isRolling);
  const rollLocalDice = useGameStore((s) => s.rollLocalDice);
  const moveLocalToken = useGameStore((s) => s.moveLocalToken);
  const runBotStep = useGameStore((s) => s.runBotStep);
  const timeoutLocalTurn = useGameStore((s) => s.timeoutLocalTurn);
  const startLocalMatch = useGameStore((s) => s.startLocalMatch);
  const advanceTutorialLesson = useGameStore((s) => s.advanceTutorialLesson);
  const clearMatch = useGameStore((s) => s.clearMatch);
  const setOnlineMatchState = useGameStore((s) => s.setOnlineMatchState);
  const setRolling = useGameStore((s) => s.setRolling);

  const soundEnabled = useSettingsStore((s) => s.soundEnabled);
  const toggleSound = useSettingsStore((s) => s.toggleSound);
  const musicEnabled = useSettingsStore((s) => s.musicEnabled);
  const toggleMusic = useSettingsStore((s) => s.toggleMusic);
  const volume = useSettingsStore((s) => s.volume);
  const setVolume = useSettingsStore((s) => s.setVolume);
  const animationsEnabled = useSettingsStore((s) => s.animationsEnabled);
  const setAnimationsEnabled = useSettingsStore((s) => s.setAnimationsEnabled);
  const boardTheme = useSettingsStore((s) => s.boardTheme);
  const cycleBoardTheme = useSettingsStore((s) => s.cycleBoardTheme);
  const botDifficulty = useSettingsStore((s) => s.botDifficulty);
  const autoMoveSingle = useSettingsStore((s) => s.autoMoveSingle);
  const pushToast = useToastStore((s) => s.pushToast);

  const lastSoundVersionRef = useRef<number>(-1);
  const lastHandoffVersionRef = useRef<number>(-1);
  const humanRollTimerRef = useRef<number | null>(null);
  const emoteTimersRef = useRef<Map<number, number>>(new Map());

  const [nowMs, setNowMs] = useState(() => Date.now());
  const [turnHandoff, setTurnHandoff] = useState<{
    active: boolean;
    holderColor: PlayerColor | null;
    holderName: string;
  }>({ active: false, holderColor: null, holderName: '' });
  const [realtimeConnected, setRealtimeConnected] = useState(true);
  const [chatOpenMobile, setChatOpenMobile] = useState(false);
  const [rightTab, setRightTab] = useState<'chat' | 'log'>('chat');
  const [replayOpen, setReplayOpen] = useState(false);
  const [callout, setCallout] = useState<{ text: string; tone: 'gold' | 'red' | 'indigo' } | null>(null);
  const [playerEmotes, setPlayerEmotes] = useState<Record<number, string>>({});
  const [highlightedTokenIdx, setHighlightedTokenIdx] = useState<number | null>(null);
  const [chatInput, setChatInput] = useState('');
  const [chatMessages, setChatMessages] = useState<DisplayChatMsg[]>([
    {
      id: 'sys-1',
      sender: 'Arena Referee',
      content: 'Match initialized. Good luck to all players!',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    },
  ]);

  const triggerSeatEmote = useCallback((seatIndex: number, text: string) => {
    const existing = emoteTimersRef.current.get(seatIndex);
    if (existing) window.clearTimeout(existing);
    setPlayerEmotes((prev) => ({ ...prev, [seatIndex]: text }));
    const timer = window.setTimeout(() => {
      setPlayerEmotes((prev) => {
        const next = { ...prev };
        delete next[seatIndex];
        return next;
      });
      emoteTimersRef.current.delete(seatIndex);
    }, 2600);
    emoteTimersRef.current.set(seatIndex, timer);
  }, []);

  useEffect(() => {
    const timers = emoteTimersRef.current;
    return () => {
      for (const timer of timers.values()) {
        window.clearTimeout(timer);
      }
      timers.clear();
    };
  }, []);

  const isRemoteMatch = Boolean(matchId && matchId !== 'local');

  const resyncOnlineMatch = useCallback(async () => {
    if (!matchId || matchId === 'local' || !profile) return;
    const snapshot = await fetchMatchSnapshot(matchId);
    if (!snapshot) return;
    const seatIdx = snapshot.match.state.players.findIndex((p) => p.userId === profile.id);
    setOnlineMatchState({
      matchState: snapshot.match.state,
      mode: snapshot.match.mode,
      roomCode: null,
      mySeatIndex: seatIdx >= 0 ? seatIdx : null,
    });
    if (snapshot.chat.length > 0) {
      setChatMessages(
        snapshot.chat.map((c) => ({
          id: c.id,
          sender: c.senderName,
          content: c.content,
          timestamp: new Date(c.createdAt).toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
          }),
        }))
      );
    }
  }, [matchId, profile, setOnlineMatchState]);

  useEffect(() => {
    if (isRemoteMatch) return;
    if (!matchState) {
      const demo = createQuickDemoMatch();
      startLocalMatch({
        mode: 'computer',
        rules: demo.rules,
        seats: demo.players.map((p) => ({
          displayName: p.displayName,
          avatarPreset: p.avatarPreset,
          isBot: p.isBot,
        })),
      });
    }
  }, [isRemoteMatch, matchState, startLocalMatch]);

  useEffect(() => {
    if (!isRemoteMatch || !matchId || !profile || profile.isGuest) return;

    let cancelled = false;
    void Promise.resolve().then(() => {
      if (!cancelled) void resyncOnlineMatch();
    });

    const unsubscribe = subscribeMatchChannel(matchId, profile.id, {
      onMatchUpdate: (updated) => {
        if (cancelled) return;
        const seatIdx = updated.state.players.findIndex((p) => p.userId === profile.id);
        setOnlineMatchState({
          matchState: updated.state,
          mode: updated.mode,
          roomCode: null,
          mySeatIndex: seatIdx >= 0 ? seatIdx : null,
        });
      },
      onChatMessages: (chats) => {
        if (cancelled || chats.length === 0) return;
        setChatMessages(
          chats.map((chat) => ({
            id: chat.id,
            sender: chat.senderName,
            content: chat.content,
            timestamp: new Date(chat.createdAt).toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit',
            }),
          }))
        );
      },
      onConnectionStatus: (connected) => {
        if (!cancelled) setRealtimeConnected(connected);
      },
      onResyncRequired: () => {
        if (!cancelled) void resyncOnlineMatch();
      },
    });

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [isRemoteMatch, matchId, profile, resyncOnlineMatch, setOnlineMatchState]);

  const turnTimeoutLimit = matchState?.rules.turnTimeoutSeconds ?? 30;
  const elapsedSeconds = matchState
    ? Math.max(0, Math.floor((nowMs - new Date(matchState.turnStartedAt).getTime()) / 1000))
    : 0;
  const secondsLeft = Math.max(0, turnTimeoutLimit - elapsedSeconds);

  useEffect(() => {
    if (!matchState || matchState.phase === 'FINISHED') return;
    const interval = window.setInterval(() => {
      const tickNow = Date.now();
      setNowMs(tickNow);
      const elapsed = Math.floor(
        (tickNow - new Date(matchState.turnStartedAt).getTime()) / 1000
      );
      if (elapsed >= matchState.rules.turnTimeoutSeconds) {
        if (!isOnline) {
          timeoutLocalTurn();
        } else if (mySeatIndex === 0) {
          void timeoutOnlineTurn(matchState.matchId, matchState.version).catch(() => {});
        }
      }
    }, 500);
    return () => window.clearInterval(interval);
  }, [matchState, isOnline, mySeatIndex, timeoutLocalTurn]);

  useEffect(() => {
    return () => {
      if (humanRollTimerRef.current !== null) {
        window.clearTimeout(humanRollTimerRef.current);
      }
    };
  }, []);

  // Hold the landed dice result cleanly for 2.0s before handing dice control to the opponent
  useEffect(() => {
    if (!matchState || isRolling) return;
    if (lastHandoffVersionRef.current === matchState.version) return;
    lastHandoffVersionRef.current = matchState.version;

    const evt = matchState.lastEvent;
    const isOpponentPass =
      matchState.phase === 'ROLL' &&
      evt.seatIndex !== matchState.currentTurnSeat &&
      (evt.type === 'NO_LEGAL_MOVES' ||
        evt.type === 'TRIPLE_SIX_FORFEIT' ||
        evt.type === 'TOKEN_MOVED');

    if (!isOpponentPass || !animationsEnabled) {
      const clearTimer = window.setTimeout(() => {
        setTurnHandoff({ active: false, holderColor: null, holderName: '' });
      }, 0);
      return () => window.clearTimeout(clearTimer);
    }

    const passer = matchState.players[evt.seatIndex];
    const showTimer = window.setTimeout(() => {
      setTurnHandoff({
        active: true,
        holderColor: evt.color,
        holderName: passer?.displayName ?? 'Player',
      });
    }, 0);
    const releaseTimer = window.setTimeout(() => {
      setTurnHandoff({ active: false, holderColor: null, holderName: '' });
    }, DICE_RESULT_HOLD_MS);

    return () => {
      window.clearTimeout(showTimer);
      window.clearTimeout(releaseTimer);
    };
  }, [matchState, animationsEnabled, isRolling]);

  useEffect(() => {
    if (!matchState || matchState.phase === 'FINISHED') return;
    if (turnHandoff.active) return;
    const active = matchState.players[matchState.currentTurnSeat];
    if (!active?.isBot) return;

    if (isOnline && mySeatIndex !== 0) return;

    if (matchState.phase === 'ROLL') {
      const isBonusRepeatRoll =
        animationsEnabled &&
        matchState.lastEvent.type === 'TOKEN_MOVED' &&
        matchState.lastEvent.seatIndex === active.seatIndex;
      const windupDelay = isBonusRepeatRoll ? 900 : 0;
      const rollDuration = animationsEnabled ? DICE_ROLL_DURATION_MS : 60;

      let rollStartTimer: number | null = null;
      let finishTimer: number | null = null;

      rollStartTimer = window.setTimeout(() => {
        if (animationsEnabled) {
          setRolling(true);
          soundEngine.playDiceTumble(true);
        }
        finishTimer = window.setTimeout(() => {
          if (!isOnline) {
            runBotStep(botDifficulty);
          } else {
            const startedAt = Date.now();
            void rollOnlineDice(matchState.matchId, matchState.version)
              .catch(() => {})
              .finally(() => {
                const elapsed = Date.now() - startedAt;
                const remaining = Math.max(0, rollDuration - elapsed);
                window.setTimeout(() => setRolling(false), remaining);
              });
          }
        }, rollDuration);
      }, windupDelay);

      return () => {
        if (rollStartTimer !== null) window.clearTimeout(rollStartTimer);
        if (finishTimer !== null) window.clearTimeout(finishTimer);
        setRolling(false);
      };
    }

    const moveDelay = animationsEnabled ? DICE_RESULT_HOLD_MS : 60;
    const timer = window.setTimeout(() => {
      if (!isOnline) {
        runBotStep(botDifficulty);
      } else {
        const chosen = chooseBotMove(matchState, botDifficulty) ?? legalMoves[0];
        if (chosen) {
          void moveOnlineToken(
            matchState.matchId,
            matchState.version,
            chosen.tokenIndex
          ).catch(() => {});
        }
      }
    }, moveDelay);
    return () => window.clearTimeout(timer);
  }, [
    matchState,
    turnHandoff.active,
    isOnline,
    mySeatIndex,
    legalMoves,
    runBotStep,
    botDifficulty,
    animationsEnabled,
    setRolling,
  ]);

  useEffect(() => {
    if (!matchState || isRolling) return;
    if (lastSoundVersionRef.current === matchState.version) return;
    lastSoundVersionRef.current = matchState.version;

    const evt = matchState.lastEvent;
    let banner: { text: string; tone: 'gold' | 'red' | 'indigo' } | null = null;

    if (evt.type === 'DICE_ROLLED') {
      soundEngine.playDiceRoll(matchState.diceValue);
      void triggerHaptic('light');
    } else if (evt.type === 'TRIPLE_SIX_FORFEIT') {
      soundEngine.playForfeit();
      banner = { text: 'Triple 6 — Turn Forfeited!', tone: 'red' };
    } else if (evt.type === 'TOKEN_MOVED') {
      if ((evt.capturedCount ?? 0) > 0) {
        soundEngine.playTokenCapture();
        void triggerHaptic('heavy');
        banner = { text: 'KO Capture! +Bonus Turn', tone: 'red' };
      } else if (evt.message.toLowerCase().includes('finish')) {
        soundEngine.playTokenFinish();
        void triggerHaptic('medium');
        banner = { text: 'Token Crowned! +Bonus Turn', tone: 'gold' };
      } else {
        soundEngine.playTokenMove();
      }
    } else if (evt.type === 'MATCH_WON') {
      const iWon = !isOnline || matchState.winnerSeat === mySeatIndex;
      if (iWon) {
        soundEngine.playVictory();
        void triggerHaptic('heavy');
        if (animationsEnabled) {
          try {
            void confetti({
              particleCount: 95,
              spread: 75,
              origin: { y: 0.6 },
            });
          } catch {
            // Canvas confetti optional in headless test DOM
          }
        }
      } else {
        soundEngine.playDefeat();
      }
    }

    if (!banner) return;
    const showTimer = window.setTimeout(() => setCallout(banner), 0);
    const hideTimer = window.setTimeout(() => setCallout(null), 1800);
    return () => {
      window.clearTimeout(showTimer);
      window.clearTimeout(hideTimer);
    };
  }, [matchState, isOnline, mySeatIndex, animationsEnabled, isRolling]);

  const activeTutorial = isTutorial ? TUTORIAL_LESSONS[tutorialStepIndex] : undefined;
  const tutorialLessonCompleted = Boolean(
    isTutorial &&
      matchState &&
      (matchState.lastEvent.type === 'TOKEN_MOVED' || matchState.lastEvent.type === 'MATCH_WON')
  );

  const activePlayer = matchState ? matchState.players[matchState.currentTurnSeat] : undefined;
  const isHumanTurn = Boolean(
    matchState &&
      activePlayer &&
      matchState.phase !== 'FINISHED' &&
      !activePlayer.isBot &&
      !tutorialLessonCompleted &&
      (!isOnline || mySeatIndex === activePlayer.seatIndex)
  );

  const canRoll = Boolean(
    matchState && isHumanTurn && matchState.phase === 'ROLL' && !turnHandoff.active
  );
  const canMove = Boolean(
    matchState && isHumanTurn && !isRolling && matchState.phase === 'MOVE'
  );

  const triggerHumanRoll = useCallback(() => {
    if (!matchState || !canRoll || isRolling || turnHandoff.active) return;
    setRolling(true);
    soundEngine.playDiceTumble(animationsEnabled);
    const rollDuration = animationsEnabled ? DICE_ROLL_DURATION_MS : 20;

    if (!isOnline) {
      if (humanRollTimerRef.current !== null) {
        window.clearTimeout(humanRollTimerRef.current);
      }
      humanRollTimerRef.current = window.setTimeout(() => {
        humanRollTimerRef.current = null;
        rollLocalDice(activeTutorial?.requiredDice);
      }, rollDuration);
      return;
    }

    const startedAt = Date.now();
    const actionId = createActionId('roll');
    void rollOnlineDice(matchState.matchId, matchState.version, actionId)
      .catch((err) => {
        pushToast({
          title: 'Roll rejected',
          description: err instanceof Error ? err.message : 'Please resync match.',
          variant: 'warning',
        });
        void resyncOnlineMatch();
      })
      .finally(() => {
        const elapsed = Date.now() - startedAt;
        const remaining = Math.max(0, rollDuration - elapsed);
        if (humanRollTimerRef.current !== null) {
          window.clearTimeout(humanRollTimerRef.current);
        }
        humanRollTimerRef.current = window.setTimeout(() => {
          humanRollTimerRef.current = null;
          setRolling(false);
        }, remaining);
      });
  }, [
    matchState,
    canRoll,
    isRolling,
    turnHandoff.active,
    animationsEnabled,
    isOnline,
    activeTutorial,
    setRolling,
    rollLocalDice,
    pushToast,
    resyncOnlineMatch,
  ]);

  // Auto-Move when there is only 1 effective legal option (single move or all options inside yard -1)
  useEffect(() => {
    if (!matchState || !canMove || !autoMoveSingle || isTutorial || isRolling) return;
    if (legalMoves.length === 0) return;

    const allYardIdentical = legalMoves.every((m) => m.fromProgress < 0);
    if (legalMoves.length !== 1 && !allYardIdentical) return;

    const autoTarget = legalMoves[0]!;
    const timer = window.setTimeout(() => {
      if (!isOnline) {
        moveLocalToken(autoTarget.tokenIndex);
      } else {
        const actionId = createActionId('move');
        void moveOnlineToken(
          matchState.matchId,
          matchState.version,
          autoTarget.tokenIndex,
          actionId
        ).catch(() => {});
      }
    }, animationsEnabled ? 950 : 60);
    return () => window.clearTimeout(timer);
  }, [matchState, canMove, autoMoveSingle, isTutorial, isRolling, animationsEnabled, legalMoves, isOnline, moveLocalToken]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!matchState) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'BUTTON') return;

      if (e.code === 'Space' && canRoll && !isRolling) {
        e.preventDefault();
        triggerHumanRoll();
        return;
      }

      if (canMove && (e.key === '1' || e.key === '2' || e.key === '3' || e.key === '4')) {
        const requestedIdx = Number(e.key) - 1;
        const matched = legalMoves.find((m) => m.tokenIndex === requestedIdx);
        if (!matched) return;
        e.preventDefault();
        if (!isOnline) {
          moveLocalToken(matched.tokenIndex);
        } else {
          const actionId = createActionId('move');
          void moveOnlineToken(matchState.matchId, matchState.version, matched.tokenIndex, actionId).catch(() => {});
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    canRoll,
    canMove,
    isRolling,
    isOnline,
    matchState,
    legalMoves,
    triggerHumanRoll,
    moveLocalToken,
  ]);

  if (!matchState || !activePlayer) {
    return (
      <AppShell hideMobileNav>
        <div className="mx-auto max-w-2xl px-4 py-12 text-center space-y-4">
          <p className="text-sm text-violet-200">Synchronizing match state...</p>
          <Button variant="primary" onClick={() => navigate('/lobby')}>
            Return to Game Lobby
          </Button>
        </div>
      </AppShell>
    );
  }

  const handleDiceClick = () => {
    triggerHumanRoll();
  };

  const handleSelectToken = (tokenIdx: number) => {
    if (!canMove) return;
    if (!isOnline) {
      moveLocalToken(tokenIdx);
      return;
    }

    const actionId = createActionId('move');
    void moveOnlineToken(matchState.matchId, matchState.version, tokenIdx, actionId).catch((err) => {
      pushToast({
        title: 'Move rejected',
        description: err instanceof Error ? err.message : 'Please resync match.',
        variant: 'warning',
      });
      void resyncOnlineMatch();
    });
  };

  const handleSendChat = async (e: FormEvent) => {
    e.preventDefault();
    const parsed = chatMessageSchema.safeParse({ content: chatInput });
    if (!parsed.success) {
      pushToast({
        title: parsed.error.issues[0]?.message ?? 'Invalid chat message',
        variant: 'warning',
      });
      return;
    }

    if (isOnline && profile && !profile.isGuest) {
      try {
        await sendMatchChat({
          matchId: matchState.matchId,
          senderId: profile.id,
          senderName: profile.displayName,
          content: parsed.data.content,
          messageType: 'text',
        });
        setChatInput('');
      } catch (err) {
        pushToast({
          title: 'Message blocked',
          description: err instanceof Error ? err.message : 'Rate limit active.',
          variant: 'warning',
        });
      }
      return;
    }

    const senderSeat = isOnline && mySeatIndex !== null ? mySeatIndex : activePlayer.seatIndex;
    triggerSeatEmote(senderSeat, parsed.data.content);
    setChatMessages((prev) => [
      ...prev.slice(-40),
      {
        id: `msg_${Date.now()}`,
        sender: activePlayer.isBot ? 'You' : activePlayer.displayName,
        content: parsed.data.content,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      },
    ]);
    setChatInput('');
  };

  const handleQuickReaction = async (text: string) => {
    if (isOnline && profile && !profile.isGuest) {
      try {
        if (mySeatIndex !== null) {
          triggerSeatEmote(mySeatIndex, text);
        }
        await sendMatchChat({
          matchId: matchState.matchId,
          senderId: profile.id,
          senderName: profile.displayName,
          content: text,
          messageType: 'reaction',
        });
      } catch (err) {
        pushToast({
          title: 'Reaction rate-limited',
          description: err instanceof Error ? err.message : undefined,
          variant: 'warning',
        });
      }
      return;
    }
    triggerSeatEmote(activePlayer.seatIndex, text);
    setChatMessages((prev) => [
      ...prev.slice(-40),
      {
        id: `react_${Date.now()}`,
        sender: 'You',
        content: text,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      },
    ]);
  };

  const handleRematch = () => {
    if (isOnline) {
      navigate('/lobby');
      return;
    }
    startLocalMatch({
      mode: mode === 'pass_and_play' ? 'pass_and_play' : 'computer',
      rules: matchState.rules,
      seats: matchState.players.map((p) => ({
        userId: p.userId,
        displayName: p.displayName,
        avatarPreset: p.avatarPreset,
        isBot: p.isBot,
      })),
    });
  };

  const sortedByRank = [...matchState.players].sort((a, b) => {
    const idxA = matchState.placements.indexOf(a.color);
    const idxB = matchState.placements.indexOf(b.color);
    if (idxA !== -1 && idxB !== -1) return idxA - idxB;
    if (idxA !== -1) return -1;
    if (idxB !== -1) return 1;
    const scoreA = a.tokens.reduce((acc, t) => acc + Math.max(0, t.progress), 0);
    const scoreB = b.tokens.reduce((acc, t) => acc + Math.max(0, t.progress), 0);
    return scoreB - scoreA;
  });
  const rankMap = new Map<string, number>();
  sortedByRank.forEach((p, i) => rankMap.set(p.color, i + 1));

  const diceLabel =
    matchState.phase === 'FINISHED'
      ? 'Match Finished'
      : turnHandoff.active
        ? `Passing to ${activePlayer.displayName}...`
        : activePlayer.isBot
          ? matchState.phase === 'MOVE'
            ? `${activePlayer.displayName} rolled ${matchState.diceValue}`
            : `${activePlayer.displayName} Rolling`
          : !isHumanTurn
            ? `Waiting for ${activePlayer.displayName}`
            : matchState.phase === 'ROLL'
              ? `Roll (${activePlayer.displayName})`
              : `Select Token (${matchState.diceValue})`;

  return (
    <AppShell hideMobileNav>
      <div className="match-page">
        <div className="match-page__ambient" aria-hidden="true" />
        <div className="match-layout">
          {isOnline && !realtimeConnected && (
            <div className="match-connection" role="status">
              <span>
                <WifiOff className="h-4 w-4" aria-hidden="true" /> Connection interrupted · resynchronizing
              </span>
              <Button size="sm" variant="secondary" onClick={() => void resyncOnlineMatch()}>
                Resync
              </Button>
            </div>
          )}

          <header className="match-header">
            <button
              type="button"
              onClick={() => navigate('/lobby')}
              aria-label="Return to lobby"
              className="match-back-button"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            </button>

            <div className="match-header__identity">
              <div className="match-brand-mark" aria-hidden="true">
                <Crown className="h-4 w-4" />
              </div>
              <div className="match-header__copy">
                <p className="match-kicker">
                  <span className="whitespace-nowrap">Ludo Arena</span>
                  <span
                    className={`match-connection-dot ${isOnline && realtimeConnected ? 'is-online' : ''}`}
                  />
                  <span className="truncate">
                    {isOnline ? (realtimeConnected ? 'Online match' : 'Reconnecting') : 'Local match'}
                  </span>
                </p>
                <h1>
                  {mode.replace(/_/g, ' ')} <span>·</span> {matchState.rules.preset}
                </h1>
                <p className="match-header__detail">
                  Turn {matchState.turnNumber} <span>·</span> {matchState.lastEvent.message}
                </p>
              </div>
            </div>

            <div className="match-header__turn" data-color={turnHandoff.active && turnHandoff.holderColor ? turnHandoff.holderColor : activePlayer.color} aria-live="polite">
              <span className="match-header__turn-dot" aria-hidden="true" />
              <span className="match-header__turn-copy">
                <strong>
                  {matchState.phase === 'FINISHED'
                    ? 'Match complete'
                    : turnHandoff.active
                      ? 'Passing turn'
                      : isHumanTurn
                        ? 'Your turn'
                        : `${activePlayer.displayName}'s turn`}
                </strong>
                <span>
                  {turnHandoff.active
                    ? `Next: ${activePlayer.displayName}`
                    : matchState.phase === 'MOVE'
                      ? 'Choose a pawn'
                      : matchState.phase === 'ROLL'
                        ? 'Roll the die'
                        : matchState.phase === 'FINISHED'
                          ? 'Final standings'
                          : diceLabel}
                </span>
              </span>
            </div>

            <div className="match-header__tools" aria-label="Match controls">
              {replayFrames.length > 1 && (
                <button
                  type="button"
                  onClick={() => setReplayOpen(true)}
                  aria-label="Open match replay"
                  title="Watch match replay"
                  className="match-tool !hidden sm:!inline-flex"
                >
                  <Film className="h-4 w-4" aria-hidden="true" />
                  <span>Replay</span>
                </button>
              )}
              <button
                type="button"
                onClick={cycleBoardTheme}
                title={`Switch board theme (${BOARD_THEME_META[boardTheme].label})`}
                aria-label={`Board theme: ${BOARD_THEME_META[boardTheme].label}`}
                className="match-tool"
              >
                <Palette className="h-4 w-4" aria-hidden="true" />
                <span>{BOARD_THEME_META[boardTheme].label}</span>
              </button>
              <button
                type="button"
                onClick={() => setAnimationsEnabled(!animationsEnabled)}
                aria-label={animationsEnabled ? 'Disable animations' : 'Enable animations'}
                aria-pressed={animationsEnabled}
                className="match-tool match-tool--compact"
              >
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                <span>{animationsEnabled ? 'FX on' : 'FX off'}</span>
              </button>
              <button
                type="button"
                onClick={toggleSound}
                aria-label={soundEnabled ? 'Mute sound' : 'Unmute sound'}
                aria-pressed={soundEnabled}
                className="match-tool match-tool--icon"
              >
                {soundEnabled ? (
                  <Volume2 className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <VolumeX className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
              <button
                type="button"
                onClick={() => setChatOpenMobile((v) => !v)}
                aria-label={chatOpenMobile ? 'Hide chat' : 'Open chat'}
                aria-expanded={chatOpenMobile}
                className="match-tool match-tool--icon match-chat-trigger"
              >
                <MessageSquare className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </header>

          {/* Compact Rule Summary Micro-Chips Bar */}
          <div
            className="mt-2.5 flex flex-wrap items-center gap-1.5 sm:gap-2"
            aria-label="Match rule summary"
          >
            <span className="inline-flex items-center gap-1 rounded-full border border-amber-300/40 bg-amber-400/15 px-2.5 py-1 text-[11px] font-bold text-amber-200 whitespace-nowrap">
              <Flag className="h-3 w-3 text-amber-300 shrink-0" aria-hidden="true" />
              Goal: {matchState.rules.tokensToWin} Home
            </span>
            <span className="inline-flex items-center gap-1 rounded-full border border-violet-300/30 bg-[#250A54]/80 px-2.5 py-1 text-[11px] font-semibold text-violet-100 whitespace-nowrap">
              <Star className="h-3 w-3 text-amber-300 shrink-0" aria-hidden="true" />
              {matchState.rules.safeSquaresEnabled ? 'Safe Stars On' : 'No Safe Tiles'}
            </span>
            <span className="inline-flex items-center gap-1 rounded-full border border-violet-300/30 bg-[#250A54]/80 px-2.5 py-1 text-[11px] font-semibold text-violet-100 whitespace-nowrap">
              <Timer className="h-3 w-3 text-violet-300 shrink-0" aria-hidden="true" />
              {matchState.rules.turnTimeoutSeconds}s Turn
            </span>
            <span className="inline-flex items-center gap-1 rounded-full border border-violet-300/30 bg-[#250A54]/80 px-2.5 py-1 text-[11px] font-semibold text-violet-100 whitespace-nowrap">
              <Zap className="h-3 w-3 text-fuchsia-300 shrink-0" aria-hidden="true" />
              Deploy: {matchState.rules.unlockDiceValues.join(' or ')}
            </span>
            {mode === 'computer' && !isTutorial && (
              <span className="inline-flex items-center gap-1 rounded-full border border-violet-300/35 bg-violet-600/25 px-2.5 py-1 text-[11px] font-bold capitalize text-violet-100 whitespace-nowrap">
                <Bot className="h-3 w-3 text-amber-300 shrink-0" aria-hidden="true" />
                AI: {botDifficulty}
              </span>
            )}
            {matchState.rules.requireCaptureForHomeEntry && (
              <span className="inline-flex items-center gap-1 rounded-full border border-rose-300/40 bg-rose-500/15 px-2.5 py-1 text-[11px] font-bold text-rose-200 whitespace-nowrap">
                <Swords className="h-3 w-3 shrink-0" aria-hidden="true" />
                Capture Gate
              </span>
            )}
          </div>

          {activeTutorial && (
            <div className="match-tutorial rounded-2xl border border-amber-300/45 bg-gradient-to-r from-[#36116E]/95 via-[#250A54]/95 to-[#1B073F]/95 px-4 py-3 flex flex-wrap items-center justify-between gap-3 shadow-[0_8px_28px_-10px_rgba(251,191,36,0.35)]">
              <div className="space-y-1 min-w-0 flex-1">
                <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-amber-300">
                  <GraduationCap className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>
                    Interactive Tutorial &bull; Lesson {activeTutorial.stepNumber} of{' '}
                    {TUTORIAL_LESSONS.length}: {activeTutorial.title}
                  </span>
                </div>
                <p className="text-xs sm:text-sm font-medium text-white">
                  {tutorialLessonCompleted
                    ? activeTutorial.completionMessage
                    : activeTutorial.instruction}
                </p>
                {!tutorialLessonCompleted && (
                  <p className="text-[11px] font-semibold text-violet-200">{activeTutorial.hint}</p>
                )}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {tutorialLessonCompleted && (
                  <Button
                    size="sm"
                    variant="gold"
                    onClick={() => {
                      if (tutorialStepIndex >= TUTORIAL_LESSONS.length - 1) {
                        clearMatch();
                        navigate('/lobby');
                      } else {
                        advanceTutorialLesson();
                      }
                    }}
                    rightIcon={<ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />}
                  >
                    {tutorialStepIndex >= TUTORIAL_LESSONS.length - 1
                      ? 'Finish Tutorial'
                      : 'Next Lesson'}
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    clearMatch();
                    navigate('/lobby');
                  }}
                >
                  Exit
                </Button>
              </div>
            </div>
          )}

          <div className="match-grid">
            <aside className="match-player-rail" aria-label="Players">
              <div className="match-section-heading">
                <div>
                  <p>AT THE TABLE</p>
                  <h2>Players</h2>
                </div>
                <span>{matchState.players.length} seats</span>
              </div>
              <div className="match-player-list">
                {matchState.players.map((player) => (
                  <PlayerHudCard
                    key={player.color}
                    player={player}
                    rankNumber={rankMap.get(player.color)}
                    isCurrentTurn={
                      matchState.phase !== 'FINISHED' &&
                      matchState.currentTurnSeat === player.seatIndex
                    }
                    tokensToWin={matchState.rules.tokensToWin}
                    secondsRemaining={
                      matchState.currentTurnSeat === player.seatIndex ? secondsLeft : undefined
                    }
                    turnTimeoutSeconds={matchState.rules.turnTimeoutSeconds}
                    activeEmote={playerEmotes[player.seatIndex] ?? null}
                  />
                ))}
              </div>
            </aside>

            <section className="match-board-stage" aria-label="Ludo board">
              <div className="match-board-heading">
                <div>
                  <p>THE BOARD</p>
                  <h2>
                    {matchState.phase === 'FINISHED'
                      ? 'Match complete'
                      : canMove
                        ? 'Choose a pawn'
                        : canRoll
                          ? 'Roll to begin'
                          : activePlayer.isBot
                            ? `${activePlayer.displayName} is taking a turn`
                            : `${activePlayer.displayName} is playing`}
                  </h2>
                </div>
                <div className="flex items-center gap-1.5">
                  {matchState.consecutiveSixes > 0 && matchState.phase !== 'FINISHED' && (
                    <span
                      className="inline-flex items-center gap-1 rounded-full border border-amber-300/60 bg-amber-400/20 px-2.5 py-1 text-[10px] font-black uppercase tracking-wider text-amber-200"
                      title="Three consecutive 6s forfeit your turn"
                    >
                      <Flame className="h-3 w-3 text-amber-300" aria-hidden="true" />
                      {matchState.consecutiveSixes}/{matchState.rules.maxConsecutiveSixes} Sixes
                    </span>
                  )}
                  <span className="match-board-turn">TURN {matchState.turnNumber}</span>
                </div>
              </div>
              {callout && (
                <div
                  role="status"
                  className={`animate-scale-in pointer-events-none absolute top-3 z-20 rounded-full border px-4 py-1.5 text-xs font-black uppercase tracking-wider shadow-lg ${
                    callout.tone === 'red'
                      ? 'border-rose-300/75 bg-rose-600/95 text-white'
                      : callout.tone === 'gold'
                        ? 'border-amber-200/80 bg-gradient-to-b from-amber-300 to-amber-500 text-[#1F1206]'
                        : 'border-violet-300/65 bg-violet-600/95 text-white'
                  }`}
                >
                  {callout.text}
                </div>
              )}
              <div className="match-board-frame" data-turn-color={activePlayer.color}>
                <div className="relative z-10">
                  <LudoBoardSVG
                    matchState={matchState}
                    legalMoves={legalMoves}
                    canInteract={canMove}
                    animationsEnabled={animationsEnabled}
                    theme={boardTheme}
                    highlightedTokenIdx={canMove ? highlightedTokenIdx : null}
                    onSelectToken={(idx) => {
                      setHighlightedTokenIdx(null);
                      handleSelectToken(idx);
                    }}
                  />
                </div>
              </div>
              <p className="match-board-hint" aria-live="polite">
                {canMove
                  ? 'Choose a highlighted pawn, or pick a move from the list.'
                  : canRoll
                    ? 'Tap the die or press Space to roll.'
                    : activePlayer.isBot
                      ? `${activePlayer.displayName} is thinking…`
                      : `Waiting for ${activePlayer.displayName} to play.`}
              </p>
            </section>

            <aside className="match-command-rail" aria-label="Dice, moves, and match chat">
              <section className="match-action-dock" aria-label="Turn controls">
                <div className="match-action-dock__heading">
                  <div>
                    <p>TURN ACTION</p>
                    <h2>
                      {matchState.phase === 'FINISHED'
                        ? 'Match complete'
                        : canMove
                          ? 'Choose a pawn'
                          : canRoll
                            ? 'Roll the die'
                            : activePlayer.isBot
                              ? `${activePlayer.displayName} is playing`
                              : 'Opponent turn'}
                    </h2>
                  </div>
                  <span>{matchState.phase === 'FINISHED' ? 'DONE' : `T${matchState.turnNumber}`}</span>
                </div>
                <DiceRoller
                  value={matchState.diceValue}
                  activeColor={
                    turnHandoff.active && turnHandoff.holderColor
                      ? turnHandoff.holderColor
                      : activePlayer.color
                  }
                  canRoll={canRoll}
                  isRolling={isRolling}
                  isHandoff={turnHandoff.active}
                  animationsEnabled={animationsEnabled}
                  label={diceLabel}
                  onRoll={handleDiceClick}
                />

                {canMove && legalMoves.length > 0 && (
                  <div className="match-legal-moves">
                    <p className="match-legal-moves__label">
                      <span>Available moves</span>
                      <span>{legalMoves.length} options</span>
                    </p>
                    <div className="match-legal-moves__list">
                      {legalMoves.map((m) => {
                        const isCapture = m.capturedTokens.length > 0;
                        const isSafeLanding =
                          !m.willFinish &&
                          m.toProgress <= MAX_OUTER_PROGRESS &&
                          isSafeProgress(activePlayer.color, m.toProgress, matchState.rules);
                        const entersStretch =
                          !m.willFinish &&
                          m.fromProgress < HOME_STRETCH_START &&
                          m.toProgress >= HOME_STRETCH_START;
                        const progressPct = Math.min(
                          100,
                          Math.max(0, Math.round((m.toProgress / FINISH_PROGRESS) * 100))
                        );

                        return (
                          <button
                            key={m.tokenIndex}
                            type="button"
                            className="match-move-option"
                            aria-label={`Move Token #${m.tokenIndex + 1}${isCapture ? ', capture an opponent' : m.willFinish ? ', reach home' : isSafeLanding ? ', safe star tile' : ''}`}
                            onMouseEnter={() => setHighlightedTokenIdx(m.tokenIndex)}
                            onMouseLeave={() => setHighlightedTokenIdx(null)}
                            onFocus={() => setHighlightedTokenIdx(m.tokenIndex)}
                            onBlur={() => setHighlightedTokenIdx(null)}
                            onClick={() => {
                              setHighlightedTokenIdx(null);
                              handleSelectToken(m.tokenIndex);
                            }}
                          >
                            <span className="match-move-option__pawn">{m.tokenIndex + 1}</span>
                            <span className="match-move-option__copy">
                              <span className="flex items-center justify-between gap-1.5 min-w-0">
                                <strong>Token #{m.tokenIndex + 1}</strong>
                                <span className="font-mono-code text-[10px] font-bold text-amber-200/90 shrink-0">
                                  {progressPct}%
                                </span>
                              </span>
                              <span>
                                {m.fromProgress < 0
                                  ? 'Deploy to Start'
                                  : m.willFinish
                                    ? 'Reach Crown'
                                    : entersStretch
                                      ? 'Enter Safe Home Lane'
                                      : `Advance ${matchState.diceValue} spaces`}
                              </span>
                              <span
                                aria-hidden="true"
                                className="mt-1 block h-1 w-full overflow-hidden rounded-full bg-[#13042C]/90"
                              >
                                <span
                                  className={`block h-full rounded-full ${
                                    isCapture
                                      ? 'bg-gradient-to-r from-rose-400 to-amber-300'
                                      : m.willFinish
                                        ? 'bg-gradient-to-r from-emerald-400 to-amber-300'
                                        : 'bg-gradient-to-r from-violet-400 to-fuchsia-400'
                                  }`}
                                  style={{ width: `${Math.max(8, progressPct)}%` }}
                                />
                              </span>
                            </span>
                            <span className="flex flex-col items-end gap-1 shrink-0">
                              <span
                                className={`match-move-option__tag inline-flex items-center gap-1 ${
                                  isCapture ? 'is-capture' : m.willFinish ? 'is-home' : ''
                                }`}
                              >
                                {isCapture ? (
                                  <>
                                    <Swords className="h-2.5 w-2.5" aria-hidden="true" />
                                    <span>Capture</span>
                                  </>
                                ) : m.willFinish ? (
                                  <>
                                    <Crown className="h-2.5 w-2.5" aria-hidden="true" />
                                    <span>Home</span>
                                  </>
                                ) : isSafeLanding ? (
                                  <>
                                    <ShieldCheck className="h-2.5 w-2.5 text-amber-300" aria-hidden="true" />
                                    <span>Safe</span>
                                  </>
                                ) : (
                                  <span>{m.fromProgress < 0 ? 'Deploy' : 'Move'}</span>
                                )}
                              </span>
                              <kbd className="hidden lg:inline-block rounded border border-violet-300/25 bg-[#190638] px-1 font-mono-code text-[9px] text-violet-200/80">
                                {m.tokenIndex + 1}
                              </kbd>
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="match-audio-settings">
                  <div className="match-audio-settings__toggles">
                    <button
                      type="button"
                      onClick={toggleSound}
                      aria-pressed={soundEnabled}
                      className="game-audio-toggle match-audio-toggle"
                    >
                      {soundEnabled ? (
                        <Volume2 className="h-3.5 w-3.5 text-white" />
                      ) : (
                        <VolumeX className="h-3.5 w-3.5 text-violet-300/60" />
                      )}
                      <span>SFX {soundEnabled ? 'On' : 'Off'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={toggleMusic}
                      aria-pressed={musicEnabled}
                      className="game-audio-toggle match-audio-toggle"
                    >
                      <Music
                        className={`h-3.5 w-3.5 ${musicEnabled ? 'text-white' : 'text-violet-300/60'}`}
                      />
                      <span>Music {musicEnabled ? 'On' : 'Off'}</span>
                    </button>
                  </div>
                  <label className="match-volume-control">
                    <span>Volume ({Math.round(volume * 100)}%)</span>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={Math.round(volume * 100)}
                      onChange={(e) => setVolume(Number(e.target.value) / 100)}
                      aria-label="Master audio volume"
                      className="w-28 accent-violet-400"
                    />
                  </label>
                </div>
              </section>

              <section
                className={`match-comms ${chatOpenMobile ? 'is-open' : ''}`}
                aria-label="Match chat and move log"
              >
                <div className="match-comms__header">
                  <div className="flex items-center justify-between gap-2">
                    <h2>Match activity</h2>
                    {replayFrames.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setReplayOpen(true)}
                        className="inline-flex items-center gap-1 rounded-full border border-amber-300/40 bg-amber-400/15 px-2.5 py-1 text-[10px] font-bold text-amber-200 hover:bg-amber-400/25 cursor-pointer"
                      >
                        <Film className="h-3 w-3 text-amber-300" aria-hidden="true" />
                        <span>Replay</span>
                      </button>
                    )}
                  </div>
                  <div className="match-comms__tabs" role="tablist" aria-label="Match activity">
                    <button
                      type="button"
                      onClick={() => setRightTab('chat')}
                      role="tab"
                      id="match-chat-tab"
                      aria-controls="match-activity-panel"
                      aria-selected={rightTab === 'chat'}
                      className="match-comms__tab"
                    >
                      <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Chat</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setRightTab('log')}
                      role="tab"
                      id="match-log-tab"
                      aria-controls="match-activity-panel"
                      aria-selected={rightTab === 'log'}
                      className="match-comms__tab"
                    >
                      <History className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        Log <small>{replayFrames.length}</small>
                      </span>
                    </button>
                  </div>
                </div>

                <div
                  className="match-comms__panel"
                  id="match-activity-panel"
                  role="tabpanel"
                  aria-labelledby={rightTab === 'chat' ? 'match-chat-tab' : 'match-log-tab'}
                  tabIndex={0}
                >
                  {rightTab === 'log' ? (
                    <div className="match-log-feed">
                      {[...replayFrames]
                        .reverse()
                        .slice(0, 30)
                        .map((f) => (
                          <div key={f.id} className="match-log-entry">
                            <span>{f.event.message}</span>
                            <span className="font-mono-code">T{f.turnNumber}</span>
                          </div>
                        ))}
                    </div>
                  ) : (
                    <>
                      <div
                        className="match-chat-feed"
                        role="log"
                        aria-live="polite"
                        aria-relevant="additions"
                      >
                        {chatMessages.map((msg) => (
                          <div key={msg.id} className="match-chat-message">
                            <Avatar name={msg.sender} preset="crown" size="sm" />
                            <div className="match-chat-message__body">
                              <p className="match-chat-message__sender">{msg.sender}</p>
                              <p className="match-chat-message__text">{msg.content}</p>
                              <p className="match-chat-message__time">{msg.timestamp}</p>
                            </div>
                          </div>
                        ))}
                      </div>

                      <form onSubmit={handleSendChat} className="match-chat-form">
                        <div className="relative flex-1 min-w-0">
                          <Smile
                            className="match-chat-input-icon pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-violet-300/80"
                            aria-hidden="true"
                          />
                          <input
                            type="text"
                            value={chatInput}
                            onChange={(e) => setChatInput(e.target.value)}
                            placeholder="Type a message..."
                            maxLength={240}
                            aria-label="Chat message"
                            className="match-chat-input w-full min-h-[42px] rounded-full bg-[#1B0740]/95 border border-violet-300/35 pl-9 pr-3.5 text-xs text-white placeholder:text-violet-200/65 focus:border-violet-300 focus:outline-none"
                          />
                        </div>
                        <button
                          type="submit"
                          className="match-send-button"
                          aria-label="Send message"
                        >
                          <Send className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </form>

                      <div className="mt-2 flex items-center justify-between gap-1.5 rounded-xl border border-violet-300/20 bg-[#1B0740]/70 px-2 py-1.5">
                        {EMOJI_REACTIONS.map(({ emoji, label }) => (
                          <button
                            key={emoji}
                            type="button"
                            aria-label={label}
                            onClick={() => void handleQuickReaction(emoji)}
                            className="inline-flex h-8 flex-1 items-center justify-center rounded-lg text-base hover:bg-violet-500/25 active:scale-95 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
                          >
                            <span aria-hidden="true">{emoji}</span>
                          </button>
                        ))}
                      </div>

                      <div className="match-chat-reactions">
                        {QUICK_REACTIONS.map(({ label, phrase, Icon, tone }) => (
                          <button
                            key={label}
                            type="button"
                            onClick={() => void handleQuickReaction(phrase)}
                            className="match-reaction"
                          >
                            <Icon className={`h-3 w-3 shrink-0 ${tone}`} aria-hidden="true" />
                            <span>{label}</span>
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              </section>
            </aside>
          </div>
        </div>
      </div>

      <Modal
        open={matchState.phase === 'FINISHED'}
        onClose={() => navigate('/lobby')}
        title="Championship Podium"
        description={matchState.lastEvent.message}
        maxWidthClass="max-w-xl"
      >
        <div className="space-y-5">
          {(() => {
            const champColor = matchState.placements[0];
            const champion =
              matchState.players.find((pl) => pl.color === champColor) ?? matchState.players[0];
            const mvpRows = computeMatchMvpStats(replayFrames, matchState);
            const podiumLabels = ['1ST PLACE', '2ND PLACE', '3RD PLACE', '4TH PLACE'];

            const orderedStandings = [
              ...matchState.placements
                .map((c) => matchState.players.find((pl) => pl.color === c))
                .filter((pl): pl is NonNullable<typeof pl> => Boolean(pl)),
              ...matchState.players.filter((pl) => !matchState.placements.includes(pl.color)),
            ];
            const firstPlace = orderedStandings[0];
            const secondPlace = orderedStandings[1];
            const thirdPlace = orderedStandings[2];

            const topStriker = [...mvpRows].sort((a, b) => b.capturesCount - a.capturesCount)[0];
            const luckyRoller = [...mvpRows].sort((a, b) => b.sixesCount - a.sixesCount)[0];

            return (
              <>
                <div className="relative overflow-hidden rounded-2xl border border-amber-300/50 bg-gradient-to-br from-amber-400/20 via-[#2E0E60]/95 to-[#1A063B]/98 px-5 py-4 text-center shadow-[0_14px_34px_-12px_rgba(251,191,36,0.45)]">
                  <div className="mx-auto mb-2.5 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-300 to-amber-500 text-[#1F1206] shadow-[0_0_24px_rgba(251,191,36,0.55)]">
                    <Trophy className="h-7 w-7" aria-hidden="true" />
                  </div>
                  <p className="text-[11px] font-black uppercase tracking-[0.18em] text-amber-300">
                    Arena Champion
                  </p>
                  <p className="mt-0.5 font-display text-xl font-black text-white">
                    {champion?.displayName ?? 'Champion'}
                  </p>
                  {champColor && (
                    <span className="mt-1.5 inline-flex items-center gap-1.5 rounded-full border border-violet-300/30 bg-[#1B0740]/85 px-3 py-0.5 text-[11px] font-bold uppercase tracking-wider text-violet-100">
                      <Crown className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                      Team {champColor}
                    </span>
                  )}

                  {/* Visual Stepped Podium Pedestal */}
                  {firstPlace && (
                    <div
                      className="mt-4 grid grid-cols-3 items-end gap-2 pt-2"
                      aria-label="Championship podium standings"
                    >
                      {/* 2nd Place Pedestal */}
                      <div className="flex flex-col items-center min-w-0">
                        {secondPlace ? (
                          <>
                            <Avatar
                              name={secondPlace.displayName}
                              preset={secondPlace.avatarPreset}
                              size="sm"
                            />
                            <p className="mt-1 w-full truncate text-[11px] font-bold text-white">
                              {secondPlace.displayName}
                            </p>
                            <div className="mt-1 flex h-12 w-full flex-col items-center justify-center rounded-t-xl border border-slate-200/40 bg-gradient-to-b from-slate-300/30 to-slate-500/20 px-1">
                              <Medal className="h-3.5 w-3.5 text-slate-200" aria-hidden="true" />
                              <span className="text-[10px] font-black text-slate-100">2ND</span>
                            </div>
                          </>
                        ) : (
                          <div className="h-12 w-full" />
                        )}
                      </div>

                      {/* 1st Place Pedestal */}
                      <div className="flex flex-col items-center min-w-0">
                        <Avatar
                          name={firstPlace.displayName}
                          preset={firstPlace.avatarPreset}
                          size="md"
                        />
                        <p className="mt-1 w-full truncate text-xs font-extrabold text-amber-200">
                          {firstPlace.displayName}
                        </p>
                        <div className="mt-1 flex h-16 w-full flex-col items-center justify-center rounded-t-xl border border-amber-300/70 bg-gradient-to-b from-amber-300/40 to-amber-500/25 px-1 shadow-[0_0_20px_rgba(251,191,36,0.28)]">
                          <Crown className="h-4 w-4 text-amber-300" aria-hidden="true" />
                          <span className="text-[11px] font-black text-amber-100">1ST</span>
                        </div>
                      </div>

                      {/* 3rd Place Pedestal */}
                      <div className="flex flex-col items-center min-w-0">
                        {thirdPlace ? (
                          <>
                            <Avatar
                              name={thirdPlace.displayName}
                              preset={thirdPlace.avatarPreset}
                              size="sm"
                            />
                            <p className="mt-1 w-full truncate text-[11px] font-bold text-white">
                              {thirdPlace.displayName}
                            </p>
                            <div className="mt-1 flex h-10 w-full flex-col items-center justify-center rounded-t-xl border border-amber-500/40 bg-gradient-to-b from-amber-600/30 to-amber-800/20 px-1">
                              <Award className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                              <span className="text-[10px] font-black text-amber-200">3RD</span>
                            </div>
                          </>
                        ) : (
                          <div className="h-10 w-full" />
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {/* Match Awards Strip */}
                {(topStriker || luckyRoller) && (
                  <div className="grid grid-cols-2 gap-2.5 text-xs">
                    {topStriker && (
                      <div className="rounded-xl border border-rose-400/30 bg-[#22094E]/85 px-3 py-2">
                        <p className="inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wider text-rose-300">
                          <Swords className="h-3 w-3" aria-hidden="true" />
                          Top Striker
                        </p>
                        <p className="mt-0.5 font-bold text-white truncate">{topStriker.displayName}</p>
                        <p className="font-mono-code text-[11px] text-violet-200">
                          {topStriker.capturesCount} captures
                        </p>
                      </div>
                    )}
                    {luckyRoller && (
                      <div className="rounded-xl border border-amber-300/30 bg-[#22094E]/85 px-3 py-2">
                        <p className="inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wider text-amber-300">
                          <Sparkles className="h-3 w-3" aria-hidden="true" />
                          Lucky Sixes
                        </p>
                        <p className="mt-0.5 font-bold text-white truncate">{luckyRoller.displayName}</p>
                        <p className="font-mono-code text-[11px] text-violet-200">
                          {luckyRoller.sixesCount} sixes / {luckyRoller.rollsCount} rolls
                        </p>
                      </div>
                    )}
                  </div>
                )}

                <div className="space-y-2.5">
                  {orderedStandings.map((p, idx) => {
                    const statsRow = mvpRows.find((s) => s.seatIndex === p.seatIndex);
                    const isWinner = idx === 0;
                    const badgeTone =
                      idx === 0
                        ? 'bg-gradient-to-b from-amber-300 to-amber-500 text-[#1F1206] border-amber-200'
                        : idx === 1
                          ? 'bg-slate-200/90 text-slate-900 border-white/80'
                          : idx === 2
                            ? 'bg-amber-700/80 text-amber-100 border-amber-400/50'
                            : 'bg-violet-900/80 text-violet-200 border-violet-400/35';
                    return (
                      <div
                        key={p.color}
                        className={`flex flex-wrap items-center justify-between gap-2 rounded-2xl border px-4 py-3 text-sm ${
                          isWinner
                            ? 'border-amber-300/60 bg-gradient-to-r from-amber-400/15 via-[#2C0E5E]/95 to-[#1B0740]/95'
                            : 'border-violet-300/25 bg-[#1D0845]/92'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className={`rounded-lg border px-2 py-0.5 text-[10px] font-black tracking-wider ${badgeTone}`}
                          >
                            {podiumLabels[idx] ?? `#${idx + 1}`}
                          </span>
                          <span className="font-bold text-white truncate">
                            {p.displayName}{' '}
                            <span className="text-violet-300 text-xs">({p.color.toUpperCase()})</span>
                          </span>
                        </div>
                        <span className="font-mono-code text-xs text-violet-200">
                          {p.capturesCount} KO &bull; {statsRow?.sixesCount ?? 0}x6 &bull;{' '}
                          {statsRow?.rollsCount ?? 0} Rolls
                        </span>
                      </div>
                    );
                  })}
                </div>
              </>
            );
          })()}

          <div className="flex flex-wrap gap-3">
            {replayFrames.length > 1 && (
              <Button
                variant="gold"
                fullWidth
                onClick={() => setReplayOpen(true)}
                leftIcon={<Film className="h-4 w-4" aria-hidden="true" />}
              >
                Watch Match Replay ({replayFrames.length} steps)
              </Button>
            )}
            <Button
              variant="primary"
              fullWidth
              onClick={handleRematch}
              leftIcon={<RotateCcw className="h-4 w-4" aria-hidden="true" />}
            >
              {isOnline ? 'New Online Match' : 'Play Rematch'}
            </Button>
            <Button variant="secondary" fullWidth onClick={() => navigate('/lobby')}>
              Return to Lobby
            </Button>
          </div>
        </div>
      </Modal>

      <MatchReplayModal
        open={replayOpen}
        onClose={() => setReplayOpen(false)}
        frames={replayFrames}
        currentState={matchState}
        boardTheme={boardTheme}
      />
    </AppShell>
  );
}
