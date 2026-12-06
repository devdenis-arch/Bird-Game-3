import React from 'react';
import { BIRD_BY_ID } from '../data/birds';
import { BirdId } from '../types/game';

export const TitleCrestSvg: React.FC = () => (
  <svg
    viewBox="0 0 64 64"
    className="w-14 h-14 shrink-0 drop-shadow-[0_4px_12px_rgba(245,158,11,0.45)]"
    aria-hidden="true"
  >
    <defs>
      <linearGradient id="wingGrad" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stopColor="#fde047" />
        <stop offset="100%" stopColor="#ea580c" />
      </linearGradient>
    </defs>
    <circle cx="32" cy="32" r="29" fill="#0f172a" stroke="#f59e0b" strokeWidth="2.5" />
    <path
      d="M12 36 C16 22, 27 16, 35 18 C39 19, 44 15, 49 16 C45 21, 46 26, 52 27 C47 31, 41 33, 38 38 C34 45, 22 48, 12 36 Z"
      fill="url(#wingGrad)"
    />
    <path d="M46 21 L55 24 L46 27 Z" fill="#fef08a" />
    <circle cx="42" cy="22" r="2.2" fill="#09090b" />
    <ellipse cx="26" cy="40" rx="5.5" ry="7.2" fill="#fef3c7" stroke="#b45309" strokeWidth="1.5" />
  </svg>
);

export const BirdPortraitSvg: React.FC<{ birdId: BirdId; className?: string }> = ({
  birdId,
  className = 'w-12 h-12',
}) => {
  const bird = BIRD_BY_ID[birdId] ?? BIRD_BY_ID.eagle;
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
      <rect width="48" height="48" rx="10" fill="#0f172a" />
      <circle cx="24" cy="24" r="19" fill={bird.primaryColor} opacity="0.24" />
      <path
        d="M12 29 C14 18, 23 13, 31 15 C34 16, 38 19, 39 21 L44 23 L37 26 C35 33, 25 38, 12 29 Z"
        fill={bird.primaryColor}
      />
      <path d="M18 28 C22 23, 29 22, 33 25 C29 31, 22 33, 18 28 Z" fill={bird.secondaryColor} />
      <path d="M37 20 L45 22.5 L37 25 Z" fill={bird.beakColor} />
      <circle cx="33" cy="19.5" r="2.1" fill="#ffffff" />
      <circle cx="33.5" cy="19.5" r="1.1" fill="#09090b" />
    </svg>
  );
};
