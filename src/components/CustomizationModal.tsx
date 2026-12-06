import React, { useRef, useState } from 'react';
import { ArrowLeft, Check, Feather, Lock, Sparkles } from 'lucide-react';
import { COSMETICS_CATALOG } from '../data/birds';
import { CosmeticCategory, CosmeticItem, PlayerProfile } from '../types/game';

interface CustomizationModalProps {
  profile: PlayerProfile;
  onBuyOrEquip: (item: CosmeticItem) => void;
  onRotatePreview: (deltaX: number) => void;
  onClose: () => void;
}

const CATEGORIES: { id: CosmeticCategory; label: string }[] = [
  { id: 'skin', label: 'Окрасы' },
  { id: 'hat', label: 'Шляпы' },
  { id: 'glasses', label: 'Очки' },
  { id: 'accessory', label: 'Аксессуары' },
  { id: 'emote', label: 'Эмоции' },
  { id: 'banner', label: 'Баннеры' },
];

export const CustomizationModal: React.FC<CustomizationModalProps> = ({
  profile,
  onBuyOrEquip,
  onRotatePreview,
  onClose,
}) => {
  const [cat, setCat] = useState<CosmeticCategory>('skin');
  const draggingRef = useRef(false);
  const lastXRef = useRef(0);

  const items = COSMETICS_CATALOG.filter((c) => c.category === cat);

  const isEquipped = (item: CosmeticItem): boolean => {
    return (
      profile.equippedSkin === item.id ||
      profile.equippedHat === item.id ||
      profile.equippedGlasses === item.id ||
      profile.equippedAccessory === item.id ||
      profile.equippedBanner === item.id ||
      profile.equippedEmote === item.id
    );
  };

  return (
    <div
      data-testid="customization-modal"
      className="fixed inset-0 z-20 flex flex-col sm:flex-row justify-between gap-3 p-2.5 sm:p-4 lg:p-6 overflow-y-auto sm:overflow-hidden custom-scroll pointer-events-auto sm:pointer-events-none"
    >
      {/* Left Shop / Loadout Panel */}
      <div
        className="pointer-events-auto w-full sm:w-[340px] md:w-[410px] lg:w-[460px] h-[62vh] sm:h-full max-h-full shrink-0 flex flex-col rounded-2xl border border-white/15 p-3 sm:p-4 lg:p-5 shadow-2xl overflow-hidden"
        style={{ backgroundColor: 'rgba(9, 13, 22, 0.92)' }}
      >
        <div className="flex items-center justify-between mb-2 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs sm:text-sm font-semibold text-white cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Назад
          </button>
          <h2 className="font-display text-base sm:text-xl text-white">КАСТОМИЗАЦИЯ</h2>
        </div>

        <div className="flex items-center justify-between text-xs text-slate-300 mb-2 px-1 tabular-nums shrink-0">
          <span className="flex items-center gap-1.5 text-sky-300 font-bold">
            <Feather className="w-4 h-4" /> {profile.feathers} перьев
          </span>
          <span className="flex items-center gap-1.5 text-amber-300 font-bold">
            <Sparkles className="w-4 h-4" /> {profile.goldenEggs} золотых яиц
          </span>
        </div>

        {/* Category Tabs */}
        <div className="flex flex-wrap gap-1 p-1 bg-slate-900 rounded-xl mb-2 sm:mb-3 shrink-0">
          {CATEGORIES.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setCat(c.id)}
              className={`px-2 py-1 rounded-lg text-[11px] sm:text-xs font-semibold transition-colors cursor-pointer ${
                cat === c.id
                  ? 'bg-amber-500 text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>

        {/* Cosmetics List */}
        <div
          data-testid="cosmetics-list-scroll"
          className="flex-1 min-h-0 space-y-2 overflow-y-auto custom-scroll pr-1"
        >
          {items.map((item) => {
            const owned = profile.unlockedCosmetics.includes(item.id);
            const equipped = isEquipped(item);
            return (
              <div
                key={item.id}
                className={`p-2.5 sm:p-3.5 rounded-xl border transition-all flex items-center justify-between gap-2.5 ${
                  equipped
                    ? 'bg-amber-500/15 border-amber-400'
                    : 'bg-slate-800/80 border-white/10'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className="w-9 h-9 sm:w-10 sm:h-10 rounded-lg border border-white/20 shrink-0 flex items-center justify-center text-xs font-bold text-white"
                    style={{ backgroundColor: item.colorHex ?? '#334155' }}
                  >
                    {item.previewTag.slice(0, 2)}
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs sm:text-sm font-bold text-white truncate">{item.name}</div>
                    <div className="text-[11px] sm:text-xs text-slate-300 line-clamp-2">{item.description}</div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onBuyOrEquip(item)}
                  className={`px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    equipped
                      ? 'bg-emerald-500 text-slate-950'
                      : owned
                        ? 'bg-slate-700 hover:bg-slate-600 text-white'
                        : 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                  }`}
                >
                  {equipped ? (
                    <span className="flex items-center gap-1">
                      <Check className="w-3.5 h-3.5" /> Надето
                    </span>
                  ) : owned ? (
                    'Надеть'
                  ) : (
                    <span className="flex items-center gap-1 tabular-nums">
                      <Lock className="w-3 h-3" />
                      {item.costFeathers}п{item.costEggs > 0 ? ` + ${item.costEggs}я` : ''}
                    </span>
                  )}
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Right Interactive 3D Preview Area */}
      <div
        className="pointer-events-auto flex-1 min-h-[160px] sm:min-h-0 flex items-end justify-center pb-3 sm:pb-6 cursor-grab active:cursor-grabbing touch-none"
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
          className="px-3 py-1.5 sm:px-4 sm:py-2 rounded-xl text-[11px] sm:text-xs text-slate-200 border border-white/15 text-center"
          style={{ backgroundColor: 'rgba(9, 13, 22, 0.78)' }}
        >
          Вращайте птицу мышью или пальцем, чтобы оценить экипировку
        </div>
      </div>
    </div>
  );
};
