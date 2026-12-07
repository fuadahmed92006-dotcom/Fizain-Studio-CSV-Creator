import {
  FolderOpen,
  ArrowRight,
  CheckCircle2,
  AlertCircle,
  FileSpreadsheet,
  ShieldCheck,
  SlidersHorizontal,
  LogIn,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  GEMINI_MODELS,
  STOCK_PLATFORMS,
  type AppSettings,
  type ImageMetadataItem,
  type NavSection,
  type ServerHealthStatus,
  type SessionUsageStats,
} from '../types/metadata';

interface DashboardViewProps {
  items: ImageMetadataItem[];
  settings: AppSettings;
  health: ServerHealthStatus | null;
  usageStats: SessionUsageStats;
  user: User | null;
  authReady: boolean;
  authLoading: boolean;
  onGoogleSignIn: () => void;
  onSelectFolderClick: () => void;
  onNavigate: (section: NavSection) => void;
}

export function DashboardView({
  items,
  settings,
  health,
  usageStats,
  user,
  authReady,
  authLoading,
  onGoogleSignIn,
  onSelectFolderClick,
  onNavigate,
}: DashboardViewProps) {
  const totalCount = items.length;
  const completedCount = items.filter((i) => i.status === 'completed').length;
  const pendingCount = items.filter(
    (i) => i.status === 'pending' || i.status === 'processing',
  ).length;
  const failedCount = items.filter((i) => i.status === 'failed').length;

  const activeModelLabel =
    GEMINI_MODELS.find((m) => m.id === settings.model)?.label ?? settings.model;

  const quickSteps = [
    {
      num: '01.',
      title: 'Select Image Folder',
      body: 'Choose a folder from your computer. JPG, JPEG, PNG, WEBP, TIFF, AI, EPS, SVG, PSD, PDF, and HEIC files are decoded fast without permanent storage.',
    },
    {
      num: '02.',
      title: 'Analyze with Gemini AI',
      body: 'Run parallel workers with automatic fast retry. Gemini inspects each artwork visually—ignoring filenames—to build commercial titles, descriptions, and up to 49 tags.',
    },
    {
      num: '03.',
      title: 'Review & Refine Metadata',
      body: 'Edit any title, description, keyword tag, or category directly in the Metadata Editor table or detail modal.',
    },
    {
      num: '04.',
      title: 'Export Separate Platform CSVs',
      body: 'Select Adobe Stock, Shutterstock, Freepik, Vecteezy, iStock, Dreamstime, 123RF, or Depositphotos and download separate ready-to-upload UTF-8 CSV files for each.',
    },
  ];

  return (
    <div className="space-y-8">
      {health && !health.apiKeyConfigured && (
        <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <div className="text-sm text-amber-900">
            <p className="font-semibold">Gemini API key is not configured on the server</p>
            <p className="mt-1 text-amber-800">
              To run AI image analysis, add your{' '}
              <code className="font-mono text-xs bg-amber-100 px-1.5 py-0.5 rounded">
                GEMINI_API_KEY
              </code>{' '}
              in AI Studio under <strong>Settings &gt; Secrets</strong>, then check status in Gemini
              API &amp; Settings.
            </p>
          </div>
        </div>
      )}

      <section className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8">
        <div className="max-w-3xl">
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 text-balance">
            Welcome to Fizain Studio CSV Creator
          </h1>
          <p className="mt-2.5 text-base text-slate-600 leading-relaxed max-w-2xl">
            Turn your photos, illustrations, and AI/EPS vectors into Adobe Stock, Shutterstock,
            Freepik, Vecteezy, and iStock-ready CSV files with Gemini AI.
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            {authReady && !user ? (
              <button
                type="button"
                disabled={authLoading}
                onClick={onGoogleSignIn}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-indigo-600"
              >
                <LogIn className="w-4 h-4" />
                {authLoading ? 'Signing in...' : 'Sign in with Google to Start'}
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={onSelectFolderClick}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-indigo-600"
                >
                  <FolderOpen className="w-4 h-4" />
                  Select Image Folder
                </button>

                <button
                  type="button"
                  onClick={() => onNavigate('workspace')}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
                >
                  Open Image Workspace
                  <ArrowRight className="w-4 h-4 text-slate-400" />
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => onNavigate('settings')}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              <SlidersHorizontal className="w-4 h-4 text-slate-400" />
              Gemini API Options
            </button>

            {user && completedCount > 0 && (
              <button
                type="button"
                onClick={() => onNavigate('editor')}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-indigo-700 bg-indigo-50 rounded-lg hover:bg-indigo-100 transition-colors whitespace-nowrap shrink-0"
              >
                <FileSpreadsheet className="w-4 h-4" />
                Review &amp; Export ({completedCount})
              </button>
            )}
          </div>

          {authReady && !user && (
            <p className="mt-4 text-xs text-slate-500">
              Google Sign-In is required to analyze images with Gemini AI and create stock CSV files.
            </p>
          )}
        </div>
      </section>

      <section
        aria-label="Workspace Summary Metrics"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
      >
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Total Images</p>
          <p className="mt-2 font-display text-2xl font-bold text-slate-900 tabular-nums">
            {totalCount}
          </p>
          <p className="mt-1 text-xs text-slate-500">Detected from local folder</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Processed Images</p>
          <p className="mt-2 font-display text-2xl font-bold text-emerald-700 tabular-nums">
            {completedCount}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Ready for {settings.selectedStockSites.length} CSV target
            {settings.selectedStockSites.length > 1 ? 's' : ''}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Active Gemini API</p>
          <p className="mt-2 font-display text-lg font-bold text-slate-900 truncate">
            {activeModelLabel}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {pendingCount > 0
              ? `${pendingCount} pending${failedCount > 0 ? ` · ${failedCount} failed` : ''}`
              : `${settings.batchSize} workers · ${settings.autoRetryCount}x auto-retry`}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Session API Requests</p>
          <p className="mt-2 font-display text-2xl font-bold text-slate-900 tabular-nums">
            {usageStats.totalRequests}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {usageStats.totalTokens.toLocaleString()} tokens used
          </p>
        </div>
      </section>

      <section className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-5 border-b border-slate-200">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900">Quick Start Guide</h2>
            <p className="text-sm text-slate-500 mt-0.5">
              Four straightforward steps from local folder to multi-platform stock CSV exports.
            </p>
          </div>
          <span className="text-xs font-mono text-slate-500 whitespace-nowrap">
            {STOCK_PLATFORMS.length} Supported Stock Websites
          </span>
        </div>

        <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-6">
          {quickSteps.map((step) => (
            <div key={step.num} className="space-y-1.5">
              <h3 className="font-display text-sm font-semibold text-slate-900">
                <span className="font-mono text-indigo-600 mr-1.5">{step.num}</span>
                {step.title}
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">{step.body}</p>
            </div>
          ))}
        </div>

        <div className="mt-8 pt-5 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs text-slate-600">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-indigo-600 shrink-0" />
            <span>
              Your images are processed temporarily for AI analysis. We do not permanently store
              your images.
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>UTF-8 BOM CSVs compatible with Excel &amp; stock portals</span>
          </div>
        </div>
      </section>
    </div>
  );
}
