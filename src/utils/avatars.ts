import { Crown, Flame, Shield, Sparkles, Swords, Zap } from 'lucide-react';

export const AVATAR_PRESETS = [
  { id: 'crown', label: 'Royal Crown', bg: 'from-amber-500 to-orange-600', Icon: Crown },
  { id: 'bolt', label: 'Volt Striker', bg: 'from-indigo-500 to-blue-600', Icon: Zap },
  { id: 'shield', label: 'Iron Sentinel', bg: 'from-emerald-500 to-teal-600', Icon: Shield },
  { id: 'swords', label: 'Arena Duelist', bg: 'from-rose-500 to-red-600', Icon: Swords },
  { id: 'flame', label: 'Solar Blaze', bg: 'from-fuchsia-500 to-purple-600', Icon: Flame },
  { id: 'star', label: 'Nova Tactician', bg: 'from-cyan-500 to-sky-600', Icon: Sparkles },
] as const;
