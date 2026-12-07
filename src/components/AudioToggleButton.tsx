import React, { useEffect, useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { soundEngine } from '../engine/soundEngine';

interface AudioToggleButtonProps {
  className?: string;
}

export const AudioToggleButton: React.FC<AudioToggleButtonProps> = ({ className = '' }) => {
  const [muted, setMuted] = useState<boolean>(() => soundEngine.isMuted());

  useEffect(() => {
    return soundEngine.subscribe(setMuted);
  }, []);

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        soundEngine.unlock();
        soundEngine.toggleMute();
      }}
      title={muted ? 'เปิดเสียง 16-bit' : 'ปิดเสียง'}
      className={`pixel-btn px-3 py-1.5 text-xs flex items-center gap-1.5 ${
        muted
          ? 'bg-slate-700 hover:bg-slate-600 text-slate-300'
          : 'bg-cyan-400 hover:bg-cyan-300 text-slate-950'
      } ${className}`}
    >
      {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
      <span>{muted ? 'ปิดเสียง' : 'เปิดเสียง'}</span>
    </button>
  );
};
