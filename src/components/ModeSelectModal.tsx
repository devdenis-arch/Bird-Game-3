import React from 'react';
import { ArrowLeft, Check, MapPin, Play } from 'lucide-react';
import { GAME_MODES } from '../data/birds';
import { MAPS } from '../data/maps';
import { GameModeId, MapId } from '../types/game';

interface ModeSelectModalProps {
  selectedMode: GameModeId;
  selectedMap: MapId;
  onSelectMode: (mode: GameModeId) => void;
  onSelectMap: (map: MapId) => void;
  onStartMatch: () => void;
  onClose: () => void;
}

export const ModeSelectModal: React.FC<ModeSelectModalProps> = ({
  selectedMode,
  selectedMap,
  onSelectMode,
  onSelectMap,
  onStartMatch,
  onClose,
}) => {
  const activeMode = GAME_MODES.find((m) => m.id === selectedMode) ?? GAME_MODES[0];

  return (
    <div className="fixed inset-0 z-20 flex items-center justify-center p-4 sm:p-6 bg-slate-950/75">
      <div
        className="w-full max-w-5xl max-h-[90vh] flex flex-col rounded-2xl border border-white/15 p-5 sm:p-6 shadow-2xl overflow-hidden"
        style={{ backgroundColor: 'rgba(11, 16, 28, 0.96)' }}
      >
        <div className="flex items-center justify-between mb-5">
          <button
            type="button"
            onClick={onClose}
            className="flex items-center gap-2 px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-sm font-semibold text-white cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Назад
          </button>
          <h2 className="font-display text-2xl text-white">ИГРОВЫЕ РЕЖИМЫ И КАРТЫ</h2>
          <button
            type="button"
            onClick={onStartMatch}
            className="flex items-center gap-2 px-5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-display text-sm cursor-pointer"
          >
            <Play className="w-4 h-4 fill-slate-950" />
            В БОЙ
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 overflow-y-auto custom-scroll pr-1">
          {/* 5 Modes List */}
          <div className="lg:col-span-5 space-y-2.5">
            <div className="text-xs font-bold text-slate-400 mb-1">Выберите режим</div>
            {GAME_MODES.map((mode) => {
              const active = mode.id === selectedMode;
              return (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => onSelectMode(mode.id)}
                  className={`w-full p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
                    active
                      ? 'bg-amber-500/15 border-amber-400'
                      : 'bg-slate-800/70 border-white/10 hover:border-white/25'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-display text-base text-white">{mode.name}</span>
                    {active && <Check className="w-4 h-4 text-amber-400" />}
                  </div>
                  <p className="mt-1 text-xs text-slate-300 leading-snug">{mode.shortDesc}</p>
                </button>
              );
            })}
          </div>

          {/* Right Column: Rules + 4 Maps */}
          <div className="lg:col-span-7 flex flex-col gap-5">
            <div className="p-4 rounded-xl bg-slate-900/90 border border-white/10">
              <h3 className="font-display text-lg text-amber-400 mb-2">{activeMode.name}</h3>
              <ul className="space-y-1.5 text-sm text-slate-200">
                {activeMode.rules.map((r, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <span className="text-amber-400 font-bold">•</span>
                    <span>{r}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <div className="text-xs font-bold text-slate-400 mb-2">Выберите карту</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {MAPS.map((map) => {
                  const active = map.id === selectedMap;
                  return (
                    <button
                      key={map.id}
                      type="button"
                      onClick={() => onSelectMap(map.id)}
                      className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
                        active
                          ? 'bg-sky-500/15 border-sky-400'
                          : 'bg-slate-800/70 border-white/10 hover:border-white/25'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span className="flex items-center gap-1.5 font-bold text-sm text-white">
                          <MapPin
                            className="w-4 h-4 shrink-0"
                            style={{ color: map.accentColor }}
                          />
                          {map.name}
                        </span>
                        {active && <Check className="w-4 h-4 text-sky-400" />}
                      </div>
                      <div className="text-xs text-amber-300 mb-1">{map.subtitle}</div>
                      <p className="text-xs text-slate-300 leading-snug">{map.description}</p>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
