import { useCallback, useEffect, useRef, useState } from 'react';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import {
  DEFAULT_ROOM_SETTINGS,
  type ActiveRandomEvent,
  type EmoteKey,
  type ItemType,
  type RankingEntry,
  type RoomPlayer,
  type RoomSettings,
  type RoomStatus,
  type SessionInfo,
} from '../types/game';
import type {
  ItemResultPayload,
  ItemUsePayload,
  LobbyEmotePayload,
  LobbyMovePayload,
  PlayerKickPayload,
  PlayerProgressPayload,
  PresencePayload,
  RaceFinishPayload,
  RoomStateBroadcast,
} from '../types/realtime';
import { createRandomSeed } from '../utils/seededRandom';
import {
  clearRaceProgress,
  clearSession,
  generatePlayerId,
  generateRoomCode,
  loadHostSnapshot,
  loadSession,
  saveHostSnapshot,
  saveSession,
} from '../utils/session';

export interface RoomVerifyResult {
  ok: boolean;
  error?: string;
  settings?: RoomSettings;
  playerCount?: number;
  maxPlayers?: number;
}

/**
 * Verifies a room code by briefly inspecting Supabase Presence on `room:<CODE>`.
 * Checks: Host exists, not locked, still in lobby, not full.
 */
export async function verifyRoomCode(rawCode: string): Promise<RoomVerifyResult> {
  if (!isSupabaseConfigured || !supabase) {
    return { ok: false, error: 'ยังไม่ได้ตั้งค่า Supabase ในไฟล์ .env' };
  }
  const client = supabase;
  const code = rawCode.trim().toUpperCase();
  if (code.length < 4 || code.length > 6) {
    return { ok: false, error: 'รหัสห้องต้องมี 4–6 ตัวอักษร' };
  }

  return new Promise<RoomVerifyResult>((resolve) => {
    let settled = false;
    const probeChannel = client.channel(`room:${code}`, {
      config: { presence: { key: `probe_${generatePlayerId()}` } },
    });

    const finish = (result: RoomVerifyResult) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeoutId);
      void client.removeChannel(probeChannel);
      resolve(result);
    };

    const inspectPresence = () => {
      const state = probeChannel.presenceState<PresencePayload>();
      const allEntries = Object.values(state).flat();
      const host = allEntries.find((e) => e.role === 'host');
      if (!host) return;

      const playerCount = allEntries.filter((e) => e.role === 'player').length;
      const settings = host.settings ?? DEFAULT_ROOM_SETTINGS;
      const status = host.status ?? 'lobby';
      const maxPlayers = settings.maxPlayers ?? 15;

      if (settings.isLocked) {
        finish({ ok: false, error: 'ห้องนี้ถูกล็อกแล้ว ไม่สามารถเข้าร่วมได้' });
        return;
      }
      if (status !== 'lobby') {
        finish({ ok: false, error: 'ห้องนี้เริ่มแข่งขันไปแล้ว ไม่สามารถเข้าร่วมได้' });
        return;
      }
      if (playerCount >= maxPlayers) {
        finish({ ok: false, error: `ห้องเต็มแล้ว (${playerCount}/${maxPlayers} คน)` });
        return;
      }

      finish({ ok: true, settings, playerCount, maxPlayers });
    };

    probeChannel.on('presence', { event: 'sync' }, inspectPresence);
    probeChannel.on('presence', { event: 'join' }, inspectPresence);

    probeChannel.subscribe((subStatus) => {
      if (subStatus === 'SUBSCRIBED') {
        inspectPresence();
      } else if (subStatus === 'CHANNEL_ERROR' || subStatus === 'TIMED_OUT') {
        finish({ ok: false, error: 'เชื่อมต่อห้องไม่สำเร็จ กรุณาลองใหม่' });
      }
    });

    const timeoutId = window.setTimeout(() => {
      finish({ ok: false, error: 'ไม่พบห้องนี้ หรือ Host ปิดห้องไปแล้ว' });
    }, 2600);
  });
}

export interface RoomEventListeners {
  onLobbyMove?: (payload: LobbyMovePayload) => void;
  onLobbyEmote?: (payload: LobbyEmotePayload) => void;
  onItemUse?: (payload: ItemUsePayload) => void;
  onItemResult?: (payload: ItemResultPayload) => void;
  onRandomEvent?: (event: ActiveRandomEvent) => void;
}

