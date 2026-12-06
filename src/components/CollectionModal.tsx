import React from 'react';
import { ArrowLeft, Award, Check, Feather, Gift, Sparkles, Trophy } from 'lucide-react';
import { BIRDS } from '../data/birds';
import { PlayerProfile } from '../types/game';
import { BirdPortraitSvg } from './BirdEmblem';

interface CollectionModalProps {
  profile: PlayerProfile;
  onClaimQuest: (questId: string) => void;
  onClose: () => void;
}

export const CollectionModal: React.FC<CollectionModalProps> = ({
  profile,
  onClaimQuest,
  onClose,
}) => {
  return (
    <div className="fixed inset-0 z-20 flex items-center justify-center p-4 sm:p-6 bg-slate-950/75">
      <div
        className="w-full max-w-4xl max-h-[90vh] flex flex-col rounded-2xl border border-white/15 p-5 sm:p-6 shadow-2xl overflow-hidden"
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
          <h2 className="font-display text-2xl text-white">КОЛЛЕКЦИЯ И ЗАДАНИЯ</h2>
          <div className="flex items-center gap-3 text-xs font-bold tabular-nums">
            <span className="text-sky-300 flex items-center gap-1">
              <Feather className="w-4 h-4" /> {profile.feathers}
            </span>
            <span className="text-amber-300 flex items-center gap-1">
              <Sparkles className="w-4 h-4" /> {profile.goldenEggs}
            </span>
          </div>
        </div>

        <div className="overflow-y-auto custom-scroll pr-1 space-y-6">
          {/* Stats Overview */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3.5 rounded-xl bg-slate-900 border border-white/10">
              <div className="text-xs text-slate-400">Уровень</div>
              <div className="mt-1 font-display text-2xl text-amber-400 tabular-nums">
                {profile.level}
              </div>
            </div>
            <div className="p-3.5 rounded-xl bg-slate-900 border border-white/10">
              <div className="text-xs text-slate-400">Всего побед</div>
              <div className="mt-1 font-display text-2xl text-emerald-400 tabular-nums">
                {profile.totalWins}
              </div>
            </div>
            <div className="p-3.5 rounded-xl bg-slate-900 border border-white/10">
              <div className="text-xs text-slate-400">Матчей сыграно</div>
              <div className="mt-1 font-display text-2xl text-white tabular-nums">
                {profile.totalMatches}
              </div>
            </div>
            <div className="p-3.5 rounded-xl bg-slate-900 border border-white/10">
              <div className="text-xs text-slate-400">Побеждено врагов</div>
              <div className="mt-1 font-display text-2xl text-rose-400 tabular-nums">
                {profile.totalEliminations}
              </div>
            </div>
          </div>

          {/* Daily Quests */}
          <div>
            <h3 className="flex items-center gap-2 font-display text-lg text-white mb-3">
              <Award className="w-5 h-5 text-amber-400" />
              Ежедневные задания
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {profile.quests.map((q) => {
                const done = q.current >= q.target;
                return (
                  <div
                    key={q.id}
                    className="p-4 rounded-xl bg-slate-800/80 border border-white/10 flex flex-col justify-between"
                  >
                    <div>
                      <div className="font-bold text-sm text-white">{q.title}</div>
                      <p className="mt-1 text-xs text-slate-300">{q.description}</p>
                    </div>
                    <div className="mt-3">
                      <div className="flex justify-between text-xs text-slate-300 mb-1 tabular-nums">
                        <span>Прогресс</span>
                        <span>
                          {Math.min(q.current, q.target)} / {q.target}
                        </span>
                      </div>
                      <div className="h-2 bg-slate-900 rounded-full overflow-hidden mb-3">
                        <div
                          className="h-full bg-amber-400"
                          style={{
                            width: `${Math.min(100, (q.current / q.target) * 100)}%`,
                          }}
                        />
                      </div>
                      <button
                        type="button"
                        disabled={!done || q.claimed}
                        onClick={() => onClaimQuest(q.id)}
                        className={`w-full py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 ${
                          q.claimed
                            ? 'bg-slate-700 text-slate-400'
                            : done
                              ? 'bg-amber-500 hover:bg-amber-400 text-slate-950 cursor-pointer'
                              : 'bg-slate-900 text-slate-400'
                        }`}
                      >
                        {q.claimed ? (
                          <>
                            <Check className="w-3.5 h-3.5" /> Получено
                          </>
                        ) : (
                          <>
                            <Gift className="w-3.5 h-3.5" /> Забрать ({q.rewardFeathers}п + {q.rewardEggs}я)
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Unlocked Birds Roster */}
          <div>
            <h3 className="flex items-center gap-2 font-display text-lg text-white mb-3">
              <Trophy className="w-5 h-5 text-sky-400" />
              Энциклопедия пернатых ({profile.unlockedBirds.length} / {BIRDS.length})
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {BIRDS.map((b) => {
                const unlocked = profile.unlockedBirds.includes(b.id);
                return (
                  <div
                    key={b.id}
                    className={`p-3 rounded-xl border flex items-center gap-2.5 ${
                      unlocked
                        ? 'bg-slate-800/80 border-white/15'
                        : 'bg-slate-900/60 border-white/5 opacity-55'
                    }`}
                  >
                    <BirdPortraitSvg birdId={b.id} className="w-10 h-10 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-white truncate">{b.name}</div>
                      <div className="text-[11px] text-slate-400 truncate">{b.rarity}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
