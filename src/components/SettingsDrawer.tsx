import React, { useState } from 'react';
import { X } from 'lucide-react';
import { ChartSeriesStyle, DeskSettings, IndicatorConfig } from '../types/desk';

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
      className="fixed inset-0 z-50 bg-black/65 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Session Configuration"
        className="w-full max-w-lg bg-[#0E1117] border border-[#252C3B] shadow-2xl flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="h-10 px-4 border-b border-[#1A1F2B] flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wider text-white">
            Session Configuration
          </span>
          <button
            onClick={onClose}
            className="p-1 text-[#788296] hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-5 text-xs">
          {/* Account */}
          <div className="space-y-2">
            <div className="text-[10px] font-mono uppercase tracking-wider text-[#6B7280]">
              Local Account
            </div>
            <div className="flex items-end gap-2">
              <div className="flex-1">
                <label className="block text-[11px] text-[#9CA3AF] mb-1">
                  Starting Balance (USD)
                </label>
                <input
                  type="number"
                  min={100}
                  step={1000}
                  value={balInput}
                  onChange={(e) => setBalInput(e.target.value)}
                  className="w-full px-2.5 py-1.5 bg-[#090B0F] border border-[#222836] font-mono text-white outline-none focus:border-[#3B82F6]"
                />
              </div>
              <button
                onClick={applyReset}
                className="px-3 py-1.5 bg-[#0ECB81] hover:bg-[#14DE90] text-[#061810] font-semibold cursor-pointer"
              >
                Reset Session
              </button>
              <button
                onClick={onClearLedger}
                className="px-3 py-1.5 bg-[#171C26] hover:bg-[#222938] text-[#D1D5DB] border border-[#252C3B] cursor-pointer"
              >
                Clear Ledger
              </button>
            </div>

            <div className="flex items-center justify-between pt-2">
              <span className="text-[#9CA3AF]">Payout Override</span>
              <select
                value={settings.customPayoutPct ?? 'default'}
                onChange={(e) =>
                  onUpdate({
                    customPayoutPct: e.target.value === 'default' ? null : Number(e.target.value),
                  })
                }
                className="px-2 py-1 bg-[#090B0F] border border-[#222836] font-mono text-white outline-none"
              >
                <option value="default">Instrument Default</option>
                <option value="80">80%</option>
                <option value="85">85%</option>
                <option value="90">90%</option>
                <option value="95">95%</option>
              </select>
            </div>
          </div>

          {/* Chart & Indicators */}
          <div className="space-y-2.5 pt-3 border-t border-[#1A1F2B]">
            <div className="text-[10px] font-mono uppercase tracking-wider text-[#6B7280]">
              Chart Display
            </div>

            <div className="flex items-center justify-between">
              <span className="text-[#9CA3AF]">Series Style</span>
              <div className="flex gap-1 font-mono">
                {(['candles', 'hollow', 'line'] as ChartSeriesStyle[]).map((st) => (
                  <button
                    key={st}
                    onClick={() => onUpdate({ chartStyle: st })}
                    className={`px-2.5 py-1 capitalize border cursor-pointer ${
                      settings.chartStyle === st
                        ? 'bg-[#1D2433] border-[#3B82F6] text-white'
                        : 'bg-[#090B0F] border-[#1A1F2B] text-[#788296]'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1 font-mono text-[11px]">
              {(
                [
                  ['showGrid', 'Gridlines', settings.showGrid],
                  ['showVolume', 'Volume Bars', settings.showVolume],
                  ['soundEnabled', 'Fill Audio', settings.soundEnabled],
                ] as const
              ).map(([key, label, active]) => (
                <label
                  key={key}
                  className="flex items-center justify-between px-2.5 py-1.5 bg-[#090B0F] border border-[#1A1F2B] cursor-pointer"
                >
                  <span className="text-[#D1D5DB]">{label}</span>
                  <input
                    type="checkbox"
                    checked={active}
                    onChange={(e) => onUpdate({ [key]: e.target.checked })}
                    className="accent-[#3B82F6]"
                  />
                </label>
              ))}
            </div>

            <div className="grid grid-cols-4 gap-1.5 pt-1 font-mono text-[11px]">
              {(
                [
                  ['ema9', 'EMA 9'],
                  ['ema21', 'EMA 21'],
                  ['vwap', 'VWAP'],
                  ['bollinger', 'BB(20)'],
                ] as [keyof IndicatorConfig, string][]
              ).map(([key, label]) => (
                <button
                  key={key}
                  onClick={() => onToggleIndicator(key)}
                  className={`py-1.5 border cursor-pointer ${
                    settings.indicators[key]
                      ? 'bg-[#1D2433] border-[#3B82F6] text-white'
                      : 'bg-[#090B0F] border-[#1A1F2B] text-[#788296]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* Window / Kiosk */}
          <div className="space-y-2 pt-3 border-t border-[#1A1F2B]">
            <div className="text-[10px] font-mono uppercase tracking-wider text-[#6B7280]">
              Window & Hotkeys
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={onToggleFullScreen}
                className="px-3 py-1.5 bg-[#171C26] hover:bg-[#222938] border border-[#252C3B] text-white font-mono cursor-pointer"
              >
                Full-Screen (F11)
              </button>
              {isElectron && (
                <button
                  onClick={onToggleKiosk}
                  className="px-3 py-1.5 bg-[#171C26] hover:bg-[#222938] border border-[#252C3B] text-white font-mono cursor-pointer"
                >
                  Kiosk Mode (Ctrl+Shift+K)
                </button>
              )}
            </div>
            <div className="text-[10.5px] font-mono text-[#6B7280]">
              Shortcuts: B = Buy · S = Sell · F11 = Full-Screen · Esc = Exit / Close
            </div>
          </div>
        </div>

        <div className="px-4 py-2.5 border-t border-[#1A1F2B] bg-[#0B0E14] flex justify-end">
          <button
            onClick={onClose}
            className="px-4 py-1.5 bg-[#1D2433] hover:bg-[#273145] text-white text-xs font-medium cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