export function sortPlayersByRank(list: RoomPlayer[], winCondition: 'timer' | 'distance'): RoomPlayer[] {
  const sorted = [...list].sort((a, b) => {
    if (winCondition === 'distance') {
      // Finished players rank first by earliest finish time
      if (a.finishedAt !== null && b.finishedAt !== null) {
        return a.finishedAt - b.finishedAt;
      }
      if (a.finishedAt !== null) return -1;
      if (b.finishedAt !== null) return 1;
    }
    if (b.steps !== a.steps) return b.steps - a.steps;
    if (b.wpm !== a.wpm) return b.wpm - a.wpm;
    if (a.totalErrors !== b.totalErrors) return a.totalErrors - b.totalErrors;
    return a.joinedAt - b.joinedAt;
  });

  return sorted.map((p, idx) => ({ ...p, rank: idx + 1 }));
}

export function useRoom() {
  const [session, setSession] = useState<SessionInfo | null>(null);
  const [status, setStatus] = useState<RoomStatus>('home');
  const [settings, setSettings] = useState<RoomSettings>(DEFAULT_ROOM_SETTINGS);
  const [players, setPlayers] = useState<RoomPlayer[]>([]);
  const [seed, setSeed] = useState<string>(() => createRandomSeed());
  const [countdownStartAt, setCountdownStartAt] = useState<number | null>(null);
  const [raceStartAt, setRaceStartAt] = useState<number | null>(null);
  const [raceEndAt, setRaceEndAt] = useState<number | null>(null);
  const [resultsRevealedAt, setResultsRevealedAt] = useState<number | null>(null);
  const [activeEvent, setActiveEvent] = useState<ActiveRandomEvent | null>(null);
  const [rankings, setRankings] = useState<RankingEntry[]>([]);
  const [hostConnected, setHostConnected] = useState<boolean>(true);
  const [connectionState, setConnectionState] = useState<'idle' | 'connecting' | 'connected' | 'reconnecting'>('idle');
  const [notice, setNotice] = useState<string | null>(null);

  const channelRef = useRef<RealtimeChannel | null>(null);
  const sessionRef = useRef<SessionInfo | null>(null);
  const statusRef = useRef<RoomStatus>('home');
  const settingsRef = useRef<RoomSettings>(DEFAULT_ROOM_SETTINGS);
  const seedRef = useRef<string>(seed);
  const countdownStartRef = useRef<number | null>(null);
  const raceStartRef = useRef<number | null>(null);
  const raceEndRef = useRef<number | null>(null);
  const resultsRevealedRef = useRef<number | null>(null);
  const activeEventRef = useRef<ActiveRandomEvent | null>(null);
  const rankingsRef = useRef<RankingEntry[]>([]);
  const playersRef = useRef<RoomPlayer[]>([]);
  const listenersRef = useRef<RoomEventListeners>({});
  const lastMoveSentRef = useRef<number>(0);

  // Keep refs synced with state for realtime callbacks
  sessionRef.current = session;
  statusRef.current = status;
  settingsRef.current = settings;
  seedRef.current = seed;
  countdownStartRef.current = countdownStartAt;
  raceStartRef.current = raceStartAt;
  raceEndRef.current = raceEndAt;
  resultsRevealedRef.current = resultsRevealedAt;
  activeEventRef.current = activeEvent;
  rankingsRef.current = rankings;
  playersRef.current = players;

  const setEventListeners = useCallback((next: RoomEventListeners) => {
    listenersRef.current = next;
  }, []);

  const buildHostStatePayload = useCallback((): RoomStateBroadcast => {
    return {
      hostId: sessionRef.current?.playerId ?? 'host',
      settings: settingsRef.current,
      status: statusRef.current,
      seed: seedRef.current,
      countdownStartAt: countdownStartRef.current,
      raceStartAt: raceStartRef.current,
      raceEndAt: raceEndRef.current,
      resultsRevealedAt: resultsRevealedRef.current,
      activeEvent: activeEventRef.current,
      rankings: rankingsRef.current,
    };
  }, []);

  const syncHostPresenceAndBroadcast = useCallback(
    async (overrides?: Partial<RoomStateBroadcast>) => {
      const ch = channelRef.current;
      const curSession = sessionRef.current;
      if (!ch || !curSession || curSession.role !== 'host') return;

      const payload: RoomStateBroadcast = {
        ...buildHostStatePayload(),
        ...overrides,
      };

      saveHostSnapshot({
        roomCode: curSession.roomCode,
        settings: payload.settings,
        status: payload.status,
        seed: payload.seed,
        countdownStartAt: payload.countdownStartAt,
        raceStartAt: payload.raceStartAt,
        raceEndAt: payload.raceEndAt,
        resultsRevealedAt: payload.resultsRevealedAt,
        rankings: payload.rankings,
      });

      const presenceData: PresencePayload = {
        playerId: curSession.playerId,
        name: curSession.playerName,
        characterId: curSession.characterId,
        role: 'host',
        joinedAt: Date.now(),
        settings: payload.settings,
        status: payload.status,
        playerCount: playersRef.current.filter((p) => p.connected).length,
      };

      try {
        await ch.track(presenceData);
      } catch {
        // Channel might be reconnecting
      }

      try {
        await ch.send({
          type: 'broadcast',
          event: 'room_state',
          payload,
        });
      } catch {
        // Ignore transient network drops
      }
    },
    [buildHostStatePayload]
  );

  const disconnectChannel = useCallback(async () => {
    if (channelRef.current && supabase) {
      const ch = channelRef.current;
      channelRef.current = null;
      try {
        await ch.untrack();
      } catch {
        // Ignore
      }
      await supabase.removeChannel(ch);
    }
  }, []);

  const leaveRoom = useCallback(
    async (message?: string) => {
      await disconnectChannel();
      clearSession();
      setSession(null);
      setStatus('home');
      setPlayers([]);
      setRankings([]);
      setActiveEvent(null);
      setCountdownStartAt(null);
      setRaceStartAt(null);
      setRaceEndAt(null);
      setResultsRevealedAt(null);
      setConnectionState('idle');
      setHostConnected(true);
      if (message) setNotice(message);
    },
    [disconnectChannel]
  );

  const closeRoom = useCallback(async () => {
    if (sessionRef.current?.role === 'host' && channelRef.current) {
      try {
        await channelRef.current.send({
          type: 'broadcast',
          event: 'room_closed',
          payload: { closedAt: Date.now() },
        });
      } catch {
        // Ignore transient network errors
      }
    }
    await leaveRoom();
  }, [leaveRoom]);

  const connectToChannel = useCallback(
    async (info: SessionInfo, initialStatus: RoomStatus = 'lobby') => {
      if (!isSupabaseConfigured || !supabase) {
        setNotice('ยังไม่ได้ตั้งค่า VITE_SUPABASE_URL และ VITE_SUPABASE_PUBLISHABLE_KEY / VITE_SUPABASE_ANON_KEY ในไฟล์ .env');
        return;
      }

      await disconnectChannel();
      setSession(info);
      sessionRef.current = info;
      saveSession(info);
      setConnectionState('connecting');
      setNotice(null);
      setHostConnected(true);

      if (info.role === 'host') {
        setStatus(initialStatus);
        statusRef.current = initialStatus;
      } else {
        setStatus(initialStatus);
        statusRef.current = initialStatus;
      }

      const channel = supabase.channel(`room:${info.roomCode}`, {
        config: {
          presence: { key: info.playerId },
          broadcast: { self: false },
        },
      });
      channelRef.current = channel;

      const handlePresenceSync = () => {
        const rawState = channel.presenceState<PresencePayload>();
        const entries = Object.values(rawState).flat();

        const hasHost = entries.some((e) => e.role === 'host');
        if (info.role === 'player') {
          setHostConnected(hasHost);
          const hostEntry = entries.find((e) => e.role === 'host');
          if (hostEntry?.settings && statusRef.current === 'lobby') {
            setSettings(hostEntry.settings);
          }
        }

        const activePlayerEntries = entries.filter((e) => e.role === 'player');
        const activeById = new Map<string, PresencePayload>();
        for (const entry of activePlayerEntries) {
          activeById.set(entry.playerId, entry);
        }

        setPlayers((prev) => {
          const map = new Map<string, RoomPlayer>();
          const inLobby = statusRef.current === 'lobby';

          // Retain existing telemetry for connected players (and disconnected players during race/results)
          for (const existing of prev) {
            if (activeById.has(existing.playerId)) {
              const latest = activeById.get(existing.playerId)!;
              map.set(existing.playerId, {
                ...existing,
                name: latest.name,
                characterId: latest.characterId,
                connected: true,
              });
            } else if (!inLobby) {
              map.set(existing.playerId, { ...existing, connected: false });
            }
          }

          // Add newly joined players
          for (const [pid, entry] of activeById.entries()) {
            if (!map.has(pid)) {
              map.set(pid, {
                playerId: pid,
                name: entry.name,
                characterId: entry.characterId,
                joinedAt: entry.joinedAt || Date.now(),
                connected: true,
                steps: 0,
                wpm: 0,
                accuracy: 100,
                totalErrors: 0,
                combo: 0,
                isStunned: false,
                stunUntil: 0,
                doubleWordPending: 0,
                heldItem: null,
                finishedAt: null,
                rank: 0,
              });
            }
          }

          return sortPlayersByRank(Array.from(map.values()), settingsRef.current.winCondition);
        });
      };

      channel
        .on('presence', { event: 'sync' }, handlePresenceSync)
        .on('presence', { event: 'join' }, handlePresenceSync)
        .on('presence', { event: 'leave' }, handlePresenceSync)
        .on('broadcast', { event: 'room_state' }, ({ payload }) => {
          const data = payload as RoomStateBroadcast;
          if (info.role === 'host') return;
          setSettings(data.settings);
          setStatus(data.status);
          setSeed(data.seed);
          setCountdownStartAt(data.countdownStartAt);
          setRaceStartAt(data.raceStartAt);
          setRaceEndAt(data.raceEndAt);
          setResultsRevealedAt(data.resultsRevealedAt ?? null);
          setActiveEvent(data.activeEvent);
          if (data.status === 'lobby') {
            clearRaceProgress();
          }
          if (data.rankings && data.rankings.length > 0) {
            setRankings(data.rankings);
          } else if (data.status === 'lobby' || data.status === 'countdown') {
            setRankings([]);
          }
          if (data.status === 'countdown' || data.status === 'lobby') {
            setPlayers((prev) =>
              sortPlayersByRank(
                prev.map((p) => ({
                  ...p,
                  steps: 0,
                  wpm: 0,
                  accuracy: 100,
                  totalErrors: 0,
                  combo: 0,
                  isStunned: false,
                  stunUntil: 0,
                  doubleWordPending: 0,
                  heldItem: null,
                  finishedAt: null,
                })),
                data.settings.winCondition
              )
            );
          }
        })
        .on('broadcast', { event: 'request_sync' }, () => {
          if (info.role === 'host') {
            void syncHostPresenceAndBroadcast();
            // Also send current player snapshot for reconnecting clients mid-race
            if (statusRef.current === 'racing' || statusRef.current === 'results') {
              void channel.send({
                type: 'broadcast',
                event: 'players_snapshot',
                payload: { players: playersRef.current },
              });
            }
          }
        })
        .on('broadcast', { event: 'players_snapshot' }, ({ payload }) => {
          if (info.role === 'host') return;
          const snap = (payload as { players?: RoomPlayer[] }).players;
          if (Array.isArray(snap)) {
            setPlayers((prev) => {
              const merged = new Map<string, RoomPlayer>();
              for (const p of prev) merged.set(p.playerId, p);
              for (const sp of snap) {
                const ex = merged.get(sp.playerId);
                merged.set(sp.playerId, ex ? { ...sp, connected: ex.connected } : sp);
              }
              return sortPlayersByRank(Array.from(merged.values()), settingsRef.current.winCondition);
            });
          }
        })
        .on('broadcast', { event: 'player_kick' }, ({ payload }) => {
          const { targetPlayerId } = payload as PlayerKickPayload;
          if (targetPlayerId === info.playerId) {
            void leaveRoom('คุณถูก Host นำออกจากห้อง');
          }
        })
        .on('broadcast', { event: 'room_closed' }, () => {
          if (info.role === 'player') {
            void leaveRoom('Host ปิดห้องแล้ว');
          }
        })
        .on('broadcast', { event: 'lobby_move' }, ({ payload }) => {
          listenersRef.current.onLobbyMove?.(payload as LobbyMovePayload);
        })
        .on('broadcast', { event: 'lobby_emote' }, ({ payload }) => {
          listenersRef.current.onLobbyEmote?.(payload as LobbyEmotePayload);
        })
        .on('broadcast', { event: 'player_progress' }, ({ payload }) => {
          const p = payload as PlayerProgressPayload;
          setPlayers((prev) => {
            const exists = prev.some((x) => x.playerId === p.playerId);
            const nextList = exists
              ? prev.map((x) =>
                  x.playerId === p.playerId
                    ? {
                        ...x,
                        name: p.name,
                        characterId: p.characterId,
                        steps: p.steps,
                        wpm: p.wpm,
                        accuracy: p.accuracy,
                        totalErrors: p.totalErrors,
                        combo: p.combo,
                        isStunned: p.isStunned,
                        stunUntil: p.stunUntil,
                        doubleWordPending: p.doubleWordPending,
                        heldItem: p.heldItem,
                        finishedAt: p.finishedAt,
                        connected: true,
                      }
                    : x
                )
              : [
                  ...prev,
                  {
                    playerId: p.playerId,
                    name: p.name,
                    characterId: p.characterId,
                    joinedAt: Date.now(),
                    connected: true,
                    steps: p.steps,
                    wpm: p.wpm,
                    accuracy: p.accuracy,
                    totalErrors: p.totalErrors,
                    combo: p.combo,
                    isStunned: p.isStunned,
                    stunUntil: p.stunUntil,
                    doubleWordPending: p.doubleWordPending,
                    heldItem: p.heldItem,
                    finishedAt: p.finishedAt,
                    rank: prev.length + 1,
                  },
                ];
            return sortPlayersByRank(nextList, settingsRef.current.winCondition);
          });
        })
        .on('broadcast', { event: 'item_use' }, ({ payload }) => {
          listenersRef.current.onItemUse?.(payload as ItemUsePayload);
        })
        .on('broadcast', { event: 'item_result' }, ({ payload }) => {
          listenersRef.current.onItemResult?.(payload as ItemResultPayload);
        })
        .on('broadcast', { event: 'random_event' }, ({ payload }) => {
          const evt = payload as ActiveRandomEvent;
          setActiveEvent(evt);
          listenersRef.current.onRandomEvent?.(evt);
        })
        .on('broadcast', { event: 'race_finish' }, ({ payload }) => {
          const data = payload as RaceFinishPayload;
          setRankings(data.rankings);
          setResultsRevealedAt(data.endedAt);
          resultsRevealedRef.current = data.endedAt;
          setStatus('results');
          setActiveEvent(null);
        });

      channel.subscribe(async (subStatus) => {
        if (subStatus === 'SUBSCRIBED') {
          setConnectionState('connected');
          const presencePayload: PresencePayload =
            info.role === 'host'
              ? {
                  playerId: info.playerId,
                  name: info.playerName,
                  characterId: info.characterId,
                  role: 'host',
                  joinedAt: Date.now(),
                  settings: settingsRef.current,
                  status: statusRef.current,
                  playerCount: playersRef.current.length,
                }
              : {
                  playerId: info.playerId,
                  name: info.playerName,
                  characterId: info.characterId,
                  role: 'player',
                  joinedAt: Date.now(),
                };
          await channel.track(presencePayload);
          if (info.role === 'player') {
            await channel.send({
              type: 'broadcast',
              event: 'request_sync',
              payload: { playerId: info.playerId },
            });
          } else {
            await syncHostPresenceAndBroadcast();
          }
        } else if (subStatus === 'TIMED_OUT' || subStatus === 'CHANNEL_ERROR') {
          setConnectionState('reconnecting');
        }
      });
    },
    [disconnectChannel, leaveRoom, syncHostPresenceAndBroadcast]
  );

  // Auto-reconnect on F5 refresh from sessionStorage (zero duplicate ghosts via same playerId key)
  useEffect(() => {
    if (!isSupabaseConfigured) return;
    const saved = loadSession();
    if (saved) {
      let restoredStatus: RoomStatus = 'lobby';
      if (saved.role === 'host') {
        const snap = loadHostSnapshot(saved.roomCode);
        if (snap) {
          setSettings(snap.settings);
          settingsRef.current = snap.settings;
          setSeed(snap.seed);
          seedRef.current = snap.seed;
          setCountdownStartAt(snap.countdownStartAt);
          countdownStartRef.current = snap.countdownStartAt;
          setRaceStartAt(snap.raceStartAt);
          raceStartRef.current = snap.raceStartAt;
          setRaceEndAt(snap.raceEndAt);
          raceEndRef.current = snap.raceEndAt;
          setResultsRevealedAt(snap.resultsRevealedAt);
          resultsRevealedRef.current = snap.resultsRevealedAt;
          setRankings(snap.rankings);
          rankingsRef.current = snap.rankings;
          restoredStatus = snap.status === 'countdown' ? 'racing' : snap.status;
        }
      }
      void connectToChannel(saved, restoredStatus);
    }
    return () => {
      void disconnectChannel();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Automatically transition countdown -> racing when raceStartAt arrives
  useEffect(() => {
    if (status !== 'countdown' || !raceStartAt) return;
    const delay = Math.max(0, raceStartAt - Date.now());
    const timer = window.setTimeout(() => {
      setStatus('racing');
      statusRef.current = 'racing';
      if (sessionRef.current?.role === 'host') {
        void syncHostPresenceAndBroadcast({ status: 'racing' });
      }
    }, delay);
    return () => window.clearTimeout(timer);
  }, [status, raceStartAt, syncHostPresenceAndBroadcast]);

  // Clear expired random events locally
  useEffect(() => {
    if (!activeEvent) return;
    const remaining = activeEvent.endsAt - Date.now();
    if (remaining <= 0) {
      setActiveEvent(null);
      return;
    }
    const t = window.setTimeout(() => setActiveEvent(null), remaining);
    return () => window.clearTimeout(t);
  }, [activeEvent]);

  // --- ACTIONS ---

  const createRoom = useCallback(async () => {
    const info: SessionInfo = {
      roomCode: generateRoomCode(5),
      playerId: generatePlayerId(),
      playerName: 'HOST',
      characterId: 'boy_student',
      role: 'host',
    };
    setSettings(DEFAULT_ROOM_SETTINGS);
    settingsRef.current = DEFAULT_ROOM_SETTINGS;
    await connectToChannel(info, 'lobby');
  }, [connectToChannel]);

  const joinRoom = useCallback(
    async (roomCode: string, playerName: string, characterId: string) => {
      const info: SessionInfo = {
        roomCode: roomCode.trim().toUpperCase(),
        playerId: generatePlayerId(),
        playerName: playerName.trim(),
        characterId,
        role: 'player',
      };
      await connectToChannel(info, 'lobby');
    },
    [connectToChannel]
  );

  const updateSettings = useCallback(
    (patch: Partial<RoomSettings>) => {
      if (sessionRef.current?.role !== 'host') return;
      setSettings((prev) => {
        const next: RoomSettings = {
          ...prev,
          ...patch,
          maxPlayers: Math.max(2, Math.min(30, patch.maxPlayers ?? prev.maxPlayers)),
          targetSteps: Math.max(5, Math.min(300, patch.targetSteps ?? prev.targetSteps)),
          timeLimitSec: Math.max(15, Math.min(600, patch.timeLimitSec ?? prev.timeLimitSec)),
        };
        settingsRef.current = next;
        void syncHostPresenceAndBroadcast({ settings: next });
        return next;
      });
    },
    [syncHostPresenceAndBroadcast]
  );

  const kickPlayer = useCallback(async (targetPlayerId: string) => {
    if (sessionRef.current?.role !== 'host' || !channelRef.current) return;
    await channelRef.current.send({
      type: 'broadcast',
      event: 'player_kick',
      payload: { targetPlayerId } satisfies PlayerKickPayload,
    });
  }, []);

  const startGame = useCallback(async () => {
    if (sessionRef.current?.role !== 'host') return;
    const nextSeed = createRandomSeed();
    const now = Date.now();
    const nextCountdownStart = now;
    const nextRaceStart = now + 3500; // 3..2..1..GO!
    const nextRaceEnd = nextRaceStart + settingsRef.current.timeLimitSec * 1000;

    setSeed(nextSeed);
    seedRef.current = nextSeed;
    setCountdownStartAt(nextCountdownStart);
    countdownStartRef.current = nextCountdownStart;
    setRaceStartAt(nextRaceStart);
    raceStartRef.current = nextRaceStart;
    setRaceEndAt(nextRaceEnd);
    raceEndRef.current = nextRaceEnd;
    setActiveEvent(null);
    activeEventRef.current = null;
    setRankings([]);
    rankingsRef.current = [];
    setResultsRevealedAt(null);
    resultsRevealedRef.current = null;
    clearRaceProgress();
    setStatus('countdown');
    statusRef.current = 'countdown';

    setPlayers((prev) =>
      sortPlayersByRank(
        prev
          .filter((p) => p.connected)
          .map((p) => ({
            ...p,
            steps: 0,
            wpm: 0,
            accuracy: 100,
            totalErrors: 0,
            combo: 0,
            isStunned: false,
            stunUntil: 0,
            doubleWordPending: 0,
            heldItem: null,
            finishedAt: null,
          })),
        settingsRef.current.winCondition
      )
    );

    await syncHostPresenceAndBroadcast({
      status: 'countdown',
      seed: nextSeed,
      countdownStartAt: nextCountdownStart,
      raceStartAt: nextRaceStart,
      raceEndAt: nextRaceEnd,
      resultsRevealedAt: null,
      activeEvent: null,
      rankings: [],
    });
  }, [syncHostPresenceAndBroadcast]);

  const returnToLobby = useCallback(async () => {
    if (sessionRef.current?.role !== 'host') return;
    setStatus('lobby');
    statusRef.current = 'lobby';
    setActiveEvent(null);
    activeEventRef.current = null;
    setCountdownStartAt(null);
    countdownStartRef.current = null;
    setRaceStartAt(null);
    raceStartRef.current = null;
    setRaceEndAt(null);
    raceEndRef.current = null;
    setResultsRevealedAt(null);
    resultsRevealedRef.current = null;
    setRankings([]);
    rankingsRef.current = [];
    clearRaceProgress();

    setPlayers((prev) =>
      sortPlayersByRank(
        prev
          .filter((p) => p.connected)
          .map((p) => ({
            ...p,
            steps: 0,
            wpm: 0,
            accuracy: 100,
            totalErrors: 0,
            combo: 0,
            isStunned: false,
            stunUntil: 0,
            doubleWordPending: 0,
            heldItem: null,
            finishedAt: null,
          })),
        settingsRef.current.winCondition
      )
    );

    await syncHostPresenceAndBroadcast({
      status: 'lobby',
      countdownStartAt: null,
      raceStartAt: null,
      raceEndAt: null,
      resultsRevealedAt: null,
      activeEvent: null,
      rankings: [],
    });
  }, [syncHostPresenceAndBroadcast]);

  // Throttled Lobby WASD movement broadcast (~85ms = 11.7 Hz per skill.md 80-100ms)
  const sendLobbyMove = useCallback((move: Omit<LobbyMovePayload, 'playerId' | 'ts'>, force = false) => {
    const ch = channelRef.current;
    const cur = sessionRef.current;
    if (!ch || !cur) return;
    const now = Date.now();
    if (!force && now - lastMoveSentRef.current < 85) return;
    lastMoveSentRef.current = now;
    void ch.send({
      type: 'broadcast',
      event: 'lobby_move',
      payload: {
        ...move,
        playerId: cur.playerId,
        ts: now,
      } satisfies LobbyMovePayload,
    });
  }, []);

  const sendLobbyEmote = useCallback((emote: EmoteKey) => {
    const ch = channelRef.current;
    const cur = sessionRef.current;
    if (!cur) return;
    const payload: LobbyEmotePayload = {
      id: `${cur.playerId}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      playerId: cur.playerId,
      emote,
      ts: Date.now(),
    };
    listenersRef.current.onLobbyEmote?.(payload);
    if (ch) {
      void ch.send({
        type: 'broadcast',
        event: 'lobby_emote',
        payload,
      });
    }
  }, []);

  const sendPlayerProgress = useCallback(
    (progress: Omit<PlayerProgressPayload, 'playerId' | 'name' | 'characterId' | 'ts'>) => {
      const ch = channelRef.current;
      const cur = sessionRef.current;
      if (!cur) return;
      const payload: PlayerProgressPayload = {
        ...progress,
        playerId: cur.playerId,
        name: cur.playerName,
        characterId: cur.characterId,
        ts: Date.now(),
      };

      // Update local players list immediately
      setPlayers((prev) => {
        const nextList = prev.map((x) =>
          x.playerId === cur.playerId
            ? {
                ...x,
                steps: payload.steps,
                wpm: payload.wpm,
                accuracy: payload.accuracy,
                totalErrors: payload.totalErrors,
                combo: payload.combo,
                isStunned: payload.isStunned,
                stunUntil: payload.stunUntil,
                doubleWordPending: payload.doubleWordPending,
                heldItem: payload.heldItem,
                finishedAt: payload.finishedAt,
              }
            : x
        );
        return sortPlayersByRank(nextList, settingsRef.current.winCondition);
      });

      if (ch) {
        void ch.send({
          type: 'broadcast',
          event: 'player_progress',
          payload,
        });
      }
    },
    []
  );

  const sendItemUse = useCallback(
    (targetId: string, targetName: string, item: ItemType) => {
      const ch = channelRef.current;
      const cur = sessionRef.current;
      if (!cur || !ch) return;
      const payload: ItemUsePayload = {
        eventId: `itm_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        casterId: cur.playerId,
        casterName: cur.playerName,
        targetId,
        targetName,
        item,
        ts: Date.now(),
      };
      listenersRef.current.onItemUse?.(payload);
      void ch.send({
        type: 'broadcast',
        event: 'item_use',
        payload,
      });
    },
    []
  );

  const sendItemResult = useCallback((result: ItemResultPayload) => {
    const ch = channelRef.current;
    listenersRef.current.onItemResult?.(result);
    if (ch) {
      void ch.send({
        type: 'broadcast',
        event: 'item_result',
        payload: result,
      });
    }
  }, []);

  const broadcastRandomEvent = useCallback(async (evt: ActiveRandomEvent) => {
    if (sessionRef.current?.role !== 'host' || !channelRef.current) return;
    setActiveEvent(evt);
    activeEventRef.current = evt;
    listenersRef.current.onRandomEvent?.(evt);
    await channelRef.current.send({
      type: 'broadcast',
      event: 'random_event',
      payload: evt,
    });
  }, []);

  const shortenRaceEnd = useCallback(
    async (nextRaceEndAt: number) => {
      if (sessionRef.current?.role !== 'host') return;
      setRaceEndAt(nextRaceEndAt);
      raceEndRef.current = nextRaceEndAt;
      await syncHostPresenceAndBroadcast({ raceEndAt: nextRaceEndAt });
    },
    [syncHostPresenceAndBroadcast]
  );

  const finishRace = useCallback(
    async (finalRankings: RankingEntry[], reason: RaceFinishPayload['reason']) => {
      if (sessionRef.current?.role !== 'host') return;
      const endedAt = Date.now();
      setRankings(finalRankings);
      rankingsRef.current = finalRankings;
      setResultsRevealedAt(endedAt);
      resultsRevealedRef.current = endedAt;
      setActiveEvent(null);
      activeEventRef.current = null;
      setStatus('results');
      statusRef.current = 'results';

      if (channelRef.current) {
        await channelRef.current.send({
          type: 'broadcast',
          event: 'race_finish',
          payload: {
            rankings: finalRankings,
            endedAt,
            reason,
          } satisfies RaceFinishPayload,
        });
      }
      await syncHostPresenceAndBroadcast({
        status: 'results',
        rankings: finalRankings,
        resultsRevealedAt: endedAt,
        activeEvent: null,
      });
    },
    [syncHostPresenceAndBroadcast]
  );

  return {
    session,
    status,
    settings,
    players,
    seed,
    countdownStartAt,
    raceStartAt,
    raceEndAt,
    resultsRevealedAt,
    activeEvent,
    rankings,
    hostConnected,
    connectionState,
    notice,
    clearNotice: () => setNotice(null),
    setEventListeners,
    createRoom,
    joinRoom,
    leaveRoom,
    closeRoom,
    updateSettings,
    kickPlayer,
    startGame,
    returnToLobby,
    sendLobbyMove,
    sendLobbyEmote,
    sendPlayerProgress,
    sendItemUse,
    sendItemResult,
    broadcastRandomEvent,
    shortenRaceEnd,
    finishRace,
  };
}

export type UseRoomReturn = ReturnType<typeof useRoom>;
