import React, { useState } from 'react';
import { Moon, Sun, X } from 'lucide-react';
import { ChartSeriesStyle, DeskSettings, DeskThemeId, IndicatorConfig } from '../types/desk';
import { DeskTheme } from '../data/instruments';

interface SettingsDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  settings: DeskSettings;
  onUpdate: (patch: Partial<DeskSettings>) => void;
  onToggleIndicator: (key: keyof IndicatorConfig) => void;
  onResetSession: (startingBalance: number) => void;
  onClearLedger: () => void;
  isElectron: boolean;
  onToggleFullScreen: () => void;
  onToggleKiosk: () => void;
  theme: DeskTheme;
}

export const SettingsDrawer: React.FC<SettingsDrawerProps> = ({
  isOpen,
  onClose,
  settings,
  onUpdate,
  onToggleIndicator,
  onResetSession,
  onClearLedger,
  isElectron,
  onToggleFullScreen,
  onToggleKiosk,
  theme,
}) => {
  const [balInput, setBalInput] = useState(String(settings.startingBalance));

  if (!isOpen) return null;

  const applyReset = () => {
    const val = Math.max(100, Math.min(10_000_000, Number(balInput) || 25000));
    setBalInput(String(val));
    onResetSession(val);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Settings"
        className="w-full max-w-md border shadow-2xl flex flex-col"
        style={{
          backgroundColor: theme.panel,
          borderColor: theme.border,
          color: theme.textPrimary,
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="h-10 px-4 border-b flex items-center justify-between"
          style={{ borderColor: theme.border }}
        >
          <span className="text-xs font-semibold uppercase tracking-wider">Settings</span>
          <button
            onClick={onClose}
            className="p-1 cursor-pointer"
            style={{ color: theme.textSecondary }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-5 text-xs">
          {/* Theme */}
          <div className="space-y-2">
            <div className="text-[10px] font-mono uppercase tracking-wider" style={{ color: theme.textMuted }}>
              Theme
            </div>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { id: 'dark', label: 'Dark', icon: Moon },
                  { id: 'light', label: 'White / Light', icon: Sun },
                ] as { id: DeskThemeId; label: string; icon: typeof Moon }[]
              ).map((item) => {
                const Icon = item.icon;
                const active = settings.theme === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => onUpdate({ theme: item.id })}
                    className="flex items-center justify-center gap-2 py-2 border font-semibold cursor-pointer"
                    style={{
                      backgroundColor: active ? theme.accent : theme.panelAlt,
                      borderColor: active ? theme.accent : theme.border,
                      color: active ? '#FFFFFF' : theme.textPrimary,
                    }}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Account */}
          <div className="space-y-2 pt-3 border-t" style={{ borderColor: theme.border }}>
            <div className="text-[10px] font-mono uppercase tracking-wider" style={{ color: theme.textMuted }}>
              Starting Cash (USD)
            </div>
            <div className="flex items-center gap-2">
              <input
                type="number"
                min={100}
                step={1000}
                value={balInput}
                onChange={(e) => setBalInput(e.target.value)}
                className="flex-1 px-2.5 py-1.5 border font-mono outline-none"
                style={{
                  backgroundColor: theme.bg,
                  borderColor: theme.border,
                  color: theme.textPrimary,
                }}
              />
              <button
                onClick={applyReset}
                className="px-3 py-1.5 font-semibold text-white cursor-pointer"
                style={{ backgroundColor: theme.accent }}
              >
                Reset
              </button>
              <button
                onClick={onClearLedger}
                className="px-3 py-1.5 border cursor-pointer"
                style={{ borderColor: theme.border, color: theme.textSecondary }}
              >
                Clear
              </button>
            </div>
          </div>

          {/* Chart & Indicators */}
          <div className="space-y-2.5 pt-3 border-t" style={{ borderColor: theme.border }}>
            <div className="flex items-center justify-between">
              <span style={{ color: theme.textSecondary }}>Chart Style</span>
              <div className="flex gap-1 font-mono">
                {(['candles', 'hollow', 'line'] as ChartSeriesStyle[]).map((st) => (
                  <button
                    key={st}
                    onClick={() => onUpdate({ chartStyle: st })}
                    className="px-2.5 py-1 capitalize border cursor-pointer"
                    style={{
                      backgroundColor: settings.chartStyle === st ? theme.accent : theme.panelAlt,
                      borderColor: settings.chartStyle === st ? theme.accent : theme.border,
                      color: settings.chartStyle === st ? '#FFFFFF' : theme.textSecondary,
                    }}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 font-mono text-[11px]">
              {(
                [
                  ['showGrid', 'Grid', settings.showGrid],
                  ['showVolume', 'Volume', settings.showVolume],
                  ['soundEnabled', 'Sound', settings.soundEnabled],
                ] as const
              ).map(([key, label, active]) => (
                <label
                  key={key}
                  className="flex items-center justify-between px-2.5 py-1.5 border cursor-pointer"
                  style={{ backgroundColor: theme.panelAlt, borderColor: theme.border }}
                >
                  <span>{label}</span>
                  <input
                    type="checkbox"
                    checked={active}
                    onChange={(e) => onUpdate({ [key]: e.target.checked })}
                    className="accent-blue-600"
                  />
                </label>
              ))}
            </div>

            <div className="grid grid-cols-4 gap-1.5 font-mono text-[11px]">
              {(
                [
                  ['ema9', 'EMA 9'],
                  ['ema21', 'EMA 21'],
                  ['vwap', 'VWAP'],
                  ['bollinger', 'BB(20)'],
                ] as [keyof IndicatorConfig, string][]
              ).map(([key, label]) => {
                const active = settings.indicators[key];
                return (
                  <button
                    key={key}
                    onClick={() => onToggleIndicator(key)}
                    className="py-1.5 border cursor-pointer"
                    style={{
                      backgroundColor: active ? theme.accent : theme.panelAlt,
                      borderColor: active ? theme.accent : theme.border,
                      color: active ? '#FFFFFF' : theme.textSecondary,
                    }}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Window */}
          <div className="flex gap-2 pt-3 border-t" style={{ borderColor: theme.border }}>
            <button
              onClick={onToggleFullScreen}
              className="px-3 py-1.5 border font-mono cursor-pointer"
              style={{ borderColor: theme.border, backgroundColor: theme.panelAlt }}
            >
              Full-Screen (F11)
            </button>
            {isElectron && (
              <button
                onClick={onToggleKiosk}
                className="px-3 py-1.5 border font-mono cursor-pointer"
                style={{ borderColor: theme.border, backgroundColor: theme.panelAlt }}
              >
                Kiosk (Ctrl+Shift+K)
              </button>
            )}
          </div>
        </div>

        <div
          className="px-4 py-2.5 border-t flex justify-end"
          style={{ borderColor: theme.border, backgroundColor: theme.panelAlt }}
        >
          <button
            onClick={onClose}
            className="px-4 py-1.5 text-white text-xs font-medium cursor-pointer"
            style={{ backgroundColor: theme.accent }}
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
