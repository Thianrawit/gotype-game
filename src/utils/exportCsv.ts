import type { RankingEntry, RoomSettings } from '../types/game';

const INPUT_LABELS: Record<RoomSettings['inputMode'], string> = {
  single_key: 'ทีละตัว',
  word: 'พิมพ์คำ',
  mixed: 'ผสม',
};

const LANG_LABELS: Record<RoomSettings['languageMode'], string> = {
  th: 'ไทย',
  en: 'อังกฤษ',
  mixed: 'ไทย+อังกฤษ',
};

function escapeCsvCell(val: string | number): string {
  const str = String(val);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function formatModeSummary(settings: RoomSettings): string {
  const raceLabel =
    settings.winCondition === 'distance'
      ? `เข้าเส้นชัย ${settings.targetSteps} ก้าว`
      : `จับเวลา ${settings.timeLimitSec} วิ`;
  return `${INPUT_LABELS[settings.inputMode]} (${LANG_LABELS[settings.languageMode]}) - ${raceLabel}`;
}

/**
 * Generates UTF-8 with BOM CSV string so Microsoft Excel opens Thai player names cleanly.
 * Columns: อันดับ,ชื่อผู้เล่น,โหมดที่เล่น,ระยะก้าว,เวลา(วินาที),Net WPM,จำนวนครั้งที่ผิด
 */
export function buildResultsCsv(rankings: RankingEntry[], settings: RoomSettings): string {
  const header = ['อันดับ', 'ชื่อผู้เล่น', 'โหมดที่เล่น', 'ระยะก้าว', 'เวลา(วินาที)', 'Net WPM', 'จำนวนครั้งที่ผิด'];
  const modeStr = formatModeSummary(settings);

  const rows = rankings.map((r) => [
    r.rank,
    r.name,
    modeStr,
    r.steps,
    r.elapsedSec.toFixed(1),
    r.wpm,
    r.totalErrors,
  ]);

  const lines = [header, ...rows].map((row) => row.map(escapeCsvCell).join(','));
  // Prepend UTF-8 BOM (\uFEFF) per skill.md
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}

export function downloadResultsCsv(
  rankings: RankingEntry[],
  settings: RoomSettings,
  roomCode: string
): void {
  const csv = buildResultsCsv(rankings, settings);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);

  const now = new Date();
  const stamp = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
    '_',
    String(now.getHours()).padStart(2, '0'),
    String(now.getMinutes()).padStart(2, '0'),
  ].join('');

  const link = document.createElement('a');
  link.href = url;
  link.download = `GoType_${roomCode}_${stamp}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
