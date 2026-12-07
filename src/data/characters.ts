import type { CharacterCategory, CharacterDef } from '../types/game';

export const CHARACTER_CATEGORIES: { id: CharacterCategory; label: string }[] = [
  { id: 'boy', label: 'ชาย' },
  { id: 'girl', label: 'หญิง' },
  { id: 'pet', label: 'สัตว์' },
  { id: 'special', label: 'พิเศษ' },
];

export const CHARACTERS: CharacterDef[] = [
  // ชาย (5)
  { id: 'boy_student', name: 'นักเรียนชาย', category: 'boy', categoryLabel: 'ชาย', spriteUrl: '/sprites/boy_student.png', accentColor: '#3b82f6' },
  { id: 'boy_nerd', name: 'เด็กแว่นเนิร์ด', category: 'boy', categoryLabel: 'ชาย', spriteUrl: '/sprites/boy_nerd.png', accentColor: '#10b981' },
  { id: 'boy_soccer', name: 'นักบอล', category: 'boy', categoryLabel: 'ชาย', spriteUrl: '/sprites/boy_soccer.png', accentColor: '#ef4444' },
  { id: 'boy_chef', name: 'พ่อครัว', category: 'boy', categoryLabel: 'ชาย', spriteUrl: '/sprites/boy_chef.png', accentColor: '#f59e0b' },
  { id: 'boy_ninja', name: 'นินจา', category: 'boy', categoryLabel: 'ชาย', spriteUrl: '/sprites/boy_ninja.png', accentColor: '#6366f1' },

  // หญิง (5)
  { id: 'girl_student', name: 'นักเรียนหญิง', category: 'girl', categoryLabel: 'หญิง', spriteUrl: '/sprites/girl_student.png', accentColor: '#60a5fa' },
  { id: 'girl_idol', name: 'ไอดอล', category: 'girl', categoryLabel: 'หญิง', spriteUrl: '/sprites/girl_idol.png', accentColor: '#ec4899' },
  { id: 'girl_witch', name: 'แม่มดน้อย', category: 'girl', categoryLabel: 'หญิง', spriteUrl: '/sprites/girl_witch.png', accentColor: '#a855f7' },
  { id: 'girl_athlete', name: 'นักกีฬาหญิง', category: 'girl', categoryLabel: 'หญิง', spriteUrl: '/sprites/girl_athlete.png', accentColor: '#14b8a6' },
  { id: 'girl_cat', name: 'สาวหูแมว', category: 'girl', categoryLabel: 'หญิง', spriteUrl: '/sprites/girl_cat.png', accentColor: '#f97316' },

  // สัตว์ (5)
  { id: 'pet_cat', name: 'แมวส้ม', category: 'pet', categoryLabel: 'สัตว์', spriteUrl: '/sprites/pet_cat.png', accentColor: '#fb923c' },
  { id: 'pet_shiba', name: 'หมาชิบะ', category: 'pet', categoryLabel: 'สัตว์', spriteUrl: '/sprites/pet_shiba.png', accentColor: '#eab308' },
  { id: 'pet_capybara', name: 'คาปิบาร่า', category: 'pet', categoryLabel: 'สัตว์', spriteUrl: '/sprites/pet_capybara.png', accentColor: '#a16207' },
  { id: 'pet_duck', name: 'เป็ดเหลือง', category: 'pet', categoryLabel: 'สัตว์', spriteUrl: '/sprites/pet_duck.png', accentColor: '#facc15' },
  { id: 'pet_hippo', name: 'ฮิปโปแคระ', category: 'pet', categoryLabel: 'สัตว์', spriteUrl: '/sprites/pet_hippo.png', accentColor: '#f472b6' },

  // พิเศษ (14)
  { id: 'sp_skeleton', name: 'โครงกระดูก', category: 'special', categoryLabel: 'พิเศษ', spriteUrl: '/sprites/sp_skeleton.png', accentColor: '#cbd5e1' },
  { id: 'sp_zombie_m', name: 'ซอมบี้ชาย', category: 'special', categoryLabel: 'พิเศษ', spriteUrl: '/sprites/sp_zombie_m.png', accentColor: '#84cc16' },
  { id: 'sp_zombie_f', name: 'ซอมบี้หญิง', category: 'special', categoryLabel: 'พิเศษ', spriteUrl: '/sprites/sp_zombie_f.png', accentColor: '#34d399' },
  { id: 'sp_santa', name: 'ซานต้า', category: 'special', categoryLabel: 'พิเศษ', spriteUrl: '/sprites/sp_santa.png', accentColor: '#dc2626' },
  { id: 'sp_reindeer', name: 'กวางเรนเดียร์ยืน 2 ขา', category: 'special', categoryLabel: 'พิเศษ', spriteUrl: '/sprites/sp_reindeer.png', accentColor: '#b45309' },
  { id: 'sp_monk', name: 'พระ', category: 'special', categoryLabel: 'พิเศษ', spriteUrl: '/sprites/sp_monk.png', accentColor: '#f97316' },
  { id: 'sp_nun', name: 'แม่ชี', category: 'special', categoryLabel: 'พิเศษ', spriteUrl: '/sprites/sp_nun.png', accentColor: '#f8fafc' },
  { id: 'sp_tungtung', name: 'ทุงทุงซาฮัว', category: 'special', categoryLabel: 'พิเศษ', spriteUrl: '/sprites/sp_tungtung.png', accentColor: '#a46b3e' },
  { id: 'sp_tralalero', name: 'ทาราเรโรทาทาร่า', category: 'special', categoryLabel: 'พิเศษ', spriteUrl: '/sprites/sp_tralalero.png', accentColor: '#3b82f6' },
  { id: 'sp_roblox_m', name: 'โรบล็อคชาย', category: 'special', categoryLabel: 'พิเศษ', spriteUrl: '/sprites/sp_roblox_m.png', accentColor: '#facc15' },
  { id: 'sp_roblox_f', name: 'โรบล็อคหญิง', category: 'special', categoryLabel: 'พิเศษ', spriteUrl: '/sprites/sp_roblox_f.png', accentColor: '#ec4899' },
  { id: 'sp_ronaldo', name: 'โรนัลโด้', category: 'special', categoryLabel: 'พิเศษ', spriteUrl: '/sprites/sp_ronaldo.png', accentColor: '#dc2626' },
  { id: 'sp_messi', name: 'แมสซี', category: 'special', categoryLabel: 'พิเศษ', spriteUrl: '/sprites/sp_messi.png', accentColor: '#38bdf8' },
  { id: 'sp_67man', name: '67แมน', category: 'special', categoryLabel: 'พิเศษ', spriteUrl: '/sprites/sp_67man.png', accentColor: '#22d3ee' },
];

export const CHARACTER_MAP: Record<string, CharacterDef> = Object.fromEntries(
  CHARACTERS.map((c) => [c.id, c])
);

export function getCharacterById(id: string): CharacterDef {
  return CHARACTER_MAP[id] ?? CHARACTERS[0];
}
