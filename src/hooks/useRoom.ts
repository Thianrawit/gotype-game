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
  PlayerCharacterUpdatedPayload,
  PlayerFinishPayload,
  PlayerKickPayload,
  PlayerProgress,
  PlayerProgressPayload,
  PresencePayload,
  RaceFinishPayload,
  RoomStateBroadcast,
} from '../types/realtime';
import { computeRankings } from '../utils/ranking';
import {
  applyProgressToPlayer,
  mergePresenceIntoPlayers,
  mergeProgressMapIntoPlayers,
  resetPlayerForRound,
  sortPlayersByRank,
  verifyRoomCode,
  type RoomVerifyResult,
} from '../utils/roomHelpers';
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
import { createWorkerInterval } from '../utils/workerTimer';

export { sortPlayersByRank, verifyRoomCode, type RoomVerifyResult };

export type WsChannelStatus =
  | 'idle'
  | 'connecting'
  | 'SUBSCRIBED'
  | 'CHANNEL_ERROR'
  | 'TIMED_OUT'
  | 'CLOSED';

export interface RoomEventListeners {
  onLobbyMove?: (payload: LobbyMovePayload) => void;
  onLobbyEmote?: (payload: LobbyEmotePayload) => void;
  onItemUse?: (payload: ItemUsePayload) => void;
  onItemResult?: (payload: ItemResultPayload) => void;
  onRandomEvent?: (event: ActiveRandomEvent) => void;
  onPlayerFinish?: (payload: PlayerFinishPayload) => void;
  onFinalCountdown?: () => void;
  onHostWorkerTick?: (nowMs: number) => void;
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
  const [wsStatus, setWsStatus] = useState<WsChannelStatus>('idle');
  const [rxCount, setRxCount] = useState<number>(0);
  const [notice, setNotice] = useState<string | null>(null);

  // Unified mutable state ref (prevents channel tear-downs and stale closures)
  const stateRef = useRef({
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
    wsStatus,
  });
  stateRef.current = {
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
    wsStatus,
  };

  const channelRef = useRef<RealtimeChannel | null>(null);
  const isSubscribedRef = useRef<boolean>(false);
  const progressByIdRef = useRef<Record<string, PlayerProgress>>({});
  const listenersRef = useRef<RoomEventListeners>({});

  const lastMoveSentRef = useRef<number>(0);
  const lastProgressSentRef = useRef<number>(0);
  const lastCharChangeRef = useRef<number>(0);
  const pendingProgressRef = useRef<PlayerProgressPayload | null>(null);
  const trailingTimerRef = useRef<number | null>(null);
  const finishResendTimersRef = useRef<number[]>([]);
  const mirrorTimerRef = useRef<number | null>(null);
  const rxCountRef = useRef<number>(0);
  const rxTimerRef = useRef<number | null>(null);
  const lastHostSeenRef = useRef<number>(Date.now());
  const raceFinishedLockRef = useRef<boolean>(false);
  const finalCountdownTriggeredRef = useRef<boolean>(false);

  const setEventListeners = useCallback((next: RoomEventListeners) => {
    listenersRef.current = next;
  }, []);

  /**
   * Single guarded broadcast helper — strictly blocks sends before SUBSCRIBED / joined
   * so supabase-js NEVER falls back to REST API.
   */
  const safeBroadcast = useCallback((event: string, payload: unknown): boolean => {
    const ch = channelRef.current;
    if (!ch || !isSubscribedRef.current || ch.state !== 'joined') return false;
    void ch.send({ type: 'broadcast', event, payload });
    return true;
  }, []);

  const bumpRx = useCallback(() => {
    rxCountRef.current += 1;
    if (rxTimerRef.current === null) {
      rxTimerRef.current = window.setTimeout(() => {
        rxTimerRef.current = null;
        setRxCount(rxCountRef.current);
      }, 250);
    }
  }, []);

  const clearPendingTimers = useCallback(() => {
    if (trailingTimerRef.current !== null) {
      window.clearTimeout(trailingTimerRef.current);
      trailingTimerRef.current = null;
    }
    pendingProgressRef.current = null;
    finishResendTimersRef.current.forEach((id) => window.clearTimeout(id));
    finishResendTimersRef.current = [];
  }, []);

  // 100ms throttled mirror from progressByIdRef -> players React state
  const flushPlayersMirror = useCallback(() => {
    if (mirrorTimerRef.current !== null) {
      window.clearTimeout(mirrorTimerRef.current);
      mirrorTimerRef.current = null;
    }
    setPlayers((prev) => {
      const next = mergeProgressMapIntoPlayers(
        prev,
        progressByIdRef.current,
        stateRef.current.settings.winCondition
      );
      stateRef.current.players = next;
      return next;
    });
  }, []);

  const schedulePlayersMirror = useCallback(() => {
    if (mirrorTimerRef.current !== null) return;
    mirrorTimerRef.current = window.setTimeout(() => {
      mirrorTimerRef.current = null;
      flushPlayersMirror();
    }, 100);
  }, [flushPlayersMirror]);

  const buildMergedRacers = useCallback((): RoomPlayer[] => {
    return stateRef.current.players
      .filter((p) => p.role === 'player')
      .map((p) => applyProgressToPlayer(p, progressByIdRef.current[p.playerId]));
  }, []);

