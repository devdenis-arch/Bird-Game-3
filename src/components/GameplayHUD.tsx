import React from 'react';
import {
  Maximize2,
  Minimize2,
  Pause,
  RotateCcw,
  Swords,
  Volume2,
  VolumeX,
  Zap,
  Award,
  Feather,
  Sparkles,
} from 'lucide-react';
import { BIRD_BY_ID } from '../data/birds';
import { MobileInputState } from '../game/GameEngine';
import {
  BirdId,
  GamePhase,
  GameSettings,
  MatchHUDState,
  MatchResult,
} from '../types/game';
import { BirdPortraitSvg } from './BirdEmblem';
import { MobileControls } from './MobileControls';

interface GameplayHUDProps {
  phase: GamePhase;
  selectedBird: BirdId;
  hud: MatchHUDState | null;
  matchResult: MatchResult | null;
  showScoreboard: boolean;
  isTouchDevice: boolean;
  isMuted: boolean;
  isFullscreen: boolean;
  settings: GameSettings;
  showFirstMatchHints: boolean;
  onTogglePause: () => void;
  onToggleMute: () => void;
  onToggleFullscreen: () => void;
  onRestartMatch: () => void;
  onReturnToMenu: () => void;
  onOpenSettings: () => void;
  onDismissHints: () => void;
  onMobileInput: (input: Partial<MobileInputState>) => void;
  onMobileAttack: () => void;
  onMobileAbility: () => void;
  onMobileInteract: () => void;
  onMobileLand: () => void;
}

