import React, { useEffect, useState } from 'react';

interface CountdownOverlayProps {
  raceStartAt: number | null;
  onTickSound?: (step: '3' | '2' | '1' | 'GO') => void;
}

export const CountdownOverlay: React.FC<CountdownOverlayProps> = ({ raceStartAt, onTickSound }) => {
  const [label, setLabel] = useState<'3' | '2' | '1' | 'GO!'>('3');

  useEffect(() => {
    if (!raceStartAt) return;
    let lastSound: string = '';

    const update = () => {
      const remaining = raceStartAt - Date.now();
      let next: '3' | '2' | '1' | 'GO!' = 'GO!';
      let soundKey: '3' | '2' | '1' | 'GO' = 'GO';

      if (remaining > 2400) {
        next = '3';
        soundKey = '3';
      } else if (remaining > 1400) {
        next = '2';
        soundKey = '2';
      } else if (remaining > 450) {
        next = '1';
        soundKey = '1';
      } else {
        next = 'GO!';
        soundKey = 'GO';
      }

      setLabel(next);
      if (soundKey !== lastSound) {
        lastSound = soundKey;
        onTickSound?.(soundKey);
      }
    };

    update();
    const id = window.setInterval(update, 60);
    return () => window.clearInterval(id);
  }, [raceStartAt, onTickSound]);

  const colorClass =
    label === 'GO!'
      ? 'text-emerald-300'
      : label === '1'
        ? 'text-rose-400'
        : label === '2'
          ? 'text-amber-300'
          : 'text-cyan-300';

  return (
    <div className="fixed inset-0 z-50 bg-[#0d081a]/80 backdrop-blur-sm flex flex-col items-center justify-center select-none">
      <div className="text-xs sm:text-sm font-arcade text-amber-200 tracking-widest mb-4">
        GET READY TO TYPE!
      </div>
      <div
        key={label}
        className={`font-pixel text-7xl sm:text-9xl animate-pop-in ${colorClass}`}
        style={{
          textShadow: '6px 6px 0px #120d1d, -4px -4px 0px #120d1d, 0px 10px 0px rgba(0,0,0,0.5)',
        }}
      >
        {label}
      </div>
      <div className="mt-6 text-sm text-slate-300 font-bold">
        เตรียมมือวางบนแป้นพิมพ์เลย!
      </div>
    </div>
  );
};
