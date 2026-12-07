import { CheckCircle2, AlertCircle, RefreshCw, ShieldCheck, RotateCcw, LogIn, LogOut } from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  DEFAULT_SETTINGS,
  GEMINI_MODELS,
  STOCK_PLATFORMS,
  type AppSettings,
  type GeminiModelId,
  type ServerHealthStatus,
  type StockSiteId,
  type ThinkingLevelOption,
} from '../types/metadata';

interface SettingsViewProps {
  settings: AppSettings;
  health: ServerHealthStatus | null;
  checkingHealth: boolean;
  user: User | null;
  authLoading: boolean;
  onGoogleSignIn: () => void;
  onSignOut: () => void;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onResetSettings: () => void;
  onRefreshHealth: () => void;
}

export function SettingsView({
  settings,
  health,
  checkingHealth,
  user,
  authLoading,
  onGoogleSignIn,
  onSignOut,
  onUpdateSettings,
  onResetSettings,
  onRefreshHealth,
}: SettingsViewProps) {
  const toggleStockSite = (id: StockSiteId) => {
    const exists = settings.selectedStockSites.includes(id);
    if (exists) {
      if (settings.selectedStockSites.length === 1) return;
      onUpdateSettings({
        selectedStockSites: settings.selectedStockSites.filter((s) => s !== id),
      });
    } else {
      onUpdateSettings({
        selectedStockSites: [...settings.selectedStockSites, id],
      });
    }
  };

  return (
    <div className="max-w-4xl space-y-6">
      {/* Google Account & Cloud Sync */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              Google Account
            </h2>
            <p className="text-sm text-slate-500 mt-0.5">
              Sign in with Google to save your preferred Gemini API options and stock CSV website
              selections across devices.
            </p>
          </div>
          {user ? (
            <div className="flex items-center gap-3 shrink-0">
              {user.photoURL && (
                <img
                  src={user.photoURL}
                  alt={user.displayName || 'Google User'}
                  referrerPolicy="no-referrer"
                  className="w-9 h-9 rounded-full border border-slate-200 object-cover"
                />
              )}
              <div className="text-right">
                <p className="text-sm font-semibold text-slate-900">
                  {user.displayName || 'Signed In'}
                </p>
                <p className="text-xs text-slate-500">{user.email}</p>
              </div>
              <button
                type="button"
                onClick={onSignOut}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign out
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled={authLoading}
              onClick={onGoogleSignIn}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <LogIn className="w-4 h-4" />
              {authLoading ? 'Signing in...' : 'Sign in with Google'}
            </button>
          )}
        </div>
      </section>

      {/* Gemini API Server Connection */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              Gemini API Server Connection
            </h2>
            <p className="text-sm text-slate-500 mt-0.5">
              Requests are routed securely through the backend server so credentials never reach the
              browser.
            </p>
          </div>
          <button
            type="button"
            onClick={onRefreshHealth}
            disabled={checkingHealth}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${checkingHealth ? 'animate-spin' : ''}`} />
            Check Status
          </button>
        </div>

        <div className="mt-4">
          {health?.apiKeyConfigured ? (
            <div className="flex items-start gap-2.5 text-sm text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg p-4">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">Gemini API key is active on the server</p>
                <p className="text-xs text-emerald-700 mt-0.5">
                  Your <code className="font-mono">GEMINI_API_KEY</code> environment secret in AI
                  Studio <strong>Settings &gt; Secrets</strong> is configured and ready.
                </p>
              </div>
            </div>
          ) : (
            <div className="flex items-start gap-2.5 text-sm text-amber-900 bg-amber-50 border border-amber-200 rounded-lg p-4">
              <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">Server Gemini API key not detected</p>
                <p className="text-xs text-amber-800 mt-1 leading-relaxed">
                  Open <strong>Settings &gt; Secrets</strong> in AI Studio and set{' '}
                  <code className="font-mono bg-amber-100 px-1 py-0.5 rounded">GEMINI_API_KEY</code>{' '}
                  to enable visual metadata generation.
                </p>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Gemini API Options */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
        <div className="flex items-center justify-between pb-4 border-b border-slate-200">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              Gemini API Options
            </h2>
            <p className="text-sm text-slate-500 mt-0.5">
              Choose the Gemini vision model, analysis speed, concurrency, and automatic retry
              behavior.
            </p>
          </div>
          <button
            type="button"
            onClick={onResetSettings}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Defaults
          </button>
        </div>

        {/* Gemini Model Selection */}
        <div>
          <label className="block text-sm font-medium text-slate-900 mb-3">
            Gemini Vision Model
          </label>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {GEMINI_MODELS.map((m) => {
              const selected = settings.model === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onUpdateSettings({ model: m.id as GeminiModelId })}
                  className={`text-left p-4 rounded-lg border transition-colors ${
                    selected
                      ? 'border-indigo-600 bg-indigo-50/50 ring-1 ring-indigo-600/20'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display text-sm font-semibold text-slate-900">
                      {m.label}
                    </span>
                    <span className="font-mono text-[11px] text-slate-500">
                      {m.tier === 'paid' ? 'Paid Key' : 'Standard'}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-600 leading-relaxed">{m.summary}</p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Thinking Speed Mode */}
        <div className="pt-2 border-t border-slate-100">
          <label className="block text-sm font-medium text-slate-900 mb-2">
            Gemini Reasoning Speed &amp; Depth
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {(
              [
                {
                  id: 'low',
                  label: 'Fast (Low Thinking)',
                  desc: 'Fastest throughput for large batches of stock images and vectors.',
                },
                {
                  id: 'medium',
                  label: 'Balanced (Medium)',
                  desc: 'Extra visual reasoning for detailed editorial or conceptual scenes.',
                },
                {
                  id: 'high',
                  label: 'Deep (High)',
                  desc: 'Maximum reasoning depth for complex multi-subject compositions.',
                },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() =>
                  onUpdateSettings({ thinkingLevel: opt.id as ThinkingLevelOption })
                }
                className={`text-left p-3.5 rounded-lg border transition-colors ${
                  settings.thinkingLevel === opt.id
                    ? 'border-indigo-600 bg-indigo-50/50 ring-1 ring-indigo-600/20'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <p className="text-xs font-semibold text-slate-900">{opt.label}</p>
                <p className="mt-1 text-[11px] text-slate-500 leading-relaxed">{opt.desc}</p>
              </button>
            ))}
          </div>
        </div>

        {/* Numeric Controls */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 pt-2 border-t border-slate-100">
          <div>
            <label htmlFor="batch-size-input" className="block text-xs font-medium text-slate-700">
              Parallel Workers (1–10)
            </label>
            <input
              id="batch-size-input"
              type="number"
              min={1}
              max={10}
              value={settings.batchSize}
              onChange={(e) => {
                const v = Math.max(1, Math.min(10, Number.parseInt(e.target.value || '1', 10)));
                onUpdateSettings({ batchSize: v });
              }}
              className="mt-1.5 w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 tabular-nums"
            />
            <p className="mt-1 text-xs text-slate-500">Default: {DEFAULT_SETTINGS.batchSize}</p>
          </div>

          <div>
            <label htmlFor="delay-ms-input" className="block text-xs font-medium text-slate-700">
              Worker Delay (ms)
            </label>
            <input
              id="delay-ms-input"
              type="number"
              min={0}
              max={10000}
              step={50}
              value={settings.processingDelayMs}
              onChange={(e) => {
                const v = Math.max(
                  0,
                  Math.min(10000, Number.parseInt(e.target.value || '0', 10)),
                );
                onUpdateSettings({ processingDelayMs: v });
              }}
              className="mt-1.5 w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 tabular-nums"
            />
            <p className="mt-1 text-xs text-slate-500">Default: {DEFAULT_SETTINGS.processingDelayMs}ms</p>
          </div>

          <div>
            <label htmlFor="auto-retry-input" className="block text-xs font-medium text-slate-700">
              Auto-Retry Attempts
            </label>
            <input
              id="auto-retry-input"
              type="number"
              min={0}
              max={5}
              value={settings.autoRetryCount}
              onChange={(e) => {
                const v = Math.max(0, Math.min(5, Number.parseInt(e.target.value || '0', 10)));
                onUpdateSettings({ autoRetryCount: v });
              }}
              className="mt-1.5 w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 tabular-nums"
            />
            <p className="mt-1 text-xs text-slate-500">Fast automatic error recovery</p>
          </div>

          <div>
            <label
              htmlFor="keyword-limit-input"
              className="block text-xs font-medium text-slate-700"
            >
              Keyword Limit (5–49)
            </label>
            <input
              id="keyword-limit-input"
              type="number"
              min={5}
              max={49}
              value={settings.keywordLimit}
              onChange={(e) => {
                const v = Math.max(5, Math.min(49, Number.parseInt(e.target.value || '49', 10)));
                onUpdateSettings({ keywordLimit: v });
              }}
              className="mt-1.5 w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 tabular-nums"
            />
            <p className="mt-1 text-xs text-slate-500">Max 49 tags</p>
          </div>
        </div>
      </section>

      {/* Default Stock Platforms */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-200">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              Stock Website CSV Targets
            </h2>
            <p className="text-sm text-slate-500 mt-0.5">
              Select one or more stock marketplaces. A separate formatted CSV file is generated for
              each selected website.
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              onUpdateSettings({ selectedStockSites: STOCK_PLATFORMS.map((p) => p.id) })
            }
            className="px-3 py-1.5 text-xs font-medium text-indigo-700 bg-indigo-50 rounded-lg hover:bg-indigo-100 whitespace-nowrap shrink-0"
          >
            Select All Websites
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {STOCK_PLATFORMS.map((platform) => {
            const active = settings.selectedStockSites.includes(platform.id);
            return (
              <label
                key={platform.id}
                className={`flex items-start gap-3 p-3.5 rounded-lg border cursor-pointer transition-colors ${
                  active
                    ? 'border-indigo-600 bg-indigo-50/40'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <input
                  type="checkbox"
                  checked={active}
                  onChange={() => toggleStockSite(platform.id)}
                  className="mt-0.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900">{platform.name}</p>
                  <p className="text-[11px] font-mono text-slate-500 mt-0.5 break-words">
                    {platform.columnsSummary}
                  </p>
                </div>
              </label>
            );
          })}
        </div>
      </section>

      {/* Privacy Notice */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-indigo-600" />
          <h2 className="font-display text-base font-semibold text-slate-900">
            Privacy &amp; Zero Permanent Storage
          </h2>
        </div>
        <p className="text-sm text-slate-600 leading-relaxed">
          Your images are read directly from your local computer inside the browser. Temporary
          resized previews are processed strictly on demand and discarded immediately. Original
          images, EXIF data, and generated CSV files are never stored permanently on any server or
          database.
        </p>
      </section>
    </div>
  );
}
