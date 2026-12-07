import type { PromptItem, PromptKind, PromptLanguage, TypingModeConfig } from '../types/game';
import { createSeededRng, pickSeeded } from '../utils/seededRandom';

export const THAI_SINGLE_KEYS: readonly string[] = [
  'ก', 'ข', 'ค', 'ฆ', 'ง', 'จ', 'ฉ', 'ช', 'ซ', 'ฌ',
  'ญ', 'ฎ', 'ฏ', 'ฐ', 'ฑ', 'ฒ', 'ณ', 'ด', 'ต', 'ถ',
  'ท', 'ธ', 'น', 'บ', 'ป', 'ผ', 'ฝ', 'พ', 'ฟ', 'ภ',
  'ม', 'ย', 'ร', 'ล', 'ว', 'ศ', 'ษ', 'ส', 'ห', 'ฬ',
  'อ', 'ฮ', 'ะ', 'า', 'ำ', 'เ', 'แ', 'โ', 'ไ', 'ใ',
];

export const EN_SINGLE_KEYS: readonly string[] = [
  'a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j',
  'k', 'l', 'm', 'n', 'o', 'p', 'q', 'r', 's', 't',
  'u', 'v', 'w', 'x', 'y', 'z',
];

// 140+ student-friendly Thai words (NFC-normalized)
export const THAI_WORDS: readonly string[] = Array.from(
  new Set(
    [
      'นักเรียน', 'โรงเรียน', 'สวดมนต์', 'คอมพิวเตอร์', 'กระดานดำ',
      'ห้องเรียน', 'ห้องสมุด', 'ครูใหญ่', 'คุณครู', 'การบ้าน',
      'หนังสือ', 'สมุดโน้ต', 'ดินสอ', 'ปากกา', 'ยางลบ',
      'ไม้บรรทัด', 'กระเป๋า', 'เก้าอี้', 'โต๊ะเรียน', 'โรงอาหาร',
      'สนามบอล', 'วิชาเลข', 'ภาษาไทย', 'วิทย์', 'ดนตรี',
      'ศิลปะ', 'พละศึกษา', 'เข้าแถว', 'เคารพธง', 'พักเที่ยง',
      'เพื่อนรัก', 'หัวหน้า', 'สอบปลายภาค', 'คะแนนเต็ม', 'รางวัล',
      'เหรียญทอง', 'ถ้วยรางวัล', 'วิ่งแข่ง', 'กระโดด', 'ว่ายน้ำ',
      'ฟุตบอล', 'บาสเกตบอล', 'แบดมินตัน', 'ปิงปอง', 'จักรยาน',
      'แป้นพิมพ์', 'หน้าจอ', 'เมาส์', 'อินเทอร์เน็ต', 'โปรแกรม',
      'หุ่นยนต์', 'เกมออนไลน์', 'พิกเซล', 'ลำโพง', 'หูฟัง',
      'ข้าวผัด', 'ข้าวมันไก่', 'ก๋วยเตี๋ยว', 'ส้มตำ', 'หมูปิ้ง',
      'ไข่เจียว', 'ชาเขียว', 'ชานมไข่มุก', 'ไอศกรีม', 'ขนมปัง',
      'มะม่วง', 'แตงโม', 'กล้วยหอม', 'สตรอว์เบอร์รี', 'สับปะรด',
      'ทุเรียน', 'มังคุด', 'ลำไย', 'มะพร้าว', 'ส้มโอ',
      'แมวส้ม', 'หมาชิบะ', 'คาปิบาร่า', 'เป็ดเหลือง', 'ฮิปโปแคระ',
      'กระต่าย', 'แพนด้า', 'เพนกวิน', 'โลมา', 'ฉลาม',
      'ไดโนเสาร์', 'มังกร', 'ผีเสื้อ', 'เต่าทอง', 'นกฮูก',
      'ภูเขา', 'ทะเล', 'น้ำตก', 'ชายหาด', 'ป่าไม้',
      'ดวงอาทิตย์', 'ดวงจันทร์', 'ดวงดาว', 'สายรุ้ง', 'ก้อนเมฆ',
      'ฝนตก', 'แดดออก', 'ลมหนาว', 'ดอกไม้', 'ต้นไม้',
      'ความสุข', 'ความฝัน', 'ความหวัง', 'รอยยิ้ม', 'หัวเราะ',
      'ตั้งใจ', 'ขยัน', 'อดทน', 'สามัคคี', 'น้ำใจ',
      'ผจญภัย', 'เวทมนตร์', 'ปราสาท', 'อัศวิน', 'นินจา',
      'พ่อครัว', 'นักบิน', 'คุณหมอ', 'นักร้อง', 'ไอดอล',
      'แม่มดน้อย', 'ซานต้า', 'เรนเดียร์', 'โครงกระดูก', 'ซอมบี้',
      'วันจันทร์', 'วันศุกร์', 'วันหยุด', 'ปิดเทอม', 'เปิดเทอม',
      'นาฬิกา', 'ปฏิทิน', 'โทรศัพท์', 'กล้องถ่ายรูป', 'รถไฟฟ้า',
      'เครื่องบิน', 'จรวด', 'อวกาศ', 'กาแล็กซี', 'ดาวอังคาร',
    ].map((w) => w.normalize('NFC'))
  )
);