  const syncHostState = useCallback(
    async (overrides?: Partial<RoomStateBroadcast>, updatePresence = true) => {
      const s = stateRef.current;
      if (!s.session || s.session.role !== 'host') return;

      const payload: RoomStateBroadcast = {
        hostId: s.session.playerId,
        settings: s.settings,
        status: s.status,
        seed: s.seed,
        countdownStartAt: s.countdownStartAt,
        raceStartAt: s.raceStartAt,
        raceEndAt: s.raceEndAt,
        resultsRevealedAt: s.resultsRevealedAt,
        activeEvent: s.activeEvent,
        rankings: s.rankings,
        ...overrides,
      };

      saveHostSnapshot({
        roomCode: s.session.roomCode,
        settings: payload.settings,
        status: payload.status,
        seed: payload.seed,
        countdownStartAt: payload.countdownStartAt,
        raceStartAt: payload.raceStartAt,
        raceEndAt: payload.raceEndAt,
        resultsRevealedAt: payload.resultsRevealedAt,
        rankings: payload.rankings,
      });

      const ch = channelRef.current;
      if (!ch || !isSubscribedRef.current || ch.state !== 'joined') return;

      if (updatePresence) {
        const presenceData: PresencePayload = {
          playerId: s.session.playerId,
          name: s.session.playerName,
          characterId: s.session.characterId,
          role: 'host',
          joinedAt: Date.now(),
          settings: payload.settings,
          status: payload.status,
          playerCount: s.players.filter((p) => p.role === 'player' && p.connected).length,
        };
        try {
          await ch.track(presenceData);
        } catch {
          // Ignore transient track error
        }
      }

      safeBroadcast('room_state', payload);
    },
    [safeBroadcast]
  );

  // Authoritative Game Over broadcast (fires twice: 0ms and 600ms)
  const finishRace = useCallback(
    async (finalRankings: RankingEntry[], reason: RaceFinishPayload['reason']) => {
      if (stateRef.current.session?.role !== 'host') return;
      if (raceFinishedLockRef.current && stateRef.current.status === 'results') return;
      raceFinishedLockRef.current = true;

      const endedAt = Date.now();
      setRankings(finalRankings);
      stateRef.current.rankings = finalRankings;
      setResultsRevealedAt(endedAt);
      stateRef.current.resultsRevealedAt = endedAt;
      setActiveEvent(null);
      stateRef.current.activeEvent = null;
      setStatus('results');
      stateRef.current.status = 'results';

      const gameOverPayload: RaceFinishPayload = { rankings: finalRankings, endedAt, reason };
      safeBroadcast('game_over', gameOverPayload);
      window.setTimeout(() => {
        if (stateRef.current.status === 'results') safeBroadcast('game_over', gameOverPayload);
      }, 600);

      await syncHostState({
        status: 'results',
        rankings: finalRankings,
        resultsRevealedAt: endedAt,
        activeEvent: null,
      });
    },
    [safeBroadcast, syncHostState]
  );

  const shortenRaceEnd = useCallback(
    async (nextRaceEndAt: number) => {
      if (stateRef.current.session?.role !== 'host') return;
      setRaceEndAt(nextRaceEndAt);
      stateRef.current.raceEndAt = nextRaceEndAt;
      await syncHostState({ raceEndAt: nextRaceEndAt }, false);
    },
    [syncHostState]
  );

  const checkHostRaceCompletion = useCallback(() => {
    const s = stateRef.current;
    if (s.session?.role !== 'host' || s.status !== 'racing' || raceFinishedLockRef.current) return;

    const currentNow = Date.now();
    const racers = s.players.filter((p) => p.role === 'player');

    if (s.settings.winCondition === 'distance' && racers.length > 0) {
      const progressMap = progressByIdRef.current;
      const finishedCount = racers.filter((r) => Boolean(progressMap[r.playerId]?.isFinished)).length;

      if (finishedCount >= racers.length) {
        const finalRankings = computeRankings(buildMergedRacers(), s.raceStartAt, 'distance', currentNow);
        void finishRace(finalRankings, 'distance');
        return;
      }

      if (racers.length > 3 && finishedCount >= 3 && !finalCountdownTriggeredRef.current) {
        finalCountdownTriggeredRef.current = true;
        const cappedEnd = Math.min(s.raceEndAt ?? currentNow + 15000, currentNow + 15000);
        void shortenRaceEnd(cappedEnd);
        listenersRef.current.onFinalCountdown?.();
      }
    }

    if (s.raceEndAt !== null && currentNow >= s.raceEndAt) {
      const finalRankings = computeRankings(buildMergedRacers(), s.raceStartAt, s.settings.winCondition, currentNow);
      void finishRace(finalRankings, 'timer');
    }
  }, [buildMergedRacers, finishRace, shortenRaceEnd]);

  const leaveRoom = useCallback(
    async (message?: string) => {
      clearPendingTimers();
      clearSession();
      isSubscribedRef.current = false;
      progressByIdRef.current = {};
      raceFinishedLockRef.current = false;
      finalCountdownTriggeredRef.current = false;
      setSession(null);
      setStatus('home');
      setPlayers([]);
      setRankings([]);
      setActiveEvent(null);
      setCountdownStartAt(null);
      setRaceStartAt(null);
      setRaceEndAt(null);
      setResultsRevealedAt(null);
      setWsStatus('idle');
      setHostConnected(true);
      if (message) setNotice(message);
    },
    [clearPendingTimers]
  );

  const closeRoom = useCallback(async () => {
    if (stateRef.current.session?.role === 'host') {
      safeBroadcast('room_closed', { closedAt: Date.now() });
    }
    await leaveRoom();
  }, [safeBroadcast, leaveRoom]);

  const opsRef = useRef({
    checkHostRaceCompletion,
    syncHostState,
    leaveRoom,
    schedulePlayersMirror,
    flushPlayersMirror,
    buildMergedRacers,
    bumpRx,
    clearPendingTimers,
    safeBroadcast,
  });
  opsRef.current = {
    checkHostRaceCompletion,
    syncHostState,
    leaveRoom,
    schedulePlayersMirror,
    flushPlayersMirror,
    buildMergedRacers,
    bumpRx,
    clearPendingTimers,
    safeBroadcast,
  };

