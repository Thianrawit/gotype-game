import React, { useEffect, useState } from 'react';
import { Check, Sparkles, X } from 'lucide-react';
import { CHARACTERS, CHARACTER_CATEGORIES, getCharacterById } from '../data/characters';
import type { CharacterCategory, SpriteAnimState } from '../types/game';
import { CategoryIcon } from './GameIcons';
import { PixelSprite } from './PixelSprite';

interface CharacterPickerModalProps {
  open: boolean;
  currentCharacterId: string;
  currentPlayerName: string;
  onClose: () => void;
  onConfirm: (
    newCharId: string,
    newName: string
  ) => Promise<{ ok: boolean; cooldownRemainingMs?: number; error?: string }>;
}

export const CharacterPickerModal: React.FC<CharacterPickerModalProps> = ({
  open,
  currentCharacterId,
  currentPlayerName,
  onClose,
  onConfirm,
}) => {
  const [selectedCharId, setSelectedCharId] = useState<string>(currentCharacterId);
  const [draftName, setDraftName] = useState<string>(currentPlayerName);
  const [selectedCategory, setSelectedCategory] = useState<CharacterCategory>(
    () => getCharacterById(currentCharacterId).category
  );
  const [previewState, setPreviewState] = useState<SpriteAnimState>('run');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [saving, setSaving] = useState<boolean>(false);

  // Sync draft state whenever modal opens
  useEffect(() => {
    if (!open) return;
    setSelectedCharId(currentCharacterId);
    setDraftName(currentPlayerName);
    setSelectedCategory(getCharacterById(currentCharacterId).category);
    setPreviewState('run');
    setFeedback(null);
  }, [open, currentCharacterId, currentPlayerName]);

  // Allow Escape key to close cleanly
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const activeChar = getCharacterById(selectedCharId);

  const handleConfirm = async () => {
    if (saving) return;
    const trimmed = draftName.trim().slice(0, 18);
    if (!trimmed) {
      setFeedback('กรุณากรอกชื่อผู้เล่นก่อนกดยืนยัน');
      return;
    }
    if (selectedCharId === currentCharacterId && trimmed === currentPlayerName) {
      onClose();
      return;
    }
    setSaving(true);
    setFeedback(null);
    const res = await onConfirm(selectedCharId, trimmed);
    setSaving(false);
    if (!res.ok) {
      if (res.error) {
        setFeedback(res.error);
      } else if (res.cooldownRemainingMs) {
        setFeedback(`รอสักครู่ (${(res.cooldownRemainingMs / 1000).toFixed(1)} วิ) ก่อนเปลี่ยนอีกครั้ง`);
      }
      return;
    }
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm p-3 sm:p-4 flex items-center justify-center"
      onClick={onClose}
    >
      <div
        className="pixel-panel w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 sm:px-5 py-3 border-b-4 border-[#120d1d] bg-[#1e1633] flex items-center justify-between gap-3">
          <h2 className="font-thai font-extrabold text-base sm:text-lg text-amber-300 flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-amber-300" /> เปลี่ยนตัวละครและชื่อ ({CHARACTERS.length} ตัว)
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="pixel-badge bg-rose-500 hover:bg-rose-400 text-white p-1.5"
            aria-label="ปิด"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 grid grid-cols-1 lg:grid-cols-12 gap-5 overflow-y-auto">
          {/* Left: Display Name Input + Live Animated Preview */}
          <div className="lg:col-span-5 flex flex-col gap-3">
            <div className="space-y-1">
              <label className="text-xs font-bold text-amber-200 block">
                ชื่อผู้เล่น (แสดงบนสนามแข่ง)
              </label>
              <input
                type="text"
                value={draftName}
                onChange={(e) => setDraftName(e.target.value.slice(0, 18))}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void handleConfirm();
                  }
                }}
                placeholder="กรอกชื่อผู้เล่น..."
                maxLength={18}
                className="w-full bg-[#140e24] border-4 border-[#120d1d] focus:border-cyan-400 text-white px-3 py-2 text-base font-bold outline-none"
              />
            </div>

            <div className="pixel-panel-dark p-4 flex flex-col items-center gap-2.5">
              <div className="text-xs font-bold text-cyan-300">ตัวอย่างตัวละคร</div>
              <div className="w-full py-3.5 flex flex-col items-center justify-center bg-[#23193f] border-2 border-[#120d1d]">
                <PixelSprite characterId={selectedCharId} state={previewState} size={100} />
                <div className="mt-2 font-bold text-base text-amber-300 text-center">{activeChar.name}</div>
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

            {feedback && (
              <div className="pixel-panel-dark border-amber-400 bg-amber-950/60 px-3 py-2 text-xs text-amber-200 font-bold text-center">
                {feedback}
              </div>
            )}

            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 pixel-btn bg-slate-700 hover:bg-slate-600 text-white py-2.5 text-sm"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                disabled={saving || !draftName.trim()}
                onClick={() => void handleConfirm()}
                className="flex-1 pixel-btn bg-emerald-400 hover:bg-emerald-300 disabled:opacity-50 text-slate-950 py-2.5 text-sm flex items-center justify-center gap-1.5"
              >
                <Check className="w-4 h-4" /> ยืนยัน
              </button>
            </div>
          </div>

          {/* Right: Categorized Scrollable Character Grid (max-h-[55vh] for 1366x768) */}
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

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 max-h-[55vh] overflow-y-auto pr-1">
              {CHARACTERS.filter((c) => c.category === selectedCategory).map((char) => {
                const selected = char.id === selectedCharId;
                return (
                  <button
                    key={char.id}
                    type="button"
                    onClick={() => setSelectedCharId(char.id)}
                    className={`p-2.5 border-4 border-[#120d1d] flex flex-col items-center gap-1.5 transition-transform hover:-translate-y-0.5 ${
                      selected
                        ? 'bg-indigo-700 ring-2 ring-amber-300 shadow-pixel'
                        : 'bg-[#17112a] hover:bg-[#231b3d]'
                    }`}
                  >
                    <PixelSprite
                      characterId={char.id}
                      state={selected ? 'run' : 'idle'}
                      size={60}
                    />
                    <span className="text-xs font-bold text-center leading-tight">{char.name}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
