import React, { useEffect, useState } from 'react';
import {
  Award,
  Feather,
  Gamepad2,
  Gift,
  Maximize2,
  Minimize2,
  Palette,
  Play,
  Settings,
  Shield,
  Sparkles,
  Trophy,
} from 'lucide-react';
import { BIRD_BY_ID, GAME_MODES, LIVE_FEED_EVENTS } from '../data/birds';
import { MAP_BY_ID } from '../data/maps';
import { xpRequiredForLevel } from '../game/rules';
import { GameModeId, MapId, PlayerProfile } from '../types/game';
import { BirdPortraitSvg, TitleCrestSvg } from './BirdEmblem';

interface MainMenuProps {
  profile: PlayerProfile;
  selectedMode: GameModeId;
  selectedMap: MapId;
  canClaimDaily: boolean;
  isFullscreen: boolean;
  onPlay: () => void;
  onOpenBirds: () => void;
  onOpenModes: () => void;
  onOpenCustomization: () => void;
  onOpenCollection: () => void;
  onOpenSettings: () => void;
  onClaimDaily: () => void;
  onToggleFullscreen: () => void;
  onUpdateNickname: (nick: string) => void;
}

export const MainMenu: React.FC<MainMenuProps> = ({
  profile,
  selectedMode,
  selectedMap,
  canClaimDaily,
  isFullscreen,
  onPlay,
  onOpenBirds,
  onOpenModes,
  onOpenCustomization,
  onOpenCollection,
  onOpenSettings,
  onClaimDaily,
  onToggleFullscreen,
  onUpdateNickname,
}) => {
  const [tickerIdx, setTickerIdx] = useState(0);
  const [editingNick, setEditingNick] = useState(false);
  const [nickInput, setNickInput] = useState(profile.nickname);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setTickerIdx((prev) => (prev + 1) % LIVE_FEED_EVENTS.length);
    }, 4500);
    return () => clearInterval(timer);
  }, []);

  const currentBird = BIRD_BY_ID[profile.selectedBird] ?? BIRD_BY_ID.eagle;
  const modeInfo = GAME_MODES.find((m) => m.id === selectedMode) ?? GAME_MODES[0];
  const mapInfo = MAP_BY_ID[selectedMap] ?? MAP_BY_ID.sky;
  const xpNeeded = xpRequiredForLevel(profile.level);
  const xpPct = Math.min(100, Math.round((profile.xp / xpNeeded) * 100));
  const liveEvent = LIVE_FEED_EVENTS[tickerIdx];

  const handleSaveNick = () => {
    const trimmed = nickInput.trim();
    if (trimmed.length >= 2) {
      onUpdateNickname(trimmed.slice(0, 18));
    } else {
      setNickInput(profile.nickname);
    }
    setEditingNick(false);
  };

  return (
    <div
      data-testid="main-menu-scroll"
      className="fixed inset-0 z-10 overflow-y-auto overflow-x-hidden custom-scroll touch-pan-y pointer-events-auto"
    >
      <div className="min-h-full w-full flex flex-col justify-between gap-4 p-3 sm:p-6 md:p-8">
        {/* Top Row: Profile Card (Left) + Currencies, Daily, Season & Fullscreen (Right) */}
        <div className="flex flex-wrap items-start justify-between gap-3 sm:gap-4">
          <div
            className="flex items-center gap-3.5 px-4 py-2.5 sm:py-3 rounded-xl border border-white/15 shadow-xl"
            style={{ backgroundColor: 'rgba(9, 13, 22, 0.86)' }}
          >
            <BirdPortraitSvg birdId={profile.selectedBird} className="w-11 h-11 sm:w-12 sm:h-12 shrink-0" />
            <div className="min-w-[155px]">
              <div className="flex items-center gap-2">
                {editingNick ? (
                  <input
                    type="text"
                    value={nickInput}
                    onChange={(e) => setNickInput(e.target.value)}
                    onBlur={handleSaveNick}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleSaveNick();
                    }}
                    aria-label="Никнейм игрока"
                    autoFocus
                    className="bg-slate-800 text-white text-sm font-bold px-2 py-0.5 rounded border border-amber-400 outline-none w-36"
                  />
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setNickInput(profile.nickname);
                      setEditingNick(true);
                    }}
                    className="text-base font-bold text-white hover:text-amber-400 transition-colors text-left"
                    title="Изменить имя"
                  >
                    {profile.nickname}
                  </button>
                )}
                <span className="text-xs font-mono-num text-amber-400 font-bold">
                  УР. {profile.level}
                </span>
              </div>

              <div className="mt-1 w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
                <div
                  className="h-full bg-amber-400 transition-all"
                  style={{ width: `${xpPct}%` }}
                />
              </div>

              <div className="mt-1 flex items-center gap-3 text-xs text-slate-300 tabular-nums">
                <span className="flex items-center gap-1">
                  <Trophy className="w-3.5 h-3.5 text-amber-400" />
                  Побед: {profile.totalWins}
                </span>
                <span aria-hidden="true">·</span>
                <span>{currentBird.name}</span>
              </div>
            </div>
          </div>

          {/* Right: Currencies, Daily Reward, Season, Fullscreen */}
          <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
            <div
              className="flex items-center gap-3.5 px-3.5 py-2 sm:px-4 sm:py-2.5 rounded-xl border border-white/15 shadow-lg text-sm font-bold tabular-nums"
              style={{ backgroundColor: 'rgba(9, 13, 22, 0.86)' }}
            >
              <div className="flex items-center gap-1.5 text-sky-300" title="Перья">
                <Feather className="w-4 h-4" />
                <span>{profile.feathers}</span>
                <span className="text-xs font-normal text-slate-400">перьев</span>
              </div>
              <span className="text-slate-600" aria-hidden="true">|</span>
              <div className="flex items-center gap-1.5 text-amber-300" title="Золотые яйца">
                <Sparkles className="w-4 h-4" />
                <span>{profile.goldenEggs}</span>
                <span className="text-xs font-normal text-slate-400">золотых яиц</span>
              </div>
            </div>

            <button
              type="button"
              onClick={onClaimDaily}
              className={`flex items-center gap-2 px-3.5 py-2 sm:px-4 sm:py-2.5 rounded-xl border text-xs sm:text-sm font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                canClaimDaily
                  ? 'bg-amber-500 hover:bg-amber-400 text-slate-950 border-amber-300 shadow-lg'
                  : 'bg-slate-900/90 text-slate-300 border-white/15 hover:border-white/30'
              }`}
            >
              <Gift className="w-4 h-4" />
              {canClaimDaily ? 'Забрать награду дня' : `Серия: ${profile.dailyStreak} дн.`}
            </button>

            <div
              className="hidden sm:flex items-center gap-2 px-3.5 py-2.5 rounded-xl border border-white/15 text-xs text-slate-200"
              style={{ backgroundColor: 'rgba(9, 13, 22, 0.86)' }}
            >
              <Shield className="w-4 h-4 text-emerald-400" />
              <span>Сезон 3: Небесный замес</span>
            </div>

            <button
              type="button"
              onClick={onToggleFullscreen}
              aria-label={isFullscreen ? 'Выйти из полного экрана' : 'Во весь экран'}
              title={isFullscreen ? 'Выйти из полного экрана' : 'Во весь экран'}
              className="flex items-center gap-1.5 px-3 py-2 sm:py-2.5 rounded-xl border border-white/15 bg-slate-900/90 hover:bg-slate-800 text-xs font-semibold text-slate-200 transition-colors cursor-pointer shrink-0"
            >
              {isFullscreen ? (
                <Minimize2 className="w-4 h-4 text-amber-400" />
              ) : (
                <Maximize2 className="w-4 h-4 text-amber-400" />
              )}
              <span className="hidden md:inline">
                {isFullscreen ? 'Окно' : 'Полный экран'}
              </span>
            </button>
          </div>
        </div>

        {/* Middle Left: Title Lockup & Main Navigation */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 sm:gap-6 my-auto">
          <div
            className="max-w-md w-full p-4 sm:p-6 rounded-2xl border border-white/15 shadow-2xl"
            style={{ backgroundColor: 'rgba(9, 13, 22, 0.82)' }}
          >
            <div className="flex items-center gap-3.5 mb-3.5 sm:mb-4">
              <TitleCrestSvg />
              <div>
                <h1 className="font-display text-2xl sm:text-4xl tracking-tight text-white leading-none">
                  BIRD GAME 3
                </h1>
                <p className="mt-1 text-xs sm:text-sm font-semibold tracking-wider text-amber-400">
                  НЕБО ТВОЁ. ЯЙЦА НАШИ.
                </p>
              </div>
            </div>

            {/* Primary Play CTA */}
            <button
              type="button"
              data-start="true"
              onClick={onPlay}
              className="w-full flex items-center justify-center gap-3 py-3 sm:py-3.5 px-6 rounded-xl bg-amber-500 hover:bg-amber-400 active:scale-[0.99] text-slate-950 font-display text-xl tracking-wide shadow-lg transition-all cursor-pointer"
            >
              <Play className="w-6 h-6 fill-slate-950" />
              ИГРАТЬ
            </button>

            <div className="mt-2.5 flex items-center justify-between text-xs text-slate-300 px-1">
              <span>Режим: <strong className="text-white">{modeInfo.name}</strong></span>
              <span>Карта: <strong className="text-sky-300">{mapInfo.name}</strong></span>
            </div>

            {/* 5 Secondary Menu Buttons */}
            <div className="mt-3.5 sm:mt-4 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={onOpenBirds}
                className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-slate-800/90 hover:bg-slate-700/90 border border-white/10 text-sm font-semibold text-white transition-colors cursor-pointer"
              >
                <Feather className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>ПТИЦЫ</span>
              </button>
              <button
                type="button"
                onClick={onOpenModes}
                className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-slate-800/90 hover:bg-slate-700/90 border border-white/10 text-sm font-semibold text-white transition-colors cursor-pointer"
              >
                <Gamepad2 className="w-4 h-4 text-sky-400 shrink-0" />
                <span>РЕЖИМЫ</span>
              </button>
              <button
                type="button"
                onClick={onOpenCustomization}
                className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-slate-800/90 hover:bg-slate-700/90 border border-white/10 text-sm font-semibold text-white transition-colors cursor-pointer"
              >
                <Palette className="w-4 h-4 text-rose-400 shrink-0" />
                <span>КАСТОМИЗАЦИЯ</span>
              </button>
              <button
                type="button"
                onClick={onOpenCollection}
                className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-slate-800/90 hover:bg-slate-700/90 border border-white/10 text-sm font-semibold text-white transition-colors cursor-pointer"
              >
                <Award className="w-4 h-4 text-amber-400 shrink-0" />
                <span>КОЛЛЕКЦИЯ</span>
              </button>
            </div>

            <button
              type="button"
              onClick={onOpenSettings}
              className="mt-2.5 w-full flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-white/10 text-sm font-semibold text-slate-200 transition-colors cursor-pointer"
            >
              <Settings className="w-4 h-4 text-slate-400" />
              <span>НАСТРОЙКИ</span>
            </button>
          </div>

          {/* Right Bottom: Live Match Announcements Feed */}
          <div
            className="hidden md:block max-w-sm w-full p-4 rounded-xl border border-white/15 shadow-lg"
            style={{ backgroundColor: 'rgba(9, 13, 22, 0.82)' }}
          >
            <div className="text-xs font-bold text-amber-400 mb-1.5">
              Сводка небесных боёв
            </div>
            <p className="text-sm text-slate-100 leading-snug">
              <span className="font-bold text-sky-300">{liveEvent.player}</span>{' '}
              <span className="text-slate-400">({liveEvent.bird})</span>{' '}
              {liveEvent.action}.
            </p>
          </div>
        </div>

        {/* Bottom Safe Margin: Flat Control Hint */}
        <div className="flex items-center justify-between">
          <span
            className="px-3 py-1 rounded-lg border border-white/10 text-xs text-slate-200"
            style={{ backgroundColor: 'rgba(9, 13, 22, 0.78)' }}
          >
            WASD Полёт · Пробел Взлёт · Shift Ускорение · ЛКМ Атака · Q Способность · E Яйцо · Esc Пауза
          </span>
        </div>
      </div>
    </div>
  );
};