  // =========================================================================
  // SINGLE STABLE CHANNEL SUBSCRIPTION — strictly depends ONLY on [roomCode]
  // StrictMode safe: removes colliding topic before subscribing & guards sends
  // =========================================================================
  const roomCode = session?.roomCode ?? null;

  useEffect(() => {
    if (!roomCode || !isSupabaseConfigured || !supabase) {
      setWsStatus('idle');
      isSubscribedRef.current = false;
      return;
    }

    const info = stateRef.current.session;
    if (!info || info.roomCode !== roomCode) return;

    let cancelled = false;
    let activeChannel: RealtimeChannel | null = null;
    let tickCount = 0;

    setWsStatus('connecting');
    stateRef.current.wsStatus = 'connecting';
    setHostConnected(true);
    lastHostSeenRef.current = Date.now();
    isSubscribedRef.current = false;

    const client = supabase;

    const markHostAlive = () => {
      lastHostSeenRef.current = Date.now();
      setHostConnected(true);
    };

    const applyGameOver = (data: RaceFinishPayload) => {
      opsRef.current.clearPendingTimers();
      if (stateRef.current.status === 'results' && stateRef.current.resultsRevealedAt === data.endedAt) return;
      setRankings(data.rankings);
      stateRef.current.rankings = data.rankings;
      setResultsRevealedAt(data.endedAt);
      stateRef.current.resultsRevealedAt = data.endedAt;
      setActiveEvent(null);
      stateRef.current.activeEvent = null;
      setStatus('results');
      stateRef.current.status = 'results';
    };

    const upsertProgress = (
      pid: string,
      incoming: Omit<PlayerProgress, 'lastStepAt'>,
      immediateMirror = false
    ) => {
      const prev = progressByIdRef.current[pid];
      if (prev?.isFinished) return;
      const nowTs = Date.now();
      const cfg = stateRef.current.settings;
      const reachedGoal = cfg.winCondition === 'distance' && incoming.steps >= cfg.targetSteps;
      const isFinished = Boolean(incoming.isFinished || incoming.finishedAt !== null || reachedGoal);
      const finishedAt = isFinished ? (incoming.finishedAt ?? nowTs) : null;
      const stepped = !prev || incoming.steps !== prev.steps;

      progressByIdRef.current[pid] = {
        ...incoming,
        isFinished,
        finishedAt,
        isStunned: isFinished ? false : incoming.isStunned,
        stunUntil: isFinished ? 0 : incoming.stunUntil,
        doubleWordPending: isFinished ? 0 : incoming.doubleWordPending,
        heldItem: isFinished ? null : incoming.heldItem,
        lastStepAt: stepped ? nowTs : (prev?.lastStepAt ?? 0),
      };

      if (immediateMirror || isFinished) opsRef.current.flushPlayersMirror();
      else opsRef.current.schedulePlayersMirror();
    };

    // Unthrottled Blob Web Worker (1000ms) — heartbeat fires ONLY when isSubscribedRef === true
    const workerTimer = createWorkerInterval(1000, () => {
      if (cancelled) return;
      const nowMs = Date.now();
      const s = stateRef.current;
      tickCount += 1;

      if (s.status === 'countdown' && s.raceStartAt && nowMs >= s.raceStartAt) {
        setStatus('racing');
        stateRef.current.status = 'racing';
        if (info.role === 'host') void opsRef.current.syncHostState({ status: 'racing' }, true);
      }

      if (info.role === 'host') {
        if (tickCount % 3 === 0 && isSubscribedRef.current) {
          opsRef.current.safeBroadcast('host_heartbeat', { ts: nowMs });
        }
        if (stateRef.current.status === 'racing') {
          opsRef.current.checkHostRaceCompletion();
          listenersRef.current.onHostWorkerTick?.(nowMs);
        }
      } else {
        if (s.wsStatus === 'CHANNEL_ERROR' || s.wsStatus === 'CLOSED') {
          setHostConnected(false);
          return;
        }
        if (!activeChannel || !isSubscribedRef.current) return;
        const entries = Object.values(activeChannel.presenceState<PresencePayload>()).flat();
        if (entries.some((e) => e.role === 'host')) {
          markHostAlive();
        } else if (nowMs - lastHostSeenRef.current > 20000) {
          setHostConnected(false);
        }
      }
    });

    const initChannel = async () => {
      // Remove any existing channel with the same topic BEFORE creating/subscribing (StrictMode fix)
      const targetTopic = `realtime:room:${roomCode}`;
      const existing = client
        .getChannels()
        .filter((c) => c.topic === targetTopic || c.topic === `room:${roomCode}`);
      for (const ch of existing) {
        try {
          await client.removeChannel(ch);
        } catch {
          // Ignore
        }
      }
      if (cancelled) return;

      const channel = client.channel(`room:${roomCode}`, {
        config: {
          presence: { key: info.playerId },
          broadcast: { self: false, ack: false },
        },
      });
      activeChannel = channel;
      channelRef.current = channel;
      isSubscribedRef.current = false;

      const handlePresenceSync = () => {
        if (cancelled) return;
        opsRef.current.bumpRx();
        const entries = Object.values(channel.presenceState<PresencePayload>()).flat();

        if (info.role === 'player') {
          const hostEntry = entries.find((e) => e.role === 'host');
          if (hostEntry) {
            markHostAlive();
            if (hostEntry.settings && stateRef.current.status === 'lobby') {
              setSettings(hostEntry.settings);
              stateRef.current.settings = hostEntry.settings;
            }
          }
        }

        setPlayers((prev) => {
          const next = mergePresenceIntoPlayers(
            prev,
            entries,
            progressByIdRef.current,
            stateRef.current.status === 'lobby',
            stateRef.current.settings.winCondition
          );
          stateRef.current.players = next;
          return next;
        });
      };

      channel
        .on('presence', { event: 'sync' }, handlePresenceSync)
        .on('presence', { event: 'join' }, handlePresenceSync)
        .on('presence', { event: 'leave' }, handlePresenceSync)
        .on('broadcast', { event: 'host_heartbeat' }, () => {
          if (cancelled) return;
          opsRef.current.bumpRx();
          if (info.role === 'player') markHostAlive();
        })
        .on('broadcast', { event: 'room_state' }, ({ payload }) => {
          if (cancelled || info.role === 'host') return;
          opsRef.current.bumpRx();
          markHostAlive();
          const data = payload as RoomStateBroadcast;

          setSettings(data.settings);
          setStatus(data.status);
          setSeed(data.seed);
          setCountdownStartAt(data.countdownStartAt);
          setRaceStartAt(data.raceStartAt);
          setRaceEndAt(data.raceEndAt);
          setResultsRevealedAt(data.resultsRevealedAt ?? null);
          setActiveEvent(data.activeEvent);
          Object.assign(stateRef.current, {
            settings: data.settings,
            status: data.status,
            seed: data.seed,
            countdownStartAt: data.countdownStartAt,
            raceStartAt: data.raceStartAt,
            raceEndAt: data.raceEndAt,
            resultsRevealedAt: data.resultsRevealedAt ?? null,
            activeEvent: data.activeEvent,
          });

          if (data.status === 'lobby') {
            clearRaceProgress();
            opsRef.current.clearPendingTimers();
          }
          if (data.status === 'results') opsRef.current.clearPendingTimers();
          if (data.rankings && data.rankings.length > 0) {
            setRankings(data.rankings);
            stateRef.current.rankings = data.rankings;
          } else if (data.status === 'lobby' || data.status === 'countdown') {
            setRankings([]);
            stateRef.current.rankings = [];
          }
          if (data.status === 'countdown' || data.status === 'lobby') {
            progressByIdRef.current = {};
            setPlayers((prev) => {
              const reset = sortPlayersByRank(prev.map(resetPlayerForRound), data.settings.winCondition);
              stateRef.current.players = reset;
              return reset;
            });
          }
        })
        .on('broadcast', { event: 'request_sync' }, () => {
          if (cancelled || info.role !== 'host') return;
          opsRef.current.bumpRx();
          void opsRef.current.syncHostState(undefined, false);
          if (stateRef.current.status === 'racing' || stateRef.current.status === 'results') {
            opsRef.current.safeBroadcast('players_snapshot', { players: opsRef.current.buildMergedRacers() });
          }
        })
        .on('broadcast', { event: 'players_snapshot' }, ({ payload }) => {
          if (cancelled || info.role === 'host') return;
          opsRef.current.bumpRx();
          markHostAlive();
          const snap = (payload as { players?: RoomPlayer[] }).players;
          if (!Array.isArray(snap)) return;
          for (const sp of snap) {
            const nw = sp.netWpm ?? sp.wpm ?? 0;
            progressByIdRef.current[sp.playerId] = {
              playerId: sp.playerId,
              name: sp.name,
              characterId: sp.characterId,
              steps: sp.steps,
              wpm: nw,
              netWpm: nw,
              accuracy: sp.accuracy,
              totalErrors: sp.totalErrors,
              combo: sp.combo,
              isStunned: sp.isStunned,
              stunUntil: sp.stunUntil,
              doubleWordPending: sp.doubleWordPending,
              heldItem: sp.heldItem,
              isFinished: Boolean(sp.isFinished || sp.finishedAt !== null),
              finishedAt: sp.finishedAt,
              lastStepAt: Date.now(),
            };
          }
          opsRef.current.flushPlayersMirror();
        })
        .on('broadcast', { event: 'player_kick' }, ({ payload }) => {
          if (cancelled) return;
          opsRef.current.bumpRx();
          if ((payload as PlayerKickPayload).targetPlayerId === info.playerId) {
            void opsRef.current.leaveRoom('คุณถูกครูผู้สร้างห้องนำออกจากห้อง');
          }
        })
        .on('broadcast', { event: 'player_character_updated' }, ({ payload }) => {
          if (cancelled) return;
          opsRef.current.bumpRx();
          const {
            playerId: pid,
            characterId: nextCharId,
            name: nextName,
          } = payload as PlayerCharacterUpdatedPayload;
          if (!pid || !nextCharId) return;
          const cleanName = nextName?.trim();
          const prog = progressByIdRef.current[pid];
          if (prog) {
            progressByIdRef.current[pid] = {
              ...prog,
              characterId: nextCharId,
              name: cleanName || prog.name,
            };
          }
          setPlayers((prev) => {
            const next = prev.map((p) =>
              p.playerId === pid
                ? { ...p, characterId: nextCharId, name: cleanName || p.name }
                : p
            );
            stateRef.current.players = next;
            return next;
          });
        })
        .on('broadcast', { event: 'room_closed' }, () => {
          if (cancelled) return;
          opsRef.current.bumpRx();
          if (info.role === 'player') void opsRef.current.leaveRoom('ครูผู้สร้างห้องปิดห้องแล้ว');
        })
        .on('broadcast', { event: 'lobby_move' }, ({ payload }) => {
          if (cancelled) return;
          opsRef.current.bumpRx();
          listenersRef.current.onLobbyMove?.(payload as LobbyMovePayload);
        })
        .on('broadcast', { event: 'lobby_emote' }, ({ payload }) => {
          if (cancelled) return;
          opsRef.current.bumpRx();
          listenersRef.current.onLobbyEmote?.(payload as LobbyEmotePayload);
        })
        .on('broadcast', { event: 'player_progress' }, ({ payload }) => {
          if (cancelled) return;
          opsRef.current.bumpRx();
          if (stateRef.current.status !== 'racing' && stateRef.current.status !== 'countdown') return;
          const p = payload as PlayerProgressPayload;
          const nw = typeof p.netWpm === 'number' ? p.netWpm : p.wpm;
          upsertProgress(p.playerId, {
            playerId: p.playerId,
            name: p.name,
            characterId: p.characterId,
            steps: p.steps,
            wpm: nw,
            netWpm: nw,
            accuracy: p.accuracy,
            totalErrors: p.totalErrors,
            combo: p.combo,
            isStunned: p.isStunned,
            stunUntil: p.stunUntil,
            doubleWordPending: p.doubleWordPending,
            heldItem: p.heldItem,
            isFinished: Boolean(p.isFinished || p.finishedAt !== null),
            finishedAt: p.finishedAt,
          });
          if (info.role === 'host') opsRef.current.checkHostRaceCompletion();
        })
        .on('broadcast', { event: 'player_finish' }, ({ payload }) => {
          if (cancelled) return;
          opsRef.current.bumpRx();
          if (stateRef.current.status !== 'racing' && stateRef.current.status !== 'countdown') return;
          const pf = payload as PlayerFinishPayload;
          const alreadyDone = Boolean(progressByIdRef.current[pf.playerId]?.isFinished);
          upsertProgress(
            pf.playerId,
            {
              playerId: pf.playerId,
              name: pf.name,
              characterId: pf.characterId,
              steps: pf.steps,
              wpm: pf.netWpm,
              netWpm: pf.netWpm,
              accuracy: pf.accuracy,
              totalErrors: pf.totalErrors,
              combo: 0,
              isStunned: false,
              stunUntil: 0,
              doubleWordPending: 0,
              heldItem: null,
              isFinished: true,
              finishedAt: pf.finishedAt,
            },
            true
          );
          if (!alreadyDone) listenersRef.current.onPlayerFinish?.(pf);
          if (info.role === 'host') opsRef.current.checkHostRaceCompletion();
        })
        .on('broadcast', { event: 'item_use' }, ({ payload }) => {
          if (cancelled) return;
          opsRef.current.bumpRx();
          listenersRef.current.onItemUse?.(payload as ItemUsePayload);
        })
        .on('broadcast', { event: 'item_result' }, ({ payload }) => {
          if (cancelled) return;
          opsRef.current.bumpRx();
          listenersRef.current.onItemResult?.(payload as ItemResultPayload);
        })
        .on('broadcast', { event: 'random_event' }, ({ payload }) => {
          if (cancelled) return;
          opsRef.current.bumpRx();
          if (info.role === 'player') markHostAlive();
          const evt = payload as ActiveRandomEvent;
          setActiveEvent(evt);
          stateRef.current.activeEvent = evt;
          listenersRef.current.onRandomEvent?.(evt);
        })
        .on('broadcast', { event: 'game_over' }, ({ payload }) => {
          if (cancelled) return;
          opsRef.current.bumpRx();
          if (info.role === 'player') markHostAlive();
          applyGameOver(payload as RaceFinishPayload);
        })
        .on('broadcast', { event: 'race_finish' }, ({ payload }) => {
          if (cancelled) return;
          opsRef.current.bumpRx();
          if (info.role === 'player') markHostAlive();
          applyGameOver(payload as RaceFinishPayload);
        });

      channel.subscribe(async (subStatus, err) => {
        console.log(`[GoType RT] status=${subStatus}`, err ?? '');
        if (cancelled || channelRef.current !== channel) return;

        const mapped: WsChannelStatus =
          subStatus === 'SUBSCRIBED'
            ? 'SUBSCRIBED'
            : subStatus === 'CHANNEL_ERROR'
              ? 'CHANNEL_ERROR'
              : subStatus === 'TIMED_OUT'
                ? 'TIMED_OUT'
                : subStatus === 'CLOSED'
                  ? 'CLOSED'
                  : 'connecting';

        setWsStatus(mapped);
        stateRef.current.wsStatus = mapped;

        if (mapped === 'SUBSCRIBED') {
          isSubscribedRef.current = true;
          const presencePayload: PresencePayload =
            info.role === 'host'
              ? {
                  playerId: info.playerId,
                  name: info.playerName,
                  characterId: info.characterId,
                  role: 'host',
                  joinedAt: Date.now(),
                  settings: stateRef.current.settings,
                  status: stateRef.current.status,
                  playerCount: stateRef.current.players.filter((p) => p.role === 'player' && p.connected).length,
                }
              : {
                  playerId: info.playerId,
                  name: info.playerName,
                  characterId: info.characterId,
                  role: 'player',
                  joinedAt: Date.now(),
                };
          try {
            await channel.track(presencePayload);
          } catch {
            // Ignore
          }
          if (cancelled || !isSubscribedRef.current) return;

          if (info.role === 'player') {
            markHostAlive();
            opsRef.current.safeBroadcast('request_sync', { playerId: info.playerId });
          } else {
            void opsRef.current.syncHostState(undefined, false);
          }
        } else if (mapped === 'CLOSED' || mapped === 'CHANNEL_ERROR' || mapped === 'TIMED_OUT') {
          isSubscribedRef.current = false;
          if (info.role === 'player' && (mapped === 'CHANNEL_ERROR' || mapped === 'CLOSED')) {
            setHostConnected(false);
          }
        }
      });
    };

    void initChannel();

    return () => {
      cancelled = true;
      isSubscribedRef.current = false;
      workerTimer.stop();
      opsRef.current.clearPendingTimers();
      if (mirrorTimerRef.current !== null) {
        window.clearTimeout(mirrorTimerRef.current);
        mirrorTimerRef.current = null;
      }
      if (rxTimerRef.current !== null) {
        window.clearTimeout(rxTimerRef.current);
        rxTimerRef.current = null;
      }
      if (activeChannel) {
        const ch = activeChannel;
        activeChannel = null;
        if (channelRef.current === ch) channelRef.current = null;
        void client.removeChannel(ch);
      }
    };
  }, [roomCode]);

