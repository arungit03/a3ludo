import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import confetti from 'canvas-confetti';
import {
  ArrowLeft,
  ArrowRight,
  Crown,
  Film,
  GraduationCap,
  History,
  MessageSquare,
  Music,
  Palette,
  RotateCcw,
  Send,
  ShieldCheck,
  Smile,
  Sparkles,
  ThumbsUp,
  Trophy,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
  Zap,
} from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { Card } from '@/components/common/Card';
import { Button } from '@/components/common/Button';
import { Modal } from '@/components/common/Modal';
import { Avatar } from '@/components/common/Avatar';
import { LudoBoardSVG } from '@/components/game/LudoBoardSVG';
import { DiceRoller } from '@/components/game/DiceRoller';
import { PlayerHudCard } from '@/components/game/PlayerHudCard';
import { MatchReplayModal } from '@/components/game/MatchReplayModal';
import { TUTORIAL_LESSONS, chooseBotMove, computeMatchMvpStats, type PlayerColor } from '@/game-engine';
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

const DICE_ROLL_DURATION_MS = 2500;
const DICE_RESULT_HOLD_MS = 2000;

const QUICK_REACTIONS = [
  { label: 'Nice!', phrase: 'Nice roll!', Icon: ThumbsUp, tone: 'text-amber-300' },
  { label: 'Watch out!', phrase: 'Watch out!', Icon: Smile, tone: 'text-amber-300' },
  { label: 'GG!', phrase: 'GG!', Icon: Crown, tone: 'text-yellow-300' },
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
    if (!matchState) return;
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
  }, [matchState, animationsEnabled]);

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
    if (!matchState) return;
    if (lastSoundVersionRef.current === matchState.version) return;
    lastSoundVersionRef.current = matchState.version;

    const evt = matchState.lastEvent;
    let banner: { text: string; tone: 'gold' | 'red' | 'indigo' } | null = null;

    if (evt.type === 'DICE_ROLLED') {
      soundEngine.playDiceRoll();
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
  }, [matchState, isOnline, mySeatIndex, animationsEnabled]);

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
  const canMove = Boolean(matchState && isHumanTurn && matchState.phase === 'MOVE');

  const triggerHumanRoll = useCallback(() => {
    if (!matchState || !canRoll || isRolling || turnHandoff.active) return;
    setRolling(true);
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
      <div className="mx-auto max-w-[1440px] px-2 py-2 sm:px-6 sm:py-4 space-y-2 sm:space-y-4">
        {isOnline && !realtimeConnected && (
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-amber-400/50 bg-amber-500/15 px-3.5 py-2 text-xs text-amber-100 shadow-glow-amber">
            <span className="flex items-center gap-2 font-semibold">
              <WifiOff className="h-4 w-4 text-amber-300 shrink-0 animate-pulse" aria-hidden="true" />
              <span>Connection interrupted — resynchronizing...</span>
            </span>
            <Button size="sm" variant="secondary" onClick={() => void resyncOnlineMatch()}>
              Resync
            </Button>
          </div>
        )}

        <div className="rounded-2xl glass-panel px-3 py-2 sm:px-4 sm:py-2.5 space-y-1.5 border-violet-300/25">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              <button
                type="button"
                onClick={() => navigate('/lobby')}
                aria-label="Back to Lobby"
                className="app-icon-button inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white transition-colors cursor-pointer"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              </button>
              <span className="text-sm font-bold text-white hidden sm:inline">Lobby</span>
              <div className="h-4 w-px bg-indigo-300/30 hidden sm:block" />
              <div className="min-w-0 flex-1">
                <p className="font-display text-xs sm:text-sm font-bold text-white capitalize flex items-center gap-1.5 truncate">
                  <span className="truncate">
                    {mode.replace(/_/g, ' ')} &ndash; {matchState.rules.preset}
                  </span>
                  {isOnline && (
                    <Wifi
                      className={`h-3.5 w-3.5 shrink-0 ${
                        realtimeConnected ? 'text-emerald-400' : 'text-amber-300'
                      }`}
                      aria-hidden="true"
                    />
                  )}
                </p>
                <p className="hidden sm:block text-[11px] text-indigo-200/85 truncate">
                  Turn {matchState.turnNumber} &bull; {matchState.lastEvent.message}
                </p>
              </div>
            </div>

            <span className="sm:hidden game-turn-status inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold text-white whitespace-nowrap shrink-0">
              <Zap className="h-3 w-3 text-amber-300 shrink-0" aria-hidden="true" />
              <span>
                {matchState.phase === 'FINISHED'
                  ? 'Done'
                  : activePlayer.displayName === 'You'
                    ? 'Your Turn'
                    : `${activePlayer.displayName}'s Turn`}
              </span>
            </span>

            <div className="flex items-center justify-between sm:justify-end gap-1.5 w-full sm:w-auto shrink-0">
              <p className="sm:hidden text-[11px] text-indigo-200/85 truncate flex-1 min-w-0">
                Turn {matchState.turnNumber} &bull; {matchState.lastEvent.message}
              </p>

              <span className="hidden sm:inline-flex game-turn-status items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold text-white whitespace-nowrap">
                <Zap className="h-3.5 w-3.5 text-amber-300 shrink-0" aria-hidden="true" />
                <span>
                  {matchState.phase === 'FINISHED'
                    ? 'Completed'
                    : activePlayer.displayName === 'You'
                      ? 'Your Turn'
                      : `${activePlayer.displayName}'s Turn`}
                </span>
              </span>

              <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={cycleBoardTheme}
                  title={`Switch board theme (${BOARD_THEME_META[boardTheme].label})`}
                  aria-label={`Board theme: ${BOARD_THEME_META[boardTheme].label}`}
                  className="app-icon-button inline-flex h-9 w-9 sm:h-10 sm:w-auto sm:px-3 items-center justify-center gap-1.5 rounded-full text-xs font-bold cursor-pointer shrink-0"
                >
                  <Palette className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                  <span className="hidden md:inline">{BOARD_THEME_META[boardTheme].label}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setAnimationsEnabled(!animationsEnabled)}
                  aria-label={animationsEnabled ? 'Disable animations' : 'Enable animations'}
                  aria-pressed={animationsEnabled}
                  className="app-icon-button inline-flex h-9 w-9 sm:w-auto sm:h-10 sm:px-3.5 items-center justify-center gap-1.5 rounded-full text-xs font-bold cursor-pointer shrink-0"
                >
                  <Sparkles className="h-3.5 w-3.5 text-violet-200" aria-hidden="true" />
                  <span className="hidden sm:inline">{animationsEnabled ? 'FX ON' : 'FX OFF'}</span>
                </button>

                <button
                  type="button"
                  onClick={toggleSound}
                  aria-label={soundEnabled ? 'Mute sound' : 'Unmute sound'}
                  aria-pressed={soundEnabled}
                  className="app-icon-button inline-flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-full cursor-pointer shrink-0"
                >
                  {soundEnabled ? (
                    <Volume2 className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-white" />
                  ) : (
                    <VolumeX className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-violet-300/60" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setChatOpenMobile((v) => !v)}
                  aria-label="Toggle match chat"
                  aria-expanded={chatOpenMobile}
                  className="app-icon-button lg:hidden inline-flex h-9 w-9 items-center justify-center rounded-full cursor-pointer shrink-0"
                >
                  <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>
        </div>

        {activeTutorial && (
          <div className="rounded-2xl border border-amber-300/45 bg-gradient-to-r from-[#281563]/95 via-[#1C104A]/95 to-[#160C3D]/95 px-4 py-3 flex flex-wrap items-center justify-between gap-3 shadow-[0_8px_28px_-10px_rgba(251,191,36,0.35)]">
            <div className="space-y-1 min-w-0 flex-1">
              <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-amber-300">
                <GraduationCap className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  Interactive Tutorial &bull; Lesson {activeTutorial.stepNumber} of {TUTORIAL_LESSONS.length}: {activeTutorial.title}
                </span>
              </div>
              <p className="text-xs sm:text-sm font-medium text-white">
                {tutorialLessonCompleted ? activeTutorial.completionMessage : activeTutorial.instruction}
              </p>
              {!tutorialLessonCompleted && (
                <p className="text-[11px] font-semibold text-indigo-200">{activeTutorial.hint}</p>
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
                  {tutorialStepIndex >= TUTORIAL_LESSONS.length - 1 ? 'Finish Tutorial' : 'Next Lesson'}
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

        <div className="grid gap-3 sm:gap-5 lg:grid-cols-12 items-start">
          {/* Left Player Stack + Cosmic Showcase Footer */}
          <div className="lg:col-span-3 space-y-2 sm:space-y-3">
            <div className="grid grid-cols-2 lg:grid-cols-1 gap-2 sm:gap-3">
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

            <div className="hidden lg:block relative pt-1">
              <div className="glass-card rounded-2xl p-3.5 text-center space-y-2 relative overflow-hidden">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -top-4 left-1/2 -translate-x-1/2 h-24 w-44 rounded-full bg-amber-400/20 blur-2xl"
                />
                <img
                  src="/icons/logo-full.png"
                  alt="LUDO ARENA Emblem"
                  className="relative mx-auto h-20 w-20 rounded-2xl border border-amber-300/45 shadow-[0_10px_24px_rgba(251,191,36,0.28)] object-cover"
                />
                <div className="relative flex items-center justify-center gap-2">
                  <Crown className="h-4 w-4 text-amber-300" aria-hidden="true" />
                  <span className="font-display text-sm font-black tracking-wider text-white">
                    LUDO ARENA
                  </span>
                </div>
                <p className="relative text-[11px] font-medium text-indigo-200/85">
                  The Ultimate Ludo Experience
                </p>
              </div>
            </div>
          </div>

          {/* Center Interactive Ludo Board */}
          <div className="lg:col-span-6 relative flex flex-col items-center gap-2 sm:gap-4 w-full">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 h-[90%] w-[94%] rounded-full bg-gradient-to-tr from-violet-500/25 via-purple-500/28 to-fuchsia-500/24 blur-[80px]"
            />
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
            <div className="arena-bezel-glow relative w-full max-w-[min(95vw,410px)] sm:max-w-[500px] lg:max-w-[606px] mx-auto p-1 sm:p-1.5 rounded-[26px] sm:rounded-[30px]">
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
          </div>

          {/* Right Dice Vault + Arena Chat */}
          <div className="lg:col-span-3 space-y-3">
            <Card variant="glass" padding="sm" className="sm:p-4 flex flex-col items-center gap-2.5 sm:gap-3">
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
                <div className="w-full space-y-2 border-t border-violet-400/25 pt-3">
                  <p className="text-[11px] font-bold text-violet-200 text-center uppercase">
                    Tap a glowing token or pick below
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    {legalMoves.map((m) => (
                      <Button
                        key={m.tokenIndex}
                        size="sm"
                        variant={m.capturedTokens.length > 0 ? 'gold' : 'secondary'}
                        onMouseEnter={() => setHighlightedTokenIdx(m.tokenIndex)}
                        onMouseLeave={() => setHighlightedTokenIdx(null)}
                        onFocus={() => setHighlightedTokenIdx(m.tokenIndex)}
                        onBlur={() => setHighlightedTokenIdx(null)}
                        onClick={() => {
                          setHighlightedTokenIdx(null);
                          handleSelectToken(m.tokenIndex);
                        }}
                      >
                        Token #{m.tokenIndex + 1}{' '}
                        {m.capturedTokens.length > 0 ? '(KO!)' : m.willFinish ? '(Home!)' : ''}
                      </Button>
                    ))}
                  </div>
                </div>
              )}

              <div className="w-full border-t border-violet-400/25 pt-3 space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={toggleSound}
                    aria-pressed={soundEnabled}
                    className="game-audio-toggle"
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
                    className="game-audio-toggle"
                  >
                    <Music className={`h-3.5 w-3.5 ${musicEnabled ? 'text-white' : 'text-violet-300/60'}`} />
                    <span>Music {musicEnabled ? 'On' : 'Off'}</span>
                  </button>
                </div>
                <label className="flex items-center justify-between gap-2 text-[11px] font-semibold text-violet-200">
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
            </Card>

            <Card
              variant="glass"
              padding="sm"
              className={`${chatOpenMobile ? 'block' : 'hidden'} lg:flex sm:p-4 flex-col gap-2.5`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="inline-flex items-center rounded-full bg-[#1C0744]/90 border border-violet-300/25 p-0.5">
                  <button
                    type="button"
                    onClick={() => setRightTab('chat')}
                    className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold cursor-pointer transition-colors ${
                      rightTab === 'chat'
                        ? 'bg-violet-600 text-white shadow-sm'
                        : 'text-indigo-200/80 hover:text-white'
                    }`}
                  >
                    <MessageSquare className="h-3 w-3" aria-hidden="true" />
                    <span>Arena Chat</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setRightTab('log')}
                    className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold cursor-pointer transition-colors ${
                      rightTab === 'log'
                        ? 'bg-violet-600 text-white shadow-sm'
                        : 'text-indigo-200/80 hover:text-white'
                    }`}
                  >
                    <History className="h-3 w-3" aria-hidden="true" />
                    <span>Log ({replayFrames.length})</span>
                  </button>
                </div>
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-300 shrink-0">
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="hidden xl:inline">Anti-spam active</span>
                </span>
              </div>

              {rightTab === 'log' ? (
                <div className="h-48 overflow-y-auto space-y-1.5 rounded-2xl bg-[#1C0744]/90 border border-violet-300/25 p-3">
                  {[...replayFrames].reverse().slice(0, 30).map((f) => (
                    <div
                      key={f.id}
                      className="flex items-start justify-between gap-2 rounded-xl bg-[#270D5C]/85 px-2.5 py-1.5 text-[11px]"
                    >
                      <span className="text-violet-100 leading-snug">{f.event.message}</span>
                      <span className="font-mono-code text-[10px] text-amber-300 shrink-0">
                        T{f.turnNumber}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <>
                  <div className="h-32 xl:h-36 overflow-y-auto space-y-2.5 rounded-2xl bg-[#1C0744]/90 border border-violet-300/25 p-3">
                    {chatMessages.map((msg) => (
                      <div key={msg.id} className="flex items-start gap-2.5 text-xs leading-relaxed">
                        <Avatar name={msg.sender} preset="crown" size="sm" />
                        <div className="min-w-0 flex-1">
                          <p className="font-bold text-amber-300">{msg.sender}:</p>
                          <p className="text-indigo-50 break-words">{msg.content}</p>
                          <p className="mt-0.5 text-[10px] text-indigo-300/70 text-right">
                            {msg.timestamp}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>

                  <form onSubmit={handleSendChat} className="flex items-center gap-2">
                    <div className="relative flex-1 min-w-0">
                      <Smile
                        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-indigo-300/75"
                        aria-hidden="true"
                      />
                      <input
                        type="text"
                        value={chatInput}
                        onChange={(e) => setChatInput(e.target.value)}
                        placeholder="Type a message..."
                        maxLength={240}
                        aria-label="Chat message"
                        className="w-full min-h-[42px] rounded-full bg-[#110833]/92 border border-indigo-300/30 pl-9 pr-3.5 text-xs text-white placeholder:text-indigo-200/60 focus:border-indigo-300 focus:outline-none"
                      />
                    </div>
                    <Button type="submit" size="sm" variant="primary" className="rounded-xl px-3.5" aria-label="Send message">
                      <Send className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                  </form>

                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    {QUICK_REACTIONS.map(({ label, phrase, Icon, tone }) => (
                      <button
                        key={label}
                        type="button"
                        onClick={() => void handleQuickReaction(phrase)}
                        className="flex-1 inline-flex items-center justify-center gap-1 whitespace-nowrap rounded-full border border-indigo-300/25 bg-[#1D0F4A]/90 px-2.5 py-2 text-[11px] font-bold text-white hover:border-indigo-300/60 hover:bg-[#2B1768] cursor-pointer transition-colors"
                      >
                        <Icon className={`h-3 w-3 shrink-0 ${tone}`} aria-hidden="true" />
                        <span>{label}</span>
                      </button>
                    ))}
                  </div>
                </>
              )}
            </Card>
          </div>
        </div>
      </div>

      <Modal
        open={matchState.phase === 'FINISHED'}
        onClose={() => navigate('/lobby')}
        title="Match Complete!"
        description={matchState.lastEvent.message}
      >
        <div className="space-y-5">
          <div className="flex items-center justify-center">
            <div className="h-16 w-16 rounded-2xl bg-amber-400/20 border border-amber-400/50 flex items-center justify-center text-amber-300">
              <Trophy className="h-8 w-8" aria-hidden="true" />
            </div>
          </div>

          <div className="space-y-2">
            {matchState.placements.map((color, idx) => {
              const p = matchState.players.find((pl) => pl.color === color);
              if (!p) return null;
              const statsRow = computeMatchMvpStats(replayFrames, matchState).find(
                (s) => s.seatIndex === p.seatIndex
              );
              return (
                <div
                  key={color}
                  className="flex items-center justify-between rounded-xl bg-[#150B3B]/90 border border-indigo-300/25 px-4 py-2.5 text-sm"
                >
                  <span className="font-bold text-white">
                    #{idx + 1} &bull; {p.displayName} ({color.toUpperCase()})
                  </span>
                  <span className="font-mono-code text-xs text-indigo-200">
                    {p.capturesCount} KO &bull; {statsRow?.sixesCount ?? 0}x6 &bull; {statsRow?.rollsCount ?? 0} Rolls
                  </span>
                </div>
              );
            })}
          </div>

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
