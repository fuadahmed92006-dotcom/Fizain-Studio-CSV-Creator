import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { Menu, Download, FolderOpen, CheckCircle2, AlertCircle, X, LogIn } from 'lucide-react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { SidebarNav } from './components/SidebarNav';
import { DashboardView } from './components/DashboardView';
import { ImageWorkspaceView } from './components/ImageWorkspaceView';
import { MetadataEditorView } from './components/MetadataEditorView';
import { SettingsView } from './components/SettingsView';
import { ConfirmModal } from './components/ConfirmModal';
import { ImageDetailModal } from './components/ImageDetailModal';
import { clampAdobeCategoryId } from './data/adobeCategories';
import {
  auth,
  loadUserPreferences,
  saveUserPreferences,
  signInWithGoogle,
  signOutUser,
  testFirestoreConnection,
} from './firebase';
import {
  DEFAULT_SETTINGS,
  STOCK_PLATFORMS,
  type AppSettings,
  type ImageMetadataItem,
  type NavSection,
  type ServerHealthStatus,
  type SessionUsageStats,
  type StockSiteId,
} from './types/metadata';
import {
  createThumbnailUrl,
  extractFilesFromDataTransfer,
  getFileExtension,
  isSupportedImageFile,
  prepareImageForAnalysis,
} from './utils/imageProcessor';
import {
  exportAllMetadataCsv,
  exportSelectedPlatformsCsvs,
} from './utils/csvExporter';

const SETTINGS_STORAGE_KEY = 'fizain_studio_settings_v2';

function normalizeSettings(raw: Partial<AppSettings> | null | undefined): AppSettings {
  if (!raw) return DEFAULT_SETTINGS;
  const validSiteSet = new Set(STOCK_PLATFORMS.map((p) => p.id));
  const filteredSites = Array.isArray(raw.selectedStockSites)
    ? raw.selectedStockSites.filter((s): s is StockSiteId => validSiteSet.has(s))
    : [];

  return {
    model: raw.model ?? DEFAULT_SETTINGS.model,
    thinkingLevel:
      raw.thinkingLevel === 'low' || raw.thinkingLevel === 'medium' || raw.thinkingLevel === 'high'
        ? raw.thinkingLevel
        : DEFAULT_SETTINGS.thinkingLevel,
    batchSize:
      typeof raw.batchSize === 'number'
        ? Math.max(1, Math.min(10, Math.round(raw.batchSize)))
        : DEFAULT_SETTINGS.batchSize,
    processingDelayMs:
      typeof raw.processingDelayMs === 'number'
        ? Math.max(0, Math.min(10000, Math.round(raw.processingDelayMs)))
        : DEFAULT_SETTINGS.processingDelayMs,
    keywordLimit:
      typeof raw.keywordLimit === 'number'
        ? Math.max(5, Math.min(49, Math.round(raw.keywordLimit)))
        : DEFAULT_SETTINGS.keywordLimit,
    autoRetryCount:
      typeof raw.autoRetryCount === 'number'
        ? Math.max(0, Math.min(5, Math.round(raw.autoRetryCount)))
        : DEFAULT_SETTINGS.autoRetryCount,
    selectedStockSites:
      filteredSites.length > 0 ? filteredSites : DEFAULT_SETTINGS.selectedStockSites,
  };
}

function loadSavedSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    return normalizeSettings(JSON.parse(raw) as Partial<AppSettings>);
  } catch {
    return DEFAULT_SETTINGS;
  }
}

interface BannerNotification {
  type: 'success' | 'error';
  message: string;
}