  // Restore saved session on mount / F5 refresh
  useEffect(() => {
    if (!isSupabaseConfigured) return;
    const saved = loadSession();
    if (!saved) return;

    let restoredStatus: RoomStatus = 'lobby';
    if (saved.role === 'host') {
      const snap = loadHostSnapshot(saved.roomCode);
      if (snap) {
        setSettings(snap.settings);
        setSeed(snap.seed);
        setCountdownStartAt(snap.countdownStartAt);
        setRaceStartAt(snap.raceStartAt);
        setRaceEndAt(snap.raceEndAt);
        setResultsRevealedAt(snap.resultsRevealedAt);
        setRankings(snap.rankings);
        restoredStatus = snap.status === 'countdown' ? 'racing' : snap.status;
        Object.assign(stateRef.current, { ...snap, status: restoredStatus });
      }
    }

    setStatus(restoredStatus);
    stateRef.current.status = restoredStatus;
    setSession(saved);
    stateRef.current.session = saved;
  }, []);

  // Foreground countdown -> racing transition (backed up by Worker in background)
  useEffect(() => {
    if (status !== 'countdown' || !raceStartAt) return;
    const timer = window.setTimeout(() => {
      if (stateRef.current.status !== 'countdown') return;
      setStatus('racing');
      stateRef.current.status = 'racing';
      if (stateRef.current.session?.role === 'host') void syncHostState({ status: 'racing' }, true);
    }, Math.max(0, raceStartAt - Date.now()));
    return () => window.clearTimeout(timer);
  }, [status, raceStartAt, syncHostState]);

