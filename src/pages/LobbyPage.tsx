import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  EyeOff,
  Lock,
  LogOut,
  Play,
  RefreshCw,
  Sparkles,
  Unlock,
  UserX,
  Users,
  Clock,
  Flag,
  Wifi,
  WifiOff,
  Zap,
} from 'lucide-react';
import { CharacterPickerModal } from '../components/CharacterPickerModal';
import { LobbyCanvas } from '../components/LobbyCanvas';
import { AudioToggleButton } from '../components/AudioToggleButton';
import { PixelSprite } from '../components/PixelSprite';
import { RealtimeDebugBadge } from '../components/RealtimeDebugBadge';
import type { UseRoomReturn } from '../hooks/useRoom';
import type { InputMode, LanguageMode, WinCondition } from '../types/game';
import type { LobbyEmotePayload, LobbyMovePayload } from '../types/realtime';

interface LobbyPageProps {
  room: UseRoomReturn;
}

const INPUT_OPTIONS: { value: InputMode; label: string }[] = [
  { value: 'single_key', label: 'ทีละตัว' },
  { value: 'word', label: 'พิมพ์คำ' },
  { value: 'mixed', label: 'ผสม' },
];

const LANG_OPTIONS: { value: LanguageMode; label: string }[] = [
  { value: 'th', label: 'ภาษาไทย' },
  { value: 'en', label: 'ภาษาอังกฤษ' },
  { value: 'mixed', label: 'ผสม (ไทย+อังกฤษ)' },
];

const TIME_PRESETS = [60, 90, 120, 180];
const STEP_PRESETS = [30, 50, 80];

