import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  updateDoc,
  where,
} from 'firebase/firestore';
import { onValue, ref as rtdbRef } from 'firebase/database';
import type { EngineMatchState } from '@/game-engine';
import { callBackendFunction, getFirebaseServices } from '@/services/firebase';
import type { GameMode, GameRulesConfig, PlayerCount, RulePreset } from '@/types/domain';

export interface RoomRecord {
  id: string;
  roomCode: string;
  hostUserId: string;
  mode: GameMode;
  visibility: 'public' | 'private' | 'friends';
  status: 'waiting' | 'starting' | 'in_progress' | 'completed' | 'expired' | 'cancelled';
  maxPlayers: PlayerCount;
  rulePreset: RulePreset;
  rulesConfig: Partial<GameRulesConfig>;
  matchId: string | null;
  expiresAt: string;
}

export interface RoomPlayerRecord {
  id: string;
  roomId: string;
  userId: string | null;
  seatIndex: number;
  color: 'red' | 'green' | 'yellow' | 'blue';
  displayName: string;
  avatarPreset: string;
  isReady: boolean;
  isBot: boolean;
  isConnected: boolean;
}

export interface ChatRecord {
  id: string;
  roomId: string | null;
  matchId: string | null;
  senderId: string;
  senderName: string;
  messageType: 'text' | 'reaction' | 'system';
  content: string;
  isFlagged: boolean;
  createdAt: string;
}

export interface MatchRecord {
  id: string;
  roomId: string | null;
  mode: GameMode;
  status: 'in_progress' | 'completed' | 'abandoned';
  playerCount: PlayerCount;
  state: EngineMatchState;
  version: number;
  currentTurnSeat: number;
  winnerUserId: string | null;
  winnerColor: 'red' | 'green' | 'yellow' | 'blue' | null;
}

export function createActionId(prefix: string): string {
  const uuid =
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : `${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}:${uuid}`;
}

export async function createOnlineRoom(params: {
  mode: GameMode;
  playerCount: PlayerCount;
  rulePreset: RulePreset;
  visibility?: 'public' | 'private' | 'friends';
  rulesConfig?: Partial<GameRulesConfig>;
}): Promise<RoomRecord> {
  const res = await callBackendFunction<typeof params, { room: RoomRecord }>('createRoom', params);
  return res.room;
}

export async function joinOnlineRoom(roomCode: string): Promise<{
  room: RoomRecord;
  seat: RoomPlayerRecord;
  rejoined: boolean;
}> {
  return callBackendFunction('joinRoom', { roomCode: roomCode.trim().toUpperCase() });
}

export async function fetchRoomSnapshot(roomCode: string): Promise<{
  room: RoomRecord;
  players: RoomPlayerRecord[];
} | null> {
  const services = getFirebaseServices();
  if (!services) return null;

  const cleanCode = roomCode.trim().toUpperCase();
  const roomSnap = await getDocs(
    query(collection(services.db, 'gameRooms'), where('roomCode', '==', cleanCode), limit(1))
  );
  if (roomSnap.empty) return null;

  const roomDoc = roomSnap.docs[0]!;
  const playersSnap = await getDocs(
    query(collection(services.db, 'gameRooms', roomDoc.id, 'players'), orderBy('seatIndex', 'asc'))
  );

  return {
    room: { id: roomDoc.id, ...roomDoc.data() } as RoomRecord,
    players: playersSnap.docs.map((d) => ({ id: d.id, ...d.data() }) as RoomPlayerRecord),
  };
}

export async function toggleRoomReady(
  roomId: string,
  seatDocId: string,
  isReady: boolean
): Promise<void> {
  const services = getFirebaseServices();
  if (!services) throw new Error('Firebase not configured.');
  await updateDoc(doc(services.db, 'gameRooms', roomId, 'players', seatDocId), { isReady });
}

export async function startOnlineMatch(
  roomId: string,
  fillWithBots = false
): Promise<MatchRecord> {
  const res = await callBackendFunction<
    { roomId: string; fillWithBots: boolean },
    { match: MatchRecord }
  >('startMatch', {
    roomId,
    fillWithBots,
  });
  return res.match;
}

export async function rollOnlineDice(
  matchId: string,
  expectedVersion: number,
  actionId = createActionId('roll')
): Promise<{ diceValue: number; match: MatchRecord }> {
  return callBackendFunction('rollDice', {
    matchId,
    expectedVersion,
    actionId,
  });
}

export async function moveOnlineToken(
  matchId: string,
  expectedVersion: number,
  tokenIndex: number,
  actionId = createActionId('move')
): Promise<{ match: MatchRecord }> {
  return callBackendFunction('processGameAction', {
    matchId,
    expectedVersion,
    actionType: 'move_token',
    tokenIndex,
    actionId,
  });
}

