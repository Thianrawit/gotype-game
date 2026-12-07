import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  EyeOff,
  Flag,
  Flashlight,
  Gift,
  Layers,
  Shield,
  Sparkles,
  Target,
  Wind,
  Zap,
} from 'lucide-react';
import { AudioToggleButton } from '../components/AudioToggleButton';
import { ItemIcon } from '../components/GameIcons';
import { RealtimeDebugBadge } from '../components/RealtimeDebugBadge';
import { getCharacterById } from '../data/characters';
import { soundEngine } from '../engine/soundEngine';
import {
  ITEM_META,
  applyIncomingItem,
  computeAccuracy,
  computeNetWpm,
  createTypingEngineState,
  getCurrentPrompt,
  getUpcomingPrompts,
  processTypingInput,
  type TypingEngineState,
} from '../engine/typingEngine';
import type { UseRoomReturn } from '../hooks/useRoom';
import type { RoomPlayer } from '../types/game';
import { computeRankings, pickAutoTarget } from '../utils/ranking';
import { loadRaceProgress, saveRaceProgress } from '../utils/session';

interface PlayerRaceViewProps {
  room: UseRoomReturn;
}

interface FrozenStats {
  steps: number;
  netWpm: number;
  accuracy: number;
  totalErrors: number;
  finishTimeMs: number;
  reason: 'finished' | 'timeout';
}

interface ToastState {
  id: number;
  text: string;
  tone: 'good' | 'bad' | 'info';
  icon: 'shield' | 'target' | 'flag' | 'gift' | 'layers' | 'zap' | 'event';
}

/**
 * Groups Thai base consonant + following combining marks (\u0E31, \u0E34-\u0E3A, \u0E47-\u0E4E)
 * AND trailing sara-am (\u0E33) into ONE visual cluster <span> so native OpenType GPOS
 * renders "ว่ายน้ำ", "ปึ้", "กุ้ง" crisply without colliding marks.
 */
const THAI_CLUSTER_MARK_RE = /[\u0E31\u0E33\u0E34-\u0E3A\u0E47-\u0E4E]/;

interface PromptCluster {
  text: string;
  start: number;
  end: number;
}

function splitClusters(text: string): PromptCluster[] {
  const clusters: PromptCluster[] = [];
  let i = 0;
  while (i < text.length) {
    const start = i;
    i++;
    while (i < text.length && THAI_CLUSTER_MARK_RE.test(text[i])) {
      i++;
    }
    clusters.push({ text: text.slice(start, i), start, end: i });
  }
  return clusters;
}

