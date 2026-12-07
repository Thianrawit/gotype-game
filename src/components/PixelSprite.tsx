import React, { useEffect, useState } from 'react';
import { getCharacterById } from '../data/characters';
import type { SpriteAnimState } from '../types/game';

interface PixelSpriteProps {
  characterId: string;
  state?: SpriteAnimState;
  size?: number;
  flipX?: boolean;
  className?: string;
  fps?: number;
}

/**
 * Renders a 5-frame horizontal 16-bit sprite sheet (640x128 = 5x 128x128):
 * Frame 0: idle | Frame 1: run1 | Frame 2: run2 | Frame 3: stun | Frame 4: celebrate
 */
export const PixelSprite: React.FC<PixelSpriteProps> = ({
  characterId,
  state = 'idle',
  size = 64,
  flipX = false,
  className = '',
  fps = 7,
}) => {
  const [tick, setTick] = useState(0);
  const char = getCharacterById(characterId);

  useEffect(() => {
    if (state === 'idle') {
      setTick(0);
      return;
    }
    const intervalMs = Math.max(60, Math.round(1000 / fps));
    const timer = window.setInterval(() => {
      setTick((t) => (t + 1) % 4);
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [state, fps]);

  let frameIndex = 0;
  let extraTransform = '';

  if (state === 'idle') {
    frameIndex = 0;
  } else if (state === 'run') {
    frameIndex = tick % 2 === 0 ? 1 : 2;
  } else if (state === 'stun') {
    frameIndex = 3;
    // Slight dizzy wobble
    const wobble = tick % 2 === 0 ? -3 : 3;
    extraTransform = ` rotate(${wobble}deg)`;
  } else if (state === 'celebrate') {
    frameIndex = tick % 2 === 0 ? 4 : 0;
    const hop = tick % 2 === 0 ? -4 : 0;
    extraTransform = ` translateY(${hop}px)`;
  }

  return (
    <div
      role="img"
      aria-label={char.name}
      className={`inline-block shrink-0 pixelated select-none ${className}`}
      style={{
        width: `${size}px`,
        height: `${size}px`,
        backgroundImage: `url(${char.spriteUrl})`,
        backgroundRepeat: 'no-repeat',
        backgroundSize: `${size * 5}px ${size}px`,
        backgroundPosition: `-${frameIndex * size}px 0px`,
        transform: `${flipX ? 'scaleX(-1)' : ''}${extraTransform}`.trim() || undefined,
        imageRendering: 'pixelated',
      }}
    />
  );
};