export async function timeoutOnlineTurn(
  matchId: string,
  expectedVersion: number,
  actionId = createActionId('timeout')
): Promise<{ match: MatchRecord }> {
  return callBackendFunction('processGameAction', {
    matchId,
    expectedVersion,
    actionType: 'turn_timeout',
    actionId,
  });
}

export async function fetchMatchSnapshot(matchId: string): Promise<{
  match: MatchRecord;
  chat: ChatRecord[];
} | null> {
  const services = getFirebaseServices();
  if (!services) return null;

  const [matchSnap, chatSnap] = await Promise.all([
    getDoc(doc(services.db, 'matches', matchId)),
    getDocs(
      query(
        collection(services.db, 'matches', matchId, 'chat'),
        orderBy('createdAt', 'asc'),
        limit(50)
      )
    ),
  ]);

  if (!matchSnap.exists()) return null;

  return {
    match: { id: matchSnap.id, ...matchSnap.data() } as MatchRecord,
    chat: chatSnap.docs.map((d) => ({ id: d.id, ...d.data() }) as ChatRecord),
  };
}

export async function sendMatchChat(params: {
  matchId: string;
  senderId: string;
  senderName: string;
  content: string;
  messageType?: 'text' | 'reaction';
}): Promise<void> {
  const services = getFirebaseServices();
  if (!services) throw new Error('Firebase not configured.');
  await addDoc(collection(services.db, 'matches', params.matchId, 'chat'), {
    roomId: null,
    matchId: params.matchId,
    senderId: params.senderId,
    senderName: params.senderName,
    messageType: params.messageType ?? 'text',
    content: params.content,
    isFlagged: false,
    createdAt: new Date().toISOString(),
  });
}

export function subscribeRoomChannel(
  roomId: string,
  _userId: string,
  callbacks: {
    onRoomUpdate: (room: RoomRecord) => void;
    onPlayersChange: (players: RoomPlayerRecord[]) => void;
    onPresenceSync: (onlineUserIds: string[]) => void;
  }
): () => void {
  const services = getFirebaseServices();
  if (!services) return () => {};

  const unsubRoom = onSnapshot(doc(services.db, 'gameRooms', roomId), (snap) => {
    if (snap.exists()) {
      callbacks.onRoomUpdate({ id: snap.id, ...snap.data() } as RoomRecord);
    }
  });

  const unsubPlayers = onSnapshot(
    query(collection(services.db, 'gameRooms', roomId, 'players'), orderBy('seatIndex', 'asc')),
    (snap) => {
      callbacks.onPlayersChange(
        snap.docs.map((d) => ({ id: d.id, ...d.data() }) as RoomPlayerRecord)
      );
    }
  );

  let unsubPresence = () => {};
  if (services.rtdb) {
    unsubPresence = onValue(rtdbRef(services.rtdb, 'presence'), (snap) => {
      const val = snap.val() as Record<string, { online?: boolean }> | null;
      const onlineIds = Object.entries(val ?? {})
        .filter(([, entry]) => Boolean(entry?.online))
        .map(([id]) => id);
      callbacks.onPresenceSync(onlineIds);
    });
  }

  return () => {
    unsubRoom();
    unsubPlayers();
    unsubPresence();
  };
}

export function subscribeMatchChannel(
  matchId: string,
  _userId: string,
  callbacks: {
    onMatchUpdate: (match: MatchRecord) => void;
    onChatMessages: (chat: ChatRecord[]) => void;
    onConnectionStatus: (connected: boolean) => void;
    onResyncRequired: () => void;
  }
): () => void {
  const services = getFirebaseServices();
  if (!services) return () => {};

  const unsubMatch = onSnapshot(
    doc(services.db, 'matches', matchId),
    (snap) => {
      callbacks.onConnectionStatus(true);
      if (snap.exists()) {
        callbacks.onMatchUpdate({ id: snap.id, ...snap.data() } as MatchRecord);
      }
    },
    () => {
      callbacks.onConnectionStatus(false);
    }
  );

  const unsubChat = onSnapshot(
    query(
      collection(services.db, 'matches', matchId, 'chat'),
      orderBy('createdAt', 'asc'),
      limit(50)
    ),
    (snap) => {
      callbacks.onChatMessages(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as ChatRecord));
    }
  );

  let unsubConn = () => {};
  if (services.rtdb) {
    unsubConn = onValue(rtdbRef(services.rtdb, '.info/connected'), (snap) => {
      const connected = Boolean(snap.val());
      callbacks.onConnectionStatus(connected);
      if (connected) {
        callbacks.onResyncRequired();
      }
    });
  }

  return () => {
    unsubMatch();
    unsubChat();
    unsubConn();
  };
}