  // Clear expired random events locally
  useEffect(() => {
    if (!activeEvent) return;
    const remaining = activeEvent.endsAt - Date.now();
    if (remaining <= 0) return void setActiveEvent(null);
    const t = window.setTimeout(() => setActiveEvent(null), remaining);
    return () => window.clearTimeout(t);
  }, [activeEvent]);

  // --- ACTIONS ---

  const createRoom = useCallback(async () => {
    if (!isSupabaseConfigured) {
      setNotice('ยังไม่ได้ตั้งค่า VITE_SUPABASE_URL และ VITE_SUPABASE_PUBLISHABLE_KEY / VITE_SUPABASE_ANON_KEY ในไฟล์ .env');
      return;
    }
    const info: SessionInfo = {
      roomCode: generateRoomCode(5),
      playerId: generatePlayerId(),
      playerName: 'HOST',
      characterId: 'boy_student',
      role: 'host',
    };
    saveSession(info);
    progressByIdRef.current = {};
    raceFinishedLockRef.current = false;
    finalCountdownTriggeredRef.current = false;
    setSettings(DEFAULT_ROOM_SETTINGS);
    setPlayers([]);
    setNotice(null);
    setStatus('lobby');
    Object.assign(stateRef.current, { session: info, status: 'lobby', settings: DEFAULT_ROOM_SETTINGS, players: [] });
    setSession(info);
  }, []);

