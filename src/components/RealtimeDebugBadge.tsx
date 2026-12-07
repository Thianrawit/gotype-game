import React from 'react';
import type { WsChannelStatus } from '../hooks/useRoom';

interface RealtimeDebugBadgeProps {
  wsStatus: WsChannelStatus;
  rxCount: number;
  hostConnected?: boolean;
  isHost?: boolean;
}

/**
 * Minimal, unobtrusive bottom-right Realtime status dot + muted RX counter.
 * Green = connected ("เชื่อมต่อแล้ว"), Yellow = reconnecting ("กำลังต่อใหม่").
 */
export const RealtimeDebugBadge: React.FC<RealtimeDebugBadgeProps> = ({
  wsStatus,
  rxCount,
  hostConnected = true,
  isHost = false,
}) => {
  const isHealthy = wsStatus === 'SUBSCRIBED' && (isHost || hostConnected);

  return (
    <div
      title={`WebSocket: ${wsStatus} | แพ็กเก็ตที่รับ (RX): ${rxCount}`}
      className="fixed bottom-2 right-2 z-50 group flex items-center gap-1.5 px-2 py-1 rounded bg-[#120d1d]/80 border border-slate-700/70 text-[10px] font-thai text-slate-300/80 hover:text-white hover:bg-[#120d1d]/95 transition-all select-none"
    >
      <span
        className={`w-2 h-2 rounded-full shrink-0 ${
          isHealthy ? 'bg-emerald-400 shadow-[0_0_6px_#34d399]' : 'bg-amber-400 animate-pulse shadow-[0_0_6px_#fbbf24]'
        }`}
      />
      <span className={isHealthy ? 'text-emerald-300/90' : 'text-amber-300 font-bold'}>
        {isHealthy ? 'เชื่อมต่อแล้ว' : 'กำลังต่อใหม่'}
      </span>
      <span className="text-slate-400/75 group-hover:text-cyan-300 font-prompt">
        RX {rxCount}
      </span>
    </div>
  );
};
