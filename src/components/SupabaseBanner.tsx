import React from 'react';
import { AlertTriangle } from 'lucide-react';
import { isSupabaseConfigured } from '../lib/supabase';

export const SupabaseBanner: React.FC = () => {
  if (isSupabaseConfigured) return null;
  return (
    <div className="pixel-panel bg-amber-500/20 border-amber-400 p-3 text-amber-100 text-xs sm:text-sm flex items-start gap-3">
      <AlertTriangle className="w-5 h-5 text-amber-300 shrink-0 mt-0.5" />
      <div className="space-y-1">
        <div className="font-bold text-amber-300">ยังไม่ได้ตั้งค่า Supabase Realtime (.env)</div>
        <p className="text-amber-100/90">
          กรุณาใส่ <code className="bg-black/40 px-1.5 py-0.5">VITE_SUPABASE_URL</code> และ{' '}
          <code className="bg-black/40 px-1.5 py-0.5">VITE_SUPABASE_PUBLISHABLE_KEY</code> (หรือ{' '}
          <code className="bg-black/40 px-1.5 py-0.5">VITE_SUPABASE_ANON_KEY</code>) ในไฟล์{' '}
          <code className="bg-black/40 px-1.5 py-0.5">.env</code> แล้วรีสตาร์ตเซิร์ฟเวอร์ (ใช้ Broadcast + Presence เท่านั้น ไม่ต้องสร้างตาราง)
        </p>
      </div>
    </div>
  );
};
