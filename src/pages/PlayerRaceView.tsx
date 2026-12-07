import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, EyeOff, Flag, Shield, Sparkles, Zap } from 'lucide-react';
import { AudioToggleButton } from '../components/AudioToggleButton';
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

const THAI_COMBINING_RE = /[\u0E31\u0E34-\u0E3A\u0E47-\u0E4E]/;

interface PromptCluster {
  text: string;
  start: number;
  end: number;
}

/**
 * Splits text into visual grapheme clusters so Thai floating vowels & tone marks
 * stay attached to their base consonant (preventing dotted-circle rendering).
 */
function splitClusters(text: string): PromptCluster[] {
  const clusters: PromptCluster[] = [];
  let i = 0;
  while (i < text.length) {
    const start = i;
    i++;
    while (i < text.length && THAI_COMBINING_RE.test(text[i])) {
      i++;
    }
    clusters.push({ text: text.slice(start, i), start, end: i });
  }
  return clusters;
}

export const PlayerRaceView: React.FC<PlayerRaceViewProps> = ({ room }) => {
  const { session, settings, players, seed, raceStartAt, raceEndAt, activeEvent } = room;

  const [engine, setEngine] = useState<TypingEngineState>(() =>
    createTypingEngineState(
      seed,
      { inputMode: settings.inputMode, languageMode: settings.languageMode },
      settings.itemsEnabled,
      160
    )
  );
  const [finishedAt, setFinishedAt] = useState<number | null>(null);
  const [now, setNow] = useState<number>(() => Date.now());
  const [shakeKey, setShakeKey] = useState(0);
  const [toast, setToast] = useState<{ id: number; text: string; tone: 'good' | 'bad' | 'info' } | null>(null);

  const inputRef = useRef<HTMLInputElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef(engine);
  engineRef.current = engine;
  const finishedAtRef = useRef<number | null>(finishedAt);
  finishedAtRef.current = finishedAt;
  const playersRef = useRef<RoomPlayer[]>(players);
  playersRef.current = players;
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const activeEventRef = useRef(activeEvent);
  activeEventRef.current = activeEvent;

  const visualStepRef = useRef<number>(0);
  const runBurstUntilRef = useRef<number>(0);
  const spriteCacheRef = useRef<Map<string, HTMLImageElement>>(new Map());

  const showToast = useCallback((text: string, tone: 'good' | 'bad' | 'info' = 'info') => {
    const id = Date.now() + Math.random();
    setToast({ id, text, tone });
    window.setTimeout(() => {
      setToast((cur) => (cur?.id === id ? null : cur));
    }, 2400);
  }, []);

  // Re-initialize engine cleanly on new race seed OR restore mid-race F5 progress from sessionStorage
  useEffect(() => {
    const fresh = createTypingEngineState(
      seed,
      { inputMode: settings.inputMode, languageMode: settings.languageMode },
      settings.itemsEnabled,
      160
    );
    fresh.startedAt = raceStartAt ?? Date.now();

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
      restored.startedAt = saved.startedAt ?? raceStartAt ?? Date.now();
      setEngine(restored);
      engineRef.current = restored;
      setFinishedAt(saved.finishedAt);
      finishedAtRef.current = saved.finishedAt;
      visualStepRef.current = saved.steps;
    } else {
      setEngine(fresh);
      engineRef.current = fresh;
      setFinishedAt(null);
      finishedAtRef.current = null;
      visualStepRef.current = 0;
    }
    window.setTimeout(() => inputRef.current?.focus(), 40);
  }, [session?.roomCode, seed, settings.inputMode, settings.languageMode, settings.itemsEnabled, raceStartAt]);

  // Start BGM (Player defaults to Muted per skill.md — if player unmutes, BGM plays seamlessly!)
  useEffect(() => {
    soundEngine.startBgm();
    return () => soundEngine.stopBgm();
  }, []);

  // Clock tick & WPM heartbeat
  useEffect(() => {
    const tickId = window.setInterval(() => setNow(Date.now()), 100);
    const hbId = window.setInterval(() => {
      const st = engineRef.current;
      const t = Date.now();
      room.sendPlayerProgress({
        steps: st.steps,
        wpm: computeNetWpm(st, t),
        accuracy: computeAccuracy(st),
        totalErrors: st.totalErrors,
        combo: st.combo,
        isStunned: t < st.stunUntil,
        stunUntil: st.stunUntil,
        doubleWordPending: st.doubleWordPending,
        heldItem: st.heldItem,
        finishedAt: finishedAtRef.current,
      });
    }, 1400);
    return () => {
      window.clearInterval(tickId);
      window.clearInterval(hbId);
    };
  }, [room.sendPlayerProgress]);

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

  const broadcastProgressNow = useCallback(
    (st: TypingEngineState, finAt: number | null) => {
      const t = Date.now();
      if (session) {
        saveRaceProgress({
          roomCode: session.roomCode,
          seed: st.seed,
          promptIndex: st.promptIndex,
          steps: st.steps,
          completedPrompts: st.completedPrompts,
          correctChars: st.correctChars,
          totalErrors: st.totalErrors,
          consecutiveErrors: st.consecutiveErrors,
          combo: st.combo,
          maxCombo: st.maxCombo,
          heldItem: st.heldItem,
          doubleWordPending: st.doubleWordPending,
          startedAt: st.startedAt,
          finishedAt: finAt,
        });
      }
      room.sendPlayerProgress({
        steps: st.steps,
        wpm: computeNetWpm(st, t),
        accuracy: computeAccuracy(st),
        totalErrors: st.totalErrors,
        combo: st.combo,
        isStunned: t < st.stunUntil,
        stunUntil: st.stunUntil,
        doubleWordPending: st.doubleWordPending,
        heldItem: st.heldItem,
        finishedAt: finAt,
      });
    },
    [room.sendPlayerProgress, session]
  );

  // Listen for incoming item attacks & random events
  useEffect(() => {
    if (!session) return;
    room.setEventListeners({
      onItemUse: (payload) => {
        if (payload.targetId !== session.playerId) return;
        if (finishedAtRef.current !== null) return;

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
          broadcastProgressNow(nextState, finishedAtRef.current);

          const fromText = settingsRef.current.mysteryMode ? '' : ` จาก ${payload.casterName}`;
          showToast(`${meta.emoji} โดน ${meta.name}${fromText}!`, 'bad');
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
          showToast(`🛡️ เกราะอมตะป้องกัน ${meta.name} ไว้ได้!`, 'good');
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
          showToast(`🛡️ ${targetLabel} ติดเกราะอมตะ!`, 'info');
        }
      },
      onRandomEvent: (evt) => {
        soundEngine.playEventAlert(evt.kind);
        showToast(`${evt.emoji} ${evt.title}: ${evt.description}`, 'info');
      },
    });
    return () => room.setEventListeners({});
  }, [session, room.setEventListeners, room.sendItemResult, broadcastProgressNow, showToast]);

  // Cast held item via Tab or Click (never loses typing input focus!)
  const handleCastItem = useCallback(() => {
    if (!session) return;
    const item = engineRef.current.heldItem;
    if (!item || finishedAtRef.current !== null) return;

    const target = pickAutoTarget(playersRef.current, session.playerId, settingsRef.current.winCondition);
    if (!target) {
      showToast('ไม่มีคู่แข่งให้ใช้ไอเทมในขณะนี้!', 'info');
      inputRef.current?.focus();
      return;
    }

    const nextState: TypingEngineState = { ...engineRef.current, heldItem: null };
    engineRef.current = nextState;
    setEngine(nextState);
    soundEngine.playItemCast();
    room.sendItemUse(target.playerId, target.name, item);
    broadcastProgressNow(nextState, finishedAtRef.current);

    const meta = ITEM_META[item];
    const targetDisplay = settingsRef.current.mysteryMode ? 'คู่แข่งแบบสุ่ม' : target.name;
    showToast(`🎯 ปา ${meta.emoji} ${meta.name} ใส่ ${targetDisplay}!`, 'good');
    inputRef.current?.focus();
  }, [session, room.sendItemUse, broadcastProgressNow, showToast]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (finishedAtRef.current !== null) return;
    soundEngine.unlock();
    const curNow = Date.now();
    const tailwindOn =
      activeEventRef.current?.kind === 'tailwind' && curNow < activeEventRef.current.endsAt;
    const multiplier = tailwindOn ? 2 : 1;

    const res = processTypingInput(engineRef.current, e.target.value, curNow, Math.random, multiplier);
    let nextState = res.state;
    let nextFinished: number | null = finishedAtRef.current;

    if (
      settings.winCondition === 'distance' &&
      nextState.steps >= settings.targetSteps &&
      nextFinished === null
    ) {
      nextState = { ...nextState, steps: settings.targetSteps };
      nextFinished = curNow;
      finishedAtRef.current = curNow;
      setFinishedAt(curNow);
      soundEngine.playFinishCross();
      showToast('🏁 เข้าเส้นชัยแล้ว! รอผู้เล่นคนอื่นสักครู่...', 'good');
    }

    engineRef.current = nextState;
    setEngine(nextState);

    if (res.event === 'prompt_complete') {
      runBurstUntilRef.current = curNow + 650;
      if (nextFinished === null) soundEngine.playCorrect(multiplier > 1);
      if (res.gainedItem) {
        soundEngine.playItemDrop();
        const meta = ITEM_META[res.gainedItem];
        showToast(`🎁 คอมโบ 5! ได้ไอเทม ${meta.emoji} ${meta.name} (กด Tab ใช้!)`, 'good');
      }
      broadcastProgressNow(nextState, nextFinished);
    } else if (res.event === 'double_word_cleared') {
      runBurstUntilRef.current = curNow + 400;
      soundEngine.playCorrect(false);
      showToast('🧱 ปลดล็อกเบิ้ลคำแล้ว! พิมพ์คำถัดไปเพื่อเดินหน้า', 'info');
      broadcastProgressNow(nextState, nextFinished);
    } else if (res.event === 'wrong_lang_warning') {
      soundEngine.playWrongLangWarning();
    } else if (res.event === 'stumble') {
      setShakeKey((k) => k + 1);
      soundEngine.playError();
      broadcastProgressNow(nextState, nextFinished);
    } else if (res.event === 'stun_error') {
      setShakeKey((k) => k + 1);
      soundEngine.playStun();
      showToast('⚡ พิมพ์ผิดติดกัน 3 ครั้ง! สตั้น 2 วิ + ถอยหลัง 1 ก้าว!', 'bad');
      broadcastProgressNow(nextState, nextFinished);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Tab') {
      e.preventDefault();
      handleCastItem();
    }
  };

  // Player-Centered 2D Parallax Scrolling Track Canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !session) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId = 0;
    let lastTs = performance.now();

    const draw = (ts: number) => {
      const dt = Math.min((ts - lastTs) / 1000, 0.05);
      lastTs = ts;
      const curNow = Date.now();

      const W = 900;
      const H = 210;
      if (canvas.width !== W || canvas.height !== H) {
        canvas.width = W;
        canvas.height = H;
      }
      ctx.imageSmoothingEnabled = false;

      const mySteps = engineRef.current.steps;
      visualStepRef.current += (mySteps - visualStepRef.current) * Math.min(1, dt * 10);
      const stepOffsetPx = visualStepRef.current * 58;

      // 1) Parallax Twilight/Day Sky
      ctx.fillStyle = '#1e1b4b';
      ctx.fillRect(0, 0, W, 84);
      ctx.fillStyle = '#312e81';
      ctx.fillRect(0, 42, W, 42);

      // Far parallax clouds
      ctx.fillStyle = 'rgba(224, 242, 254, 0.25)';
      const cloudShift = (stepOffsetPx * 0.15 + ts * 0.01) % 240;
      for (let i = -1; i < 6; i++) {
        const cx = Math.floor(i * 240 - cloudShift);
        ctx.fillRect(cx, 16 + (i % 2) * 14, 72, 14);
        ctx.fillRect(cx + 14, 8 + (i % 2) * 14, 42, 10);
      }

      // Mid parallax pixel trees & school fence
      const treeShift = (stepOffsetPx * 0.45) % 160;
      ctx.fillStyle = '#15803d';
      ctx.fillRect(0, 74, W, 24);
      for (let i = -1; i < 8; i++) {
        const tx = Math.floor(i * 160 - treeShift);
        ctx.fillStyle = '#78350f';
        ctx.fillRect(tx + 12, 62, 8, 18);
        ctx.fillStyle = '#22c55e';
        ctx.fillRect(tx + 2, 44, 28, 22);
      }
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(0, 92, W, 4);

      // 2) 3-lane track (Middle lane = YOU; Top & Bottom lanes = Nearby Rivals in Normal Mode)
      const laneTop = 98;
      const laneH = 36;
      const laneColors = ['#8c3628', '#a84432', '#8c3628'];
      const dashShift = stepOffsetPx % 64;

      for (let l = 0; l < 3; l++) {
        ctx.fillStyle = laneColors[l];
        ctx.fillRect(0, laneTop + l * laneH, W, laneH);
        ctx.fillStyle = 'rgba(255,255,255,0.45)';
        for (let dx = -64; dx < W + 64; dx += 64) {
          ctx.fillRect(Math.floor(dx - dashShift), laneTop + l * laneH + laneH - 3, 30, 3);
        }
      }

      // Bottom grass strip
      ctx.fillStyle = '#14532d';
      ctx.fillRect(0, laneTop + 3 * laneH, W, H - (laneTop + 3 * laneH));

      // Draw Finish Line Gate when approaching targetSteps in Finish Line mode
      const playerCenterX = 280;
      if (settingsRef.current.winCondition === 'distance') {
        const distToGoalPx = (settingsRef.current.targetSteps - visualStepRef.current) * 58;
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
          ctx.fillRect(finishX - 30, laneTop - 26, 60, 20);
          ctx.fillStyle = '#120d1d';
          ctx.font = 'bold 11px "Silkscreen", monospace';
          ctx.textAlign = 'center';
          ctx.fillText('FINISH', finishX, laneTop - 12);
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

      // 3) Nearby Rivals (NORMAL MODE ONLY — completely hidden in Mystery Mode!)
      if (!settingsRef.current.mysteryMode) {
        const rivals = playersRef.current
          .filter((p) => p.playerId !== session.playerId && p.connected)
          .sort((a, b) => Math.abs(a.steps - mySteps) - Math.abs(b.steps - mySteps))
          .slice(0, 4);

        rivals.forEach((rival, rIdx) => {
          const rx = Math.round(playerCenterX + (rival.steps - visualStepRef.current) * 58);
          if (rx < -60 || rx > W + 60) return;
          const ry = rIdx % 2 === 0 ? laneTop + 16 : laneTop + laneH * 2 + 18;
          const rFrame = rival.isStunned
            ? 3
            : rival.finishedAt !== null
              ? 4
              : Math.floor(ts * 0.011 + rIdx) % 2 === 0
                ? 1
                : 2;

          ctx.fillStyle = 'rgba(18, 13, 29, 0.35)';
          ctx.beginPath();
          ctx.ellipse(rx, ry + 18, 15, 5, 0, 0, Math.PI * 2);
          ctx.fill();

          const img = spriteCacheRef.current.get(rival.characterId);
          if (img && img.complete && img.naturalWidth > 0) {
            ctx.save();
            ctx.globalAlpha = 0.85;
            ctx.drawImage(img, rFrame * 128, 0, 128, 128, rx - 28, ry - 36, 56, 56);
            ctx.restore();
          }

          ctx.font = 'bold 11px "Noto Sans Thai", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillStyle = 'rgba(18, 13, 29, 0.78)';
          const nw = ctx.measureText(rival.name).width + 10;
          ctx.fillRect(rx - nw / 2, ry - 48, nw, 15);
          ctx.fillStyle = '#e2e8f0';
          ctx.fillText(rival.name, rx, ry - 37);
        });
      }

      // 4) Own Runner Sprite (Middle Lane, centered)
      const myY = laneTop + laneH + 18;
      const isStunned = curNow < engineRef.current.stunUntil;
      const isRunning = curNow < runBurstUntilRef.current || Math.abs(mySteps - visualStepRef.current) > 0.05;
      const myFrame =
        finishedAtRef.current !== null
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

      // Ground shadow
      ctx.fillStyle = 'rgba(18, 13, 29, 0.45)';
      ctx.beginPath();
      ctx.ellipse(playerCenterX, myY + 22, 20, 6, 0, 0, Math.PI * 2);
      ctx.fill();

      // Immunity golden aura ring
      if (curNow < engineRef.current.immunityUntil) {
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(playerCenterX, myY - 8, 34, 0, Math.PI * 2);
        ctx.stroke();
      }

      const ownImg = spriteCacheRef.current.get(session.characterId);
      if (ownImg && ownImg.complete && ownImg.naturalWidth > 0) {
        ctx.drawImage(ownImg, myFrame * 128, 0, 128, 128, playerCenterX - 36, myY - 46, 72, 72);
      }

      // Own golden badge
      ctx.font = 'bold 12px "Noto Sans Thai", sans-serif';
      ctx.textAlign = 'center';
      const selfLabel = `★ ${session.playerName}`;
      const sw = ctx.measureText(selfLabel).width + 12;
      ctx.fillStyle = '#facc15';
      ctx.fillRect(playerCenterX - sw / 2, myY - 62, sw, 17);
      ctx.strokeStyle = '#120d1d';
      ctx.lineWidth = 2;
      ctx.strokeRect(playerCenterX - sw / 2, myY - 62, sw, 17);
      ctx.fillStyle = '#120d1d';
      ctx.fillText(selfLabel, playerCenterX, myY - 49);

      animId = window.requestAnimationFrame(draw);
    };

    animId = window.requestAnimationFrame(draw);
    return () => window.cancelAnimationFrame(animId);
  }, [session]);

  const currentPrompt = getCurrentPrompt(engine);
  const upcoming = getUpcomingPrompts(engine, 4);
  const isStunned = now < engine.stunUntil;
  const stunSec = isStunned ? ((engine.stunUntil - now) / 1000).toFixed(1) : null;
  const hasImmunity = now < engine.immunityUntil;
  const immunitySec = hasImmunity ? ((engine.immunityUntil - now) / 1000).toFixed(1) : null;
  const showWrongLang = now - engine.wrongLangWarningAt < 1800;
  const isTailwind = activeEvent?.kind === 'tailwind' && now < activeEvent.endsAt;
  const isBlackout = activeEvent?.kind === 'blackout' && now < activeEvent.endsAt;

  const remainingSec = Math.max(0, Math.ceil(((raceEndAt ?? now) - now) / 1000));
  const mm = String(Math.floor(remainingSec / 60)).padStart(2, '0');
  const ss = String(remainingSec % 60).padStart(2, '0');

  const wpm = computeNetWpm(engine, now);
  const acc = computeAccuracy(engine);

  const myRank = useMemo(() => {
    if (!session || settings.mysteryMode) return null;
    const ordered = computeRankings(players, raceStartAt, settings.winCondition, now);
    const found = ordered.find((r) => r.playerId === session.playerId);
    return found ? { rank: found.rank, total: ordered.length } : null;
  }, [players, raceStartAt, settings.winCondition, settings.mysteryMode, session, now]);

  const typedLen = engine.currentInput.length;
  const promptClusters = useMemo(() => splitClusters(currentPrompt.text), [currentPrompt.text]);

  if (!session) return null;

  // Compute mini-map max scale
  const miniMapMax =
    settings.winCondition === 'distance'
      ? Math.max(1, settings.targetSteps)
      : Math.max(20, ...players.map((p) => p.steps + 5));

  return (
    <div
      className="h-screen max-h-screen overflow-hidden p-2.5 md:p-3 max-w-5xl mx-auto flex flex-col gap-2 relative"
      onClick={() => inputRef.current?.focus()}
    >
      {/* Blackout (🔦 ไฟดับ) Spotlight Overlay — keeps center prompt box brightly lit! */}
      {isBlackout && (
        <div
          className="fixed inset-0 z-30 pointer-events-none transition-opacity duration-300"
          style={{
            background:
              'radial-gradient(circle 250px at 50% 62%, rgba(0,0,0,0) 0%, rgba(0,0,0,0.45) 58%, rgba(4,2,10,0.95) 85%)',
          }}
        >
          <div className="absolute top-4 left-1/2 -translate-x-1/2 pixel-badge bg-amber-400 text-slate-950 px-3 py-1 text-xs font-bold">
            🔦 ไฟดับ! ({Math.max(1, Math.ceil((activeEvent.endsAt - now) / 1000))}s)
          </div>
        </div>
      )}

      {/* Top HUD Bar */}
      <header className="pixel-panel px-3.5 py-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="font-pixel text-sm sm:text-base text-amber-300">GoType</span>
          {settings.mysteryMode ? (
            <span className="pixel-badge bg-fuchsia-600 text-white px-2.5 py-1 text-xs flex items-center gap-1">
              <EyeOff className="w-3.5 h-3.5" /> MYSTERY MODE
            </span>
          ) : (
            myRank && (
              <span className="pixel-badge bg-amber-400 text-slate-950 px-2.5 py-1 text-xs font-extrabold">
                อันดับ #{myRank.rank} / {myRank.total}
              </span>
            )
          )}
          <span className="pixel-badge bg-slate-800 text-emerald-300 px-2.5 py-1 text-xs font-bold">
            {settings.winCondition === 'distance'
              ? `ก้าว ${engine.steps}/${settings.targetSteps}`
              : `ก้าว ${engine.steps}`}
          </span>
          <span className="pixel-badge bg-slate-800 text-cyan-300 px-2.5 py-1 text-xs font-bold">
            {wpm} WPM • {acc}%
          </span>
        </div>

        <div className="flex items-center gap-2">
          <div
            className={`pixel-panel-dark px-3 py-1 font-pixel text-base sm:text-lg ${
              remainingSec <= 15 ? 'text-rose-400 border-rose-500 animate-pulse' : 'text-amber-300'
            }`}
          >
            {mm}:{ss}
          </div>
          <AudioToggleButton />
        </div>
      </header>

      {/* Top Mini-Map Bar (NORMAL MODE ONLY — Hidden in Mystery Mode!) */}
      {!settings.mysteryMode && (
        <div className="pixel-panel-dark px-3 py-2 space-y-1">
          <div className="flex items-center justify-between text-[10px] font-arcade text-slate-400">
            <span>START</span>
            <span>MINI-MAP ({players.filter((p) => p.connected).length} RACERS)</span>
            <span className="flex items-center gap-1 text-amber-300">
              <Flag className="w-3 h-3" /> {settings.winCondition === 'distance' ? `${settings.targetSteps}` : 'TIME'}
            </span>
          </div>
          <div className="relative h-5 bg-[#241b3b] border-2 border-[#120d1d] overflow-hidden">
            {players
              .filter((p) => p.connected)
              .map((p) => {
                const pct = Math.max(2, Math.min(97, (p.steps / miniMapMax) * 100));
                const isMe = p.playerId === session.playerId;
                const char = getCharacterById(p.characterId);
                return (
                  <div
                    key={p.playerId}
                    title={`${p.name}: ${p.steps} ก้าว`}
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

      {/* Player-Centered 2D Parallax Track (compact height so 1366x768 has zero page scroll) */}
      <div className="pixel-panel-dark p-1 overflow-hidden relative shrink-0">
        <canvas ref={canvasRef} className="w-full h-[145px] xl:h-[195px] block pixelated" />
        {isTailwind && (
          <div className="absolute top-2 left-2 pixel-badge bg-amber-400 text-slate-950 px-2.5 py-1 text-xs font-extrabold animate-bounce">
            ⚡ ลมส่ง x2! เดินทีละ 2 ก้าว ({Math.max(1, Math.ceil((activeEvent.endsAt - now) / 1000))}s)
          </div>
        )}
      </div>

      {/* Center Typing Arena (elevated z-40 so Blackout spotlight focuses right here!) */}
      <section
        key={shakeKey}
        className={`relative z-40 pixel-panel p-3.5 sm:p-5 flex-1 min-h-0 flex flex-col justify-between gap-2.5 ${
          shakeKey > 0 && now - engine.lastErrorAt < 340 ? 'animate-shake border-rose-500' : ''
        }`}
      >
        {/* Floating Notification Toast */}
        {toast && (
          <div
            className={`pixel-badge px-3 py-1.5 text-xs sm:text-sm font-bold text-center ${
              toast.tone === 'good'
                ? 'bg-emerald-400 text-slate-950'
                : toast.tone === 'bad'
                  ? 'bg-rose-500 text-white'
                  : 'bg-amber-400 text-slate-950'
            }`}
          >
            {toast.text}
          </div>
        )}

        {finishedAt !== null ? (
          <div className="py-8 text-center space-y-3">
            <div className="font-pixel text-2xl sm:text-3xl text-emerald-300">🏁 GOAL REACHED!</div>
            <p className="text-base font-bold text-amber-200">
              เยี่ยมมาก {session.playerName}! คุณเข้าเส้นชัยแล้วด้วยความเร็ว {wpm} WPM (แม่นยำ {acc}%)
            </p>
            <p className="text-xs text-slate-400">กำลังรอผู้เล่นคนอื่นเข้าเส้นชัยและสรุปผลบนแท่นรางวัล...</p>
          </div>
        ) : (
          <>
            {/* Status Badges Row */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 flex-wrap">
                <span
                  className={`pixel-badge px-3 py-1 text-xs font-extrabold ${
                    currentPrompt.lang === 'th'
                      ? 'bg-orange-500 text-slate-950'
                      : 'bg-sky-400 text-slate-950'
                  }`}
                >
                  {currentPrompt.lang === 'th' ? 'ภาษาไทย (TH)' : 'ENGLISH (EN)'}
                </span>
                <span className="pixel-badge bg-slate-800 text-slate-300 px-2.5 py-1 text-xs">
                  {currentPrompt.kind === 'single_key' ? 'พิมพ์ 1 ตัว' : 'พิมพ์คำ'}
                </span>
                {engine.doubleWordPending > 0 && (
                  <span className="pixel-badge bg-amber-500 text-slate-950 px-2.5 py-1 text-xs font-bold animate-pulse">
                    🧱 เบิ้ลคำ! (ผ่านอีก 2 คำ = +1 ก้าว)
                  </span>
                )}
                {hasImmunity && (
                  <span className="pixel-badge bg-sky-500 text-slate-950 px-2.5 py-1 text-xs font-bold flex items-center gap-1">
                    <Shield className="w-3.5 h-3.5" /> อมตะ {immunitySec}s
                  </span>
                )}
              </div>

              {showWrongLang && (
                <div className="pixel-badge bg-amber-400 text-slate-950 px-3 py-1 text-xs sm:text-sm font-extrabold flex items-center gap-1.5 animate-bounce">
                  <AlertTriangle className="w-4 h-4" /> ลืมเปลี่ยนภาษา!
                </div>
              )}
            </div>

            {/* Large Centered Target Prompt Display */}
            <div className="pixel-panel-dark py-4 xl:py-6 px-4 text-center space-y-2 relative flex-1 flex flex-col justify-center min-h-[110px]">
              {isStunned && (
                <div className="absolute inset-0 bg-rose-950/85 flex flex-col items-center justify-center z-10">
                  <div className="font-pixel text-2xl sm:text-3xl text-amber-300 animate-bounce">
                    ⚡ STUNNED!
                  </div>
                  <div className="text-sm font-bold text-rose-200 mt-1">
                    มึนงงพิมพ์ไม่ได้อีก {stunSec} วินาที...
                  </div>
                </div>
              )}

              <div className="text-3xl sm:text-4xl xl:text-5xl font-extrabold tracking-wide font-thai leading-snug select-none break-words">
                {promptClusters.map((cl) => {
                  const isDone = cl.end <= typedLen;
                  const isActive = cl.start <= typedLen && typedLen < cl.end;
                  return (
                    <span
                      key={cl.start}
                      className={
                        isDone
                          ? 'text-emerald-400'
                          : isActive
                            ? 'bg-amber-400/25 text-amber-200 border-b-4 border-amber-400 px-0.5'
                            : 'text-white'
                      }
                    >
                      {cl.text}
                    </span>
                  );
                })}
              </div>

              {/* Upcoming prompts strip */}
              <div className="flex items-center justify-center gap-2 flex-wrap text-xs sm:text-sm text-slate-400">
                <span className="text-[11px] font-arcade text-slate-500">NEXT:</span>
                {upcoming.map((u) => (
                  <span
                    key={u.index}
                    className={`px-2 py-0.5 border border-slate-700 bg-slate-900/70 ${
                      u.lang === 'th' ? 'text-orange-200/80' : 'text-sky-200/80'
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
              placeholder={isStunned ? `ติดสตั้น (${stunSec}s)...` : 'พิมพ์คำด้านบนเลย!'}
              className={`w-full px-4 py-2.5 xl:py-3 text-center text-xl xl:text-2xl font-bold border-4 border-[#120d1d] outline-none shrink-0 ${
                isStunned
                  ? 'bg-rose-950/90 text-rose-300'
                  : 'bg-[#130e24] text-amber-200 focus:border-cyan-400'
              }`}
            />

            {/* Bottom HUD: Combo (0/5), Error Meter (0/3), 1-Slot Item HUD */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 shrink-0">
              {/* Combo 0/5 */}
              <div className="pixel-panel-dark p-3 space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-fuchsia-300 flex items-center gap-1">
                    <Sparkles className="w-3.5 h-3.5" /> COMBO
                  </span>
                  <span className="font-pixel text-xs text-amber-300">{engine.combo}/5</span>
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
              <div className="pixel-panel-dark p-3 space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-rose-300 flex items-center gap-1">
                    <Zap className="w-3.5 h-3.5" /> ERROR METER
                  </span>
                  <span className="font-pixel text-xs text-rose-300">{engine.consecutiveErrors}/3</span>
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
                className={`p-3 border-4 border-[#120d1d] flex items-center justify-between gap-2 text-left transition-transform ${
                  engine.heldItem
                    ? 'bg-fuchsia-600 hover:bg-fuchsia-500 text-white shadow-pixel active:translate-y-0.5 cursor-pointer'
                    : 'bg-[#161028] text-slate-500 cursor-default'
                }`}
              >
                {engine.heldItem ? (
                  <>
                    <div className="flex items-center gap-2">
                      <span className="text-2xl">{ITEM_META[engine.heldItem].emoji}</span>
                      <div>
                        <div className="text-xs font-extrabold leading-tight">
                          {ITEM_META[engine.heldItem].name}
                        </div>
                        <div className="text-[10px] opacity-90">กด [Tab] หรือคลิกเพื่อใช้!</div>
                      </div>
                    </div>
                    <kbd className="pixel-badge bg-amber-400 text-slate-950 px-2 py-0.5 text-[10px] font-bold">
                      TAB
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
    </div>
  );
};