// 140+ short student-friendly English words
export const EN_WORDS: readonly string[] = Array.from(
  new Set([
    'school', 'class', 'teacher', 'student', 'pencil',
    'eraser', 'ruler', 'notebook', 'library', 'homework',
    'science', 'music', 'history', 'english', 'coding',
    'pixel', 'arcade', 'winner', 'runner', 'typing',
    'keyboard', 'screen', 'mouse', 'laptop', 'robot',
    'rocket', 'planet', 'galaxy', 'comet', 'meteor',
    'castle', 'knight', 'wizard', 'ninja', 'dragon',
    'magic', 'shield', 'sword', 'potion', 'quest',
    'apple', 'banana', 'mango', 'orange', 'melon',
    'grape', 'peach', 'berry', 'lemon', 'cherry',
    'pizza', 'burger', 'noodle', 'ramen', 'sushi',
    'cookie', 'donuts', 'coffee', 'matcha', 'honey',
    'panda', 'tiger', 'shiba', 'kitten', 'puppy',
    'duck', 'hippo', 'otter', 'rabbit', 'fox',
    'whale', 'shark', 'eagle', 'owl', 'koala',
    'forest', 'river', 'ocean', 'island', 'beach',
    'cloud', 'rainbow', 'sunset', 'winter', 'summer',
    'spring', 'autumn', 'thunder', 'breeze', 'flower',
    'soccer', 'tennis', 'boxing', 'sprint', 'medal',
    'trophy', 'champion', 'speed', 'turbo', 'boost',
    'happy', 'smile', 'laugh', 'brave', 'smart',
    'focus', 'energy', 'dream', 'shine', 'spark',
    'guitar', 'piano', 'violin', 'drums', 'melody',
    'camera', 'cinema', 'ticket', 'train', 'subway',
    'bridge', 'tower', 'market', 'garden', 'village',
    'zombie', 'santa', 'ghost', 'cookie', 'candy',
    'cheese', 'butter', 'pepper', 'sugar', 'toast',
    'jacket', 'helmet', 'sneaker', 'glasses', 'scarf',
    'clock', 'watch', 'compass', 'anchor', 'beacon',
  ])
);

/**
 * Deterministically generate an array of prompts from a Host seed and typing mode.
 * Safe to call with larger `count` at any time — prefix [0..N-1] is always identical.
 */
export function generatePromptSequence(
  seed: string | number,
  config: TypingModeConfig,
  count: number
): PromptItem[] {
  const rng = createSeededRng(`${seed}:${config.inputMode}:${config.languageMode}`);
  const result: PromptItem[] = [];
  let prevText = '';

  for (let i = 0; i < count; i++) {
    const lang: PromptLanguage =
      config.languageMode === 'mixed'
        ? rng() < 0.5
          ? 'th'
          : 'en'
        : config.languageMode;

    const kind: PromptKind =
      config.inputMode === 'mixed'
        ? rng() < 0.42
          ? 'single_key'
          : 'word'
        : config.inputMode;

    const pool =
      kind === 'single_key'
        ? lang === 'th'
          ? THAI_SINGLE_KEYS
          : EN_SINGLE_KEYS
        : lang === 'th'
          ? THAI_WORDS
          : EN_WORDS;

    let text = pickSeeded(rng, pool);
    // Avoid immediate duplicate back-to-back prompt
    if (text === prevText && pool.length > 1) {
      text = pickSeeded(rng, pool);
    }
    prevText = text;

    result.push({
      index: i,
      text: text.normalize('NFC'),
      lang,
      kind,
    });
  }

  return result;
}
