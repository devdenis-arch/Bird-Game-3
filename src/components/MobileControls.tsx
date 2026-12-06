import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Feather,
  Hand,
  PlaneLanding,
  RotateCw,
  Swords,
  Zap,
} from 'lucide-react';
import { MobileInputState } from '../game/GameEngine';
import { GameSettings } from '../types/game';

interface MobileControlsProps {
  settings: GameSettings;
  isGrounded: boolean;
  abilityCooldown: number;
  hasInteractPrompt: boolean;
  onInputChange: (input: Partial<MobileInputState>) => void;
  onAttack: () => void;
  onAbility: () => void;
  onInteract: () => void;
  onLandToggle: () => void;
}

export const MobileControls: React.FC<MobileControlsProps> = ({
  settings,
  isGrounded,
  abilityCooldown,
  hasInteractPrompt,
  onInputChange,
  onAttack,
  onAbility,
  onInteract,
  onLandToggle,
}) => {
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const [isPortrait, setIsPortrait] = useState(false);
  const [dismissPortraitHint, setDismissPortraitHint] = useState(false);

  const stickTouchId = useRef<number | null>(null);
  const stickCenter = useRef({ x: 0, y: 0 });
  const camTouchId = useRef<number | null>(null);
  const camLast = useRef({ x: 0, y: 0 });
  const ascendTouchId = useRef<number | null>(null);
  const diveTouchId = useRef<number | null>(null);
  const boostTouchId = useRef<number | null>(null);
  const lastTouchTapAt = useRef(0);

  useEffect(() => {
    const checkOrientation = () => {
      setIsPortrait(window.innerHeight > window.innerWidth * 1.05);
    };
    checkOrientation();
    window.addEventListener('resize', checkOrientation);
    return () => {
      window.removeEventListener('resize', checkOrientation);
      onInputChange({ ascend: false, dive: false, boost: false, moveX: 0, moveY: 0, altitude: 0 });
    };
  }, []);

  const maxRadius = 46 * settings.mobileButtonScale;

  const handleStickStart = (e: React.TouchEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (e.cancelable) e.preventDefault();
    if (stickTouchId.current !== null) return;
    const touch = e.changedTouches[0];
    if (!touch) return;
    const rect = e.currentTarget.getBoundingClientRect();
    stickTouchId.current = touch.identifier;
    stickCenter.current = {
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
    };
  };

  const handleStickMove = (e: React.TouchEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (stickTouchId.current === null) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier === stickTouchId.current) {
        const dx = t.clientX - stickCenter.current.x;
        const dy = t.clientY - stickCenter.current.y;
        const dist = Math.hypot(dx, dy);
        const clamped = Math.min(dist, maxRadius);
        const angle = Math.atan2(dy, dx);
        const nx = (Math.cos(angle) * clamped) / maxRadius;
        const ny = (Math.sin(angle) * clamped) / maxRadius;
        setKnob({ x: Math.cos(angle) * clamped, y: Math.sin(angle) * clamped });
        onInputChange({
          moveX: nx,
          moveY: -ny,
          altitude: 0,
        });
      }
    }
  };

  const handleStickEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    e.stopPropagation();
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === stickTouchId.current) {
        stickTouchId.current = null;
        setKnob({ x: 0, y: 0 });
        onInputChange({ moveX: 0, moveY: 0, altitude: 0 });
      }
    }
  };

  const handleCamStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (camTouchId.current !== null) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (
        t.identifier !== stickTouchId.current &&
        t.identifier !== ascendTouchId.current &&
        t.identifier !== diveTouchId.current &&
        t.identifier !== boostTouchId.current
      ) {
        camTouchId.current = t.identifier;
        camLast.current = { x: t.clientX, y: t.clientY };
        break;
      }
    }
  };

  const handleCamMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (camTouchId.current === null) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier === camTouchId.current) {
        const dx = t.clientX - camLast.current.x;
        const dy = t.clientY - camLast.current.y;
        camLast.current = { x: t.clientX, y: t.clientY };
        onInputChange({ cameraDeltaYaw: dx, cameraDeltaPitch: dy });
      }
    }
  };

  const handleCamEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === camTouchId.current) {
        camTouchId.current = null;
      }
    }
  };

  const makeHoldHandlers = (
    touchRef: React.MutableRefObject<number | null>,
    key: 'ascend' | 'dive' | 'boost',
  ) => ({
    onTouchStart: (e: React.TouchEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      if (e.cancelable) e.preventDefault();
      if (touchRef.current === null && e.changedTouches[0]) {
        touchRef.current = e.changedTouches[0].identifier;
      }
      onInputChange({ [key]: true });
    },
    onTouchEnd: (e: React.TouchEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      for (let i = 0; i < e.changedTouches.length; i++) {
        if (touchRef.current === null || e.changedTouches[i].identifier === touchRef.current) {
          touchRef.current = null;
          onInputChange({ [key]: false });
          break;
        }
      }
    },
    onTouchCancel: (e: React.TouchEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      for (let i = 0; i < e.changedTouches.length; i++) {
        if (touchRef.current === null || e.changedTouches[i].identifier === touchRef.current) {
          touchRef.current = null;
          onInputChange({ [key]: false });
          break;
        }
      }
    },
    onMouseDown: () => onInputChange({ [key]: true }),
    onMouseUp: () => onInputChange({ [key]: false }),
    onMouseLeave: () => onInputChange({ [key]: false }),
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  });

  const triggerActionOnTouch = (fn: () => void) => (e: React.TouchEvent) => {
    e.stopPropagation();
    if (e.cancelable) e.preventDefault();
    lastTouchTapAt.current = Date.now();
    fn();
  };

  const triggerActionOnClick = (fn: () => void) => () => {
    if (Date.now() - lastTouchTapAt.current < 400) return;
    fn();
  };

  const btnScaleStyle = { transform: `scale(${settings.mobileButtonScale})` };
  const noCalloutStyle: React.CSSProperties = {
    WebkitTouchCallout: 'none',
    WebkitUserSelect: 'none',
    userSelect: 'none',
  };

  const joystickBlock = (
    <div
      data-testid="mobile-joystick"
      className="pointer-events-auto relative w-32 h-32 rounded-full border-2 border-white/25 flex items-center justify-center touch-none select-none"
      style={{ backgroundColor: 'rgba(15, 23, 42, 0.55)', ...btnScaleStyle, ...noCalloutStyle }}
      onTouchStart={handleStickStart}
      onTouchMove={handleStickMove}
      onTouchEnd={handleStickEnd}
      onTouchCancel={handleStickEnd}
      onContextMenu={(e) => e.preventDefault()}
      aria-label="Джойстик полёта"
    >
      <div
        className="w-14 h-14 rounded-full bg-amber-400/85 border-2 border-white shadow-lg pointer-events-none"
        style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }}
      />
      <span className="absolute -top-5 text-[10px] font-bold text-slate-300 pointer-events-none">
        ПОЛЁТ
      </span>
    </div>
  );

  const actionCluster = (
    <div
      className="pointer-events-auto flex items-end gap-2.5 sm:gap-3 touch-none select-none"
      style={{ ...btnScaleStyle, ...noCalloutStyle }}
      onTouchStart={(e) => e.stopPropagation()}
      onTouchMove={(e) => e.stopPropagation()}
      onTouchEnd={(e) => e.stopPropagation()}
      onTouchCancel={(e) => e.stopPropagation()}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div className="flex flex-col gap-2">
        {hasInteractPrompt && (
          <button
            type="button"
            onTouchStart={triggerActionOnTouch(onInteract)}
            onClick={triggerActionOnClick(onInteract)}
            className="w-13 h-13 rounded-full bg-amber-500 text-slate-950 font-bold flex flex-col items-center justify-center shadow-lg border-2 border-white touch-none select-none"
            style={noCalloutStyle}
            aria-label="Взять яйцо"
          >
            <Hand className="w-4 h-4" />
            <span className="text-[9px]">ЯЙЦО</span>
          </button>
        )}

        <button
          type="button"
          data-testid="mobile-ascend-btn"
          {...makeHoldHandlers(ascendTouchId, 'ascend')}
          className="w-13 h-13 rounded-full bg-emerald-600/90 text-white border border-emerald-300/60 flex flex-col items-center justify-center shadow-lg active:scale-95 touch-none select-none"
          style={noCalloutStyle}
          aria-label="Взлёт и набор высоты"
        >
          <ArrowUp className="w-4 h-4" />
          <span className="text-[9px] font-bold">ВВЕРХ</span>
        </button>

        <button
          type="button"
          data-testid="mobile-dive-btn"
          {...makeHoldHandlers(diveTouchId, 'dive')}
          className="w-13 h-13 rounded-full bg-slate-800/90 text-sky-300 border border-sky-400/40 flex flex-col items-center justify-center shadow active:scale-95 touch-none select-none"
          style={noCalloutStyle}
          aria-label="Пикирование"
        >
          <ArrowDown className="w-4 h-4" />
          <span className="text-[9px]">ПИКЕ</span>
        </button>

        <button
          type="button"
          onTouchStart={triggerActionOnTouch(onLandToggle)}
          onClick={triggerActionOnClick(onLandToggle)}
          className="w-13 h-13 rounded-full bg-slate-800/90 text-white border border-white/25 flex flex-col items-center justify-center shadow active:scale-95 touch-none select-none"
          style={noCalloutStyle}
          aria-label={isGrounded ? 'Взлёт' : 'Посадка'}
        >
          <PlaneLanding className="w-4 h-4" />
          <span className="text-[9px]">{isGrounded ? 'ВЗЛЁТ' : 'СЕСТЬ'}</span>
        </button>
      </div>

      <div className="flex flex-col gap-2.5 items-center">
        <button
          type="button"
          {...makeHoldHandlers(boostTouchId, 'boost')}
          className="w-14 h-14 rounded-full bg-sky-500/90 text-slate-950 font-bold border-2 border-sky-200 flex flex-col items-center justify-center shadow-lg active:scale-95 touch-none select-none"
          style={noCalloutStyle}
          aria-label="Ускорение"
        >
          <Feather className="w-5 h-5" />
          <span className="text-[9px]">РЫВОК</span>
        </button>

        <button
          type="button"
          onTouchStart={triggerActionOnTouch(onAbility)}
          onClick={triggerActionOnClick(onAbility)}
          className="relative w-15 h-15 rounded-full bg-indigo-600/90 text-white font-bold border-2 border-indigo-300 flex flex-col items-center justify-center shadow-lg active:scale-95 touch-none select-none"
          style={noCalloutStyle}
          aria-label="Способность"
        >
          <Zap className="w-5 h-5" />
          <span className="text-[9px]">
            {abilityCooldown > 0 ? `${abilityCooldown.toFixed(1)}с` : 'НАВЫК'}
          </span>
        </button>

        <button
          type="button"
          onTouchStart={triggerActionOnTouch(onAttack)}
          onClick={triggerActionOnClick(onAttack)}
          className="w-17 h-17 rounded-full bg-rose-600 text-white font-bold border-2 border-rose-200 flex flex-col items-center justify-center shadow-xl active:scale-95 touch-none select-none"
          style={noCalloutStyle}
          aria-label="Атака"
        >
          <Swords className="w-6 h-6" />
          <span className="text-[10px]">АТАКА</span>
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Full-screen background camera swipe zone for simultaneous multitouch */}
      <div
        data-testid="mobile-camera-zone"
        className="fixed inset-0 z-10 touch-none pointer-events-auto"
        onTouchStart={handleCamStart}
        onTouchMove={handleCamMove}
        onTouchEnd={handleCamEnd}
        onTouchCancel={handleCamEnd}
      />

      {/* Touch control clusters */}
      <div
        className={`fixed inset-x-0 bottom-3 sm:bottom-4 z-20 px-4 sm:px-5 flex items-end justify-between pointer-events-none ${
          settings.mobileLayoutMirrored ? 'flex-row-reverse' : ''
        }`}
      >
        {joystickBlock}
        {actionCluster}
      </div>

      {/* Helpful Landscape Rotation Prompt in Portrait Mode */}
      {isPortrait && !dismissPortraitHint && (
        <div className="fixed inset-0 z-40 flex items-center justify-center p-6 bg-slate-950/90 pointer-events-auto">
          <div className="max-w-xs w-full p-6 rounded-2xl bg-slate-900 border border-amber-400/40 text-center space-y-4">
            <RotateCw className="w-10 h-10 text-amber-400 mx-auto" />
            <h3 className="font-display text-lg text-white">
              Поверните экран горизонтально
            </h3>
            <p className="text-xs text-slate-300">
              В альбомной ориентации удобнее управлять полётом, вращать камеру пальцем и атаковать.
            </p>
            <button
              type="button"
              onClick={() => setDismissPortraitHint(true)}
              className="w-full py-2.5 rounded-xl bg-amber-500 text-slate-950 font-bold text-sm"
            >
              Играть так
            </button>
          </div>
        </div>
      )}
    </>
  );
};
