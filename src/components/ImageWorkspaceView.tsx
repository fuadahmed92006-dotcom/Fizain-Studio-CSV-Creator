import { useState, type DragEvent } from 'react';
import {
  FolderUp,
  ImagePlus,
  Play,
  Pause,
  RotateCcw,
  Square,
  Trash2,
  CheckSquare,
  Square as UncheckedSquare,
  Image as ImageIcon,
  AlertCircle,
  CheckCircle2,
  Loader2,
  Clock,
  ShieldCheck,
  ArrowRight,
  Download,
  SlidersHorizontal,
  LogIn,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  GEMINI_MODELS,
  STOCK_PLATFORMS,
  type AppSettings,
  type GeminiModelId,
  type ImageMetadataItem,
  type NavSection,
  type StockSiteId,
  type ThinkingLevelOption,
} from '../types/metadata';
import { formatBytes } from '../utils/imageProcessor';

interface ImageWorkspaceViewProps {
  items: ImageMetadataItem[];
  settings: AppSettings;
  user: User | null;
  authReady: boolean;
  authLoading: boolean;
  onGoogleSignIn: () => void;
  isProcessing: boolean;
  isPaused: boolean;
  isIngesting: boolean;
  ingestionError: string | null;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onSelectFolderClick: () => void;
  onSelectFilesClick: () => void;
  onDropDataTransfer: (dt: DataTransfer) => void;
  onToggleSelect: (id: string) => void;
  onSelectAll: () => void;
  onDeselectAll: () => void;
  onRemoveSelected: () => void;
  onClearAllRequest: () => void;
  onStartProcessing: () => void;
  onPauseProcessing: () => void;
  onResumeProcessing: () => void;
  onCancelProcessing: () => void;
  onRetryFailed: () => void;
  onInspectItem: (id: string) => void;
  onNavigate: (section: NavSection) => void;
  onDownloadSelectedPlatformsCsv: () => void;
}

const ITEMS_PER_PAGE = 48;