  const joinRoom = useCallback(async (rawCode: string, playerName: string, characterId: string) => {
    if (!isSupabaseConfigured) {
      setNotice('ยังไม่ได้ตั้งค่า VITE_SUPABASE_URL และ VITE_SUPABASE_PUBLISHABLE_KEY / VITE_SUPABASE_ANON_KEY ในไฟล์ .env');
      return;
    }
    const info: SessionInfo = {
      roomCode: rawCode.trim().toUpperCase(),
      playerId: generatePlayerId(),
      playerName: playerName.trim(),
      characterId,
      role: 'player',
    };
    saveSession(info);
    progressByIdRef.current = {};
    setPlayers([]);
    setNotice(null);
    setStatus('lobby');
    Object.assign(stateRef.current, { session: info, status: 'lobby', players: [] });
    setSession(info);
  }, []);

  const updateSettings = useCallback(
    (patch: Partial<RoomSettings>) => {
      if (stateRef.current.session?.role !== 'host') return;
      setSettings((prev) => {
        const next: RoomSettings = {
          ...prev,
          ...patch,
          maxPlayers: Math.max(2, Math.min(30, patch.maxPlayers ?? prev.maxPlayers)),
          targetSteps: Math.max(5, Math.min(300, patch.targetSteps ?? prev.targetSteps)),
          timeLimitSec: Math.max(15, Math.min(600, patch.timeLimitSec ?? prev.timeLimitSec)),
        };
        stateRef.current.settings = next;
        void syncHostState({ settings: next }, true);
        return next;
      });
    },
    [syncHostState]
  );

  const kickPlayer = useCallback(
    async (targetPlayerId: string) => {
      if (stateRef.current.session?.role !== 'host') return;
      safeBroadcast('player_kick', { targetPlayerId } satisfies PlayerKickPayload);
    },
    [safeBroadcast]
  );

