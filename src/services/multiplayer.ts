import type { RealtimeChannel } from '@supabase/supabase-js';
import type { EngineMatchState } from '@/game-engine';
import { getSupabaseClient } from '@/services/supabase';
import type { GameMode, GameRulesConfig, PlayerCount, RulePreset } from '@/types/domain';

export interface RoomRecord {
  id: string;
  room_code: string;
  host_user_id: string;
  mode: GameMode;
  visibility: 'public' | 'private' | 'friends';
  status: 'waiting' | 'starting' | 'in_progress' | 'completed' | 'expired' | 'cancelled';
  max_players: PlayerCount;
  rule_preset: RulePreset;
  rules_config: Partial<GameRulesConfig>;
  match_id: string | null;
  expires_at: string;
}

export interface RoomPlayerRecord {
  id: string;
  room_id: string;
  user_id: string | null;
  seat_index: number;
  color: 'red' | 'green' | 'yellow' | 'blue';
  display_name: string;
  avatar_preset: string;
  is_ready: boolean;
  is_bot: boolean;
  is_connected: boolean;
}

export interface ChatRecord {
  id: string;
  room_id: string | null;
  match_id: string | null;
  sender_id: string;
  sender_name: string;
  message_type: 'text' | 'reaction' | 'system';
  content: string;
  is_flagged: boolean;
  created_at: string;
}

export interface MatchRecord {
  id: string;
  room_id: string | null;
  mode: GameMode;
  status: 'in_progress' | 'completed' | 'abandoned';
  player_count: PlayerCount;
  state: EngineMatchState;
  version: number;
  current_turn_seat: number;
  winner_user_id: string | null;
  winner_color: 'red' | 'green' | 'yellow' | 'blue' | null;
}

async function invokeEdge<T>(fnName: string, body: Record<string, unknown>): Promise<T> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    throw new Error('Supabase client is not configured.');
  }

  const { data, error } = await supabase.functions.invoke<T & { error?: string }>(fnName, {
    body,
  });

  if (error) {
    throw new Error(error.message || `Edge function ${fnName} failed.`);
  }
  if (data && typeof data === 'object' && 'error' in data && data.error) {
    throw new Error(String(data.error));
  }
  if (!data) {
    throw new Error(`Empty response from ${fnName}.`);
  }
  return data;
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
  const res = await invokeEdge<{ room: RoomRecord }>('create-room', params);
  return res.room;
}

export async function joinOnlineRoom(roomCode: string): Promise<{
  room: RoomRecord;
  seat: RoomPlayerRecord;
  rejoined: boolean;
}> {
  return invokeEdge('join-room', { roomCode: roomCode.trim().toUpperCase() });
}

export async function fetchRoomSnapshot(roomCode: string): Promise<{
  room: RoomRecord;
  players: RoomPlayerRecord[];
} | null> {
  const supabase = getSupabaseClient();
  if (!supabase) return null;

  const { data: room, error } = await supabase
    .from('game_rooms')
    .select('*')
    .eq('room_code', roomCode.trim().toUpperCase())
    .maybeSingle();

  if (error || !room) return null;

  const { data: players } = await supabase
    .from('room_players')
    .select('*')
    .eq('room_id', room.id)
    .order('seat_index', { ascending: true });

  return {
    room: room as RoomRecord,
    players: (players ?? []) as RoomPlayerRecord[],
  };
}

export async function toggleRoomReady(roomPlayerId: string, isReady: boolean): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Supabase not configured.');
  const { error } = await supabase
    .from('room_players')
    .update({ is_ready: isReady })
    .eq('id', roomPlayerId);
  if (error) throw new Error(error.message);
}

export async function startOnlineMatch(
  roomId: string,
  fillWithBots = false
): Promise<MatchRecord> {
  const res = await invokeEdge<{ match: MatchRecord }>('start-match', {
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
  return invokeEdge('roll-dice', {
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
  return invokeEdge('process-game-action', {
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
  return invokeEdge('process-game-action', {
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
  const supabase = getSupabaseClient();
  if (!supabase) return null;

  const [{ data: match }, { data: chat }] = await Promise.all([
    supabase.from('matches').select('*').eq('id', matchId).maybeSingle(),
    supabase
      .from('game_chat')
      .select('*')
      .eq('match_id', matchId)
      .order('created_at', { ascending: true })
      .limit(50),
  ]);

  if (!match) return null;

  return {
    match: match as MatchRecord,
    chat: (chat ?? []) as ChatRecord[],
  };
}

export async function sendMatchChat(params: {
  matchId: string;
  senderId: string;
  senderName: string;
  content: string;
  messageType?: 'text' | 'reaction';
}): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Supabase not configured.');
  const { error } = await supabase.from('game_chat').insert({
    match_id: params.matchId,
    sender_id: params.senderId,
    sender_name: params.senderName,
    message_type: params.messageType ?? 'text',
    content: params.content,
  });
  if (error) throw new Error(error.message);
}

export function subscribeRoomChannel(
  roomId: string,
  userId: string,
  callbacks: {
    onRoomUpdate: (room: RoomRecord) => void;
    onPlayersChange: () => void;
    onPresenceSync: (onlineUserIds: string[]) => void;
  }
): () => void {
  const supabase = getSupabaseClient();
  if (!supabase) return () => {};

  const channel: RealtimeChannel = supabase
    .channel(`room:${roomId}`, { config: { presence: { key: userId } } })
    .on(
      'postgres_changes',
      { event: 'UPDATE', schema: 'public', table: 'game_rooms', filter: `id=eq.${roomId}` },
      (payload) => {
        callbacks.onRoomUpdate(payload.new as RoomRecord);
      }
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'room_players', filter: `room_id=eq.${roomId}` },
      () => {
        callbacks.onPlayersChange();
      }
    )
    .on('presence', { event: 'sync' }, () => {
      const state = channel.presenceState();
      callbacks.onPresenceSync(Object.keys(state));
    })
    .subscribe(async (status) => {
      if (status === 'SUBSCRIBED') {
        await channel.track({ user_id: userId, online_at: new Date().toISOString() });
      }
    });

  return () => {
    void supabase.removeChannel(channel);
  };
}

export function subscribeMatchChannel(
  matchId: string,
  userId: string,
  callbacks: {
    onMatchUpdate: (match: MatchRecord) => void;
    onChatMessage: (chat: ChatRecord) => void;
    onConnectionStatus: (connected: boolean) => void;
    onResyncRequired: () => void;
  }
): () => void {
  const supabase = getSupabaseClient();
  if (!supabase) return () => {};

  const channel: RealtimeChannel = supabase
    .channel(`match:${matchId}`, { config: { presence: { key: userId } } })
    .on(
      'postgres_changes',
      { event: 'UPDATE', schema: 'public', table: 'matches', filter: `id=eq.${matchId}` },
      (payload) => {
        callbacks.onMatchUpdate(payload.new as MatchRecord);
      }
    )
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'game_chat', filter: `match_id=eq.${matchId}` },
      (payload) => {
        callbacks.onChatMessage(payload.new as ChatRecord);
      }
    )
    .subscribe(async (status) => {
      if (status === 'SUBSCRIBED') {
        callbacks.onConnectionStatus(true);
        await channel.track({ user_id: userId, online_at: new Date().toISOString() });
        callbacks.onResyncRequired();
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
        callbacks.onConnectionStatus(false);
      }
    });

  return () => {
    void supabase.removeChannel(channel);
  };
}