export default function App() {
  const [activeSection, setActiveSection] = useState<NavSection>('dashboard');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);

  const [items, setItems] = useState<ImageMetadataItem[]>([]);
  const itemsRef = useRef<ImageMetadataItem[]>([]);
  itemsRef.current = items;

  const [settings, setSettings] = useState<AppSettings>(loadSavedSettings);
  const settingsRef = useRef<AppSettings>(settings);
  settingsRef.current = settings;

  const [health, setHealth] = useState<ServerHealthStatus | null>(null);
  const [checkingHealth, setCheckingHealth] = useState(false);

  const [usageStats, setUsageStats] = useState<SessionUsageStats>({
    totalRequests: 0,
    successfulRequests: 0,
    failedRequests: 0,
    totalTokens: 0,
  });

  const [isIngesting, setIsIngesting] = useState(false);
  const [ingestionError, setIngestionError] = useState<string | null>(null);

  const [isProcessing, setIsProcessing] = useState(false);
  const [isPaused, setIsPaused] = useState(false);

  const pausedRef = useRef(false);
  const cancelledRef = useRef(false);
  const activeAbortControllersRef = useRef<Set<AbortController>>(new Set());

  const [inspectedItemId, setInspectedItemId] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<null | {
    title: string;
    message: string;
    confirmLabel: string;
    onConfirm: () => void;
  }>(null);

  const [banner, setBanner] = useState<BannerNotification | null>(null);

  const folderInputRef = useRef<HTMLInputElement>(null);
  const filesInputRef = useRef<HTMLInputElement>(null);

  const showBanner = useCallback((type: 'success' | 'error', message: string) => {
    setBanner({ type, message });
  }, []);

  useEffect(() => {
    if (!banner) return;
    const timer = setTimeout(() => setBanner(null), 5000);
    return () => clearTimeout(timer);
  }, [banner]);

  // Boot Firestore connection check + subscribe to Google Auth state
  useEffect(() => {
    testFirestoreConnection();
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser) {
        try {
          const remotePrefs = await loadUserPreferences(nextUser.uid);
          if (remotePrefs) {
            setSettings((prev) => normalizeSettings({ ...prev, ...remotePrefs }));
          }
        } catch {
          // Non-fatal if first sign-in or offline
        }
      }
    });
    return unsub;
  }, []);

  // Debounced Firestore sync when user is signed in
  useEffect(() => {
    if (!user) return;
    const timer = setTimeout(() => {
      saveUserPreferences(user, settings).catch(() => {
        // Logged via handleFirestoreError if fatal
      });
    }, 800);
    return () => clearTimeout(timer);
  }, [user, settings]);

  const handleGoogleSignIn = async () => {
    setAuthLoading(true);
    try {
      const signedInUser = await signInWithGoogle();
      showBanner(
        'success',
        `Signed in as ${signedInUser.displayName || signedInUser.email || 'Google User'}.`,
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google sign-in was cancelled or failed.';
      showBanner('error', msg);
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    try {
      await signOutUser();
      showBanner('success', 'Signed out of Google account.');
    } catch {
      showBanner('error', 'Unable to sign out right now.');
    }
  };

  const fetchHealth = useCallback(async () => {
    setCheckingHealth(true);
    try {
      const res = await fetch('/api/health');
      if (res.ok) {
        const data = (await res.json()) as ServerHealthStatus;
        setHealth(data);
      }
    } catch {
      // Ignore transient network errors on initial health poll
    } finally {
      setCheckingHealth(false);
    }
  }, []);

  useEffect(() => {
    fetchHealth();
  }, [fetchHealth]);

  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // Ignore storage quota errors
    }
  }, [settings]);

  useEffect(() => {
    return () => {
      for (const item of itemsRef.current) {
        if (item.thumbnailUrl) {
          URL.revokeObjectURL(item.thumbnailUrl);
        }
      }
    };
  }, []);

  const revokeUrls = (list: ImageMetadataItem[]) => {
    for (const item of list) {
      if (item.thumbnailUrl) {
        URL.revokeObjectURL(item.thumbnailUrl);
      }
    }
  };

  const ingestFiles = useCallback(
    async (rawFiles: File[]) => {
      if (!auth.currentUser) {
        showBanner('error', 'Please sign in with Google to load images and create CSV files.');
        setActiveSection('workspace');
        return;
      }
      setIngestionError(null);
      const supported = rawFiles.filter(isSupportedImageFile);

      if (supported.length === 0) {
        setIngestionError(
          'No supported image or vector files were detected. Supported formats include JPG, JPEG, PNG, WEBP, TIFF, AI, EPS, SVG, PSD, PDF, HEIC, AVIF, BMP, and GIF.',
        );
        return;
      }

      supported.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));

      setIsIngesting(true);
      try {
        const existingSignatures = new Set(
          itemsRef.current.map((i) => `${i.filename}::${i.sizeBytes}`),
        );

        const uniqueFiles = supported.filter(
          (f) => !existingSignatures.has(`${f.name}::${f.size}`),
        );

        if (uniqueFiles.length === 0) {
          showBanner('error', 'All detected images in this folder are already loaded.');
          setActiveSection('workspace');
          return;
        }

        const newItems: ImageMetadataItem[] = uniqueFiles.map((file) => ({
          id: `${crypto.randomUUID()}`,
          file,
          filename: file.name,
          relativePath: file.webkitRelativePath || file.name,
          sizeBytes: file.size,
          extension: getFileExtension(file.name),
          thumbnailUrl: '',
          selected: true,
          status: 'pending',
          title: '',
          description: '',
          keywords: [],
          categoryId: 8,
          releases: '',
        }));

        setItems((prev) => [...prev, ...newItems]);
        setActiveSection('workspace');
        showBanner('success', `Loaded ${newItems.length} local files. Generating previews...`);

        // Concurrent worker pool (6 workers) renders thumbnails rapidly without blocking UI
        let nextIndex = 0;
        const workerCount = Math.min(6, newItems.length);
        const runThumbWorker = async () => {
          while (nextIndex < newItems.length) {
            const idx = nextIndex;
            nextIndex += 1;
            const entry = newItems[idx];
            const url = await createThumbnailUrl(entry.file);
            if (url) {
              setItems((prev) =>
                prev.map((row) => (row.id === entry.id ? { ...row, thumbnailUrl: url } : row)),
              );
            }
          }
        };

        await Promise.all(Array.from({ length: workerCount }, () => runThumbWorker()));
      } catch (err) {
        setIngestionError(
          err instanceof Error ? err.message : 'Failed to read selected folder images.',
        );
      } finally {
        setIsIngesting(false);
      }
    },
    [showBanner],
  );

  const handleFolderInputChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (fileList && fileList.length > 0) {
      await ingestFiles(Array.from(fileList));
    }
    e.target.value = '';
  };

  const handleFilesInputChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (fileList && fileList.length > 0) {
      await ingestFiles(Array.from(fileList));
    }
    e.target.value = '';
  };

  const handleDropDataTransfer = async (dt: DataTransfer) => {
    setIsIngesting(true);
    try {
      const files = await extractFilesFromDataTransfer(dt);
      await ingestFiles(files);
    } catch (err) {
      setIngestionError(
        err instanceof Error ? err.message : 'Unable to read dropped folder contents.',
      );
      setIsIngesting(false);
    }
  };

  const analyzeSingleItem = useCallback(async (itemId: string): Promise<void> => {
    const target = itemsRef.current.find((i) => i.id === itemId);
    if (!target) return;

    setItems((prev) =>
      prev.map((row) =>
        row.id === itemId ? { ...row, status: 'processing', errorMessage: undefined } : row,
      ),
    );

    const maxRetries = Math.max(0, Math.min(5, settingsRef.current.autoRetryCount));

    for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
      if (cancelledRef.current) {
        setItems((prev) =>
          prev.map((row) =>
            row.id === itemId ? { ...row, status: 'pending', errorMessage: undefined } : row,
          ),
        );
        return;
      }

      const controller = new AbortController();
      activeAbortControllersRef.current.add(controller);

      try {
        const currentUser = auth.currentUser;
        if (!currentUser) {
          throw new Error('Please sign in with Google to analyze images.');
        }
        const idToken = await currentUser.getIdToken();
        const { base64, mimeType } = await prepareImageForAnalysis(target.file);
        const currentSettings = settingsRef.current;

        const response = await fetch('/api/analyze-image', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          signal: controller.signal,
          body: JSON.stringify({
            imageBase64: base64,
            mimeType,
            model: currentSettings.model,
            thinkingLevel: currentSettings.thinkingLevel,
            keywordLimit: currentSettings.keywordLimit,
          }),
        });

        const payload = (await response.json()) as {
          title?: string;
          description?: string;
          keywords?: string[];
          categoryId?: number;
          totalTokens?: number;
          message?: string;
          code?: string;
        };

        if (!response.ok) {
          const nonRetryable =
            response.status === 401 ||
            payload.code === 'AUTH_REQUIRED' ||
            payload.code === 'AUTH_INVALID' ||
            payload.code === 'API_KEY_INVALID' ||
            payload.code === 'API_KEY_MISSING' ||
            payload.code === 'PERMISSION_DENIED' ||
            payload.code === 'MODEL_NOT_FOUND';

          if (!nonRetryable && attempt < maxRetries) {
            await new Promise((r) => setTimeout(r, 300 * (attempt + 1)));
            continue;
          }
          throw new Error(payload.message || `API error (${response.status})`);
        }

        const keywords = Array.isArray(payload.keywords)
          ? payload.keywords.slice(0, currentSettings.keywordLimit)
          : [];

        setItems((prev) =>
          prev.map((row) =>
            row.id === itemId
              ? {
                  ...row,
                  status: 'completed',
                  title: payload.title ?? '',
                  description: payload.description ?? '',
                  keywords,
                  categoryId: clampAdobeCategoryId(payload.categoryId),
                  errorMessage: undefined,
                  processedAt: Date.now(),
                }
              : row,
          ),
        );

        setUsageStats((prev) => ({
          totalRequests: prev.totalRequests + 1,
          successfulRequests: prev.successfulRequests + 1,
          failedRequests: prev.failedRequests,
          totalTokens: prev.totalTokens + (payload.totalTokens ?? 0),
        }));
        return;
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          setItems((prev) =>
            prev.map((row) =>
              row.id === itemId ? { ...row, status: 'pending', errorMessage: undefined } : row,
            ),
          );
          return;
        }

        const msgText = err instanceof Error ? err.message : '';
        const isAuthError = msgText.toLowerCase().includes('sign in with google');
        if (!isAuthError && attempt < maxRetries) {
          await new Promise((r) => setTimeout(r, 300 * (attempt + 1)));
          continue;
        }

        const message = err instanceof Error ? err.message : 'Failed to analyze image.';
        setItems((prev) =>
          prev.map((row) =>
            row.id === itemId ? { ...row, status: 'failed', errorMessage: message } : row,
          ),
        );

        setUsageStats((prev) => ({
          ...prev,
          totalRequests: prev.totalRequests + 1,
          failedRequests: prev.failedRequests + 1,
        }));
        return;
      } finally {
        activeAbortControllersRef.current.delete(controller);
      }
    }
  }, []);

  const sleepWithCancel = (ms: number) =>
    new Promise<void>((resolve) => {
      if (ms <= 0) {
        resolve();
        return;
      }
      const start = Date.now();
      const tick = () => {
        if (cancelledRef.current || Date.now() - start >= ms) {
          resolve();
          return;
        }
        setTimeout(tick, 80);
      };
      tick();
    });

  const waitWhilePaused = () =>
    new Promise<void>((resolve) => {
      const check = () => {
        if (cancelledRef.current || !pausedRef.current) {
          resolve();
          return;
        }
        setTimeout(check, 120);
      };
      check();
    });

  const runWorkerPoolQueue = useCallback(
    async (queueIds: string[]) => {
      if (queueIds.length === 0) return;

      pausedRef.current = false;
      cancelledRef.current = false;
      setIsPaused(false);
      setIsProcessing(true);

      let cursor = 0;
      const concurrency = Math.max(
        1,
        Math.min(10, Math.min(queueIds.length, settingsRef.current.batchSize)),
      );

      const worker = async () => {
        while (true) {
          if (cancelledRef.current) break;
          if (pausedRef.current) {
            await waitWhilePaused();
            if (cancelledRef.current) break;
          }

          const idx = cursor;
          cursor += 1;
          if (idx >= queueIds.length) break;

          await analyzeSingleItem(queueIds[idx]);

          if (cancelledRef.current) break;
          const delay = settingsRef.current.processingDelayMs;
          if (delay > 0 && cursor < queueIds.length) {
            await sleepWithCancel(delay);
          }
        }
      };

      await Promise.all(Array.from({ length: concurrency }, () => worker()));

      setIsProcessing(false);
      setIsPaused(false);
      pausedRef.current = false;

      if (!cancelledRef.current) {
        const latest = itemsRef.current;
        const done = latest.filter((i) => i.status === 'completed').length;
        const failed = latest.filter((i) => i.status === 'failed').length;
        showBanner(
          failed > 0 && done === 0 ? 'error' : 'success',
          `Batch finished: ${done} completed${failed > 0 ? `, ${failed} failed (retryable)` : ''}.`,
        );
      }
    },
    [analyzeSingleItem, showBanner],
  );

  const handleStartProcessing = () => {
    if (!user) {
      showBanner('error', 'Please sign in with Google to analyze images and create CSV files.');
      return;
    }

    const selectedPending = items
      .filter((i) => i.selected && i.status !== 'completed')
      .map((i) => i.id);
    const fallbackPending = items.filter((i) => i.status !== 'completed').map((i) => i.id);
    const queue = selectedPending.length > 0 ? selectedPending : fallbackPending;

    if (queue.length === 0) {
      showBanner('error', 'No pending images to process. All images are already completed.');
      return;
    }

    runWorkerPoolQueue(queue);
  };

  const handlePauseProcessing = () => {
    pausedRef.current = true;
    setIsPaused(true);
  };

  const handleResumeProcessing = () => {
    pausedRef.current = false;
    setIsPaused(false);
  };

  const handleCancelProcessing = () => {
    cancelledRef.current = true;
    pausedRef.current = false;
    setIsPaused(false);
    for (const ctrl of activeAbortControllersRef.current) {
      ctrl.abort();
    }
    activeAbortControllersRef.current.clear();
    setIsProcessing(false);
    showBanner('success', 'Processing cancelled. Already completed results were kept.');
  };

  const handleRetryFailed = () => {
    const failedIds = items.filter((i) => i.status === 'failed').map((i) => i.id);
    if (failedIds.length === 0) return;
    setItems((prev) =>
      prev.map((row) =>
        row.status === 'failed' ? { ...row, status: 'pending', errorMessage: undefined } : row,
      ),
    );
    runWorkerPoolQueue(failedIds);
  };

  const handleUpdateItem = (id: string, patch: Partial<ImageMetadataItem>) => {
    setItems((prev) => prev.map((row) => (row.id === id ? { ...row, ...patch } : row)));
  };

  const handleDeleteItem = (id: string) => {
    const target = itemsRef.current.find((i) => i.id === id);
    if (target?.thumbnailUrl) {
      URL.revokeObjectURL(target.thumbnailUrl);
    }
    setItems((prev) => prev.filter((row) => row.id !== id));
    if (inspectedItemId === id) {
      setInspectedItemId(null);
    }
  };

  const handleRemoveSelected = () => {
    const toRemove = itemsRef.current.filter((i) => i.selected);
    revokeUrls(toRemove);
    setItems((prev) => prev.filter((i) => !i.selected));
  };

  const executeClearAll = () => {
    revokeUrls(itemsRef.current);
    setItems([]);
    setInspectedItemId(null);
    setConfirmAction(null);
    showBanner('success', 'Cleared all loaded images and metadata.');
  };

  const handleClearAllRequest = () => {
    if (items.length === 0) return;
    const hasResults = items.some((i) => i.status === 'completed');
    if (hasResults) {
      setConfirmAction({
        title: 'Clear all images and generated metadata?',
        message:
          'This removes all loaded thumbnails and AI-generated titles, descriptions, and keywords from this session. Export your CSVs first if you want to keep your work.',
        confirmLabel: 'Clear All Results',
        onConfirm: executeClearAll,
      });
    } else {
      executeClearAll();
    }
  };

  const handleExport = async (kind: 'platforms' | 'all', scope: 'completed' | 'selected') => {
    if (!user) {
      showBanner('error', 'Please sign in with Google to create and download CSV files.');
      return;
    }

    const candidates =
      scope === 'selected'
        ? items.filter((i) => i.selected && i.status === 'completed')
        : items.filter((i) => i.status === 'completed');

    if (candidates.length === 0) {
      showBanner('error', 'No successfully processed images match your export selection yet.');
      return;
    }

    if (kind === 'all') {
      const summary = exportAllMetadataCsv(candidates);
      showBanner(
        'success',
        `Downloaded ${summary.filename} (${summary.rowCount} rows, UTF-8 CSV).`,
      );
      return;
    }

    const summaries = await exportSelectedPlatformsCsvs(settings.selectedStockSites, candidates);
    if (summaries.length === 1) {
      const s = summaries[0];
      showBanner(
        'success',
        `Downloaded ${s.platformName} CSV (${s.filename}, ${s.rowCount} rows).`,
      );
    } else {
      const names = summaries.map((s) => s.platformName).join(', ');
      showBanner(
        'success',
        `Downloaded ${summaries.length} separate CSV files (${names}) for ${candidates.length} images.`,
      );
    }
  };

  const completedCount = useMemo(
    () => items.filter((i) => i.status === 'completed').length,
    [items],
  );

  const inspectedItem = useMemo(
    () => items.find((i) => i.id === inspectedItemId) ?? null,
    [items, inspectedItemId],
  );

  const pageTitleMap: Record<NavSection, string> = {
    dashboard: 'Dashboard',
    workspace: 'Image Workspace',
    editor: 'Metadata Editor',
    settings: 'Gemini API & Settings',
  };

  const headerDownloadLabel =
    settings.selectedStockSites.length > 1
      ? `Download ${settings.selectedStockSites.length} CSVs`
      : `Download ${
          STOCK_PLATFORMS.find((p) => p.id === settings.selectedStockSites[0])?.name ?? 'CSV'
        } CSV`;

  return (
    <div className="min-h-screen flex bg-[#F8F9FB] text-slate-900">
      {/* Hidden local folder & file inputs */}
      <input
        ref={folderInputRef}
        type="file"
        multiple
        webkitdirectory=""
        className="hidden"
        onChange={handleFolderInputChange}
      />
      <input
        ref={filesInputRef}
        type="file"
        multiple
        accept=".jpg,.jpeg,.jfif,.png,.webp,.tif,.tiff,.ai,.eps,.ps,.pdf,.svg,.psd,.heic,.heif,.avif,.bmp,.gif,.tga,.ico,image/*,application/postscript,application/illustrator,application/pdf"
        className="hidden"
        onChange={handleFilesInputChange}
      />

      <SidebarNav
        activeSection={activeSection}
        onNavigate={setActiveSection}
        totalImages={items.length}
        completedCount={completedCount}
        mobileOpen={mobileNavOpen}
        onCloseMobile={() => setMobileNavOpen(false)}
        user={user}
        authLoading={authLoading}
        onGoogleSignIn={handleGoogleSignIn}
        onSignOut={handleSignOut}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 h-16 bg-white border-b border-slate-200 px-4 sm:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 rounded-lg"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 min-w-0 text-sm">
              <span className="font-display font-semibold text-slate-900 truncate">
                Fizain Studio CSV Creator
              </span>
              <span className="text-slate-300 hidden sm:inline" aria-hidden="true">
                /
              </span>
              <span className="text-slate-500 hidden sm:inline whitespace-nowrap">
                {pageTitleMap[activeSection]}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {!user ? (
              <button
                type="button"
                disabled={authLoading}
                onClick={handleGoogleSignIn}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
              >
                <LogIn className="w-4 h-4" />
                {authLoading ? 'Signing in...' : 'Sign in with Google'}
              </button>
            ) : completedCount > 0 ? (
              <button
                type="button"
                onClick={() => handleExport('platforms', 'completed')}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 transition-colors whitespace-nowrap shrink-0"
              >
                <Download className="w-4 h-4" />
                {headerDownloadLabel}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => folderInputRef.current?.click()}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 transition-colors whitespace-nowrap shrink-0"
              >
                <FolderOpen className="w-4 h-4" />
                Select Folder
              </button>
            )}
          </div>
        </header>

        {/* Main Content Viewport */}
        <main className="flex-1 p-4 sm:p-8 max-w-[1440px] w-full mx-auto">
          {banner && (
            <div
              role="status"
              className={`mb-6 px-4 py-3 rounded-xl border flex items-center justify-between gap-3 text-sm ${
                banner.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-red-50 border-red-200 text-red-900'
              }`}
            >
              <div className="flex items-center gap-2.5">
                {banner.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                )}
                <span>{banner.message}</span>
              </div>
              <button
                type="button"
                onClick={() => setBanner(null)}
                aria-label="Dismiss notification"
                className="p-1 text-slate-500 hover:text-slate-900 rounded"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {activeSection === 'dashboard' && (
            <DashboardView
              items={items}
              settings={settings}
              health={health}
              usageStats={usageStats}
              user={user}
              authReady={authReady}
              authLoading={authLoading}
              onGoogleSignIn={handleGoogleSignIn}
              onSelectFolderClick={() => {
                if (!user) {
                  handleGoogleSignIn();
                  return;
                }
                folderInputRef.current?.click();
              }}
              onNavigate={setActiveSection}
            />
          )}

          {activeSection === 'workspace' && (
            <ImageWorkspaceView
              items={items}
              settings={settings}
              user={user}
              authReady={authReady}
              authLoading={authLoading}
              onGoogleSignIn={handleGoogleSignIn}
              isProcessing={isProcessing}
              isPaused={isPaused}
              isIngesting={isIngesting}
              ingestionError={ingestionError}
              onUpdateSettings={(patch) => setSettings((prev) => ({ ...prev, ...patch }))}
              onSelectFolderClick={() => folderInputRef.current?.click()}
              onSelectFilesClick={() => filesInputRef.current?.click()}
              onDropDataTransfer={handleDropDataTransfer}
              onToggleSelect={(id) =>
                setItems((prev) =>
                  prev.map((row) => (row.id === id ? { ...row, selected: !row.selected } : row)),
                )
              }
              onSelectAll={() =>
                setItems((prev) => prev.map((row) => ({ ...row, selected: true })))
              }
              onDeselectAll={() =>
                setItems((prev) => prev.map((row) => ({ ...row, selected: false })))
              }
              onRemoveSelected={handleRemoveSelected}
              onClearAllRequest={handleClearAllRequest}
              onStartProcessing={handleStartProcessing}
              onPauseProcessing={handlePauseProcessing}
              onResumeProcessing={handleResumeProcessing}
              onCancelProcessing={handleCancelProcessing}
              onRetryFailed={handleRetryFailed}
              onInspectItem={(id) => setInspectedItemId(id)}
              onNavigate={setActiveSection}
              onDownloadSelectedPlatformsCsv={() => handleExport('platforms', 'completed')}
            />
          )}

          {activeSection === 'editor' && (
            <MetadataEditorView
              items={items}
              user={user}
              authReady={authReady}
              authLoading={authLoading}
              onGoogleSignIn={handleGoogleSignIn}
              keywordLimit={settings.keywordLimit}
              selectedStockSites={settings.selectedStockSites}
              isProcessing={isProcessing}
              onUpdateStockSites={(sites) =>
                setSettings((prev) => ({ ...prev, selectedStockSites: sites }))
              }
              onUpdateItem={handleUpdateItem}
              onRegenerateItem={(id) => analyzeSingleItem(id)}
              onDeleteItem={handleDeleteItem}
              onToggleSelect={(id) =>
                setItems((prev) =>
                  prev.map((row) => (row.id === id ? { ...row, selected: !row.selected } : row)),
                )
              }
              onSelectAllFiltered={(ids, selected) => {
                const setIds = new Set(ids);
                setItems((prev) =>
                  prev.map((row) => (setIds.has(row.id) ? { ...row, selected } : row)),
                );
              }}
              onDeleteSelected={handleRemoveSelected}
              onClearAllResultsRequest={handleClearAllRequest}
              onInspectItem={(id) => setInspectedItemId(id)}
              onExportSelectedPlatformsCsv={(scope) => handleExport('platforms', scope)}
              onExportAllCsv={(scope) => handleExport('all', scope)}
              onNavigate={setActiveSection}
            />
          )}

          {activeSection === 'settings' && (
            <SettingsView
              settings={settings}
              health={health}
              checkingHealth={checkingHealth}
              user={user}
              authLoading={authLoading}
              onGoogleSignIn={handleGoogleSignIn}
              onSignOut={handleSignOut}
              onUpdateSettings={(patch) => setSettings((prev) => ({ ...prev, ...patch }))}
              onResetSettings={() => setSettings(DEFAULT_SETTINGS)}
              onRefreshHealth={fetchHealth}
            />
          )}
        </main>
      </div>

      <ImageDetailModal
        item={inspectedItem}
        keywordLimit={settings.keywordLimit}
        onClose={() => setInspectedItemId(null)}
        onUpdateItem={handleUpdateItem}
        onRegenerateItem={(id) => analyzeSingleItem(id)}
      />

      <ConfirmModal
        open={Boolean(confirmAction)}
        title={confirmAction?.title ?? ''}
        message={confirmAction?.message ?? ''}
        confirmLabel={confirmAction?.confirmLabel ?? 'Confirm'}
        onConfirm={() => confirmAction?.onConfirm()}
        onCancel={() => setConfirmAction(null)}
      />
    </div>
  );
}