  // In-Lobby character & display name switching for students (1500ms cooldown, Presence + Broadcast)
  const changeCharacter = useCallback(
    async (
      newCharId: string,
      newName?: string
    ): Promise<{ ok: boolean; cooldownRemainingMs?: number; error?: string }> => {
      const s = stateRef.current;
      const cur = s.session;
      if (!cur || cur.role !== 'player' || s.status !== 'lobby') {
        return { ok: false };
      }
      const nextName = (newName !== undefined ? newName.trim() : cur.playerName).slice(0, 18);
      if (!nextName) {
        return { ok: false, error: 'กรุณากรอกชื่อผู้เล่นก่อนกดยืนยัน' };
      }
      const now = Date.now();
      const elapsed = now - lastCharChangeRef.current;
      if (elapsed < 1500) {
        return { ok: false, cooldownRemainingMs: 1500 - elapsed };
      }
      lastCharChangeRef.current = now;

      // 1) Update local session & sessionStorage
      const updatedSession: SessionInfo = {
        ...cur,
        characterId: newCharId,
        playerName: nextName,
      };
      saveSession(updatedSession);
      stateRef.current.session = updatedSession;
      setSession(updatedSession);

      // Update local players list immediately
      setPlayers((prev) => {
        const next = prev.map((p) =>
          p.playerId === cur.playerId ? { ...p, characterId: newCharId, name: nextName } : p
        );
        stateRef.current.players = next;
        return next;
      });

      // 2) Update Supabase Presence via channel.track(...)
      const ch = channelRef.current;
      if (ch && isSubscribedRef.current && ch.state === 'joined') {
        const existingPlayer = stateRef.current.players.find((p) => p.playerId === cur.playerId);
        const presencePayload: PresencePayload = {
          playerId: cur.playerId,
          name: nextName,
          characterId: newCharId,
          role: 'player',
          joinedAt: existingPlayer?.joinedAt ?? now,
        };
        try {
          await ch.track(presencePayload);
        } catch {
          // Ignore transient track error
        }
      }

      // 3) Broadcast player_character_updated via safeBroadcast
      safeBroadcast('player_character_updated', {
        playerId: cur.playerId,
        characterId: newCharId,
        name: nextName,
        ts: now,
      } satisfies PlayerCharacterUpdatedPayload);

      return { ok: true };
    },
    [safeBroadcast]
  );

  const resetRoundPlayers = useCallback(() => {
    progressByIdRef.current = {};
    setPlayers((prev) => {
      const reset = sortPlayersByRank(
        prev.filter((p) => p.role === 'player' && p.connected).map(resetPlayerForRound),
        stateRef.current.settings.winCondition
      );
      stateRef.current.players = reset;
      return reset;
    });
  }, []);

  const startGame = useCallback(async () => {
    if (stateRef.current.session?.role !== 'host') return;
    const nextSeed = createRandomSeed();
    const now = Date.now();
    const nextRaceStart = now + 3500;
    const nextRaceEnd = nextRaceStart + stateRef.current.settings.timeLimitSec * 1000;

    raceFinishedLockRef.current = false;
    finalCountdownTriggeredRef.current = false;
    clearRaceProgress();
    setSeed(nextSeed);
    setCountdownStartAt(now);
    setRaceStartAt(nextRaceStart);
    setRaceEndAt(nextRaceEnd);
    setActiveEvent(null);
    setRankings([]);
    setResultsRevealedAt(null);
    setStatus('countdown');
    Object.assign(stateRef.current, {
      seed: nextSeed,
      countdownStartAt: now,
      raceStartAt: nextRaceStart,
      raceEndAt: nextRaceEnd,
      activeEvent: null,
      rankings: [],
      resultsRevealedAt: null,
      status: 'countdown',
    });
    resetRoundPlayers();

    await syncHostState(
      {
        status: 'countdown',
        seed: nextSeed,
        countdownStartAt: now,
        raceStartAt: nextRaceStart,
        raceEndAt: nextRaceEnd,
        resultsRevealedAt: null,
        activeEvent: null,
        rankings: [],
      },
      true
    );
  }, [resetRoundPlayers, syncHostState]);

  const returnToLobby = useCallback(async () => {
    if (stateRef.current.session?.role !== 'host') return;
    raceFinishedLockRef.current = false;
    finalCountdownTriggeredRef.current = false;
    clearRaceProgress();
    setStatus('lobby');
    setActiveEvent(null);
    setCountdownStartAt(null);
    setRaceStartAt(null);
    setRaceEndAt(null);
    setResultsRevealedAt(null);
    setRankings([]);
    Object.assign(stateRef.current, {
      status: 'lobby',
      activeEvent: null,
      countdownStartAt: null,
      raceStartAt: null,
      raceEndAt: null,
      resultsRevealedAt: null,
      rankings: [],
    });
    resetRoundPlayers();

    await syncHostState(
      {
        status: 'lobby',
        countdownStartAt: null,
        raceStartAt: null,
        raceEndAt: null,
        resultsRevealedAt: null,
        activeEvent: null,
        rankings: [],
      },
      true
    );
  }, [resetRoundPlayers, syncHostState]);

  const sendLobbyMove = useCallback(
    (move: Omit<LobbyMovePayload, 'playerId' | 'ts'>, force = false) => {
      const cur = stateRef.current.session;
      if (!cur || !isSubscribedRef.current) return;
      const now = Date.now();
      if (!force && now - lastMoveSentRef.current < 85) return;
      lastMoveSentRef.current = now;
      safeBroadcast('lobby_move', { ...move, playerId: cur.playerId, ts: now } satisfies LobbyMovePayload);
    },
    [safeBroadcast]
  );