export const LobbyPage: React.FC<LobbyPageProps> = ({ room }) => {
  const { session, status, settings, players, hostConnected, connectionState } = room;
  const isHost = session?.role === 'host';
  const [copied, setCopied] = useState(false);
  const [charModalOpen, setCharModalOpen] = useState(false);

  // Auto-close Character Picker Modal immediately if phase leaves 'lobby' (countdown/racing)
  useEffect(() => {
    if (status !== 'lobby' && charModalOpen) {
      setCharModalOpen(false);
    }
  }, [status, charModalOpen]);

  // Register canvas move & emote handlers with useRoom's event bus
  const moveCbRef = React.useRef<((p: LobbyMovePayload) => void) | null>(null);
  const emoteCbRef = React.useRef<((p: LobbyEmotePayload) => void) | null>(null);

  const registerCanvasHandlers = useCallback(
    (handlers: {
      onMove: (payload: LobbyMovePayload) => void;
      onEmote: (payload: LobbyEmotePayload) => void;
    }) => {
      moveCbRef.current = handlers.onMove;
      emoteCbRef.current = handlers.onEmote;
    },
    []
  );

  useEffect(() => {
    room.setEventListeners({
      onLobbyMove: (p) => moveCbRef.current?.(p),
      onLobbyEmote: (p) => emoteCbRef.current?.(p),
    });
    return () => room.setEventListeners({});
  }, [room.setEventListeners]);

  if (!session) return null;

  const connectedPlayers = players.filter((p) => p.connected);

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(session.roomCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback ignored
    }
  };

  const inputModeLabel = INPUT_OPTIONS.find((x) => x.value === settings.inputMode)?.label ?? '';
  const langModeLabel = LANG_OPTIONS.find((x) => x.value === settings.languageMode)?.label ?? '';

  return (
    <div className="min-h-screen p-3 md:p-5 max-w-[1380px] mx-auto space-y-4">
      {/* Top Bar */}
      <header className="pixel-panel px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 flex-wrap">
          <span className="font-pixel text-lg sm:text-xl text-amber-300">GoType</span>
          <span className="pixel-badge bg-indigo-600 text-white px-2.5 py-1 text-xs font-thai font-bold">
            {isHost ? 'ห้องรอแข่ง (ครูผู้สร้างห้อง)' : 'ห้องรอแข่ง (ผู้เล่น)'}
          </span>
          <div className="flex items-center gap-1.5 text-xs">
            {connectionState === 'connected' ? (
              <span className="text-emerald-300 flex items-center gap-1 font-bold">
                <Wifi className="w-3.5 h-3.5" /> เชื่อมต่อแล้ว
              </span>
            ) : (
              <span className="text-amber-300 flex items-center gap-1 font-bold animate-pulse">
                <WifiOff className="w-3.5 h-3.5" /> กำลังเชื่อมต่อ...
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          {!isHost && (
            <button
              type="button"
              disabled={status !== 'lobby'}
              onClick={() => setCharModalOpen(true)}
              className="pixel-btn bg-amber-400 hover:bg-amber-300 disabled:opacity-50 disabled:cursor-not-allowed text-slate-950 px-3 py-1.5 text-xs flex items-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" /> เปลี่ยนตัวละคร
            </button>
          )}
          <AudioToggleButton />
          {/* Room Code Pill — Readable Prompt Font */}
          <div className="pixel-panel-dark px-3 py-1.5 flex items-center gap-2">
            <span className="text-xs font-bold text-slate-400">รหัสห้อง</span>
            <span className="font-prompt font-bold text-xl sm:text-2xl text-amber-300 tracking-[0.2em]">
              {session.roomCode}
            </span>
            <button
              type="button"
              onClick={handleCopyCode}
              className="pixel-badge bg-slate-700 hover:bg-slate-600 text-white px-2 py-1 text-xs font-thai flex items-center gap-1"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-300" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'คัดลอกแล้ว' : 'คัดลอก'}
            </button>
          </div>

          <button
            type="button"
            onClick={() => void (isHost ? room.closeRoom() : room.leaveRoom())}
            className="pixel-btn bg-rose-600 hover:bg-rose-500 text-white px-3 py-1.5 text-xs flex items-center gap-1.5"
          >
            <LogOut className="w-4 h-4" /> {isHost ? 'ปิดห้อง' : 'ออกห้อง'}
          </button>
        </div>
      </header>

      {!isHost && !hostConnected && (
        <div className="pixel-panel bg-amber-950/90 border-amber-400 px-3 py-2 text-xs sm:text-sm text-amber-100 flex items-center justify-between gap-3">
          <span className="font-bold flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 text-amber-300 animate-pulse" />
            กำลังเชื่อมต่อสัญญาณจากครูผู้สร้างห้องใหม่อัตโนมัติ...
          </span>
          <button
            type="button"
            onClick={() => void room.leaveRoom()}
            className="pixel-badge bg-slate-700 hover:bg-slate-600 text-white px-2.5 py-1 text-xs font-thai font-bold shrink-0"
          >
            กลับหน้าหลัก
          </button>
        </div>
      )}

      {/* Main Grid: Playground Canvas + Control/Roster Sidebar */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left/Main: Playable 2D Schoolyard + Player Roster */}
        <div className="lg:col-span-7 xl:col-span-8 space-y-4">
          <LobbyCanvas
            players={connectedPlayers}
            localPlayerId={session.playerId}
            isPlayer={!isHost}
            controlsPaused={charModalOpen}
            onSendMove={room.sendLobbyMove}
            onSendEmote={room.sendLobbyEmote}
            registerHandlers={registerCanvasHandlers}
          />

          {/* Player Roster Grid */}
          <div className="pixel-panel p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-sm sm:text-base text-cyan-300 flex items-center gap-2">
                <Users className="w-4 h-4" /> ผู้เล่นในห้อง ({connectedPlayers.length}/{settings.maxPlayers})
              </h2>
              {settings.isLocked && (
                <span className="pixel-badge bg-rose-500 text-white px-2 py-0.5 text-xs flex items-center gap-1">
                  <Lock className="w-3 h-3" /> ล็อกห้องอยู่
                </span>
              )}
            </div>

            {connectedPlayers.length === 0 ? (
              <div className="text-sm text-slate-400 py-4 text-center">
                ยังไม่มีผู้เล่น — แจกรหัสห้อง{' '}
                <strong className="font-prompt font-bold tracking-[0.2em] text-base text-amber-300">
                  {session.roomCode}
                </strong>{' '}
                ให้นักเรียนเข้าร่วมเลย!
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-2.5 max-h-60 overflow-y-auto pr-1">
                {connectedPlayers.map((p) => (
                  <div
                    key={p.playerId}
                    className={`pixel-panel-dark px-2.5 py-2 flex items-center justify-between gap-2 ${
                      p.playerId === session.playerId ? 'border-amber-400' : ''
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <PixelSprite characterId={p.characterId} state="idle" size={38} />
                      <div className="truncate text-xs sm:text-sm font-bold">
                        {p.name}
                        {p.playerId === session.playerId && (
                          <span className="text-amber-300 ml-1">(คุณ)</span>
                        )}
                      </div>
                    </div>
                    {isHost && (
                      <button
                        type="button"
                        onClick={() => void room.kickPlayer(p.playerId)}
                        title={`เตะ ${p.name}`}
                        className="pixel-badge bg-rose-600/80 hover:bg-rose-500 text-white p-1 shrink-0"
                      >
                        <UserX className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right: Host Control Panel OR Player Rules Summary */}
        <aside className="lg:col-span-5 xl:col-span-4 space-y-4">
          {isHost ? (
            <div className="pixel-panel p-4 space-y-4">
              <div className="flex items-center justify-between border-b-2 border-slate-700 pb-2.5">
                <h2 className="font-thai font-extrabold text-base text-amber-300">ตั้งค่าห้องแข่ง</h2>
                <button
                  type="button"
                  onClick={() => room.updateSettings({ isLocked: !settings.isLocked })}
                  className={`pixel-btn px-2.5 py-1 text-xs flex items-center gap-1 ${
                    settings.isLocked
                      ? 'bg-rose-500 text-white'
                      : 'bg-slate-700 hover:bg-slate-600 text-slate-200'
                  }`}
                >
                  {settings.isLocked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                  {settings.isLocked ? 'ปลดล็อกห้อง' : 'ล็อกห้อง'}
                </button>
              </div>

              {/* 9-Mode Typing Selector */}
              <div className="space-y-2">
                <div className="text-xs font-bold text-cyan-300">โหมดการพิมพ์ (9 แบบ)</div>
                <div className="grid grid-cols-3 gap-1.5">
                  {INPUT_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => room.updateSettings({ inputMode: opt.value })}
                      className={`pixel-btn py-1.5 text-xs ${
                        settings.inputMode === opt.value
                          ? 'bg-amber-400 text-slate-950'
                          : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {LANG_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => room.updateSettings({ languageMode: opt.value })}
                      className={`pixel-btn py-1.5 text-xs ${
                        settings.languageMode === opt.value
                          ? 'bg-cyan-400 text-slate-950'
                          : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Race Mode Selector (Time Attack vs Finish Line) */}
              <div className="space-y-2.5 border-t-2 border-slate-700/70 pt-3">
                <div className="text-xs font-bold text-cyan-300">รูปแบบการแข่งขัน</div>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { value: 'timer' as WinCondition, label: 'โหมดจับเวลา', icon: Clock },
                      { value: 'distance' as WinCondition, label: 'โหมดเข้าเส้นชัย', icon: Flag },
                    ] as const
                  ).map((mode) => {
                    const Icon = mode.icon;
                    return (
                      <button
                        key={mode.value}
                        type="button"
                        onClick={() => room.updateSettings({ winCondition: mode.value })}
                        className={`pixel-btn p-2 text-xs flex flex-col items-center gap-1 ${
                          settings.winCondition === mode.value
                            ? 'bg-emerald-400 text-slate-950'
                            : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                        <span className="text-center leading-tight">{mode.label}</span>
                      </button>
                    );
                  })}
                </div>

                {settings.winCondition === 'timer' ? (
                  <div className="space-y-1.5">
                    <div className="text-xs text-slate-300">เวลาแข่งขัน (วินาที)</div>
                    <div className="flex flex-wrap gap-1.5">
                      {TIME_PRESETS.map((sec) => (
                        <button
                          key={sec}
                          type="button"
                          onClick={() => room.updateSettings({ timeLimitSec: sec })}
                          className={`pixel-badge px-2.5 py-1 text-xs ${
                            settings.timeLimitSec === sec
                              ? 'bg-amber-400 text-slate-950 font-bold'
                              : 'bg-slate-800 text-slate-300'
                          }`}
                        >
                          {sec} วิ
                        </button>
                      ))}
                      <input
                        type="number"
                        min={15}
                        max={600}
                        value={settings.timeLimitSec}
                        onChange={(e) =>
                          room.updateSettings({ timeLimitSec: Number(e.target.value) || 60 })
                        }
                        aria-label="Custom seconds"
                        className="w-20 bg-[#140e24] border-2 border-[#120d1d] px-2 py-1 text-xs text-amber-300 font-bold"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className="space-y-1">
                      <div className="text-xs text-slate-300">จำนวนก้าวถึงเส้นชัย</div>
                      <div className="flex flex-wrap gap-1.5">
                        {STEP_PRESETS.map((st) => (
                          <button
                            key={st}
                            type="button"
                            onClick={() => room.updateSettings({ targetSteps: st })}
                            className={`pixel-badge px-2.5 py-1 text-xs ${
                              settings.targetSteps === st
                                ? 'bg-amber-400 text-slate-950 font-bold'
                                : 'bg-slate-800 text-slate-300'
                            }`}
                          >
                            {st} ก้าว
                          </button>
                        ))}
                        <input
                          type="number"
                          min={5}
                          max={300}
                          value={settings.targetSteps}
                          onChange={(e) =>
                            room.updateSettings({ targetSteps: Number(e.target.value) || 30 })
                          }
                          aria-label="Custom target steps"
                          className="w-20 bg-[#140e24] border-2 border-[#120d1d] px-2 py-1 text-xs text-amber-300 font-bold"
                        />
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="text-slate-300">จำกัดเวลาสูงสุด (วินาที):</span>
                      <input
                        type="number"
                        min={30}
                        max={600}
                        value={settings.timeLimitSec}
                        onChange={(e) =>
                          room.updateSettings({ timeLimitSec: Number(e.target.value) || 120 })
                        }
                        className="w-24 bg-[#140e24] border-2 border-[#120d1d] px-2 py-1 text-xs text-cyan-300 font-bold text-right"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Max Players */}
              <div className="border-t-2 border-slate-700/70 pt-3 flex items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-bold text-cyan-300">จำนวนผู้เล่นสูงสุด</div>
                  <div className="text-[11px] text-slate-400">ค่าเริ่มต้น 15 (ปรับได้ 2–30)</div>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="range"
                    min={2}
                    max={30}
                    value={settings.maxPlayers}
                    onChange={(e) => room.updateSettings({ maxPlayers: Number(e.target.value) })}
                    className="w-24 accent-amber-400"
                  />
                  <span className="pixel-badge bg-[#140e24] text-amber-300 px-2.5 py-1 text-sm font-bold w-11 text-center">
                    {settings.maxPlayers}
                  </span>
                </div>
              </div>

              {/* Toggles: Mystery Mode & Items/Events */}
              <div className="border-t-2 border-slate-700/70 pt-3 space-y-2.5">
                <button
                  type="button"
                  onClick={() => room.updateSettings({ mysteryMode: !settings.mysteryMode })}
                  className={`w-full pixel-panel-dark p-2.5 flex items-center justify-between gap-3 text-left transition-colors ${
                    settings.mysteryMode ? 'border-fuchsia-400 bg-fuchsia-950/50' : ''
                  }`}
                >
                  <div className="flex items-start gap-2">
                    <EyeOff className="w-4 h-4 text-fuchsia-300 shrink-0 mt-0.5" />
                    <div>
                      <div className="text-xs font-bold text-white">โหมดลุ้นระทึก (ปิดการแสดงผลตัวละคร)</div>
                      <div className="text-[11px] text-slate-400">
                        ซ่อนตำแหน่งและอันดับทั้งจอครูและผู้เล่น รอลุ้นผลพร้อมกันตอนจบ!
                      </div>
                    </div>
                  </div>
                  <span
                    className={`pixel-badge px-2.5 py-0.5 text-xs font-thai font-bold shrink-0 ${
                      settings.mysteryMode ? 'bg-fuchsia-400 text-slate-950' : 'bg-slate-700 text-slate-300'
                    }`}
                  >
                    {settings.mysteryMode ? 'เปิด' : 'ปิด'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const next = !(settings.itemsEnabled && settings.eventsEnabled);
                    room.updateSettings({ itemsEnabled: next, eventsEnabled: next });
                  }}
                  className={`w-full pixel-panel-dark p-2.5 flex items-center justify-between gap-3 text-left transition-colors ${
                    settings.itemsEnabled ? 'border-amber-400 bg-amber-950/30' : ''
                  }`}
                >
                  <div className="flex items-start gap-2">
                    <Sparkles className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                    <div>
                      <div className="text-xs font-bold text-white">เปิด/ปิด ไอเทมและอีเวนท์สุ่ม</div>
                      <div className="text-[11px] text-slate-400">
                        คอมโบ 5 ลุ้นไอเทมแกล้งเพื่อน + อีเวนท์พิเศษระหว่างแข่ง
                      </div>
                    </div>
                  </div>
                  <span
                    className={`pixel-badge px-2.5 py-0.5 text-xs font-thai font-bold shrink-0 ${
                      settings.itemsEnabled ? 'bg-emerald-400 text-slate-950' : 'bg-slate-700 text-slate-300'
                    }`}
                  >
                    {settings.itemsEnabled ? 'เปิด' : 'ปิด'}
                  </span>
                </button>
              </div>

              {/* Start Race Button */}
              <div className="pt-1 space-y-1.5">
                <button
                  type="button"
                  disabled={connectedPlayers.length === 0}
                  onClick={() => void room.startGame()}
                  className="w-full pixel-btn bg-emerald-400 hover:bg-emerald-300 disabled:opacity-50 disabled:cursor-not-allowed text-slate-950 py-3.5 text-lg flex items-center justify-center gap-2"
                >
                  <Play className="w-5 h-5 fill-current" /> เริ่มเกม!
                </button>
                {connectedPlayers.length === 0 && (
                  <p className="text-[11px] text-center text-slate-400">
                    รอผู้เล่นเข้าร่วมอย่างน้อย 1 คน (เปิดอีกแท็บเพื่อทดสอบพร้อมกันได้)
                  </p>
                )}
              </div>
            </div>
          ) : (
            /* Player Sidebar: Live Room Settings Summary */
            <div className="pixel-panel p-4 space-y-4">
              <div className="border-b-2 border-slate-700 pb-2">
                <h2 className="font-thai font-extrabold text-base text-cyan-300">กติกาห้องนี้</h2>
                <p className="text-xs text-slate-400 mt-1">รอครูผู้สร้างห้องกดเริ่มเกม... เดินเล่นรอในสนามได้เลย!</p>
              </div>

              <div className="space-y-2.5 text-sm">
                <div className="pixel-panel-dark p-3 flex justify-between items-center">
                  <span className="text-slate-400">โหมดการพิมพ์</span>
                  <span className="font-bold text-amber-300">
                    {inputModeLabel} • {langModeLabel}
                  </span>
                </div>

                <div className="pixel-panel-dark p-3 flex justify-between items-center">
                  <span className="text-slate-400">กติกาการชนะ</span>
                  <span className="font-bold text-emerald-300">
                    {settings.winCondition === 'timer'
                      ? `จับเวลา ${settings.timeLimitSec} วิ`
                      : `เข้าเส้นชัย ${settings.targetSteps} ก้าว (สูงสุด ${settings.timeLimitSec} วิ)`}
                  </span>
                </div>

                <div className="pixel-panel-dark p-3 flex justify-between items-center">
                  <span className="text-slate-400">ไอเทม &amp; อีเวนท์สุ่ม</span>
                  <span className={`font-bold flex items-center gap-1 ${settings.itemsEnabled ? 'text-amber-300' : 'text-slate-500'}`}>
                    {settings.itemsEnabled ? (
                      <>
                        <Zap className="w-4 h-4" /> เปิดใช้งาน
                      </>
                    ) : (
                      'ปิด'
                    )}
                  </span>
                </div>

                <div className="pixel-panel-dark p-3 flex justify-between items-center">
                  <span className="text-slate-400">โหมดลุ้นระทึก</span>
                  <span className={`font-bold flex items-center gap-1 ${settings.mysteryMode ? 'text-fuchsia-300' : 'text-slate-500'}`}>
                    {settings.mysteryMode ? (
                      <>
                        <EyeOff className="w-4 h-4" /> ซ่อนอันดับลุ้นตอนจบ
                      </>
                    ) : (
                      'แสดงสนามปกติ'
                    )}
                  </span>
                </div>
              </div>

              <div className="pixel-panel-dark p-3 text-xs text-slate-300 space-y-1">
                <div className="font-bold text-amber-200">กติกาจำง่าย:</div>
                <div>• พิมพ์ผิดติดกัน 3 ครั้ง = สตั้น 2 วิ + ถอยหลัง 1 ก้าว</div>
                <div>• พิมพ์ถูกติดกัน 5 คำ = ลุ้นไอเทม 50% (กด Tab เพื่อใช้)</div>
                <div>• ลืมสลับภาษาไทย/อังกฤษ เตือนฟรีครั้งแรกไม่นับผิด!</div>
              </div>
            </div>
          )}
        </aside>
      </div>

      {!isHost && (
        <CharacterPickerModal
          open={charModalOpen && status === 'lobby'}
          currentCharacterId={session.characterId}
          currentPlayerName={session.playerName}
          onClose={() => setCharModalOpen(false)}
          onConfirm={(newCharId, newName) => room.changeCharacter(newCharId, newName)}
        />
      )}

      <RealtimeDebugBadge
        wsStatus={room.wsStatus}
        rxCount={room.rxCount}
        hostConnected={room.hostConnected}
        isHost={isHost}
      />
    </div>
  );
};