export function ImageWorkspaceView({
  items,
  settings,
  user,
  authReady,
  authLoading,
  onGoogleSignIn,
  isProcessing,
  isPaused,
  isIngesting,
  ingestionError,
  onUpdateSettings,
  onSelectFolderClick,
  onSelectFilesClick,
  onDropDataTransfer,
  onToggleSelect,
  onSelectAll,
  onDeselectAll,
  onRemoveSelected,
  onClearAllRequest,
  onStartProcessing,
  onPauseProcessing,
  onResumeProcessing,
  onCancelProcessing,
  onRetryFailed,
  onInspectItem,
  onNavigate,
  onDownloadSelectedPlatformsCsv,
}: ImageWorkspaceViewProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [page, setPage] = useState(1);

  const totalCount = items.length;
  const selectedItems = items.filter((i) => i.selected);
  const selectedCount = selectedItems.length;
  const completedCount = items.filter((i) => i.status === 'completed').length;
  const processingCount = items.filter((i) => i.status === 'processing').length;
  const failedCount = items.filter((i) => i.status === 'failed').length;
  const pendingCount = items.filter((i) => i.status === 'pending').length;

  const activeTotal = totalCount;
  const finishedOrFailed = completedCount + failedCount;
  const progressPercent =
    activeTotal > 0 ? Math.min(100, Math.round((completedCount / activeTotal) * 100)) : 0;

  const totalPages = Math.max(1, Math.ceil(items.length / ITEMS_PER_PAGE));
  const safePage = Math.min(page, totalPages);
  const pagedItems = items.slice((safePage - 1) * ITEMS_PER_PAGE, safePage * ITEMS_PER_PAGE);

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isDragging) setIsDragging(true);
  };

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    if (e.dataTransfer) {
      onDropDataTransfer(e.dataTransfer);
      setPage(1);
    }
  };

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

  const canStart =
    !isProcessing && (selectedItems.some((i) => i.status !== 'completed') || pendingCount > 0);

  const siteCount = settings.selectedStockSites.length;
  const downloadBtnLabel =
    siteCount > 1
      ? `Download ${siteCount} CSVs`
      : `Download ${
          STOCK_PLATFORMS.find((p) => p.id === settings.selectedStockSites[0])?.name ?? 'CSV'
        } CSV`;

  if (!authReady) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center max-w-xl mx-auto">
        <Loader2 className="w-6 h-6 text-indigo-600 animate-spin mx-auto" />
        <p className="mt-3 text-sm text-slate-600">Checking Google account session...</p>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 sm:p-12 text-center max-w-xl mx-auto">
        <div className="mx-auto w-12 h-12 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
          <LogIn className="w-6 h-6" />
        </div>
        <h2 className="mt-4 font-display text-xl font-semibold text-slate-900">
          Sign in with Google required
        </h2>
        <p className="mt-2 text-sm text-slate-600 leading-relaxed">
          Please sign in with your Google account to select image folders, analyze visuals with
          Gemini AI, and create stock CSV files.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            disabled={authLoading}
            onClick={onGoogleSignIn}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
          >
            <LogIn className="w-4 h-4" />
            {authLoading ? 'Signing in...' : 'Sign in with Google'}
          </button>
          <button
            type="button"
            onClick={() => onNavigate('settings')}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            <SlidersHorizontal className="w-4 h-4 text-slate-400" />
            Gemini API &amp; Settings
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Privacy Banner */}
      <div className="bg-white border border-slate-200 rounded-xl px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex items-start sm:items-center gap-2.5 text-sm text-slate-700">
          <ShieldCheck className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5 sm:mt-0" />
          <span>
            <strong>Privacy Notice:</strong> Your images are processed temporarily for AI analysis. We
            do not permanently store your images. Selected images are sent directly to Google&apos;s
            Gemini API for visual analysis only.
          </span>
        </div>
      </div>

      {/* Drag & Drop Folder Picker */}
      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        onClick={onSelectFolderClick}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onSelectFolderClick();
          }
        }}
        className={`relative rounded-xl border-2 border-dashed p-8 sm:p-10 text-center cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-indigo-600 ${
          isDragging
            ? 'border-indigo-500 bg-indigo-50/70'
            : 'border-slate-300 bg-white hover:border-indigo-400 hover:bg-slate-50/60'
        }`}
      >
        <div className="mx-auto w-12 h-12 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
          {isIngesting ? (
            <Loader2 className="w-6 h-6 animate-spin" />
          ) : (
            <FolderUp className="w-6 h-6" />
          )}
        </div>
        <h2 className="mt-4 font-display text-lg font-semibold text-slate-900">
          Drop your image folder here
        </h2>
        <p className="mt-1 text-sm text-slate-600">Or click to browse and select a folder</p>
        <p className="mt-3 text-xs text-slate-500">
          Supports JPG, PNG, WEBP, TIFF, AI, EPS, SVG, PSD, PDF, HEIC, AVIF, BMP &amp; GIF ·
          Analyzed purely from visual content (filenames ignored)
        </p>

        <div
          className="mt-5 flex flex-wrap items-center justify-center gap-3"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            onClick={onSelectFolderClick}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 transition-colors whitespace-nowrap shrink-0"
          >
            <FolderUp className="w-4 h-4" />
            Select Folder
          </button>
          <button
            type="button"
            onClick={onSelectFilesClick}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            <ImagePlus className="w-4 h-4 text-slate-500" />
            Browse Individual Images
          </button>
        </div>

        <p className="mt-3 text-xs text-slate-400">
          If your browser restricts folder selection (such as some mobile browsers), use Browse
          Individual Images to select multiple files at once.
        </p>
      </div>

      {ingestionError && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 flex items-start gap-2.5 text-sm text-red-700">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{ingestionError}</span>
        </div>
      )}

      {/* Quick Gemini API Options & Target Stock Platforms Bar */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-xs font-semibold text-slate-700">Gemini API Options:</span>
            <select
              aria-label="Gemini Model"
              value={settings.model}
              disabled={isProcessing}
              onChange={(e) => onUpdateSettings({ model: e.target.value as GeminiModelId })}
              className="px-2.5 py-1.5 text-xs font-medium bg-white border border-slate-300 rounded-lg text-slate-800"
            >
              {GEMINI_MODELS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label} ({m.tier === 'paid' ? 'Paid Key' : 'Standard'})
                </option>
              ))}
            </select>

            <select
              aria-label="Gemini Reasoning Speed"
              value={settings.thinkingLevel}
              disabled={isProcessing}
              onChange={(e) =>
                onUpdateSettings({ thinkingLevel: e.target.value as ThinkingLevelOption })
              }
              className="px-2.5 py-1.5 text-xs font-medium bg-white border border-slate-300 rounded-lg text-slate-800"
            >
              <option value="low">Fast Speed (Low Thinking)</option>
              <option value="medium">Balanced (Medium)</option>
              <option value="high">Deep Analysis (High)</option>
            </select>

            <span className="text-xs text-slate-500 tabular-nums">
              {settings.batchSize} workers · {settings.autoRetryCount}x auto-retry
            </span>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('settings')}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-600 hover:text-indigo-700 whitespace-nowrap shrink-0"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            All Gemini API Options
          </button>
        </div>

        <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center gap-2.5">
          <span className="text-xs font-semibold text-slate-700 shrink-0">
            CSV Platforms ({siteCount}):
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            {STOCK_PLATFORMS.map((platform) => {
              const active = settings.selectedStockSites.includes(platform.id);
              return (
                <button
                  key={platform.id}
                  type="button"
                  onClick={() => toggleStockSite(platform.id)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md border transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-indigo-50 border-indigo-300 text-indigo-700'
                      : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
                  }`}
                >
                  {platform.name}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Processing Dashboard */}
      {totalCount > 0 && (
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <h3 className="font-display text-base font-semibold text-slate-900">
                Processing Dashboard
              </h3>
              <p className="text-sm text-slate-600 mt-0.5 tabular-nums">
                Processing Images: {completedCount} / {activeTotal} · Progress: {progressPercent}%
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {!isProcessing ? (
                <button
                  type="button"
                  onClick={onStartProcessing}
                  disabled={!canStart}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
                >
                  <Play className="w-4 h-4" />
                  Generate CSV
                </button>
              ) : isPaused ? (
                <button
                  type="button"
                  onClick={onResumeProcessing}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 transition-colors whitespace-nowrap shrink-0"
                >
                  <Play className="w-4 h-4" />
                  Resume Processing
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onPauseProcessing}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-amber-800 bg-amber-100 rounded-lg hover:bg-amber-200 transition-colors whitespace-nowrap shrink-0"
                >
                  <Pause className="w-4 h-4" />
                  Pause Processing
                </button>
              )}

              {isProcessing && (
                <button
                  type="button"
                  onClick={onCancelProcessing}
                  className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg hover:bg-red-100 transition-colors whitespace-nowrap shrink-0"
                >
                  <Square className="w-3.5 h-3.5" />
                  Cancel Processing
                </button>
              )}

              {failedCount > 0 && !isProcessing && (
                <button
                  type="button"
                  onClick={onRetryFailed}
                  className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="w-4 h-4 text-slate-500" />
                  Retry Failed Images ({failedCount})
                </button>
              )}

              {completedCount > 0 && (
                <>
                  <button
                    type="button"
                    onClick={() => onNavigate('editor')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
                  >
                    Metadata Editor
                    <ArrowRight className="w-4 h-4 text-slate-400" />
                  </button>
                  <button
                    type="button"
                    onClick={onDownloadSelectedPlatformsCsv}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 transition-colors whitespace-nowrap shrink-0"
                  >
                    <Download className="w-4 h-4" />
                    {downloadBtnLabel}
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-indigo-600 transition-all duration-300"
              style={{ width: `${progressPercent}%` }}
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4 pt-1 border-t border-slate-100">
            <div>
              <p className="text-xs text-slate-500">Total Selected</p>
              <p className="mt-1 font-mono text-base font-semibold text-slate-900 tabular-nums">
                {selectedCount}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Successfully Processed</p>
              <p className="mt-1 font-mono text-base font-semibold text-emerald-700 tabular-nums">
                {completedCount}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Currently Processing</p>
              <p className="mt-1 font-mono text-base font-semibold text-indigo-600 tabular-nums">
                {processingCount}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Failed</p>
              <p className="mt-1 font-mono text-base font-semibold text-red-600 tabular-nums">
                {failedCount}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Remaining</p>
              <p className="mt-1 font-mono text-base font-semibold text-slate-900 tabular-nums">
                {pendingCount}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Progress</p>
              <p className="mt-1 font-mono text-base font-semibold text-slate-900 tabular-nums">
                {progressPercent}% ({finishedOrFailed}/{activeTotal})
              </p>
            </div>
          </div>
        </section>
      )}

      {/* Image Grid & Selection Controls */}
      {totalCount > 0 && (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-sm text-slate-700 tabular-nums">
              <strong className="font-semibold text-slate-900">{totalCount}</strong> detected
              images · <strong className="font-semibold text-slate-900">{selectedCount}</strong>{' '}
              selected
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onSelectAll}
                className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
              >
                Select All
              </button>
              <button
                type="button"
                onClick={onDeselectAll}
                className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
              >
                Deselect All
              </button>
              <button
                type="button"
                onClick={onRemoveSelected}
                disabled={selectedCount === 0 || isProcessing}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap"
              >
                <Trash2 className="w-3.5 h-3.5 text-slate-500" />
                Remove Selected
              </button>
              <button
                type="button"
                onClick={onClearAllRequest}
                disabled={isProcessing}
                className="px-3 py-1.5 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg hover:bg-red-100 disabled:opacity-40 whitespace-nowrap"
              >
                Clear &amp; Choose Another Folder
              </button>
            </div>
          </div>

          <div className="p-6 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4">
            {pagedItems.map((item) => (
              <div
                key={item.id}
                className={`group rounded-lg border transition-colors overflow-hidden bg-white ${
                  item.selected ? 'border-indigo-500 ring-1 ring-indigo-500/20' : 'border-slate-200'
                }`}
              >
                <div className="relative aspect-[4/3] bg-slate-100 overflow-hidden">
                  {item.thumbnailUrl ? (
                    <img
                      src={item.thumbnailUrl}
                      alt={item.filename}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      onClick={() => onInspectItem(item.id)}
                      className="w-full h-full object-cover cursor-pointer group-hover:scale-[1.02] transition-transform duration-200"
                    />
                  ) : (
                    <div
                      onClick={() => onInspectItem(item.id)}
                      className="w-full h-full flex flex-col items-center justify-center text-slate-400 cursor-pointer p-3 text-center"
                    >
                      <ImageIcon className="w-7 h-7" />
                      <span className="mt-1 text-[11px]">{item.extension.toUpperCase()}</span>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => onToggleSelect(item.id)}
                    aria-label={item.selected ? `Deselect ${item.filename}` : `Select ${item.filename}`}
                    className="absolute top-2 left-2 p-1.5 rounded-md bg-white/95 border border-slate-200 text-slate-700 shadow-sm hover:text-indigo-600"
                  >
                    {item.selected ? (
                      <CheckSquare className="w-4 h-4 text-indigo-600" />
                    ) : (
                      <UncheckedSquare className="w-4 h-4 text-slate-400" />
                    )}
                  </button>
                </div>

                <div className="p-3 space-y-1.5">
                  <button
                    type="button"
                    onClick={() => onInspectItem(item.id)}
                    title={item.filename}
                    className="block w-full text-left font-mono text-xs font-medium text-slate-900 truncate hover:text-indigo-600"
                  >
                    {item.filename}
                  </button>

                  <div className="flex items-center justify-between text-xs text-slate-500 tabular-nums">
                    <span>
                      {item.extension.toUpperCase()} · {formatBytes(item.sizeBytes)}
                    </span>

                    <span className="inline-flex items-center gap-1 font-medium">
                      {item.status === 'completed' && (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                          <span className="text-emerald-700">Done</span>
                        </>
                      )}
                      {item.status === 'processing' && (
                        <>
                          <Loader2 className="w-3.5 h-3.5 text-indigo-600 animate-spin" />
                          <span className="text-indigo-700">Analyzing</span>
                        </>
                      )}
                      {item.status === 'failed' && (
                        <>
                          <AlertCircle className="w-3.5 h-3.5 text-red-600" />
                          <span className="text-red-700">Failed</span>
                        </>
                      )}
                      {item.status === 'pending' && (
                        <>
                          <Clock className="w-3.5 h-3.5 text-slate-400" />
                          <span className="text-slate-500">Pending</span>
                        </>
                      )}
                    </span>
                  </div>

                  {item.errorMessage && (
                    <p className="text-[11px] text-red-600 line-clamp-2" title={item.errorMessage}>
                      {item.errorMessage}
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>

          {totalPages > 1 && (
            <div className="px-6 py-3.5 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600">
              <span className="tabular-nums">
                Page {safePage} of {totalPages}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="px-3 py-1.5 border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-40"
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="px-3 py-1.5 border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