  const sendLobbyEmote = useCallback(
    (emote: EmoteKey) => {
      const cur = stateRef.current.session;
      if (!cur) return;
      const payload: LobbyEmotePayload = {
        id: `${cur.playerId}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        playerId: cur.playerId,
        emote,
        ts: Date.now(),
      };
      listenersRef.current.onLobbyEmote?.(payload);
      safeBroadcast('lobby_emote', payload);
    },
    [safeBroadcast]
  );

  const sendPlayerProgress = useCallback(
    (
      progress: Omit<PlayerProgressPayload, 'playerId' | 'name' | 'characterId' | 'ts' | 'wpm' | 'isFinished'> & {
        wpm?: number;
        isFinished?: boolean;
      },
      bypassThrottle = false
    ) => {
      const cur = stateRef.current.session;
      if (!cur) return;

      const now = Date.now();
      const resolvedFinished = Boolean(progress.isFinished || progress.finishedAt !== null);
      const nw = progress.netWpm;
      const payload: PlayerProgressPayload = {
        ...progress,
        wpm: nw,
        netWpm: nw,
        isFinished: resolvedFinished,
        playerId: cur.playerId,
        name: cur.playerName,
        characterId: cur.characterId,
        ts: now,
      };

      const prevLocal = progressByIdRef.current[cur.playerId];
      const stepped = !prevLocal || payload.steps !== prevLocal.steps;
      progressByIdRef.current[cur.playerId] = {
        playerId: cur.playerId,
        name: cur.playerName,
        characterId: cur.characterId,
        steps: payload.steps,
        wpm: nw,
        netWpm: nw,
        accuracy: payload.accuracy,
        totalErrors: payload.totalErrors,
        combo: payload.combo,
        isStunned: resolvedFinished ? false : payload.isStunned,
        stunUntil: resolvedFinished ? 0 : payload.stunUntil,
        doubleWordPending: resolvedFinished ? 0 : payload.doubleWordPending,
        heldItem: resolvedFinished ? null : payload.heldItem,
        isFinished: resolvedFinished,
        finishedAt: payload.finishedAt,
        lastStepAt: stepped ? now : (prevLocal?.lastStepAt ?? 0),
      };
      schedulePlayersMirror();

      if (!isSubscribedRef.current) return;

      const elapsed = now - lastProgressSentRef.current;
      if (bypassThrottle || elapsed >= 150) {
        if (trailingTimerRef.current !== null) {
          window.clearTimeout(trailingTimerRef.current);
          trailingTimerRef.current = null;
        }
        pendingProgressRef.current = null;
        lastProgressSentRef.current = now;
        safeBroadcast('player_progress', payload);
      } else {
        pendingProgressRef.current = payload;
        if (trailingTimerRef.current === null) {
          trailingTimerRef.current = window.setTimeout(() => {
            trailingTimerRef.current = null;
            const latest = pendingProgressRef.current;
            pendingProgressRef.current = null;
            if (latest && stateRef.current.status === 'racing' && isSubscribedRef.current) {
              lastProgressSentRef.current = Date.now();
              safeBroadcast('player_progress', latest);
            }
          }, Math.max(10, 150 - elapsed));
        }
      }
    },
    [safeBroadcast, schedulePlayersMirror]
  );

  const sendPlayerFinish = useCallback(
    (stats: { steps: number; netWpm: number; accuracy: number; totalErrors: number; finishedAt: number }) => {
      const cur = stateRef.current.session;
      if (!cur) return;

      clearPendingTimers();
      const payload: PlayerFinishPayload = {
        playerId: cur.playerId,
        name: cur.playerName,
        characterId: cur.characterId,
        steps: stats.steps,
        netWpm: stats.netWpm,
        accuracy: stats.accuracy,
        totalErrors: stats.totalErrors,
        finishedAt: stats.finishedAt,
        ts: Date.now(),
      };

      progressByIdRef.current[cur.playerId] = {
        playerId: cur.playerId,
        name: cur.playerName,
        characterId: cur.characterId,
        steps: stats.steps,
        wpm: stats.netWpm,
        netWpm: stats.netWpm,
        accuracy: stats.accuracy,
        totalErrors: stats.totalErrors,
        combo: 0,
        isStunned: false,
        stunUntil: 0,
        doubleWordPending: 0,
        heldItem: null,
        isFinished: true,
        finishedAt: stats.finishedAt,
        lastStepAt: stats.finishedAt,
      };
      flushPlayersMirror();

      const transmit = () => {
        if (stateRef.current.status === 'results') return;
        safeBroadcast('player_finish', { ...payload, ts: Date.now() });
      };

      transmit();
      finishResendTimersRef.current = [
        window.setTimeout(transmit, 500),
        window.setTimeout(transmit, 1500),
      ];
    },
    [clearPendingTimers, flushPlayersMirror, safeBroadcast]
  );

  const sendItemUse = useCallback(
    (targetId: string, targetName: string, item: ItemType) => {
      const cur = stateRef.current.session;
      if (!cur) return;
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
      safeBroadcast('item_use', payload);
    },
    [safeBroadcast]
  );

  const sendItemResult = useCallback(
    (result: ItemResultPayload) => {
      listenersRef.current.onItemResult?.(result);
      safeBroadcast('item_result', result);
    },
    [safeBroadcast]
  );

  const broadcastRandomEvent = useCallback(
    async (evt: ActiveRandomEvent) => {
      if (stateRef.current.session?.role !== 'host') return;
      setActiveEvent(evt);
      stateRef.current.activeEvent = evt;
      listenersRef.current.onRandomEvent?.(evt);
      safeBroadcast('random_event', evt);
    },
    [safeBroadcast]
  );

  const triggerGameOverNow = useCallback(
    (reason: RaceFinishPayload['reason'] = 'host_ended') => {
      const s = stateRef.current;
      if (s.session?.role !== 'host') return;
      const finalRankings = computeRankings(buildMergedRacers(), s.raceStartAt, s.settings.winCondition, Date.now());
      void finishRace(finalRankings, reason);
    },
    [buildMergedRacers, finishRace]
  );

  const connectionState: 'idle' | 'connecting' | 'connected' | 'reconnecting' =
    wsStatus === 'SUBSCRIBED'
      ? 'connected'
      : wsStatus === 'idle'
        ? 'idle'
        : wsStatus === 'connecting'
          ? 'connecting'
          : 'reconnecting';

  return {
    session,
    status,
    settings,
    players,
    progressByIdRef,
    seed,
    countdownStartAt,
    raceStartAt,
    raceEndAt,
    resultsRevealedAt,
    activeEvent,
    rankings,
    hostConnected,
    wsStatus,
    rxCount,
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
    changeCharacter,
    startGame,
    returnToLobby,
    sendLobbyMove,
    sendLobbyEmote,
    sendPlayerProgress,
    sendPlayerFinish,
    sendItemUse,
    sendItemResult,
    broadcastRandomEvent,
    shortenRaceEnd,
    finishRace,
    triggerGameOverNow,
  };
}

export type UseRoomReturn = ReturnType<typeof useRoom>;
