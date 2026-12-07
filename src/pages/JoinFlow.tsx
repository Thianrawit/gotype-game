import React, { useState } from 'react';
import { AlertTriangle, ArrowLeft, ArrowRight, CheckCircle2, Loader2, Sparkles, Users } from 'lucide-react';
import { CHARACTERS, CHARACTER_CATEGORIES, getCharacterById } from '../data/characters';
import { CategoryIcon } from '../components/GameIcons';
import { PixelSprite } from '../components/PixelSprite';
import { verifyRoomCode, type RoomVerifyResult } from '../hooks/useRoom';
import type { CharacterCategory, SpriteAnimState } from '../types/game';

interface JoinFlowProps {
  onBack: () => void;
  onJoinRoom: (roomCode: string, playerName: string, characterId: string) => Promise<void>;
}

export const JoinFlow: React.FC<JoinFlowProps> = ({ onBack, onJoinRoom }) => {
  const [step, setStep] = useState<1 | 2>(1);
  const [roomCode, setRoomCode] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [verifiedInfo, setVerifiedInfo] = useState<RoomVerifyResult | null>(null);

  const [playerName, setPlayerName] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<CharacterCategory>('boy');
  const [selectedCharId, setSelectedCharId] = useState<string>('boy_student');
  const [previewState, setPreviewState] = useState<SpriteAnimState>('run');
  const [joining, setJoining] = useState(false);

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const cleaned = roomCode.trim().toUpperCase();
    if (cleaned.length < 4 || cleaned.length > 6) {
      setError('กรุณากรอกรหัสห้อง 4–6 ตัวอักษร');
      return;
    }
    setVerifying(true);
    const res = await verifyRoomCode(cleaned);
    setVerifying(false);
    if (!res.ok) {
      setError(res.error ?? 'ไม่พบห้องนี้');
      return;
    }
    setRoomCode(cleaned);
    setVerifiedInfo(res);
    setStep(2);
  };

  const handleConfirmJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmedName = playerName.trim();
    if (!trimmedName) {
      setError('กรุณากรอกชื่อผู้เล่นก่อนเข้าห้อง');
      return;
    }
    setJoining(true);
    await onJoinRoom(roomCode, trimmedName.slice(0, 18), selectedCharId);
    setJoining(false);
  };

  const activeChar = getCharacterById(selectedCharId);

  return (
    <div className="min-h-screen p-4 md:p-6 flex items-center justify-center retro-grid">
      <div className="w-full max-w-4xl pixel-panel p-5 md:p-7 space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b-4 border-[#120d1d] pb-4">
          <button
            type="button"
            onClick={() => (step === 2 ? setStep(1) : onBack())}
            className="pixel-btn bg-slate-700 hover:bg-slate-600 text-white px-3 py-1.5 text-xs flex items-center gap-1.5"
          >
            <ArrowLeft className="w-4 h-4" /> ย้อนกลับ
          </button>
          <div className="font-thai font-extrabold text-base sm:text-lg text-amber-300">
            เข้าร่วมห้อง — ขั้นตอนที่ {step}/2
          </div>
          <div className="text-xs font-bold text-cyan-300">
            {step === 2 ? (
              <span>
                รหัสห้อง:{' '}
                <span className="font-prompt font-bold tracking-[0.2em] text-amber-300">
                  {roomCode}
                </span>
              </span>
            ) : (
              'พร้อมแล้ว'
            )}
          </div>
        </div>

        {error && (
          <div className="pixel-panel-dark border-rose-500 bg-rose-950/70 p-3 text-rose-200 text-sm font-bold flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 text-rose-400" />
            <span>{error}</span>
          </div>
        )}

        {step === 1 ? (
          <form onSubmit={handleVerify} className="max-w-md mx-auto py-6 space-y-5 text-center">
            <div className="space-y-1">
              <h2 className="text-2xl font-extrabold text-white">ใส่รหัสห้องแข่ง</h2>
              <p className="text-sm text-slate-300">ขอรหัสห้อง 4–6 ตัวอักษรจากหน้าจอครูผู้สร้างห้อง</p>
            </div>

            <input
              type="text"
              value={roomCode}
              onChange={(e) => setRoomCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))}
              placeholder="ABC23"
              autoFocus
              maxLength={6}
              className="w-full text-center font-prompt font-bold text-4xl tracking-[0.2em] uppercase bg-[#140e24] border-4 border-[#120d1d] focus:border-amber-400 text-amber-300 px-4 py-4 outline-none"
            />

            <button
              type="submit"
              disabled={verifying || roomCode.trim().length < 4}
              className="w-full pixel-btn bg-emerald-400 hover:bg-emerald-300 disabled:opacity-50 text-slate-950 py-3.5 text-lg flex items-center justify-center gap-2"
            >
              {verifying ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" /> กำลังตรวจสอบห้อง...
                </>
              ) : (
                <>
                  ตรวจสอบห้อง <ArrowRight className="w-5 h-5" />
                </>
              )}
            </button>
          </form>
        ) : (
          <form onSubmit={handleConfirmJoin} className="space-y-6">
            {/* Verified Room Info Strip */}
            {verifiedInfo && (
              <div className="pixel-panel-dark p-3 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
                <span className="text-emerald-300 font-bold flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" /> พบห้อง{' '}
                  <span className="font-prompt font-bold tracking-[0.2em] text-amber-300">
                    {roomCode}
                  </span>{' '}
                  แล้ว!
                </span>
                <span className="text-slate-300 flex items-center gap-1.5">
                  <Users className="w-4 h-4 text-cyan-300" /> ผู้เล่นปัจจุบัน {verifiedInfo.playerCount ?? 0}/
                  {verifiedInfo.maxPlayers ?? 15} คน
                </span>
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Left: Name + Live Character Preview */}
              <div className="lg:col-span-5 space-y-4">
                <div className="space-y-1.5">
                  <label className="text-sm font-bold text-amber-200 block">
                    ชื่อผู้เล่น (แสดงบนสนามแข่ง)
                  </label>
                  <input
                    type="text"
                    value={playerName}
                    onChange={(e) => setPlayerName(e.target.value.slice(0, 18))}
                    placeholder="เช่น น้องมินนี่, พี่บอส..."
                    autoFocus
                    maxLength={18}
                    className="w-full bg-[#140e24] border-4 border-[#120d1d] focus:border-cyan-400 text-white px-4 py-3 text-lg font-bold outline-none"
                  />
                </div>

                {/* Live Animated Preview Stage */}
                <div className="pixel-panel-dark p-5 flex flex-col items-center gap-3 relative overflow-hidden">
                  <div className="text-xs font-bold text-cyan-300">ตัวอย่างตัวละคร</div>
                  <div className="w-full py-4 flex flex-col items-center justify-center bg-[#23193f] border-2 border-[#120d1d]">
                    <PixelSprite characterId={selectedCharId} state={previewState} size={108} />
                    <div className="mt-2 font-bold text-lg text-amber-300">{activeChar.name}</div>
                    <div className="text-xs text-slate-400">หมวด{activeChar.categoryLabel}</div>
                  </div>
                  <div className="flex gap-2">
                    {(
                      [
                        { state: 'run' as SpriteAnimState, label: 'วิ่ง' },
                        { state: 'idle' as SpriteAnimState, label: 'ยืน' },
                        { state: 'celebrate' as SpriteAnimState, label: 'ดีใจ' },
                      ] as const
                    ).map((item) => (
                      <button
                        key={item.state}
                        type="button"
                        onClick={() => setPreviewState(item.state)}
                        className={`pixel-badge px-3 py-1 text-xs font-thai ${
                          previewState === item.state
                            ? 'bg-amber-400 text-slate-950 font-bold'
                            : 'bg-slate-800 text-slate-300'
                        }`}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={joining || !playerName.trim()}
                  className="w-full pixel-btn bg-amber-400 hover:bg-amber-300 disabled:opacity-50 text-slate-950 py-3.5 text-lg flex items-center justify-center gap-2"
                >
                  {joining ? (
                    <>
                      <Loader2 className="w-5 h-5 animate-spin" /> กำลังเข้าห้องรอแข่ง...
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-5 h-5" /> เข้าสู่ห้องรอแข่ง!
                    </>
                  )}
                </button>
              </div>

              {/* Right: 21 Character Picker Grouped by Category */}
              <div className="lg:col-span-7 space-y-3">
                <div className="flex flex-wrap gap-2">
                  {CHARACTER_CATEGORIES.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setSelectedCategory(cat.id)}
                      className={`pixel-btn px-3 py-1.5 text-xs flex items-center gap-1.5 ${
                        selectedCategory === cat.id
                          ? 'bg-cyan-400 text-slate-950'
                          : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                      }`}
                    >
                      <CategoryIcon category={cat.id} className="w-3.5 h-3.5" />
                      <span>{cat.label}</span>
                      <span className="opacity-70">
                        ({CHARACTERS.filter((c) => c.category === cat.id).length})
                      </span>
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 max-h-[360px] overflow-y-auto pr-1">
                  {CHARACTERS.filter((c) => c.category === selectedCategory).map((char) => {
                    const selected = char.id === selectedCharId;
                    return (
                      <button
                        key={char.id}
                        type="button"
                        onClick={() => setSelectedCharId(char.id)}
                        className={`p-3 border-4 border-[#120d1d] flex flex-col items-center gap-1.5 transition-transform hover:-translate-y-0.5 ${
                          selected
                            ? 'bg-indigo-700 ring-2 ring-amber-300 shadow-pixel'
                            : 'bg-[#17112a] hover:bg-[#231b3d]'
                        }`}
                      >
                        <PixelSprite
                          characterId={char.id}
                          state={selected ? 'run' : 'idle'}
                          size={64}
                        />
                        <span className="text-xs font-bold text-center leading-tight">
                          {char.name}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
