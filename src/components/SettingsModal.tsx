import React from 'react';
import { ArrowLeft, Monitor, Smartphone, Volume2 } from 'lucide-react';
import { GameSettings, GraphicsQuality } from '../types/game';

interface SettingsModalProps {
  settings: GameSettings;
  onChange: (next: GameSettings) => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  settings,
  onChange,
  onClose,
}) => {
  const update = <K extends keyof GameSettings>(key: K, value: GameSettings[K]) => {
    onChange({ ...settings, [key]: value });
  };

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-4 sm:p-6 bg-slate-950/75">
      <div
        className="w-full max-w-3xl max-h-[90vh] flex flex-col rounded-2xl border border-white/15 p-5 sm:p-6 shadow-2xl overflow-hidden"
        style={{ backgroundColor: 'rgba(11, 16, 28, 0.96)' }}
      >
        <div className="flex items-center justify-between mb-5">
          <button
            type="button"
            onClick={onClose}
            className="flex items-center gap-2 px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-sm font-semibold text-white cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Готово
          </button>
          <h2 className="font-display text-2xl text-white">НАСТРОЙКИ</h2>
        </div>

        <div className="overflow-y-auto custom-scroll pr-1 space-y-6">
          {/* Graphics */}
          <section className="p-4 rounded-xl bg-slate-900/90 border border-white/10 space-y-4">
            <h3 className="flex items-center gap-2 font-bold text-sm text-amber-400">
              <Monitor className="w-4 h-4" /> Графика и камера
            </h3>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm text-slate-200">Качество графики</span>
              <div className="flex gap-1 p-1 bg-slate-800 rounded-lg">
                {(['low', 'medium', 'high'] as GraphicsQuality[]).map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => update('graphicsQuality', q)}
                    className={`px-3 py-1 rounded text-xs font-bold cursor-pointer ${
                      settings.graphicsQuality === q
                        ? 'bg-amber-500 text-slate-950'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {q === 'low' ? 'Низкое' : q === 'medium' ? 'Среднее' : 'Высокое'}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between">
              <span className="text-sm text-slate-200">Динамические тени</span>
              <button
                type="button"
                onClick={() => update('shadowsEnabled', !settings.shadowsEnabled)}
                className={`px-4 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                  settings.shadowsEnabled
                    ? 'bg-emerald-500 text-slate-950'
                    : 'bg-slate-800 text-slate-300'
                }`}
              >
                {settings.shadowsEnabled ? 'Включены' : 'Выключены'}
              </button>
            </div>

            <div>
              <div className="flex justify-between text-sm text-slate-200 mb-1">
                <span>Масштаб разрешения</span>
                <span className="font-mono-num">{Math.round(settings.resolutionScale * 100)}%</span>
              </div>
              <input
                type="range"
                min={0.65}
                max={1.0}
                step={0.05}
                value={settings.resolutionScale}
                onChange={(e) => update('resolutionScale', parseFloat(e.target.value))}
                className="w-full accent-amber-400"
              />
            </div>

            <div>
              <div className="flex justify-between text-sm text-slate-200 mb-1">
                <span>Поле зрения (FOV)</span>
                <span className="font-mono-num">{settings.fov}°</span>
              </div>
              <input
                type="range"
                min={55}
                max={95}
                step={1}
                value={settings.fov}
                onChange={(e) => update('fov', parseInt(e.target.value, 10))}
                className="w-full accent-amber-400"
              />
            </div>

            <div>
              <div className="flex justify-between text-sm text-slate-200 mb-1">
                <span>Чувствительность мыши</span>
                <span className="font-mono-num">{settings.mouseSensitivity.toFixed(1)}</span>
              </div>
              <input
                type="range"
                min={0.3}
                max={2.5}
                step={0.1}
                value={settings.mouseSensitivity}
                onChange={(e) => update('mouseSensitivity', parseFloat(e.target.value))}
                className="w-full accent-amber-400"
              />
            </div>

            <div>
              <div className="flex justify-between text-sm text-slate-200 mb-1">
                <span>Чувствительность камеры</span>
                <span className="font-mono-num">{settings.cameraSensitivity.toFixed(1)}</span>
              </div>
              <input
                type="range"
                min={0.3}
                max={2.5}
                step={0.1}
                value={settings.cameraSensitivity}
                onChange={(e) => update('cameraSensitivity', parseFloat(e.target.value))}
                className="w-full accent-amber-400"
              />
            </div>
          </section>

          {/* Audio */}
          <section className="p-4 rounded-xl bg-slate-900/90 border border-white/10 space-y-4">
            <h3 className="flex items-center gap-2 font-bold text-sm text-sky-400">
              <Volume2 className="w-4 h-4" /> Звук и музыка
            </h3>

            <div>
              <div className="flex justify-between text-sm text-slate-200 mb-1">
                <span>Громкость эффектов</span>
                <span className="font-mono-num">{Math.round(settings.soundVolume * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={settings.soundVolume}
                onChange={(e) => update('soundVolume', parseFloat(e.target.value))}
                className="w-full accent-sky-400"
              />
            </div>

            <div>
              <div className="flex justify-between text-sm text-slate-200 mb-1">
                <span>Громкость музыки</span>
                <span className="font-mono-num">{Math.round(settings.musicVolume * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={settings.musicVolume}
                onChange={(e) => update('musicVolume', parseFloat(e.target.value))}
                className="w-full accent-sky-400"
              />
            </div>
          </section>

          {/* Mobile Controls & Desktop Guide */}
          <section className="p-4 rounded-xl bg-slate-900/90 border border-white/10 space-y-3">
            <h3 className="flex items-center gap-2 font-bold text-sm text-emerald-400">
              <Smartphone className="w-4 h-4" /> Сенсорное и классическое управление
            </h3>

            <div className="flex items-center justify-between">
              <span className="text-sm text-slate-200">Автоследование камеры</span>
              <button
                type="button"
                onClick={() => update('cameraAutoFollow', !settings.cameraAutoFollow)}
                className={`px-4 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                  settings.cameraAutoFollow
                    ? 'bg-emerald-500 text-slate-950'
                    : 'bg-slate-800 text-slate-300'
                }`}
              >
                {settings.cameraAutoFollow ? 'Включено' : 'Выключено'}
              </button>
            </div>

            <div>
              <div className="flex justify-between text-sm text-slate-200 mb-1">
                <span>Размер сенсорных кнопок</span>
                <span className="font-mono-num">{Math.round(settings.mobileButtonScale * 100)}%</span>
              </div>
              <input
                type="range"
                min={0.8}
                max={1.3}
                step={0.05}
                value={settings.mobileButtonScale}
                onChange={(e) => update('mobileButtonScale', parseFloat(e.target.value))}
                className="w-full accent-emerald-400"
              />
            </div>

            <div className="flex items-center justify-between">
              <span className="text-sm text-slate-200">Зеркальная раскладка (Левша)</span>
              <button
                type="button"
                onClick={() => update('mobileLayoutMirrored', !settings.mobileLayoutMirrored)}
                className={`px-4 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                  settings.mobileLayoutMirrored
                    ? 'bg-emerald-500 text-slate-950'
                    : 'bg-slate-800 text-slate-300'
                }`}
              >
                {settings.mobileLayoutMirrored ? 'Да' : 'Нет'}
              </button>
            </div>

            <div className="pt-2 border-t border-white/10 grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs text-slate-300">
              <div><strong className="text-white">W / S</strong> — Полёт вперёд / назад</div>
              <div><strong className="text-white">A / D</strong> — Поворот влево / вправо</div>
              <div><strong className="text-white">Пробел</strong> — Набор высоты / взлёт</div>
              <div><strong className="text-white">Ctrl</strong> — Снижение / пикирование</div>
              <div><strong className="text-white">Shift</strong> — Ускорение</div>
              <div><strong className="text-white">ЛКМ / ПКМ</strong> — Атака / Захват цели</div>
              <div><strong className="text-white">Q / E / F</strong> — Навык / Яйцо / Посадка</div>
              <div><strong className="text-white">G / Tab / Esc</strong> — Эмоция / Таблица / Пауза</div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
