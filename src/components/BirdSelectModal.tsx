import React, { useRef, useState } from 'react';
import { ArrowLeft, Check, Feather, Lock, Sparkles, Zap } from 'lucide-react';
import { BIRDS } from '../data/birds';
import { BirdClass, BirdDefinition, PlayerProfile } from '../types/game';
import { BirdPortraitSvg } from './BirdEmblem';

interface BirdSelectModalProps {
  profile: PlayerProfile;
  onSelectOrBuy: (bird: BirdDefinition) => void;
  onRotatePreview: (deltaX: number) => void;
  onClose: () => void;
}

const CLASS_TABS: { id: BirdClass | 'all'; label: string }[] = [
  { id: 'all', label: 'Все' },
  { id: 'light', label: 'Лёгкий' },
  { id: 'medium', label: 'Средний' },
  { id: 'heavy', label: 'Тяжёлый' },
  { id: 'special', label: 'Особый' },
];

export const BirdSelectModal: React.FC<BirdSelectModalProps> = ({
  profile,
  onSelectOrBuy,
  onRotatePreview,
  onClose,
}) => {
  const [filter, setFilter] = useState<BirdClass | 'all'>('all');
  const draggingRef = useRef(false);
  const lastXRef = useRef(0);

  const selectedBird = BIRDS.find((b) => b.id === profile.selectedBird) ?? BIRDS[0];
  const filteredBirds =
    filter === 'all' ? BIRDS : BIRDS.filter((b) => b.birdClass === filter);

  const StatBar = ({ label, value, color }: { label: string; value: number; color: string }) => (
    <div>
      <div className="flex justify-between text-xs mb-1">
        <span className="text-slate-300">{label}</span>
        <span className="font-mono-num font-bold text-white">{value}/10</span>
      </div>
      <div className="h-2 bg-slate-800 rounded-full overflow-hidden">
        <div
          className={`h-full rounded-full ${color}`}
          style={{ width: `${value * 10}%` }}
        />
      </div>
    </div>
  );

  return (
    <div
      data-testid="bird-select-modal"
      className="fixed inset-0 z-20 flex flex-col sm:flex-row justify-between gap-3 p-2.5 sm:p-4 lg:p-6 overflow-y-auto sm:overflow-hidden custom-scroll pointer-events-auto sm:pointer-events-none"
    >
      {/* Left Panel: Bird Roster */}
      <div
        className="pointer-events-auto w-full sm:w-[270px] md:w-[330px] lg:w-[440px] h-[56vh] sm:h-full max-h-full shrink-0 flex flex-col rounded-2xl border border-white/15 p-3 sm:p-4 lg:p-5 shadow-2xl overflow-hidden"
        style={{ backgroundColor: 'rgba(9, 13, 22, 0.92)' }}
      >
        <div className="flex items-center justify-between mb-2 sm:mb-3 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs sm:text-sm font-semibold text-white cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Назад
          </button>
          <h2 className="font-display text-base sm:text-xl text-white">ВЫБОР ПТИЦЫ</h2>
        </div>

        {/* Class Filter Tabs */}
        <div className="flex flex-wrap gap-1 p-1 bg-slate-900 rounded-xl mb-2 sm:mb-3 shrink-0">
          {CLASS_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`flex-1 px-2 py-1 rounded-lg text-[11px] sm:text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                filter === tab.id
                  ? 'bg-amber-500 text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Grid of 12 Birds */}
        <div
          data-testid="bird-list-scroll"
          className="flex-1 min-h-0 grid grid-cols-2 sm:grid-cols-1 md:grid-cols-2 gap-2 overflow-y-auto custom-scroll pr-1 content-start"
        >
          {filteredBirds.map((bird) => {
            const unlocked = profile.unlockedBirds.includes(bird.id);
            const isSelected = profile.selectedBird === bird.id;
            return (
              <button
                key={bird.id}
                type="button"
                onClick={() => onSelectOrBuy(bird)}
                className={`flex items-center gap-2 p-2 sm:p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                  isSelected
                    ? 'bg-amber-500/20 border-amber-400'
                    : 'bg-slate-800/80 border-white/10 hover:border-white/30'
                }`}
              >
                <BirdPortraitSvg birdId={bird.id} className="w-9 h-9 sm:w-10 sm:h-10 shrink-0" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs sm:text-sm font-bold text-white truncate">{bird.name}</span>
                    {isSelected ? (
                      <Check className="w-4 h-4 text-amber-400 shrink-0" />
                    ) : !unlocked ? (
                      <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    ) : null}
                  </div>
                  <div className="text-[11px] text-slate-400 truncate">{bird.role}</div>
                  {!unlocked && (
                    <div className="mt-0.5 flex items-center gap-2 text-[11px] text-sky-300 tabular-nums">
                      <span>{bird.unlockCostFeathers} п.</span>
                      {bird.unlockCostEggs > 0 && (
                        <span className="text-amber-300">{bird.unlockCostEggs} я.</span>
                      )}
                    </div>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Center Interactive 3D Drag Area */}
      <div
        className="pointer-events-auto flex-1 min-h-[150px] sm:min-h-0 flex items-end justify-center pb-2 sm:pb-4 cursor-grab active:cursor-grabbing touch-none"
        onPointerDown={(e) => {
          draggingRef.current = true;
          lastXRef.current = e.clientX;
        }}
        onPointerMove={(e) => {
          if (!draggingRef.current) return;
          const dx = e.clientX - lastXRef.current;
          lastXRef.current = e.clientX;
          onRotatePreview(dx);
        }}
        onPointerUp={() => {
          draggingRef.current = false;
        }}
        onPointerLeave={() => {
          draggingRef.current = false;
        }}
      >
        <div
          className="px-3 py-1 sm:px-4 sm:py-1.5 rounded-lg text-[11px] sm:text-xs text-slate-200 border border-white/15 text-center"
          style={{ backgroundColor: 'rgba(9, 13, 22, 0.72)' }}
        >
          Потяните мышью или пальцем, чтобы повернуть 3D-модель
        </div>
      </div>

      {/* Right Panel: Selected Bird Details & Stats */}
      <div
        className="pointer-events-auto w-full sm:w-[230px] md:w-[290px] lg:w-[360px] sm:h-full max-h-full shrink-0 rounded-2xl border border-white/15 p-3.5 sm:p-4 lg:p-5 shadow-2xl flex flex-col justify-between overflow-y-auto custom-scroll"
        style={{ backgroundColor: 'rgba(9, 13, 22, 0.92)' }}
      >
        <div>
          <div className="flex items-center justify-between text-xs text-slate-400 mb-1">
            <span>{selectedBird.classLabel}</span>
            <span>{selectedBird.rarity}</span>
          </div>
          <h3 className="font-display text-xl sm:text-2xl text-white">{selectedBird.name}</h3>
          <div className="text-xs sm:text-sm font-medium text-amber-400 mb-2 sm:mb-3">{selectedBird.role}</div>
          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed mb-3 sm:mb-4">{selectedBird.description}</p>

          <div className="space-y-2 mb-3.5 sm:mb-5">
            <StatBar label="Скорость" value={selectedBird.stats.speed} color="bg-sky-400" />
            <StatBar label="Урон" value={selectedBird.stats.damage} color="bg-rose-500" />
            <StatBar label="Защита" value={selectedBird.stats.defense} color="bg-emerald-400" />
            <StatBar label="Ловкость" value={selectedBird.stats.agility} color="bg-amber-400" />
          </div>

          <div className="p-3 rounded-xl bg-slate-800/80 border border-amber-500/30">
            <div className="flex items-center justify-between mb-1">
              <span className="flex items-center gap-1.5 text-xs sm:text-sm font-bold text-amber-300">
                <Zap className="w-4 h-4 shrink-0" />
                {selectedBird.abilityName}
              </span>
              <span className="text-xs font-mono-num text-slate-400 shrink-0">
                КД {selectedBird.abilityCooldown}с
              </span>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">{selectedBird.abilityDesc}</p>
          </div>
        </div>

        <div className="mt-3 pt-2.5 border-t border-white/10 flex items-center justify-between text-xs text-slate-300 tabular-nums shrink-0">
          <span className="flex items-center gap-1 text-sky-300">
            <Feather className="w-3.5 h-3.5" /> {profile.feathers} перьев
          </span>
          <span className="flex items-center gap-1 text-amber-300">
            <Sparkles className="w-3.5 h-3.5" /> {profile.goldenEggs} яиц
          </span>
        </div>
      </div>
    </div>
  );
};
