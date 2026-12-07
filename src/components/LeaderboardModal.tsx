import React from 'react';
import { Trophy, X } from 'lucide-react';
import { RankMedalIcon } from './GameIcons';
import { PixelSprite } from './PixelSprite';
import type { RankingEntry } from '../types/game';

interface LeaderboardModalProps {
  open: boolean;
  onClose: () => void;
  rankings: RankingEntry[];
  currentPlayerId: string | null;
}

export const LeaderboardModal: React.FC<LeaderboardModalProps> = ({
  open,
  onClose,
  rankings,
  currentPlayerId,
}) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm p-4 flex items-center justify-center"
      onClick={onClose}
    >
      <div
        className="pixel-panel w-full max-w-3xl max-h-[86vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-3.5 border-b-4 border-[#120d1d] bg-[#1e1633] flex items-center justify-between gap-3">
          <h2 className="font-thai font-extrabold text-base sm:text-lg text-amber-300 flex items-center gap-2">
            <Trophy className="w-5 h-5 text-amber-300" /> ตารางสรุปผลคะแนนทั้งหมด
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

        <div className="overflow-y-auto p-4">
          <table className="w-full text-left border-collapse text-xs sm:text-sm">
            <thead>
              <tr className="border-b-2 border-slate-700 text-cyan-300 font-bold">
                <th className="py-2 px-2">อันดับ</th>
                <th className="py-2 px-2">ผู้เล่น</th>
                <th className="py-2 px-2 text-right">ก้าว</th>
                <th className="py-2 px-2 text-right">เวลา (วิ)</th>
                <th className="py-2 px-2 text-right">ความเร็ว (WPM)</th>
                <th className="py-2 px-2 text-right">พิมพ์ผิด (ครั้ง)</th>
              </tr>
            </thead>
            <tbody>
              {rankings.map((entry) => {
                const isMe = entry.playerId === currentPlayerId;
                return (
                  <tr
                    key={entry.playerId}
                    className={`border-b border-slate-800/80 ${
                      isMe
                        ? 'bg-amber-400/20 text-amber-100 font-extrabold ring-1 ring-inset ring-amber-400'
                        : 'hover:bg-slate-800/40'
                    }`}
                  >
                    <td className="py-2 px-2 font-prompt font-bold text-xs">
                      <span className="inline-flex items-center gap-1">
                        <RankMedalIcon rank={entry.rank} className="w-4 h-4" />
                        <span>#{entry.rank}</span>
                      </span>
                    </td>
                    <td className="py-2 px-2">
                      <div className="flex items-center gap-2">
                        <PixelSprite
                          characterId={entry.characterId}
                          state={entry.rank === 1 ? 'celebrate' : 'idle'}
                          size={34}
                        />
                        <span>
                          {entry.name}
                          {isMe && (
                            <span className="ml-1.5 pixel-badge bg-amber-400 text-slate-950 px-1.5 py-0.5 text-[10px] font-thai font-bold">
                              คุณ
                            </span>
                          )}
                        </span>
                      </div>
                    </td>
                    <td className="py-2 px-2 text-right text-emerald-300 font-bold">{entry.steps}</td>
                    <td className="py-2 px-2 text-right text-slate-200">{entry.elapsedSec.toFixed(1)}s</td>
                    <td className="py-2 px-2 text-right text-cyan-300 font-bold">{entry.wpm}</td>
                    <td className="py-2 px-2 text-right text-rose-300">{entry.totalErrors}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="px-5 py-3 border-t-4 border-[#120d1d] bg-[#1e1633] flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="pixel-btn bg-amber-400 hover:bg-amber-300 text-slate-950 px-5 py-2 text-sm"
          >
            ปิดหน้าต่าง
          </button>
        </div>
      </div>
    </div>
  );
};