export const PlayerRaceView: React.FC<PlayerRaceViewProps> = ({ room }) => {
  const { session, status, settings, players, progressByIdRef, seed, raceStartAt, raceEndAt, activeEvent } = room;

  const [engine, setEngine] = useState<TypingEngineState>(() =>
    createTypingEngineState(
      seed,
      { inputMode: settings.inputMode, languageMode: settings.languageMode },
      settings.itemsEnabled,
      160
    )
  );
  const [frozenStats, setFrozenStats] = useState<FrozenStats | null>(null);
  const [now, setNow] = useState<number>(() => Date.now());
  const [shakeKey, setShakeKey] = useState(0);
  const [toast, setToast] = useState<ToastState | null>(null);

  // 3-Lane Assigned Friends (Top = Friend 1, Middle = Self, Bottom = Friend 2)
  const [assignedFriends, setAssignedFriends] = useState<[string | null, string | null]>([null, null]);
  const assignedFriendsRef = useRef<[string | null, string | null]>([null, null]);
  assignedFriendsRef.current = assignedFriends;
  const friendVisualStepsRef = useRef<[number, number]>([0, 0]);

  const inputRef = useRef<HTMLInputElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef(engine);
  engineRef.current = engine;
  const frozenRef = useRef<FrozenStats | null>(frozenStats);
  frozenRef.current = frozenStats;
  const statusRef = useRef(status);
  statusRef.current = status;
  const playersRef = useRef<RoomPlayer[]>(players);
  playersRef.current = players;
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const activeEventRef = useRef(activeEvent);
  activeEventRef.current = activeEvent;
  const raceStartRef = useRef<number | null>(raceStartAt);
  raceStartRef.current = raceStartAt;

  const visualStepRef = useRef<number>(0);
  const runBurstUntilRef = useRef<number>(0);
  const spriteCacheRef = useRef<Map<string, HTMLImageElement>>(new Map());

  const showToast = useCallback(
    (text: string, tone: ToastState['tone'] = 'info', icon: ToastState['icon'] = 'zap') => {
      const id = Date.now() + Math.random();
      setToast({ id, text, tone, icon });
      window.setTimeout(() => {
        setToast((cur) => (cur?.id === id ? null : cur));
      }, 2400);
    },
    []
  );

  // Re-initialize engine cleanly on new race seed OR restore mid-race F5 progress from sessionStorage
  useEffect(() => {
    const startTs = raceStartAt ?? Date.now();
    const fresh = createTypingEngineState(
      seed,
      { inputMode: settings.inputMode, languageMode: settings.languageMode },
      settings.itemsEnabled,
      160
    );
    fresh.startedAt = startTs;

    const saved = session ? loadRaceProgress(session.roomCode, seed) : null;
    if (saved) {
      const needed = Math.max(160, saved.promptIndex + 60);
      const restored = createTypingEngineState(
        seed,
        { inputMode: settings.inputMode, languageMode: settings.languageMode },
        settings.itemsEnabled,
        needed
      );
      restored.promptIndex = saved.promptIndex;
      restored.steps = saved.steps;
      restored.completedPrompts = saved.completedPrompts;
      restored.correctChars = saved.correctChars;
      restored.totalErrors = saved.totalErrors;
      restored.consecutiveErrors = saved.consecutiveErrors;
      restored.combo = saved.combo;
      restored.maxCombo = saved.maxCombo;
      restored.heldItem = saved.heldItem;
      restored.doubleWordPending = saved.doubleWordPending;
      restored.startedAt = saved.startedAt ?? startTs;
      setEngine(restored);
      engineRef.current = restored;
      visualStepRef.current = saved.steps;
      if (saved.finishedAt !== null) {
        const frozen: FrozenStats = {
          steps: restored.steps,
          netWpm: computeNetWpm(restored, saved.finishedAt, startTs, saved.finishedAt),
          accuracy: computeAccuracy(restored),
          totalErrors: restored.totalErrors,
          finishTimeMs: saved.finishedAt,
          reason: 'finished',
        };
        setFrozenStats(frozen);
        frozenRef.current = frozen;
      } else {
        setFrozenStats(null);
        frozenRef.current = null;
      }
    } else {
      setEngine(fresh);
      engineRef.current = fresh;
      setFrozenStats(null);
      frozenRef.current = null;
      visualStepRef.current = 0;
    }

    // Reset friend assignments on fresh race seed
    setAssignedFriends([null, null]);
    assignedFriendsRef.current = [null, null];
    friendVisualStepsRef.current = [0, 0];

    window.setTimeout(() => inputRef.current?.focus(), 40);
  }, [session?.roomCode, seed, settings.inputMode, settings.languageMode, settings.itemsEnabled, raceStartAt]);

  // Assign up to 2 random connected friends for 3-lane Normal Mode (keep pinned; reassign only on disconnect)
  useEffect(() => {
    if (!session || settings.mysteryMode) return;
    const connectedPeers = players.filter((p) => p.connected && p.playerId !== session.playerId);
    const connectedIdSet = new Set(connectedPeers.map((p) => p.playerId));

    setAssignedFriends(([topId, bottomId]) => {
      let nextTop = topId && connectedIdSet.has(topId) ? topId : null;
      let nextBottom = bottomId && connectedIdSet.has(bottomId) && bottomId !== nextTop ? bottomId : null;

      const available = connectedPeers
        .map((p) => p.playerId)
        .filter((id) => id !== nextTop && id !== nextBottom);

      // Shuffle unassigned candidates
      for (let i = available.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [available[i], available[j]] = [available[j], available[i]];
      }

      if (!nextTop && available.length > 0) {
        nextTop = available.shift() ?? null;
      }
      if (!nextBottom && available.length > 0) {
        nextBottom = available.shift() ?? null;
      }

      if (nextTop === topId && nextBottom === bottomId) return [topId, bottomId];
      return [nextTop, nextBottom];
    });
  }, [players, session, settings.mysteryMode]);

  // Start BGM (Player defaults to Muted per skill.md — plays if unmuted)
  useEffect(() => {
    soundEngine.startBgm();
    return () => soundEngine.stopBgm();
  }, []);

  const broadcastProgressNow = useCallback(
    (st: TypingEngineState, frozen: FrozenStats | null, immediate = false) => {
      const t = Date.now();
      const start = raceStartRef.current ?? st.startedAt ?? t;
      const finAt = frozen ? frozen.finishTimeMs : null;
      const steps = frozen ? frozen.steps : st.steps;
      const netWpm = frozen ? frozen.netWpm : computeNetWpm(st, t, start, null);
      const accuracy = frozen ? frozen.accuracy : computeAccuracy(st);
      const totalErrors = frozen ? frozen.totalErrors : st.totalErrors;
      const isFinished = frozen !== null;

      if (session) {
        saveRaceProgress({
          roomCode: session.roomCode,
          seed: st.seed,
          promptIndex: st.promptIndex,
          steps,
          completedPrompts: st.completedPrompts,
          correctChars: st.correctChars,
          totalErrors,
          consecutiveErrors: st.consecutiveErrors,
          combo: st.combo,
          maxCombo: st.maxCombo,
          heldItem: isFinished ? null : st.heldItem,
          doubleWordPending: isFinished ? 0 : st.doubleWordPending,
          startedAt: st.startedAt,
          finishedAt: finAt,
        });
      }

      room.sendPlayerProgress(
        {
          steps,
          netWpm,
          accuracy,
          totalErrors,
          combo: st.combo,
          isStunned: isFinished ? false : t < st.stunUntil,
          stunUntil: isFinished ? 0 : st.stunUntil,
          doubleWordPending: isFinished ? 0 : st.doubleWordPending,
          heldItem: isFinished ? null : st.heldItem,
          isFinished,
          finishedAt: finAt,
        },
        immediate
      );
    },
    [room.sendPlayerProgress, session]
  );

  // Freeze helper: locks local stats immediately and sends dedicated player_finish (with 500ms/1500ms resends!)
  const freezeNow = useCallback(
    (st: TypingEngineState, reason: 'finished' | 'timeout', freezeAtMs: number) => {
      if (frozenRef.current !== null) return frozenRef.current;
      const start = raceStartRef.current ?? st.startedAt ?? freezeAtMs;
      const locked: FrozenStats = {
        steps: st.steps,
        netWpm: computeNetWpm(st, freezeAtMs, start, freezeAtMs),
        accuracy: computeAccuracy(st),
        totalErrors: st.totalErrors,
        finishTimeMs: freezeAtMs,
        reason,
      };
      frozenRef.current = locked;
      setFrozenStats(locked);

      if (session) {
        saveRaceProgress({
          roomCode: session.roomCode,
          seed: st.seed,
          promptIndex: st.promptIndex,
          steps: locked.steps,
          completedPrompts: st.completedPrompts,
          correctChars: st.correctChars,
          totalErrors: locked.totalErrors,
          consecutiveErrors: st.consecutiveErrors,
          combo: st.combo,
          maxCombo: st.maxCombo,
          heldItem: null,
          doubleWordPending: 0,
          startedAt: st.startedAt,
          finishedAt: locked.finishTimeMs,
        });
      }

      if (reason === 'finished') {
        room.sendPlayerFinish({
          steps: locked.steps,
          netWpm: locked.netWpm,
          accuracy: locked.accuracy,
          totalErrors: locked.totalErrors,
          finishedAt: locked.finishTimeMs,
        });
      } else {
        broadcastProgressNow(st, locked, true);
      }
      return locked;
    },
    [broadcastProgressNow, room.sendPlayerFinish, session]
  );

  // Clock tick & WPM heartbeat (STOPS IMMEDIATELY when frozen/finished or status !== 'racing')
  useEffect(() => {
    if (frozenStats !== null || status !== 'racing') return;

    const tickId = window.setInterval(() => {
      const curNow = Date.now();
      setNow(curNow);
      if (raceEndAt !== null && curNow >= raceEndAt && frozenRef.current === null) {
        freezeNow(engineRef.current, 'timeout', raceEndAt);
      }
    }, 100);

    const hbId = window.setInterval(() => {
      if (frozenRef.current !== null || statusRef.current !== 'racing') return;
      broadcastProgressNow(engineRef.current, null, false);
    }, 1500);

    return () => {
      window.clearInterval(tickId);
      window.clearInterval(hbId);
    };
  }, [frozenStats, status, raceEndAt, freezeNow, broadcastProgressNow]);

  // Freeze immediately if phase leaves 'racing'
  useEffect(() => {
    if (status !== 'racing' && frozenRef.current === null) {
      freezeNow(engineRef.current, 'timeout', Date.now());
    }
  }, [status, freezeNow]);

  // Preload sprites (own sprite + rivals if normal mode)
  useEffect(() => {
    if (session) {
      const ownChar = getCharacterById(session.characterId);
      if (!spriteCacheRef.current.has(ownChar.id)) {
        const img = new Image();
        img.src = ownChar.spriteUrl;
        spriteCacheRef.current.set(ownChar.id, img);
      }
    }
    if (!settings.mysteryMode) {
      players.forEach((p) => {
        const ch = getCharacterById(p.characterId);
        if (!spriteCacheRef.current.has(ch.id)) {
          const img = new Image();
          img.src = ch.spriteUrl;
          spriteCacheRef.current.set(ch.id, img);
        }
      });
    }
  }, [session, players, settings.mysteryMode]);

  // Listen for incoming item attacks & random events (IGNORED once finished/frozen!)
  useEffect(() => {
    if (!session) return;
    room.setEventListeners({
      onItemUse: (payload) => {
        if (payload.targetId !== session.playerId) return;
        if (frozenRef.current !== null || statusRef.current !== 'racing') return;

        const curNow = Date.now();
        const { state: nextState, applied } = applyIncomingItem(
          engineRef.current,
          payload.item,
          curNow
        );
        const meta = ITEM_META[payload.item];

        if (applied) {
          engineRef.current = nextState;
          setEngine(nextState);
          setShakeKey((k) => k + 1);
          soundEngine.playItemHit();
          broadcastProgressNow(nextState, null, true);

          const fromText = settingsRef.current.mysteryMode ? '' : ` จาก ${payload.casterName}`;
          showToast(`โดนไอเทม ${meta.name}${fromText}!`, 'bad', 'zap');
          room.sendItemResult({
            eventId: payload.eventId,
            casterId: payload.casterId,
            casterName: payload.casterName,
            targetId: payload.targetId,
            targetName: payload.targetName,
            item: payload.item,
            applied: true,
            blockedByImmunity: false,
            ts: curNow,
          });
        } else {
          showToast(`เกราะอมตะป้องกัน ${meta.name} ไว้ได้!`, 'good', 'shield');
          room.sendItemResult({
            eventId: payload.eventId,
            casterId: payload.casterId,
            casterName: payload.casterName,
            targetId: payload.targetId,
            targetName: payload.targetName,
            item: payload.item,
            applied: false,
            blockedByImmunity: true,
            ts: curNow,
          });
        }
      },
      onItemResult: (res) => {
        if (res.casterId !== session.playerId) return;
        if (res.blockedByImmunity) {
          const targetLabel = settingsRef.current.mysteryMode ? 'เป้าหมาย' : res.targetName;
          showToast(`${targetLabel} ติดเกราะอมตะ!`, 'info', 'shield');
        }
      },
      onRandomEvent: (evt) => {
        soundEngine.playEventAlert(evt.kind);
        showToast(`${evt.title}: ${evt.description}`, 'info', 'event');
      },
    });
    return () => room.setEventListeners({});
  }, [session, room.setEventListeners, room.sendItemResult, broadcastProgressNow, showToast]);

  // Cast held item via Tab or Click (never loses typing input focus!)
  const handleCastItem = useCallback(() => {
    if (!session) return;
    if (frozenRef.current !== null || statusRef.current !== 'racing') return;
    const item = engineRef.current.heldItem;
    if (!item) return;

    const target = pickAutoTarget(playersRef.current, session.playerId, settingsRef.current.winCondition);
    if (!target) {
      showToast('ไม่มีคู่แข่งให้ใช้ไอเทมในขณะนี้!', 'info', 'target');
      inputRef.current?.focus();
      return;
    }

    const nextState: TypingEngineState = { ...engineRef.current, heldItem: null };
    engineRef.current = nextState;
    setEngine(nextState);
    soundEngine.playItemCast();
    room.sendItemUse(target.playerId, target.name, item);
    broadcastProgressNow(nextState, null, true);

    const meta = ITEM_META[item];
    const targetDisplay = settingsRef.current.mysteryMode ? 'คู่แข่งแบบสุ่ม' : target.name;
    showToast(`ปาไอเทม ${meta.name} ใส่ ${targetDisplay}!`, 'good', 'target');
    inputRef.current?.focus();
  }, [session, room.sendItemUse, broadcastProgressNow, showToast]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (frozenRef.current !== null || statusRef.current !== 'racing') return;
    const curNow = Date.now();
    if (raceEndAt !== null && curNow >= raceEndAt) {
      freezeNow(engineRef.current, 'timeout', raceEndAt);
      return;
    }

    soundEngine.unlock();
    const tailwindOn =
      activeEventRef.current?.kind === 'tailwind' && curNow < activeEventRef.current.endsAt;
    const multiplier = tailwindOn ? 2 : 1;

    const res = processTypingInput(engineRef.current, e.target.value, curNow, Math.random, multiplier);
    let nextState = res.state;

    if (
      settings.winCondition === 'distance' &&
      nextState.steps >= settings.targetSteps
    ) {
      nextState = { ...nextState, steps: settings.targetSteps };
      engineRef.current = nextState;
      setEngine(nextState);
      runBurstUntilRef.current = curNow + 700;
      soundEngine.playFinishCross();
      showToast('เข้าเส้นชัยแล้ว! รอผู้เล่นคนอื่นสักครู่...', 'good', 'flag');
      freezeNow(nextState, 'finished', curNow);
      return;
    }

    engineRef.current = nextState;
    setEngine(nextState);

    if (res.event === 'prompt_complete') {
      runBurstUntilRef.current = curNow + 650;
      soundEngine.playCorrect(multiplier > 1);
      if (res.gainedItem) {
        soundEngine.playItemDrop();
        const meta = ITEM_META[res.gainedItem];
        showToast(`คอมโบ 5! ได้ไอเทม ${meta.name} (กด Tab ใช้ได้เลย)`, 'good', 'gift');
      }
      // Trailing-edge 150ms throttle (immediate if >=150ms since last send, never drops latest steps!)
      broadcastProgressNow(nextState, null, false);
    } else if (res.event === 'double_word_cleared') {
      runBurstUntilRef.current = curNow + 400;
      soundEngine.playCorrect(false);
      showToast('ปลดล็อกเบิ้ลคำแล้ว! พิมพ์คำถัดไปเพื่อเดินหน้า', 'info', 'layers');
      broadcastProgressNow(nextState, null, false);
    } else if (res.event === 'wrong_lang_warning') {
      soundEngine.playWrongLangWarning();
    } else if (res.event === 'stumble') {
      setShakeKey((k) => k + 1);
      soundEngine.playError();
      broadcastProgressNow(nextState, null, false);
    } else if (res.event === 'stun_error') {
      setShakeKey((k) => k + 1);
      soundEngine.playStun();
      showToast('พิมพ์ผิดติดกัน 3 ครั้ง! ติดสตั้น 2 วิ และถอยหลัง 1 ก้าว!', 'bad', 'zap');
      broadcastProgressNow(nextState, null, true);
    }
    // Note: raw 'progress' keystrokes NEVER trigger a Realtime broadcast!
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Tab') {
      e.preventDefault();
      handleCastItem();
    }
  };

  // Player-Centered 3-Lane 2D Parallax Track Canvas (Top=Friend1, Mid=Player, Bottom=Friend2)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !session) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId = 0;
    let lastTs = performance.now();
    const PX_PER_STEP = 58;

    const draw = (ts: number) => {
      const dt = Math.min((ts - lastTs) / 1000, 0.05);
      lastTs = ts;
      const curNow = Date.now();

      const W = 900;
      const H = 220;
      if (canvas.width !== W || canvas.height !== H) {
        canvas.width = W;
        canvas.height = H;
      }
      ctx.imageSmoothingEnabled = false;

      const mySteps = frozenRef.current ? frozenRef.current.steps : engineRef.current.steps;
      visualStepRef.current += (mySteps - visualStepRef.current) * Math.min(1, dt * 11);
      const stepOffsetPx = visualStepRef.current * PX_PER_STEP;

      // 1) Parallax Sky
      ctx.fillStyle = '#1e1b4b';
      ctx.fillRect(0, 0, W, 74);
      ctx.fillStyle = '#312e81';
      ctx.fillRect(0, 38, W, 36);

      // Far parallax clouds
      ctx.fillStyle = 'rgba(224, 242, 254, 0.25)';
      const cloudShift = (stepOffsetPx * 0.15 + ts * 0.01) % 240;
      for (let i = -1; i < 6; i++) {
        const cx = Math.floor(i * 240 - cloudShift);
        ctx.fillRect(cx, 12 + (i % 2) * 12, 72, 14);
        ctx.fillRect(cx + 14, 4 + (i % 2) * 12, 42, 10);
      }

      // Mid parallax pixel trees & school fence
      const treeShift = (stepOffsetPx * 0.45) % 160;
      ctx.fillStyle = '#15803d';
      ctx.fillRect(0, 66, W, 22);
      for (let i = -1; i < 8; i++) {
        const tx = Math.floor(i * 160 - treeShift);
        ctx.fillStyle = '#78350f';
        ctx.fillRect(tx + 12, 54, 8, 16);
        ctx.fillStyle = '#22c55e';
        ctx.fillRect(tx + 2, 36, 28, 22);
      }
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(0, 84, W, 4);

      // 2) 3 Horizontal Lanes: Top = Friend 1, Middle = Player (highlighted), Bottom = Friend 2
      const laneTop = 88;
      const laneH = 40;
      const laneColors = ['#8c3628', '#b04835', '#8c3628'];
      const dashShift = stepOffsetPx % 64;

      for (let l = 0; l < 3; l++) {
        ctx.fillStyle = laneColors[l];
        ctx.fillRect(0, laneTop + l * laneH, W, laneH);
        if (l === 1) {
          // Subtle golden highlight on Player's center lane
          ctx.fillStyle = 'rgba(250, 204, 21, 0.09)';
          ctx.fillRect(0, laneTop + l * laneH, W, laneH);
        }
        ctx.fillStyle = 'rgba(255,255,255,0.45)';
        for (let dx = -64; dx < W + 64; dx += 64) {
          ctx.fillRect(Math.floor(dx - dashShift), laneTop + l * laneH + laneH - 3, 30, 3);
        }
      }

      // Bottom grass strip
      ctx.fillStyle = '#14532d';
      ctx.fillRect(0, laneTop + 3 * laneH, W, H - (laneTop + 3 * laneH));

      // Draw Finish Line Gate when approaching targetSteps
      const playerCenterX = 280;
      if (settingsRef.current.winCondition === 'distance') {
        const distToGoalPx = (settingsRef.current.targetSteps - visualStepRef.current) * PX_PER_STEP;
        const finishX = Math.round(playerCenterX + distToGoalPx);
        if (finishX > -40 && finishX < W + 40) {
          for (let cy = laneTop; cy < laneTop + 3 * laneH; cy += 12) {
            const odd = Math.floor(cy / 12) % 2 === 0;
            ctx.fillStyle = odd ? '#ffffff' : '#120d1d';
            ctx.fillRect(finishX - 8, cy, 8, 12);
            ctx.fillStyle = odd ? '#120d1d' : '#ffffff';
            ctx.fillRect(finishX, cy, 8, 12);
          }
          ctx.fillStyle = '#facc15';
          ctx.fillRect(finishX - 34, laneTop - 26, 68, 20);
          ctx.strokeStyle = '#120d1d';
          ctx.lineWidth = 2;
          ctx.strokeRect(finishX - 34, laneTop - 26, 68, 20);
          ctx.fillStyle = '#120d1d';
          ctx.font = 'bold 12px "Noto Sans Thai", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('เส้นชัย', finishX, laneTop - 12);
        }
      }

      // Tailwind speed streaks
      if (activeEventRef.current?.kind === 'tailwind' && curNow < activeEventRef.current.endsAt) {
        ctx.fillStyle = 'rgba(250, 204, 21, 0.5)';
        for (let i = 0; i < 12; i++) {
          const sx = W - ((ts * 0.9 + i * 110) % (W + 80));
          const sy = laneTop + ((i * 29) % (laneH * 3));
          ctx.fillRect(sx, sy, 44, 3);
        }
      }

      // Helper to render assigned Friend 1 (slot 0 -> Top Lane) or Friend 2 (slot 1 -> Bottom Lane)
      const drawFriendInLane = (slotIdx: 0 | 1, laneYCenter: number) => {
        if (settingsRef.current.mysteryMode) return;
        const fid = assignedFriendsRef.current[slotIdx];
        if (!fid) return;
        const friendPlayer = playersRef.current.find((p) => p.playerId === fid);
        if (!friendPlayer) return;

        const lp = progressByIdRef.current[fid];
        const targetSteps = lp ? lp.steps : friendPlayer.steps;
        const isStunned = lp ? (lp.isStunned && curNow < lp.stunUntil) : friendPlayer.isStunned;
        const isFinished = lp ? lp.isFinished : (friendPlayer.isFinished || friendPlayer.finishedAt !== null);
        const lastStepAt = lp ? lp.lastStepAt : 0;

        // Smooth lerp friend visual steps
        const prevVis = friendVisualStepsRef.current[slotIdx];
        const nextVis = prevVis + (targetSteps - prevVis) * Math.min(1, dt * 11);
        friendVisualStepsRef.current[slotIdx] = nextVis;

        const screenX = Math.round(playerCenterX + (nextVis - visualStepRef.current) * PX_PER_STEP);

        // If friend is off-screen ahead or behind, show clean edge indicator pill
        if (screenX < 28 || screenX > W - 28) {
          const diffSteps = Math.round(targetSteps - mySteps);
          const isAhead = screenX > W - 28;
          const label = isAhead
            ? `${friendPlayer.name} (+${Math.max(1, diffSteps)} ก้าว) >>`
            : `<< ${friendPlayer.name} (${diffSteps} ก้าว)`;
          ctx.font = 'bold 11px "Noto Sans Thai", sans-serif';
          const tw = ctx.measureText(label).width + 12;
          const px = isAhead ? W - tw - 8 : 8;
          const py = laneYCenter - 9;
          ctx.fillStyle = 'rgba(18, 13, 29, 0.85)';
          ctx.fillRect(px, py, tw, 18);
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 2;
          ctx.strokeRect(px, py, tw, 18);
          ctx.fillStyle = '#e0f2fe';
          ctx.textAlign = 'left';
          ctx.fillText(label, px + 6, py + 13);
          return;
        }

        const isMoving = Math.abs(targetSteps - nextVis) > 0.03 || (lastStepAt > 0 && curNow - lastStepAt < 750);
        const fFrame = isFinished
          ? Math.floor(ts * 0.008) % 2 === 0
            ? 4
            : 0
          : isStunned
            ? 3
            : isMoving
              ? Math.floor(ts * 0.013 + slotIdx) % 2 === 0
                ? 1
                : 2
              : 0;

        ctx.fillStyle = 'rgba(18, 13, 29, 0.38)';
        ctx.beginPath();
        ctx.ellipse(screenX, laneYCenter + 16, 16, 5, 0, 0, Math.PI * 2);
        ctx.fill();

        const img = spriteCacheRef.current.get(friendPlayer.characterId);
        if (img && img.complete && img.naturalWidth > 0) {
          ctx.drawImage(img, fFrame * 128, 0, 128, 128, screenX - 28, laneYCenter - 36, 56, 56);
        }

        // Crisp friend nameplate
        ctx.font = 'bold 11px "Noto Sans Thai", sans-serif';
        ctx.textAlign = 'center';
        const nw = ctx.measureText(friendPlayer.name).width + 12;
        ctx.fillStyle = 'rgba(18, 13, 29, 0.84)';
        ctx.fillRect(screenX - nw / 2, laneYCenter - 49, nw, 16);
        ctx.strokeStyle = '#475569';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(screenX - nw / 2, laneYCenter - 49, nw, 16);
        ctx.fillStyle = '#e2e8f0';
        ctx.fillText(friendPlayer.name, screenX, laneYCenter - 37);
      };

      // 3) Top Lane = Friend 1
      drawFriendInLane(0, laneTop + laneH * 0.5);

      // 4) Middle Lane = Current Player (centered camera & highlighted)
      const myY = laneTop + laneH * 1.5;
      const isFrozenFinished = frozenRef.current !== null;
      const isStunned = !isFrozenFinished && curNow < engineRef.current.stunUntil;
      const isRunning =
        !isFrozenFinished &&
        (curNow < runBurstUntilRef.current || Math.abs(mySteps - visualStepRef.current) > 0.04);
      const myFrame = isFrozenFinished
        ? Math.floor(ts * 0.008) % 2 === 0
          ? 4
          : 0
        : isStunned
          ? 3
          : isRunning
            ? Math.floor(ts * 0.014) % 2 === 0
              ? 1
              : 2
            : 0;

      ctx.fillStyle = 'rgba(18, 13, 29, 0.45)';
      ctx.beginPath();
      ctx.ellipse(playerCenterX, myY + 19, 20, 6, 0, 0, Math.PI * 2);
      ctx.fill();

      if (!isFrozenFinished && curNow < engineRef.current.immunityUntil) {
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(playerCenterX, myY - 8, 34, 0, Math.PI * 2);
        ctx.stroke();
      }

      const ownImg = spriteCacheRef.current.get(session.characterId);
      if (ownImg && ownImg.complete && ownImg.naturalWidth > 0) {
        ctx.drawImage(ownImg, myFrame * 128, 0, 128, 128, playerCenterX - 34, myY - 44, 68, 68);
      }

      // Own golden highlighted nameplate
      ctx.font = 'bold 12px "Noto Sans Thai", sans-serif';
      ctx.textAlign = 'center';
      const selfLabel = `${session.playerName} (คุณ)`;
      const sw = ctx.measureText(selfLabel).width + 14;
      ctx.fillStyle = '#facc15';
      ctx.fillRect(playerCenterX - sw / 2, myY - 60, sw, 18);
      ctx.strokeStyle = '#120d1d';
      ctx.lineWidth = 2;
      ctx.strokeRect(playerCenterX - sw / 2, myY - 60, sw, 18);
      ctx.fillStyle = '#120d1d';
      ctx.fillText(selfLabel, playerCenterX, myY - 47);

      // 5) Bottom Lane = Friend 2 (drawn after middle lane for proper painter's order!)
      drawFriendInLane(1, laneTop + laneH * 2.5);

      animId = window.requestAnimationFrame(draw);
    };

    animId = window.requestAnimationFrame(draw);
    return () => window.cancelAnimationFrame(animId);
  }, [session, progressByIdRef]);

  const isFinished = frozenStats !== null;
  const currentPrompt = getCurrentPrompt(engine);
  const upcoming = getUpcomingPrompts(engine, 4);
  const isStunned = !isFinished && now < engine.stunUntil;
  const stunSec = isStunned ? ((engine.stunUntil - now) / 1000).toFixed(1) : null;
  const hasImmunity = !isFinished && now < engine.immunityUntil;
  const immunitySec = hasImmunity ? ((engine.immunityUntil - now) / 1000).toFixed(1) : null;
  const showWrongLang = !isFinished && now - engine.wrongLangWarningAt < 1800;
  const isTailwind = !isFinished && activeEvent?.kind === 'tailwind' && now < activeEvent.endsAt;
  const isBlackout = !isFinished && activeEvent?.kind === 'blackout' && now < activeEvent.endsAt;

  const remainingSec = Math.max(0, Math.ceil(((raceEndAt ?? now) - now) / 1000));
  const mm = String(Math.floor(remainingSec / 60)).padStart(2, '0');
  const ss = String(remainingSec % 60).padStart(2, '0');

  // Frozen stats when finished/timed out so steps & WPM NEVER drop!
  const displayedSteps = frozenStats ? frozenStats.steps : engine.steps;
  const displayedWpm = frozenStats
    ? frozenStats.netWpm
    : computeNetWpm(engine, now, raceStartAt, null);
  const displayedAcc = frozenStats ? frozenStats.accuracy : computeAccuracy(engine);

  const myRank = useMemo(() => {
    if (!session || settings.mysteryMode) return null;
    const ordered = computeRankings(players, raceStartAt, settings.winCondition, now);
    const found = ordered.find((r) => r.playerId === session.playerId);
    return found ? { rank: found.rank, total: ordered.length } : null;
  }, [players, raceStartAt, settings.winCondition, settings.mysteryMode, session, now]);

  const typedLen = engine.currentInput.length;
  const promptClusters = useMemo(() => splitClusters(currentPrompt.text), [currentPrompt.text]);

  const renderToastIcon = (icon: ToastState['icon']) => {
    if (icon === 'shield') return <Shield className="w-4 h-4 shrink-0" />;
    if (icon === 'target') return <Target className="w-4 h-4 shrink-0" />;
    if (icon === 'flag') return <Flag className="w-4 h-4 shrink-0" />;
    if (icon === 'gift') return <Gift className="w-4 h-4 shrink-0" />;
    if (icon === 'layers') return <Layers className="w-4 h-4 shrink-0" />;
    if (icon === 'event') return <Flashlight className="w-4 h-4 shrink-0" />;
    return <Zap className="w-4 h-4 shrink-0" />;
  };

  if (!session) return null;

  const miniMapMax =
    settings.winCondition === 'distance'
      ? Math.max(1, settings.targetSteps)
      : Math.max(20, ...players.map((p) => p.steps + 5));

  return (
    <div
      className="h-screen max-h-screen overflow-hidden p-2.5 md:p-3 max-w-5xl mx-auto flex flex-col gap-2 relative"
      onClick={() => inputRef.current?.focus()}
    >
      {/* Blackout Backdrop Overlay (masks entire room; single active cluster shines with radial flashlight!) */}
      {isBlackout && (
        <div className="fixed inset-0 z-30 pointer-events-none bg-black/90 transition-opacity duration-200">
          <div className="absolute top-3 left-1/2 -translate-x-1/2 pixel-badge bg-amber-400 text-slate-950 px-3 py-1 text-xs font-thai font-bold flex items-center gap-1.5">
            <Flashlight className="w-4 h-4" /> ไฟดับ! เหลือแสงไฟฉายส่องทีละตัวอักษร ({Math.max(1, Math.ceil((activeEvent.endsAt - now) / 1000))} วิ)
          </div>
        </div>
      )}

      {/* Top HUD Bar */}
      <header className="pixel-panel px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="font-pixel text-sm sm:text-base text-amber-300">GoType</span>
          {settings.mysteryMode ? (
            <span className="pixel-badge bg-fuchsia-600 text-white px-2.5 py-1 text-xs font-thai font-bold flex items-center gap-1">
              <EyeOff className="w-3.5 h-3.5" /> โหมดลุ้นระทึก
            </span>
          ) : (
            myRank && (
              <span className="pixel-badge bg-amber-400 text-slate-950 px-2.5 py-1 text-xs font-thai font-extrabold">
                อันดับ #{myRank.rank} / {myRank.total}
              </span>
            )
          )}
          <span className="pixel-badge bg-slate-800 text-emerald-300 px-2.5 py-1 text-xs font-thai font-bold">
            {settings.winCondition === 'distance'
              ? `ก้าว ${displayedSteps}/${settings.targetSteps}`
              : `ก้าว ${displayedSteps}`}
          </span>
          <span className="pixel-badge bg-slate-800 text-cyan-300 px-2.5 py-1 text-xs font-thai font-bold">
            ความเร็ว {displayedWpm} WPM • แม่นยำ {displayedAcc}%
          </span>
        </div>

        <div className="flex items-center gap-2">
          <div
            className={`pixel-panel-dark px-3 py-1 flex items-center gap-1.5 ${
              remainingSec <= 15 ? 'text-rose-400 border-rose-500 animate-pulse' : 'text-amber-300'
            }`}
          >
            <span className="text-[11px] text-slate-400 font-bold hidden sm:inline">เวลาที่เหลือ</span>
            <span className="font-prompt font-bold text-base sm:text-lg tracking-wider">
              {mm}:{ss}
            </span>
          </div>
          <AudioToggleButton />
        </div>
      </header>

      {/* Top Mini-Map Bar (NORMAL MODE ONLY — Hidden in Mystery Mode!) */}
      {!settings.mysteryMode && (
        <div className="pixel-panel-dark px-3 py-1.5 space-y-1 shrink-0">
          <div className="flex items-center justify-between text-[11px] font-thai font-bold text-slate-400">
            <span>จุดเริ่ม</span>
            <span>แผนที่สนาม ({players.filter((p) => p.connected).length} คน)</span>
            <span className="flex items-center gap-1 text-amber-300">
              <Flag className="w-3 h-3" />{' '}
              {settings.winCondition === 'distance' ? `เส้นชัย ${settings.targetSteps} ก้าว` : 'โหมดจับเวลา'}
            </span>
          </div>
          <div className="relative h-4 bg-[#241b3b] border-2 border-[#120d1d] overflow-hidden">
            {players
              .filter((p) => p.connected)
              .map((p) => {
                const liveSteps = progressByIdRef.current[p.playerId]?.steps ?? p.steps;
                const pct = Math.max(2, Math.min(97, (liveSteps / miniMapMax) * 100));
                const isMe = p.playerId === session.playerId;
                const char = getCharacterById(p.characterId);
                return (
                  <div
                    key={p.playerId}
                    title={`${p.name}: ${liveSteps} ก้าว`}
                    style={{
                      left: `${pct}%`,
                      backgroundColor: isMe ? '#facc15' : char.accentColor,
                    }}
                    className={`absolute top-1/2 -translate-y-1/2 -translate-x-1/2 border border-[#120d1d] transition-all duration-150 ${
                      isMe ? 'w-3.5 h-3.5 z-20 ring-2 ring-white' : 'w-2.5 h-2.5 z-10 opacity-85'
                    }`}
                  />
                );
              })}
          </div>
        </div>
      )}

      {/* Player-Centered 3-Lane 2D Parallax Track */}
      <div className="pixel-panel-dark p-1 overflow-hidden relative shrink-0">
        <canvas ref={canvasRef} className="w-full h-[142px] xl:h-[192px] block pixelated" />
        {isTailwind && (
          <div className="absolute top-2 left-2 pixel-badge bg-amber-400 text-slate-950 px-2.5 py-1 text-xs font-thai font-extrabold flex items-center gap-1.5 animate-bounce">
            <Wind className="w-4 h-4" /> ลมส่ง x2! เดินทีละ 2 ก้าว ({Math.max(1, Math.ceil((activeEvent.endsAt - now) / 1000))} วิ)
          </div>
        )}
      </div>

      {/* Center Typing Arena (elevated z-40 during Blackout so single-char flashlight stays visible!) */}
      <section
        key={shakeKey}
        className={`relative z-40 pixel-panel p-3.5 sm:p-5 flex-1 min-h-0 flex flex-col justify-between gap-2.5 ${
          isBlackout ? '!bg-[#090612] !border-amber-500/40' : ''
        } ${shakeKey > 0 && now - engine.lastErrorAt < 340 ? 'animate-shake border-rose-500' : ''}`}
      >
        {/* Floating Notification Toast */}
        {toast && (
          <div
            className={`pixel-badge px-3 py-1.5 text-xs sm:text-sm font-thai font-bold flex items-center justify-center gap-1.5 ${
              toast.tone === 'good'
                ? 'bg-emerald-400 text-slate-950'
                : toast.tone === 'bad'
                  ? 'bg-rose-500 text-white'
                  : 'bg-amber-400 text-slate-950'
            }`}
          >
            {renderToastIcon(toast.icon)}
            <span>{toast.text}</span>
          </div>
        )}

        {isFinished ? (
          <div className="py-6 text-center space-y-3 my-auto">
            <div className="inline-flex items-center gap-2 font-thai font-extrabold text-2xl sm:text-3xl text-emerald-300">
              <Flag className="w-7 h-7" />{' '}
              {frozenStats.reason === 'finished' ? 'เข้าเส้นชัยแล้ว!' : 'หมดเวลาการแข่งขัน!'}
            </div>
            <p className="text-base font-bold text-amber-200">
              เยี่ยมมาก {session.playerName}! ทำได้ {displayedSteps} ก้าว • ความเร็ว {displayedWpm} WPM • แม่นยำ {displayedAcc}%
            </p>
            <p className="text-xs text-slate-400">กำลังรอผู้เล่นคนอื่นและสรุปผลบนแท่นรางวัล (คะแนนถูกล็อกไว้แล้ว)</p>
          </div>
        ) : (
          <>
            {/* Status Badges Row */}
            <div className="flex flex-wrap items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span
                  className={`pixel-badge px-3 py-1 text-xs font-thai font-extrabold ${
                    currentPrompt.lang === 'th'
                      ? 'bg-orange-500 text-slate-950'
                      : 'bg-sky-400 text-slate-950'
                  }`}
                >
                  {currentPrompt.lang === 'th' ? 'ภาษาไทย' : 'ภาษาอังกฤษ'}
                </span>
                <span className="pixel-badge bg-slate-800 text-slate-300 px-2.5 py-1 text-xs font-thai">
                  {currentPrompt.kind === 'single_key' ? 'พิมพ์ทีละตัว' : 'พิมพ์คำ'}
                </span>
                {engine.doubleWordPending > 0 && (
                  <span className="pixel-badge bg-amber-500 text-slate-950 px-2.5 py-1 text-xs font-thai font-bold flex items-center gap-1 animate-pulse">
                    <Layers className="w-3.5 h-3.5" /> เบิ้ลคำ! (ผ่านอีก 2 คำ = +1 ก้าว)
                  </span>
                )}
                {hasImmunity && (
                  <span className="pixel-badge bg-sky-500 text-slate-950 px-2.5 py-1 text-xs font-thai font-bold flex items-center gap-1">
                    <Shield className="w-3.5 h-3.5" /> เกราะอมตะ {immunitySec} วิ
                  </span>
                )}
              </div>

              {showWrongLang && (
                <div className="pixel-badge bg-amber-400 text-slate-950 px-3 py-1 text-xs sm:text-sm font-thai font-extrabold flex items-center gap-1.5 animate-bounce">
                  <AlertTriangle className="w-4 h-4" /> ลืมเปลี่ยนภาษา!
                </div>
              )}
            </div>

            {/* Large Centered Target Prompt Display (Native Thai GPOS Clusters + Single-Char Blackout Flashlight) */}
            <div
              className={`pixel-panel-dark px-4 py-3 text-center relative flex-1 flex flex-col justify-center min-h-[124px] overflow-visible ${
                isBlackout ? '!bg-[#05030a] !border-amber-400/30' : ''
              }`}
            >
              {isStunned && (
                <div className="absolute inset-0 bg-rose-950/90 flex flex-col items-center justify-center z-20">
                  <div className="font-thai font-extrabold text-2xl sm:text-3xl text-amber-300 flex items-center gap-2 animate-bounce">
                    <Zap className="w-7 h-7" /> ติดสตั้น!
                  </div>
                  <div className="text-sm font-bold text-rose-200 mt-1">
                    มึนงงพิมพ์ไม่ได้อีก {stunSec} วินาที...
                  </div>
                </div>
              )}

              {/* Prompt Word with generous line-height & mb-6 spacing above upcoming words */}
              <div className="text-3xl sm:text-4xl xl:text-5xl font-extrabold tracking-wide font-thai leading-[2.0] py-3 mb-6 select-none break-words">
                {promptClusters.map((cl) => {
                  const isDone = cl.end <= typedLen;
                  const isActive = cl.start <= typedLen && typedLen < cl.end;

                  // Blackout Mode: mask every non-active cluster at opacity 0.04; reveal ONLY active cluster with radial flashlight!
                  if (isBlackout) {
                    return (
                      <span
                        key={cl.start}
                        className={
                          isActive
                            ? 'relative inline-block pb-1 text-amber-100 border-b-4 border-amber-300 transition-all duration-75'
                            : 'inline-block pb-1 text-white transition-opacity duration-100'
                        }
                        style={
                          isActive
                            ? {
                                opacity: 1,
                                zIndex: 10,
                                textShadow: '0 0 18px rgba(254, 240, 138, 0.95)',
                              }
                            : { opacity: 0.04 }
                        }
                      >
                        {isActive && (
                          <span
                            aria-hidden="true"
                            className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-28 h-28 rounded-full -z-10"
                            style={{
                              background:
                                'radial-gradient(circle, rgba(254, 240, 138, 0.48) 0%, rgba(250, 204, 21, 0.18) 45%, rgba(0, 0, 0, 0) 72%)',
                            }}
                          />
                        )}
                        {cl.text}
                      </span>
                    );
                  }

                  return (
                    <span
                      key={cl.start}
                      className={
                        isDone
                          ? 'inline-block pb-1 text-emerald-400'
                          : isActive
                            ? 'inline-block pb-1 text-amber-200 border-b-4 border-amber-400'
                            : 'inline-block pb-1 text-white'
                      }
                    >
                      {cl.text}
                    </span>
                  );
                })}
              </div>

              {/* Upcoming prompts strip (masked during Blackout) */}
              <div
                className="flex items-center justify-center gap-2 flex-wrap text-xs sm:text-sm text-slate-400 transition-opacity duration-150"
                style={isBlackout ? { opacity: 0.04 } : undefined}
              >
                <span className="text-xs font-bold text-slate-400">คำถัดไป:</span>
                {upcoming.map((u) => (
                  <span
                    key={u.index}
                    className={`px-2 py-0.5 border border-slate-700 bg-slate-900/70 ${
                      u.lang === 'th' ? 'text-orange-200/85' : 'text-sky-200/85'
                    }`}
                  >
                    {u.text}
                  </span>
                ))}
              </div>
            </div>

            {/* Real Input Box (NFC Thai Safe, No Focus Loss) */}
            <input
              ref={inputRef}
              type="text"
              value={engine.currentInput}
              onChange={handleInputChange}
              onKeyDown={handleKeyDown}
              autoFocus
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck={false}
              placeholder={isStunned ? `ติดสตั้น (${stunSec} วิ)...` : 'พิมพ์คำด้านบนเลย!'}
              className={`w-full px-4 py-2.5 xl:py-3 text-center text-xl xl:text-2xl font-bold border-4 border-[#120d1d] outline-none shrink-0 ${
                isStunned
                  ? 'bg-rose-950/90 text-rose-300'
                  : 'bg-[#130e24] text-amber-200 focus:border-cyan-400'
              }`}
            />

            {/* Bottom HUD: Combo (0/5), Error Meter (0/3), 1-Slot Item HUD */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 shrink-0">
              {/* Combo 0/5 */}
              <div className="pixel-panel-dark p-2.5 space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-fuchsia-300 flex items-center gap-1">
                    <Sparkles className="w-3.5 h-3.5" /> คอมโบ
                  </span>
                  <span className="font-prompt font-bold text-xs text-amber-300">{engine.combo}/5</span>
                </div>
                <div className="grid grid-cols-5 gap-1">
                  {[0, 1, 2, 3, 4].map((slot) => (
                    <div
                      key={slot}
                      className={`h-3 border-2 border-[#120d1d] transition-colors ${
                        slot < engine.combo ? 'bg-amber-400' : 'bg-slate-800'
                      }`}
                    />
                  ))}
                </div>
              </div>

              {/* Error Meter 0/3 */}
              <div className="pixel-panel-dark p-2.5 space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-rose-300 flex items-center gap-1">
                    <Zap className="w-3.5 h-3.5" /> พิมพ์ผิด
                  </span>
                  <span className="font-prompt font-bold text-xs text-rose-300">
                    {engine.consecutiveErrors}/3
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {[0, 1, 2].map((slot) => (
                    <div
                      key={slot}
                      className={`h-3 border-2 border-[#120d1d] transition-colors ${
                        slot < engine.consecutiveErrors
                          ? slot === 1
                            ? 'bg-rose-500'
                            : 'bg-amber-500'
                          : 'bg-slate-800'
                      }`}
                    />
                  ))}
                </div>
              </div>

              {/* 1-Slot Item HUD */}
              <button
                type="button"
                disabled={!engine.heldItem}
                onMouseDown={(e) => e.preventDefault()}
                onClick={(e) => {
                  e.stopPropagation();
                  handleCastItem();
                }}
                className={`p-2.5 border-4 border-[#120d1d] flex items-center justify-between gap-2 text-left transition-transform ${
                  engine.heldItem
                    ? 'bg-fuchsia-600 hover:bg-fuchsia-500 text-white shadow-pixel active:translate-y-0.5 cursor-pointer'
                    : 'bg-[#161028] text-slate-500 cursor-default'
                }`}
              >
                {engine.heldItem ? (
                  <>
                    <div className="flex items-center gap-2">
                      <span className="p-1.5 bg-black/30 border-2 border-[#120d1d] text-amber-300">
                        <ItemIcon item={engine.heldItem} className="w-5 h-5" />
                      </span>
                      <div>
                        <div className="text-xs font-extrabold leading-tight">
                          {ITEM_META[engine.heldItem].name}
                        </div>
                        <div className="text-[10px] opacity-90">กด Tab หรือคลิกเพื่อใช้!</div>
                      </div>
                    </div>
                    <kbd className="pixel-badge bg-amber-400 text-slate-950 px-2 py-0.5 text-[10px] font-thai font-bold">
                      กด TAB
                    </kbd>
                  </>
                ) : (
                  <div className="w-full text-center text-xs">
                    {settings.itemsEnabled
                      ? 'ช่องไอเทมว่าง (คอมโบ 5 ลุ้นรับ 50%)'
                      : 'ปิดระบบไอเทมในห้องนี้'}
                  </div>
                )}
              </button>
            </div>
          </>
        )}
      </section>

      <RealtimeDebugBadge
        wsStatus={room.wsStatus}
        rxCount={room.rxCount}
        hostConnected={room.hostConnected}
      />
    </div>
  );
};