function formatTimer(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.max(0, sec % 60);
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

export const GameplayHUD: React.FC<GameplayHUDProps> = ({
  phase,
  selectedBird,
  hud,
  matchResult,
  showScoreboard,
  isTouchDevice,
  isMuted,
  isFullscreen,
  settings,
  showFirstMatchHints,
  onTogglePause,
  onToggleMute,
  onToggleFullscreen,
  onRestartMatch,
  onReturnToMenu,
  onOpenSettings,
  onDismissHints,
  onMobileInput,
  onMobileAttack,
  onMobileAbility,
  onMobileInteract,
  onMobileLand,
}) => {
  const birdDef = BIRD_BY_ID[selectedBird] ?? BIRD_BY_ID.eagle;

  const eggStatusLabel = (status: 'at_base' | 'carried' | 'dropped') =>
    status === 'at_base' ? 'В гнезде' : status === 'carried' ? 'Несут!' : 'Сброшено';

  return (
    <div className="fixed inset-0 z-10 pointer-events-none select-none">
      {/* Night Vision Subtle Green Tint */}
      {hud?.nightVisionActive && phase === 'playing' && (
        <div className="fixed inset-0 bg-emerald-500/10 border-4 border-emerald-400/35 pointer-events-none" />
      )}

      {/* Critical Low HP Vignette */}
      {hud && hud.hp > 0 && hud.hp / hud.maxHp < 0.3 && phase === 'playing' && (
        <div
          className="fixed inset-0 pointer-events-none"
          style={{
            boxShadow: 'inset 0 0 90px rgba(225, 29, 72, 0.55)',
          }}
        />
      )}

      {/* ACTIVE HUD (Playing) */}
      {hud && (phase === 'playing' || phase === 'paused') && (
        <>
          {/* TOP LEFT: Health, Stamina, Character Portrait, Ability Cooldown */}
          <div
            className={`fixed top-2.5 left-2.5 sm:top-4 sm:left-4 flex items-center gap-2.5 rounded-xl border border-white/15 shadow-lg ${
              isTouchDevice ? 'p-2' : 'p-2.5 sm:p-3'
            }`}
            style={{ backgroundColor: 'rgba(9, 13, 22, 0.84)' }}
          >
            <BirdPortraitSvg
              birdId={selectedBird}
              className={isTouchDevice ? 'w-9 h-9 shrink-0' : 'w-11 h-11 sm:w-12 sm:h-12 shrink-0'}
            />
            <div className={isTouchDevice ? 'w-28 space-y-1' : 'w-40 sm:w-48 space-y-1.5'}>
              <div className="flex items-center justify-between text-xs font-bold">
                <span className="text-white truncate">{birdDef.name}</span>
                <span className="font-mono-num text-emerald-400">
                  {hud.hp}/{hud.maxHp}
                </span>
              </div>
              {/* Health Bar */}
              <div className="h-2.5 bg-slate-800 rounded-full overflow-hidden">
                <div
                  className={`h-full transition-all duration-100 ${
                    hud.hp / hud.maxHp < 0.3 ? 'bg-rose-500' : 'bg-emerald-400'
                  }`}
                  style={{ width: `${Math.max(0, Math.min(100, (hud.hp / hud.maxHp) * 100))}%` }}
                />
              </div>
              {/* Stamina Bar */}
              <div className="flex items-center gap-2">
                <div className="flex-1 h-1.5 bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-sky-400 transition-all duration-75"
                    style={{
                      width: `${Math.max(0, Math.min(100, (hud.stamina / hud.maxStamina) * 100))}%`,
                    }}
                  />
                </div>
                <span className="text-[10px] font-mono-num text-sky-300">
                  {Math.round(hud.stamina)}
                </span>
              </div>
              {/* Ability Cooldown Mini Line */}
              <div className="flex items-center justify-between gap-1.5 text-[11px]">
                <span className="text-amber-300 font-semibold truncate">{birdDef.abilityName}</span>
                <span className="font-mono-num text-slate-300 shrink-0">
                  {hud.abilityCooldownRemaining > 0
                    ? `${hud.abilityCooldownRemaining.toFixed(1)}с`
                    : 'ГОТОВО'}
                </span>
              </div>
            </div>
          </div>

          {/* TOP CENTER: Team Scores, Match Timer, Objective Status */}
          <div
            className="fixed top-2.5 sm:top-3 left-1/2 -translate-x-1/2 flex flex-col items-center px-2.5 py-1.5 sm:px-4 sm:py-2 rounded-xl border border-white/15 shadow-lg"
            style={{ backgroundColor: 'rgba(9, 13, 22, 0.84)' }}
          >
            {hud.mode === 'capture_egg' || hud.mode === 'team_deathmatch' ? (
              <div className="flex items-center gap-4">
                <div className="text-center">
                  <div className="text-[10px] font-bold text-sky-400">СИНИЕ</div>
                  <div className="font-display text-2xl text-white tabular-nums leading-none">
                    {hud.blueScore}
                  </div>
                </div>
                <div className="px-3 py-1 rounded-lg bg-slate-900 border border-white/10 text-center">
                  <div className="font-mono-num text-base font-bold text-amber-400">
                    {formatTimer(hud.timeRemainingSec)}
                  </div>
                  <div className="text-[10px] text-slate-400">до {hud.scoreLimit}</div>
                </div>
                <div className="text-center">
                  <div className="text-[10px] font-bold text-rose-400">КРАСНЫЕ</div>
                  <div className="font-display text-2xl text-white tabular-nums leading-none">
                    {hud.redScore}
                  </div>
                </div>
              </div>
            ) : hud.mode === 'bird_royale' ? (
              <div className="flex items-center gap-4 text-center">
                <div>
                  <div className="text-[10px] text-slate-400">ВЫЖИЛО</div>
                  <div className="font-display text-xl text-emerald-400 tabular-nums">
                    {hud.aliveCount}/{hud.totalCount}
                  </div>
                </div>
                <div className="font-mono-num text-base font-bold text-amber-400">
                  {formatTimer(hud.timeRemainingSec)}
                </div>
                <div>
                  <div className="text-[10px] text-slate-400">ЗОНА</div>
                  <div className="font-mono-num text-sm font-bold text-rose-300">
                    {hud.safeZoneRadius}м
                  </div>
                </div>
              </div>
            ) : hud.mode === 'nest_defense' ? (
              <div className="flex items-center gap-4 text-center">
                <div>
                  <div className="text-[10px] text-amber-400 font-bold">ВОЛНА</div>
                  <div className="font-display text-xl text-white tabular-nums">
                    {hud.waveNumber}/{hud.scoreLimit}
                  </div>
                </div>
                <div className="w-28">
                  <div className="flex justify-between text-[10px] text-slate-300 mb-0.5">
                    <span>ГНЕЗДО</span>
                    <span className="font-mono-num">{hud.nestHp}</span>
                  </div>
                  <div className="h-2 bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-amber-400"
                      style={{ width: `${(hud.nestHp / hud.nestMaxHp) * 100}%` }}
                    />
                  </div>
                </div>
                <div className="font-mono-num text-base font-bold text-sky-300">
                  {formatTimer(hud.timeRemainingSec)}
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-4 text-center">
                <div>
                  <div className="text-[10px] text-slate-400">МЕСТО</div>
                  <div className="font-display text-xl text-amber-400 tabular-nums">
                    #{hud.racePosition}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-400">КРУГ</div>
                  <div className="font-display text-xl text-white tabular-nums">
                    {hud.raceLap}/{hud.raceTotalLaps}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-400">КОЛЬЦА</div>
                  <div className="font-mono-num text-sm font-bold text-emerald-400">
                    {hud.raceCheckpoint}/{hud.raceTotalCheckpoints}
                  </div>
                </div>
              </div>
            )}

            {/* Capture the Egg Status Strip */}
            {hud.mode === 'capture_egg' && (
              <div className="mt-1 flex items-center gap-3 text-[11px]">
                <span className="text-sky-300">
                  Синее яйцо: <strong>{eggStatusLabel(hud.blueEggStatus)}</strong>
                </span>
                <span className="text-slate-500">·</span>
                <span className="text-rose-300">
                  Красное яйцо: <strong>{eggStatusLabel(hud.redEggStatus)}</strong>
                </span>
              </div>
            )}
          </div>

          {/* TOP RIGHT: Utility Controls + Kill Feed */}
          <div className="fixed top-2.5 right-2.5 sm:top-4 sm:right-4 z-20 flex flex-col items-end gap-2">
            <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-2">
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleFullscreen();
                }}
                aria-label={isFullscreen ? 'Выйти из полного экрана' : 'Во весь экран'}
                title={isFullscreen ? 'Выйти из полного экрана' : 'Во весь экран'}
                className="w-9 h-9 rounded-lg border border-white/15 bg-slate-900/85 hover:bg-slate-800 text-white flex items-center justify-center cursor-pointer"
              >
                {isFullscreen ? (
                  <Minimize2 className="w-4 h-4 text-amber-400" />
                ) : (
                  <Maximize2 className="w-4 h-4" />
                )}
              </button>
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleMute();
                }}
                aria-label={isMuted ? 'Включить звук' : 'Выключить звук'}
                className="w-9 h-9 rounded-lg border border-white/15 bg-slate-900/85 hover:bg-slate-800 text-white flex items-center justify-center cursor-pointer"
              >
                {isMuted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4" />}
              </button>
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onTogglePause();
                }}
                aria-label="Пауза"
                className="w-9 h-9 rounded-lg border border-white/15 bg-slate-900/85 hover:bg-slate-800 text-white flex items-center justify-center cursor-pointer"
              >
                <Pause className="w-4 h-4" />
              </button>
            </div>

            {/* Kill Feed */}
            <div className="hidden sm:flex flex-col items-end gap-1 max-w-xs">
              {hud.killFeed.map((k) => (
                <div
                  key={k.id}
                  className="px-2.5 py-1 rounded-md text-xs border border-white/10"
                  style={{ backgroundColor: 'rgba(9, 13, 22, 0.78)' }}
                >
                  <span className={k.killerTeam === 'blue' ? 'text-sky-300 font-bold' : 'text-rose-300 font-bold'}>
                    {k.killerName}
                  </span>{' '}
                  <span className="text-slate-400">[{k.method}]</span>{' '}
                  <span className={k.victimTeam === 'blue' ? 'text-sky-300 font-bold' : 'text-rose-300 font-bold'}>
                    {k.victimName}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* CENTER CROSSHAIR */}
          <div className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none flex flex-col items-center">
            <div className="w-3.5 h-3.5 rounded-full border-2 border-white/75 shadow" />
          </div>

          {/* ANNOUNCEMENT BANNER (Compact & Non-Blocking) */}
          {hud.announcement && (
            <div
              className="fixed top-20 sm:top-24 left-1/2 -translate-x-1/2 px-3 py-1 rounded-lg border border-amber-400/40 text-amber-300 font-semibold text-xs shadow text-center max-w-[90vw] truncate"
              style={{ backgroundColor: 'rgba(9, 13, 22, 0.8)' }}
            >
              {hud.announcement}
            </div>
          )}

          {/* INTERACT / EMOTE PROMPT */}
          {((!isTouchDevice && hud.interactPrompt) || hud.activeEmoteText) && (
            <div className="fixed bottom-16 sm:bottom-20 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1">
              {!isTouchDevice && hud.interactPrompt && (
                <div className="px-3 py-1 rounded-lg bg-slate-950/85 border border-amber-400/50 text-amber-300 font-semibold text-xs shadow">
                  {hud.interactPrompt}
                </div>
              )}
              {hud.activeEmoteText && (
                <div className="px-3 py-1 rounded-lg bg-emerald-500 text-slate-950 font-bold text-xs">
                  {hud.activeEmoteText}
                </div>
              )}
            </div>
          )}

          {/* FLOATING DAMAGE NUMBERS */}
          {hud.damageNumbers.map((d) => (
            <div
              key={d.id}
              className={`fixed font-display pointer-events-none animate-dmg-float hud-text-shadow ${
                d.isHeal
                  ? 'text-emerald-400 text-lg'
                  : d.isCrit
                    ? 'text-amber-400 text-xl'
                    : 'text-white text-base'
              }`}
              style={{ left: `${d.screenX}%`, top: `${d.screenY}%` }}
            >
              {d.isHeal ? `+${d.amount}` : `-${d.amount}`}
            </div>
          ))}

          {/* BOTTOM LEFT: MINIMAP (Desktop Only - touch joystick occupies bottom-left on touch devices) */}
          {!isTouchDevice && (
            <div
              className="hidden md:block fixed bottom-4 left-4 w-36 h-36 rounded-full border-2 border-white/20 overflow-hidden shadow-xl"
              style={{ backgroundColor: 'rgba(9, 13, 22, 0.85)' }}
              aria-label="Мини-карта"
            >
              <div className="relative w-full h-full">
                <div className="absolute inset-4 rounded-full border border-white/10" />
                {hud.minimapEntities.map((ent) => {
                  const normX = 50 + (ent.x / hud.arenaRadius) * 44;
                  const normY = 50 + (ent.z / hud.arenaRadius) * 44;
                  const colorClass = ent.isPlayer
                    ? 'bg-amber-400 w-3 h-3 ring-2 ring-white z-10'
                    : ent.isEgg
                      ? ent.team === 'blue'
                        ? 'bg-sky-300 w-2.5 h-2.5 border border-white'
                        : 'bg-rose-400 w-2.5 h-2.5 border border-white'
                      : ent.isCheckpoint
                        ? 'bg-emerald-400 w-3 h-3'
                        : ent.team === 'blue'
                          ? 'bg-sky-400 w-2 h-2'
                          : 'bg-rose-500 w-2 h-2';
                  return (
                    <div
                      key={ent.id}
                      className={`absolute rounded-full -translate-x-1/2 -translate-y-1/2 ${colorClass}`}
                      style={{
                        left: `${Math.max(6, Math.min(94, normX))}%`,
                        top: `${Math.max(6, Math.min(94, normY))}%`,
                      }}
                    />
                  );
                })}
              </div>
            </div>
          )}

          {/* BOTTOM CENTER: Ability Icon, Attack Indicator, Flight Speed (Desktop Only) */}
          {!isTouchDevice && (
            <div
              className="fixed bottom-4 left-1/2 -translate-x-1/2 hidden sm:flex items-center gap-4 px-4 py-2.5 rounded-xl border border-white/15 shadow-lg"
              style={{ backgroundColor: 'rgba(9, 13, 22, 0.85)' }}
            >
            <div className="flex items-center gap-2">
              <div
                className={`w-9 h-9 rounded-lg flex items-center justify-center border ${
                  hud.abilityCooldownRemaining <= 0
                    ? 'bg-amber-500 text-slate-950 border-amber-300'
                    : 'bg-slate-800 text-slate-400 border-white/10'
                }`}
              >
                <Zap className="w-5 h-5" />
              </div>
              <div>
                <div className="text-xs font-bold text-white">[Q] {birdDef.abilityName}</div>
                <div className="text-[10px] font-mono-num text-slate-300">
                  {hud.abilityCooldownRemaining > 0
                    ? `Перезарядка ${hud.abilityCooldownRemaining.toFixed(1)}с`
                    : 'Готово к применению'}
                </div>
              </div>
            </div>

            <div className="h-7 w-px bg-white/15" />

            <div className="flex items-center gap-2">
              <Swords
                className={`w-5 h-5 ${
                  hud.attackCooldownRemaining <= 0 ? 'text-rose-400' : 'text-slate-500'
                }`}
              />
              <div className="text-xs text-slate-200">[ЛКМ] Атака</div>
            </div>

            <div className="h-7 w-px bg-white/15" />

            <div className="text-right tabular-nums">
              <div className="font-mono-num text-sm font-bold text-sky-300">
                {hud.speedKmh} км/ч
              </div>
              <div className="font-mono-num text-[10px] text-slate-400">
                Высота: {hud.altitude} м · {hud.isGrounded ? 'На земле' : hud.isDiving ? 'Пике' : 'В полёте'}
              </div>
            </div>
          </div>
          )}

          {/* BOTTOM RIGHT: Desktop Controls Hint (Hidden on touch devices) */}
          {!isTouchDevice && (
            <div
              className="fixed bottom-4 right-4 hidden lg:block px-3.5 py-2.5 rounded-xl border border-white/15 text-[11px] text-slate-300 space-y-1 max-w-[230px]"
              style={{ backgroundColor: 'rgba(9, 13, 22, 0.8)' }}
            >
              <div className="font-bold text-white">Управление</div>
              <div>WASD — Полёт · Пробел — Вверх</div>
              <div>Ctrl — Пике · Shift — Рывок</div>
              <div>ЛКМ — Удар · ПКМ — Захват цели</div>
              <div>Q — Навык · E — Яйцо · F — Посадка</div>
              <div>G — Эмоция · Tab — Счёт · Esc — Пауза</div>
            </div>
          )}

          {/* First Match Controls Hint Toast */}
          {showFirstMatchHints && !isTouchDevice && phase === 'playing' && (
            <div
              className="pointer-events-auto fixed top-36 left-4 max-w-xs p-3.5 rounded-xl border border-amber-400/50 shadow-xl"
              style={{ backgroundColor: 'rgba(9, 13, 22, 0.92)' }}
            >
              <div className="flex items-center justify-between mb-1">
                <span className="text-xs font-bold text-amber-400">Подсказка новичка</span>
                <button
                  type="button"
                  onClick={onDismissHints}
                  className="text-xs text-slate-400 hover:text-white cursor-pointer"
                >
                  Скрыть
                </button>
              </div>
              <p className="text-xs text-slate-200 leading-relaxed">
                Удерживайте <strong>W</strong> для разгона, <strong>Пробел</strong> чтобы подняться в небо и <strong>Shift</strong> для ускорения. Нападайте левой кнопкой мыши!
              </p>
            </div>
          )}
        </>
      )}

      {/* MOBILE TOUCH CONTROLS */}
      {isTouchDevice && hud && phase === 'playing' && (
        <MobileControls
          settings={settings}
          isGrounded={hud.isGrounded}
          abilityCooldown={hud.abilityCooldownRemaining}
          hasInteractPrompt={Boolean(hud.interactPrompt)}
          onInputChange={onMobileInput}
          onAttack={onMobileAttack}
          onAbility={onMobileAbility}
          onInteract={onMobileInteract}
          onLandToggle={onMobileLand}
        />
      )}

      {/* TAB SCOREBOARD MODAL */}
      {showScoreboard && hud && phase === 'playing' && (
        <div className="fixed inset-0 z-30 flex justify-center overflow-y-auto custom-scroll p-3 sm:p-4 bg-slate-950/60 pointer-events-auto">
          <div
            className="w-full max-w-2xl my-auto rounded-2xl border border-white/20 p-4 sm:p-5 shadow-2xl"
            style={{ backgroundColor: 'rgba(11, 16, 28, 0.95)' }}
          >
            <h3 className="font-display text-xl text-white mb-3 text-center">ТАБЛИЦА МАТЧА</h3>
            <table className="w-full text-sm text-left tabular-nums">
              <thead>
                <tr className="text-xs text-slate-400 border-b border-white/10">
                  <th className="py-2">Игрок</th>
                  <th className="py-2">Птица</th>
                  <th className="py-2 text-right">Убийства</th>
                  <th className="py-2 text-right">Смерти</th>
                  <th className="py-2 text-right">Очки</th>
                </tr>
              </thead>
              <tbody>
                {hud.scoreboard.map((row) => (
                  <tr
                    key={row.id}
                    className={`border-b border-white/5 ${
                      row.isPlayer ? 'bg-amber-500/15 font-bold' : ''
                    }`}
                  >
                    <td className="py-2">
                      <span
                        className={
                          row.team === 'blue'
                            ? 'text-sky-300'
                            : row.team === 'red'
                              ? 'text-rose-300'
                              : 'text-white'
                        }
                      >
                        {row.name}
                      </span>
                    </td>
                    <td className="py-2 text-slate-300">{row.birdName}</td>
                    <td className="py-2 text-right text-emerald-400">{row.kills}</td>
                    <td className="py-2 text-right text-slate-400">{row.deaths}</td>
                    <td className="py-2 text-right text-amber-300">{row.score}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* PAUSE MODAL */}
      {phase === 'paused' && (
        <div className="fixed inset-0 z-30 flex justify-center overflow-y-auto custom-scroll p-3 sm:p-4 bg-slate-950/75 pointer-events-auto">
          <div
            className="w-full max-w-sm my-auto rounded-2xl border border-white/15 p-5 sm:p-6 shadow-2xl space-y-2.5 sm:space-y-3 text-center"
            style={{ backgroundColor: 'rgba(11, 16, 28, 0.96)' }}
          >
            <h2 className="font-display text-2xl text-white mb-3 sm:mb-4">ПАУЗА</h2>
            <button
              type="button"
              onClick={onTogglePause}
              className="w-full py-2.5 sm:py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-display text-base cursor-pointer"
            >
              ПРОДОЛЖИТЬ
            </button>
            <button
              type="button"
              onClick={onRestartMatch}
              className="w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-semibold text-sm cursor-pointer"
            >
              Начать заново
            </button>
            <button
              type="button"
              onClick={onOpenSettings}
              className="w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-semibold text-sm cursor-pointer"
            >
              Настройки
            </button>
            <button
              type="button"
              onClick={onReturnToMenu}
              className="w-full py-2.5 rounded-xl bg-rose-950/70 hover:bg-rose-900 text-rose-200 font-semibold text-sm border border-rose-500/30 cursor-pointer"
            >
              Выйти в главное меню
            </button>
          </div>
        </div>
      )}

      {/* GAME OVER / VICTORY MODAL */}
      {phase === 'gameover' && matchResult && (
        <div
          data-testid="gameover-scroll"
          className="fixed inset-0 z-30 flex justify-center overflow-y-auto custom-scroll p-3 sm:p-4 bg-slate-950/80 pointer-events-auto"
        >
          <div
            className="w-full max-w-xl my-auto rounded-2xl border border-white/20 p-4 sm:p-6 shadow-2xl space-y-3 sm:space-y-5"
            style={{ backgroundColor: 'rgba(11, 16, 28, 0.97)' }}
          >
            <div className="text-center">
              <div
                className={`font-display text-2xl sm:text-4xl ${
                  matchResult.victory ? 'text-amber-400' : 'text-rose-400'
                }`}
              >
                {matchResult.victory ? 'ПОБЕДА!' : 'ПОРАЖЕНИЕ'}
              </div>
              <p className="mt-1 text-xs sm:text-sm text-slate-300">{matchResult.headline}</p>
            </div>

            <div className="grid grid-cols-3 gap-2 sm:gap-3 text-center tabular-nums">
              <div className="p-2 sm:p-3 rounded-xl bg-slate-900 border border-white/10">
                <div className="text-[11px] sm:text-xs text-slate-400">Опыт</div>
                <div className="mt-0.5 sm:mt-1 font-display text-lg sm:text-xl text-emerald-400 flex items-center justify-center gap-1">
                  <Award className="w-4 h-4" />+{matchResult.xpEarned}
                </div>
              </div>
              <div className="p-2 sm:p-3 rounded-xl bg-slate-900 border border-white/10">
                <div className="text-[11px] sm:text-xs text-slate-400">Перья</div>
                <div className="mt-0.5 sm:mt-1 font-display text-lg sm:text-xl text-sky-300 flex items-center justify-center gap-1">
                  <Feather className="w-4 h-4" />+{matchResult.feathersEarned}
                </div>
              </div>
              <div className="p-2 sm:p-3 rounded-xl bg-slate-900 border border-white/10">
                <div className="text-[11px] sm:text-xs text-slate-400">Золотые яйца</div>
                <div className="mt-0.5 sm:mt-1 font-display text-lg sm:text-xl text-amber-300 flex items-center justify-center gap-1">
                  <Sparkles className="w-4 h-4" />+{matchResult.eggsEarned}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 sm:gap-3 text-center text-xs text-slate-300 tabular-nums">
              <div>
                Побеждено врагов: <strong className="text-white">{matchResult.playerKills}</strong>
              </div>
              <div>
                Захватов: <strong className="text-white">{matchResult.playerCaptures}</strong>
              </div>
              <div>
                Время: <strong className="text-white">{formatTimer(matchResult.durationSec)}</strong>
              </div>
            </div>

            <div className="max-h-32 sm:max-h-44 overflow-y-auto custom-scroll rounded-xl border border-white/10 bg-slate-900/70 p-2">
              <table className="w-full text-xs tabular-nums">
                <thead>
                  <tr className="text-slate-400 border-b border-white/10">
                    <th className="py-1 text-left">Птица</th>
                    <th className="py-1 text-right">Убийства</th>
                    <th className="py-1 text-right">Смерти</th>
                    <th className="py-1 text-right">Очки</th>
                  </tr>
                </thead>
                <tbody>
                  {matchResult.scoreboard.slice(0, 6).map((row) => (
                    <tr key={row.id} className={row.isPlayer ? 'text-amber-300 font-bold' : 'text-slate-200'}>
                      <td className="py-1">{row.name} ({row.birdName})</td>
                      <td className="py-1 text-right">{row.kills}</td>
                      <td className="py-1 text-right">{row.deaths}</td>
                      <td className="py-1 text-right">{row.score}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5 sm:gap-3">
              <button
                type="button"
                data-start="true"
                onClick={onRestartMatch}
                className="flex-1 flex items-center justify-center gap-2 py-2.5 sm:py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-display text-base cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                ИГРАТЬ СНОВА
              </button>
              <button
                type="button"
                onClick={onReturnToMenu}
                className="flex-1 py-2.5 sm:py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-semibold text-sm cursor-pointer"
              >
                В главное меню
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
