import { useCallback, useEffect, useRef, useState } from 'react';
import { soundEngine } from './audio/soundEngine';
import { BirdSelectModal } from './components/BirdSelectModal';
import { CollectionModal } from './components/CollectionModal';
import { CustomizationModal } from './components/CustomizationModal';
import { GameplayHUD } from './components/GameplayHUD';
import { MainMenu } from './components/MainMenu';
import { ModeSelectModal } from './components/ModeSelectModal';
import { SettingsModal } from './components/SettingsModal';
import { LOADING_TIPS } from './data/birds';
import { GameEngine, MobileInputState } from './game/GameEngine';
import {
  applyMatchRewards,
  purchaseBird,
  purchaseOrEquipCosmetic,
} from './game/rules';
import { loadProfile, saveProfile } from './storage/persistence';
import {
  BirdDefinition,
  CosmeticItem,
  GameModeId,
  GamePhase,
  GameSettings,
  MapId,
  MatchHUDState,
  MatchResult,
  PlayerProfile,
} from './types/game';
import {
  isFullscreenActive,
  requestAppFullscreen,
  toggleAppFullscreen,
} from './utils/fullscreen';

type MenuSubView = 'none' | 'birds' | 'modes' | 'customization' | 'collection' | 'settings';

export default function App() {
  const canvasContainerRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);

  const [profile, setProfile] = useState<PlayerProfile>(() => loadProfile());
  const [phase, setPhase] = useState<GamePhase>('title');
  const [subView, setSubView] = useState<MenuSubView>('none');
  const [selectedMode, setSelectedMode] = useState<GameModeId>('capture_egg');
  const [selectedMap, setSelectedMap] = useState<MapId>('jungle');
  const [hud, setHud] = useState<MatchHUDState | null>(null);
  const [matchResult, setMatchResult] = useState<MatchResult | null>(null);
  const [showScoreboard, setShowScoreboard] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [loadingTip, setLoadingTip] = useState(LOADING_TIPS[0]);
  const [showFirstMatchHints, setShowFirstMatchHints] = useState(true);
  const [isMuted, setIsMuted] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(() => isFullscreenActive());

  const [isTouchDevice, setIsTouchDevice] = useState(() => {
    if (typeof window === 'undefined') return false;
    return 'ontouchstart' in window || navigator.maxTouchPoints > 0;
  });

  const profileRef = useRef(profile);
  profileRef.current = profile;

  const phaseRef = useRef(phase);
  phaseRef.current = phase;

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 2800);
  }, []);

  // Sync game state to body[data-state] for reliable testability
  useEffect(() => {
    document.body.dataset.state = phase;
  }, [phase]);

  // Persist profile on change
  useEffect(() => {
    saveProfile(profile);
  }, [profile]);

  // Detect touch interaction dynamically if user touches screen
  useEffect(() => {
    const onTouch = () => setIsTouchDevice(true);
    window.addEventListener('touchstart', onTouch, { once: true, passive: true });
    return () => window.removeEventListener('touchstart', onTouch);
  }, []);

  // Track browser fullscreen state
  useEffect(() => {
    const syncFs = () => setIsFullscreen(isFullscreenActive());
    document.addEventListener('fullscreenchange', syncFs);
    document.addEventListener('webkitfullscreenchange', syncFs);
    return () => {
      document.removeEventListener('fullscreenchange', syncFs);
      document.removeEventListener('webkitfullscreenchange', syncFs);
    };
  }, []);

  const handleMatchEnd = useCallback((rawResult: MatchResult) => {
    const currentProfile = profileRef.current;
    const rewarded = applyMatchRewards(currentProfile, {
      victory: rawResult.victory,
      kills: rawResult.playerKills,
      captures: rawResult.playerCaptures,
      mode: rawResult.mode,
    });
    setProfile(rewarded.updatedProfile);
    setMatchResult({
      ...rawResult,
      xpEarned: rewarded.xpEarned,
      feathersEarned: rewarded.feathersEarned,
      eggsEarned: rewarded.eggsEarned,
    });
    setPhase('gameover');
  }, []);

  const togglePause = useCallback(() => {
    const current = phaseRef.current;
    if (current === 'playing') {
      setPhase('paused');
      engineRef.current?.setPhase('paused');
    } else if (current === 'paused') {
      setPhase('playing');
      engineRef.current?.setPhase('playing');
    }
  }, []);

  // Mount Three.js GameEngine once inside isolated container ref
  useEffect(() => {
    const container = canvasContainerRef.current;
    if (!container) return;

    const engine = new GameEngine(container, profileRef.current, {
      onHudUpdate: (nextHud) => setHud(nextHud),
      onMatchEnd: handleMatchEnd,
      onPauseToggle: togglePause,
      onScoreboardToggle: (open) => setShowScoreboard(open),
    });
    engineRef.current = engine;

    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      setSubView('none');
      setPhase('playing');
      engine.startMatch({
        mode: 'capture_egg',
        map: 'jungle',
        profile: profileRef.current,
      });
    }

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, [handleMatchEnd, togglePause]);

  const startMatch = useCallback(
    (modeOverride?: GameModeId, mapOverride?: MapId) => {
      soundEngine.playClick();
      soundEngine.startMusicLoop();
      void requestAppFullscreen();
      (document.activeElement as HTMLElement)?.blur?.();

      const mode = modeOverride ?? selectedMode;
      const map = mapOverride ?? selectedMap;
      setSubView('none');
      setShowScoreboard(false);
      setMatchResult(null);
      setLoadingTip(LOADING_TIPS[Math.floor(Math.random() * LOADING_TIPS.length)]);
      setPhase('loading');

      window.setTimeout(() => {
        engineRef.current?.startMatch({
          mode,
          map,
          profile: profileRef.current,
        });
        setPhase('playing');
      }, 280);
    },
    [selectedMap, selectedMode],
  );

  // Allow Enter or Space on title screen (when no sub-modal is open) to launch match
  useEffect(() => {
    const onTitleKey = (e: KeyboardEvent) => {
      if (phase !== 'title' || subView !== 'none') return;
      if (['INPUT', 'TEXTAREA'].includes((e.target as HTMLElement)?.tagName)) return;
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        startMatch();
      }
    };
    window.addEventListener('keydown', onTitleKey);
    return () => window.removeEventListener('keydown', onTitleKey);
  }, [phase, subView, startMatch]);

  const openSubView = (view: MenuSubView) => {
    soundEngine.playClick();
    setSubView(view);
    if (view === 'birds' || view === 'customization') {
      engineRef.current?.setBirdPreview(true, profile);
    } else {
      engineRef.current?.setBirdPreview(false, profile);
    }
  };

  const closeSubView = () => {
    soundEngine.playClick();
    setSubView('none');
    engineRef.current?.setBirdPreview(false, profile);
  };

  const handleSelectOrBuyBird = (bird: BirdDefinition) => {
    soundEngine.playClick();
    const res = purchaseBird(profile, bird);
    if (!res.ok) {
      showToast(res.reason ?? 'Недостаточно средств');
      return;
    }
    setProfile(res.profile);
    engineRef.current?.setBirdPreview(true, res.profile);
    soundEngine.playBirdCry(bird.id);
    if (!profile.unlockedBirds.includes(bird.id)) {
      showToast(`Птица «${bird.name}» разблокирована!`);
    }
  };

  const handleBuyOrEquipCosmetic = (item: CosmeticItem) => {
    soundEngine.playClick();
    const res = purchaseOrEquipCosmetic(profile, item);
    if (!res.ok) {
      showToast(res.reason ?? 'Недостаточно ресурсов');
      return;
    }
    setProfile(res.profile);
    engineRef.current?.setBirdPreview(true, res.profile);
  };

  const todayKey = new Date().toISOString().slice(0, 10);
  const canClaimDaily = profile.lastDailyClaimDate !== todayKey;

  const handleClaimDaily = () => {
    soundEngine.playClick();
    if (!canClaimDaily) {
      showToast('Награда дня уже получена! Возвращайтесь завтра.');
      return;
    }
    const rewardFeathers = 120 + profile.dailyStreak * 25;
    const rewardEggs = 1;
    setProfile((prev) => ({
      ...prev,
      feathers: prev.feathers + rewardFeathers,
      goldenEggs: prev.goldenEggs + rewardEggs,
      lastDailyClaimDate: todayKey,
      dailyStreak: prev.dailyStreak + 1,
    }));
    soundEngine.playEggCapture();
    showToast(`Награда дня: +${rewardFeathers} перьев и +${rewardEggs} золотое яйцо!`);
  };

  const handleClaimQuest = (questId: string) => {
    soundEngine.playClick();
    const q = profile.quests.find((item) => item.id === questId);
    if (!q || q.claimed || q.current < q.target) return;
    setProfile((prev) => ({
      ...prev,
      feathers: prev.feathers + q.rewardFeathers,
      goldenEggs: prev.goldenEggs + q.rewardEggs,
      quests: prev.quests.map((item) =>
        item.id === questId ? { ...item, claimed: true } : item,
      ),
    }));
    soundEngine.playEggCapture();
    showToast(`Задание выполнено! +${q.rewardFeathers} перьев`);
  };

  const handleSettingsChange = (next: GameSettings) => {
    setProfile((prev) => ({ ...prev, settings: next }));
    engineRef.current?.updateSettings(next);
  };

  const handleReturnToMenu = () => {
    soundEngine.playClick();
    setMatchResult(null);
    setShowScoreboard(false);
    setSubView('none');
    setPhase('title');
    engineRef.current?.setupTitleShowcase(profile);
  };

  const handleToggleMute = () => {
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    const nextSettings: GameSettings = {
      ...profile.settings,
      soundVolume: nextMuted ? 0 : 0.7,
      musicVolume: nextMuted ? 0 : 0.35,
    };
    engineRef.current?.updateSettings(nextSettings);
  };

  return (
    <div className="relative w-full h-full overflow-hidden bg-slate-950">
      {/* Isolated Three.js Canvas Mount */}
      <div
        ref={canvasContainerRef}
        data-testid="game-canvas"
        className="fixed inset-0 w-full h-full"
      />

      {/* Main Menu */}
      {phase === 'title' && subView === 'none' && (
        <MainMenu
          profile={profile}
          selectedMode={selectedMode}
          selectedMap={selectedMap}
          canClaimDaily={canClaimDaily}
          isFullscreen={isFullscreen}
          onPlay={() => startMatch()}
          onOpenBirds={() => openSubView('birds')}
          onOpenModes={() => openSubView('modes')}
          onOpenCustomization={() => openSubView('customization')}
          onOpenCollection={() => openSubView('collection')}
          onOpenSettings={() => openSubView('settings')}
          onClaimDaily={handleClaimDaily}
          onToggleFullscreen={() => void toggleAppFullscreen()}
          onUpdateNickname={(nick) =>
            setProfile((prev) => ({ ...prev, nickname: nick }))
          }
        />
      )}

      {/* Sub-views */}
      {phase === 'title' && subView === 'birds' && (
        <BirdSelectModal
          profile={profile}
          onSelectOrBuy={handleSelectOrBuyBird}
          onRotatePreview={(dx) => engineRef.current?.rotatePreview(dx)}
          onClose={closeSubView}
        />
      )}

      {phase === 'title' && subView === 'modes' && (
        <ModeSelectModal
          selectedMode={selectedMode}
          selectedMap={selectedMap}
          onSelectMode={(m) => {
            soundEngine.playClick();
            setSelectedMode(m);
          }}
          onSelectMap={(map) => {
            soundEngine.playClick();
            setSelectedMap(map);
          }}
          onStartMatch={() => startMatch()}
          onClose={closeSubView}
        />
      )}

      {phase === 'title' && subView === 'customization' && (
        <CustomizationModal
          profile={profile}
          onBuyOrEquip={handleBuyOrEquipCosmetic}
          onRotatePreview={(dx) => engineRef.current?.rotatePreview(dx)}
          onClose={closeSubView}
        />
      )}

      {phase === 'title' && subView === 'collection' && (
        <CollectionModal
          profile={profile}
          onClaimQuest={handleClaimQuest}
          onClose={closeSubView}
        />
      )}

      {subView === 'settings' && (
        <SettingsModal
          settings={profile.settings}
          onChange={handleSettingsChange}
          onClose={() => {
            soundEngine.playClick();
            setSubView('none');
          }}
        />
      )}

      {/* Loading Overlay */}
      {phase === 'loading' && (
        <div className="fixed inset-0 z-40 flex flex-col items-center justify-center p-6 bg-slate-950/95 text-center">
          <div className="font-display text-3xl text-amber-400 mb-3">ЗАГРУЗКА НЕБА...</div>
          <p className="max-w-md text-sm text-slate-300">{loadingTip}</p>
        </div>
      )}

      {/* Gameplay HUD */}
      {(phase === 'playing' || phase === 'paused' || phase === 'gameover') && (
        <GameplayHUD
          phase={phase}
          selectedBird={profile.selectedBird}
          hud={hud}
          matchResult={matchResult}
          showScoreboard={showScoreboard}
          isTouchDevice={isTouchDevice}
          isMuted={isMuted}
          isFullscreen={isFullscreen}
          settings={profile.settings}
          showFirstMatchHints={showFirstMatchHints}
          onTogglePause={togglePause}
          onToggleMute={handleToggleMute}
          onToggleFullscreen={() => void toggleAppFullscreen()}
          onRestartMatch={() => startMatch()}
          onReturnToMenu={handleReturnToMenu}
          onOpenSettings={() => {
            soundEngine.playClick();
            setSubView('settings');
          }}
          onDismissHints={() => setShowFirstMatchHints(false)}
          onMobileInput={(inp: Partial<MobileInputState>) =>
            engineRef.current?.setMobileInput(inp)
          }
          onMobileAttack={() => engineRef.current?.triggerMobileAttack()}
          onMobileAbility={() => engineRef.current?.triggerMobileAbility()}
          onMobileInteract={() => engineRef.current?.triggerMobileInteract()}
          onMobileLand={() => engineRef.current?.triggerMobileLand()}
        />
      )}

      {/* Toast Notification */}
      {toast && (
        <div className="fixed top-6 left-1/2 -translate-x-1/2 z-50 px-5 py-2.5 rounded-xl bg-amber-500 text-slate-950 font-bold text-sm shadow-2xl">
          {toast}
        </div>
      )}
    </div>
  );
}
