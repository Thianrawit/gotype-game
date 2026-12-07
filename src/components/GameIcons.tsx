import React from 'react';
import {
  Award,
  Crown,
  Flashlight,
  Layers,
  Medal,
  PawPrint,
  Sparkles,
  User,
  UserRound,
  Wind,
  Zap,
} from 'lucide-react';
import type { CharacterCategory, ItemType, RandomEventKind } from '../types/game';

export const ItemIcon: React.FC<{ item: ItemType; className?: string }> = ({
  item,
  className = 'w-4 h-4',
}) => {
  if (item === 'double_word') return <Layers className={className} />;
  if (item === 'knockback') return <Wind className={className} />;
  return <Zap className={className} />;
};

export const EventIcon: React.FC<{ kind: RandomEventKind; className?: string }> = ({
  kind,
  className = 'w-4 h-4',
}) => {
  if (kind === 'tailwind') return <Wind className={className} />;
  return <Flashlight className={className} />;
};

export const CategoryIcon: React.FC<{ category: CharacterCategory; className?: string }> = ({
  category,
  className = 'w-4 h-4',
}) => {
  if (category === 'boy') return <User className={className} />;
  if (category === 'girl') return <UserRound className={className} />;
  if (category === 'pet') return <PawPrint className={className} />;
  return <Sparkles className={className} />;
};

export const RankMedalIcon: React.FC<{ rank: number; className?: string }> = ({
  rank,
  className = 'w-5 h-5',
}) => {
  if (rank === 1) return <Crown className={`${className} text-amber-300`} />;
  if (rank === 2) return <Medal className={`${className} text-slate-200`} />;
  if (rank === 3) return <Award className={`${className} text-orange-400`} />;
  return null;
};
