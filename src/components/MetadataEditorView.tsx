import { useMemo, useState, type KeyboardEvent } from 'react';
import {
  Search,
  Download,
  FileSpreadsheet,
  Trash2,
  RefreshCw,
  Copy,
  Check,
  X,
  Plus,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Clock,
  Image as ImageIcon,
  Maximize2,
  FolderOpen,
  LogIn,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { ADOBE_STOCK_CATEGORIES } from '../data/adobeCategories';
import {
  STOCK_PLATFORMS,
  type ImageMetadataItem,
  type ImageStatus,
  type NavSection,
  type StockSiteId,
} from '../types/metadata';

interface MetadataEditorViewProps {
  items: ImageMetadataItem[];
  user: User | null;
  authReady: boolean;
  authLoading: boolean;
  onGoogleSignIn: () => void;
  keywordLimit: number;
  selectedStockSites: StockSiteId[];
  isProcessing: boolean;
  onUpdateStockSites: (sites: StockSiteId[]) => void;
  onUpdateItem: (id: string, patch: Partial<ImageMetadataItem>) => void;
  onRegenerateItem: (id: string) => void;
  onDeleteItem: (id: string) => void;
  onToggleSelect: (id: string) => void;
  onSelectAllFiltered: (ids: string[], selected: boolean) => void;
  onDeleteSelected: () => void;
  onClearAllResultsRequest: () => void;
  onInspectItem: (id: string) => void;
  onExportSelectedPlatformsCsv: (scope: 'completed' | 'selected') => void;
  onExportAllCsv: (scope: 'completed' | 'selected') => void;
  onNavigate: (section: NavSection) => void;
}

type FilterTab = 'all' | ImageStatus;

export function MetadataEditorView({
  items,
  user,
  authReady,
  authLoading,
  onGoogleSignIn,
  keywordLimit,
  selectedStockSites,
  isProcessing,
  onUpdateStockSites,
  onUpdateItem,
  onRegenerateItem,
  onDeleteItem,
  onToggleSelect,
  onSelectAllFiltered,
  onDeleteSelected,
  onClearAllResultsRequest,
  onInspectItem,
  onExportSelectedPlatformsCsv,
  onExportAllCsv,
  onNavigate,
}: MetadataEditorViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<FilterTab>('all');
  const [exportScope, setExportScope] = useState<'completed' | 'selected'>('completed');
  const [pageSize, setPageSize] = useState<number>(25);
  const [page, setPage] = useState<number>(1);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [keywordDrafts, setKeywordDrafts] = useState<Record<string, string>>({});

  const counts = useMemo(() => {
    let completed = 0;
    let pending = 0;
    let failed = 0;
    let processing = 0;
    for (const item of items) {
      if (item.status === 'completed') completed += 1;
      else if (item.status === 'failed') failed += 1;
      else if (item.status === 'processing') processing += 1;
      else pending += 1;
    }
    return {
      all: items.length,
      completed,
      pending: pending + processing,
      failed,
    };
  }, [items]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (statusFilter === 'completed' && item.status !== 'completed') return false;
      if (statusFilter === 'failed' && item.status !== 'failed') return false;
      if (
        statusFilter === 'pending' &&
        item.status !== 'pending' &&
        item.status !== 'processing'
      ) {
        return false;
      }
      if (!q) return true;
      return (
        item.filename.toLowerCase().includes(q) ||
        item.title.toLowerCase().includes(q) ||
        item.keywords.some((k) => k.toLowerCase().includes(q))
      );
    });
  }, [items, searchQuery, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredItems.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedItems = filteredItems.slice((safePage - 1) * pageSize, safePage * pageSize);

  const selectedCount = items.filter((i) => i.selected).length;
  const exportableCompletedCount = items.filter((i) => i.status === 'completed').length;
  const exportableSelectedCount = items.filter((i) => i.selected && i.status === 'completed').length;
  const canExport =
    exportScope === 'completed' ? exportableCompletedCount > 0 : exportableSelectedCount > 0;

  const allVisibleSelected =
    pagedItems.length > 0 && pagedItems.every((item) => item.selected);

  const toggleStockSite = (id: StockSiteId) => {
    const exists = selectedStockSites.includes(id);
    if (exists) {
      if (selectedStockSites.length === 1) return;
      onUpdateStockSites(selectedStockSites.filter((s) => s !== id));
    } else {
      onUpdateStockSites([...selectedStockSites, id]);
    }
  };

  const singleSiteName =
    STOCK_PLATFORMS.find((p) => p.id === selectedStockSites[0])?.name ?? 'Adobe Stock';
  const primaryDownloadLabel =
    selectedStockSites.length > 1
      ? `Download ${selectedStockSites.length} Separate CSVs`
      : `Download ${singleSiteName} CSV`;

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1400);
    } catch {
      // Clipboard blocked
    }
  };

  const handleAddKeyword = (item: ImageMetadataItem) => {
    const raw = keywordDrafts[item.id] ?? '';
    const tokens = raw
      .split(',')
      .map((t) => t.trim().toLowerCase())
      .filter(Boolean);
    if (tokens.length === 0) return;

    const existing = new Set(item.keywords.map((k) => k.toLowerCase()));
    const next = [...item.keywords];
    for (const token of tokens) {
      if (next.length >= keywordLimit) break;
      if (!existing.has(token)) {
        existing.add(token);
        next.push(token);
      }
    }
    onUpdateItem(item.id, { keywords: next });
    setKeywordDrafts((prev) => ({ ...prev, [item.id]: '' }));
  };

  const handleKeywordKeyDown = (e: KeyboardEvent<HTMLInputElement>, item: ImageMetadataItem) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleAddKeyword(item);
    }
  };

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
          Please sign in with your Google account to review image metadata and download platform
          CSV files.
        </p>
        <button
          type="button"
          disabled={authLoading}
          onClick={onGoogleSignIn}
          className="mt-6 inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
        >
          <LogIn className="w-4 h-4" />
          {authLoading ? 'Signing in...' : 'Sign in with Google'}
        </button>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
        <div className="mx-auto w-12 h-12 rounded-xl bg-slate-100 text-slate-500 flex items-center justify-center">
          <FileSpreadsheet className="w-6 h-6" />
        </div>
        <h2 className="mt-4 font-display text-lg font-semibold text-slate-900">
          No image metadata to edit yet
        </h2>
        <p className="mt-1.5 text-sm text-slate-600 max-w-md mx-auto">
          Select a local folder of images in Image Workspace and run AI analysis to populate your
          editable stock metadata table.
        </p>
        <button
          type="button"
          onClick={() => onNavigate('workspace')}
          className="mt-6 inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 transition-colors"
        >
          <FolderOpen className="w-4 h-4" />
          Go to Image Workspace
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Stock Website CSV Selector & Export Bar */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="font-display text-base font-semibold text-slate-900">
              Metadata Editor &amp; Multi-Platform CSV Export
            </h2>
            <p className="text-xs text-slate-500 tabular-nums">
              {exportableCompletedCount} processed · {selectedCount} rows selected · Generates a
              separate UTF-8 CSV file for each selected website
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => setExportScope('completed')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  exportScope === 'completed'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                All Processed ({exportableCompletedCount})
              </button>
              <button
                type="button"
                onClick={() => setExportScope('selected')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  exportScope === 'selected'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Selected Only ({exportableSelectedCount})
              </button>
            </div>

            <button
              type="button"
              disabled={!canExport}
              onClick={() => onExportSelectedPlatformsCsv(exportScope)}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-4 h-4" />
              {primaryDownloadLabel}
            </button>

            <button
              type="button"
              disabled={!canExport}
              onClick={() => onExportAllCsv(exportScope)}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
            >
              <FileSpreadsheet className="w-4 h-4 text-slate-500" />
              Download All Metadata CSV
            </button>

            <button
              type="button"
              disabled={isProcessing}
              onClick={onClearAllResultsRequest}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg hover:bg-red-100 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
            >
              <Trash2 className="w-4 h-4" />
              Clear All Results
            </button>
          </div>
        </div>

        {/* Multi-Website Target Selection */}
        <div className="pt-4 border-t border-slate-100 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-700">
              Select Stock Websites for CSV Export ({selectedStockSites.length} selected):
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onUpdateStockSites(STOCK_PLATFORMS.map((p) => p.id))}
                className="text-xs font-medium text-indigo-600 hover:text-indigo-700"
              >
                Select All
              </button>
              <span className="text-slate-300">·</span>
              <button
                type="button"
                onClick={() => onUpdateStockSites(['adobe_stock'])}
                className="text-xs font-medium text-slate-500 hover:text-slate-800"
              >
                Adobe Stock Only
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
            {STOCK_PLATFORMS.map((platform) => {
              const active = selectedStockSites.includes(platform.id);
              return (
                <label
                  key={platform.id}
                  title={platform.columnsSummary}
                  className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-xs font-medium cursor-pointer transition-colors ${
                    active
                      ? 'border-indigo-600 bg-indigo-50 text-indigo-800'
                      : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={active}
                    onChange={() => toggleStockSite(platform.id)}
                    className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  <span className="truncate">{platform.name}</span>
                </label>
              );
            })}
          </div>
        </div>
      </section>

      {/* Search & Filter Toolbar */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setPage(1);
                }}
                placeholder="Search filename, title, or keyword..."
                className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {(
                [
                  { id: 'all', label: 'All', count: counts.all },
                  { id: 'completed', label: 'Successful', count: counts.completed },
                  { id: 'pending', label: 'Pending', count: counts.pending },
                  { id: 'failed', label: 'Failed', count: counts.failed },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setStatusFilter(tab.id);
                    setPage(1);
                  }}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap tabular-nums ${
                    statusFilter === tab.id
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label} ({tab.count})
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {selectedCount > 0 && (
              <button
                type="button"
                disabled={isProcessing}
                onClick={onDeleteSelected}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg hover:bg-red-100 disabled:opacity-40 whitespace-nowrap"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete Selected ({selectedCount})
              </button>
            )}

            <select
              aria-label="Rows per page"
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setPage(1);
              }}
              className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg text-slate-700"
            >
              <option value={25}>25 / page</option>
              <option value={50}>50 / page</option>
              <option value={100}>100 / page</option>
            </select>
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[1160px]">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <th className="py-3 pl-4 pr-2 w-24">
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={allVisibleSelected}
                      onChange={(e) =>
                        onSelectAllFiltered(
                          pagedItems.map((i) => i.id),
                          e.target.checked,
                        )
                      }
                      className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                    />
                    <span>Image</span>
                  </label>
                </th>
                <th className="py-3 px-3 w-44">Filename</th>
                <th className="py-3 px-3 w-64">Title</th>
                <th className="py-3 px-3 w-72">Description</th>
                <th className="py-3 px-3 min-w-[280px]">Keywords</th>
                <th className="py-3 px-3 w-48">Category</th>
                <th className="py-3 px-3 w-28">Status</th>
                <th className="py-3 pl-3 pr-4 w-28 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              {pagedItems.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-sm text-slate-500">
                    No matching images found for your current search or filter.
                  </td>
                </tr>
              ) : (
                pagedItems.map((item) => (
                  <tr key={item.id} className="align-top hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 pl-4 pr-2">
                      <div className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={item.selected}
                          onChange={() => onToggleSelect(item.id)}
                          aria-label={`Select ${item.filename}`}
                          className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                        />
                        <button
                          type="button"
                          onClick={() => onInspectItem(item.id)}
                          title="Inspect & edit in full modal"
                          className="relative w-14 h-11 rounded-md border border-slate-200 bg-slate-100 overflow-hidden shrink-0 group"
                        >
                          {item.thumbnailUrl ? (
                            <img
                              src={item.thumbnailUrl}
                              alt={item.filename}
                              loading="lazy"
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-slate-400">
                              <ImageIcon className="w-4 h-4" />
                            </div>
                          )}
                          <span className="absolute inset-0 bg-slate-900/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white">
                            <Maximize2 className="w-3.5 h-3.5" />
                          </span>
                        </button>
                      </div>
                    </td>

                    <td className="py-3 px-3">
                      <div className="font-mono text-xs font-medium text-slate-900 break-all">
                        {item.filename}
                      </div>
                      {item.filename.length > 30 && (
                        <p className="mt-1 text-[11px] text-amber-700">
                          {item.filename.length} chars (Adobe recommends &le;30)
                        </p>
                      )}
                    </td>

                    <td className="py-3 px-3">
                      <textarea
                        rows={2}
                        value={item.title}
                        maxLength={200}
                        placeholder="Image title..."
                        onChange={(e) => onUpdateItem(item.id, { title: e.target.value })}
                        className="w-full px-2.5 py-1.5 text-xs text-slate-900 bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 resize-y"
                      />
                      <div className="mt-1 flex items-center justify-between text-[11px] text-slate-400 tabular-nums">
                        <span>{item.title.length} / 200</span>
                        <button
                          type="button"
                          onClick={() => handleCopy(`title-${item.id}`, item.title)}
                          className="inline-flex items-center gap-1 text-slate-500 hover:text-indigo-600"
                        >
                          {copiedKey === `title-${item.id}` ? (
                            <>
                              <Check className="w-3 h-3 text-emerald-600" />
                              Copied
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" />
                              Copy
                            </>
                          )}
                        </button>
                      </div>
                    </td>

                    <td className="py-3 px-3">
                      <textarea
                        rows={3}
                        value={item.description}
                        placeholder="Visual description..."
                        onChange={(e) => onUpdateItem(item.id, { description: e.target.value })}
                        className="w-full px-2.5 py-1.5 text-xs text-slate-900 bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 resize-y"
                      />
                      <div className="mt-1 flex justify-end text-[11px]">
                        <button
                          type="button"
                          onClick={() => handleCopy(`desc-${item.id}`, item.description)}
                          className="inline-flex items-center gap-1 text-slate-500 hover:text-indigo-600"
                        >
                          {copiedKey === `desc-${item.id}` ? (
                            <>
                              <Check className="w-3 h-3 text-emerald-600" />
                              Copied
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" />
                              Copy
                            </>
                          )}
                        </button>
                      </div>
                    </td>

                    <td className="py-3 px-3">
                      <div className="flex flex-wrap gap-1 max-h-28 overflow-y-auto p-1.5 border border-slate-200 rounded-md bg-slate-50/70">
                        {item.keywords.length === 0 ? (
                          <span className="text-[11px] text-slate-400 px-1">No keywords</span>
                        ) : (
                          item.keywords.map((kw, idx) => (
                            <span
                              key={`${kw}-${idx}`}
                              className={`inline-flex items-center gap-1 px-1.5 py-0.5 text-[11px] rounded border ${
                                idx < 10
                                  ? 'bg-indigo-50 border-indigo-200 text-indigo-800 font-medium'
                                  : 'bg-white border-slate-200 text-slate-700'
                              }`}
                            >
                              <span>{kw}</span>
                              <button
                                type="button"
                                aria-label={`Remove ${kw}`}
                                onClick={() =>
                                  onUpdateItem(item.id, {
                                    keywords: item.keywords.filter((_, i) => i !== idx),
                                  })
                                }
                                className="text-slate-400 hover:text-red-600"
                              >
                                <X className="w-2.5 h-2.5" />
                              </button>
                            </span>
                          ))
                        )}
                      </div>

                      <div className="mt-1.5 flex items-center gap-1.5">
                        <input
                          type="text"
                          value={keywordDrafts[item.id] ?? ''}
                          onChange={(e) =>
                            setKeywordDrafts((prev) => ({ ...prev, [item.id]: e.target.value }))
                          }
                          onKeyDown={(e) => handleKeywordKeyDown(e, item)}
                          placeholder="Add tag..."
                          className="flex-1 min-w-0 px-2 py-1 text-xs bg-white border border-slate-200 rounded focus:outline-none focus:ring-1 focus:ring-indigo-500"
                        />
                        <button
                          type="button"
                          onClick={() => handleAddKeyword(item)}
                          aria-label="Add keyword"
                          className="p-1 text-slate-600 bg-slate-100 hover:bg-indigo-50 hover:text-indigo-700 rounded"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                        <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                          {item.keywords.length}/{keywordLimit}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCopy(`kw-${item.id}`, item.keywords.join(', '))}
                          className="inline-flex items-center gap-0.5 text-[11px] text-slate-500 hover:text-indigo-600"
                        >
                          {copiedKey === `kw-${item.id}` ? (
                            <Check className="w-3 h-3 text-emerald-600" />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                        </button>
                      </div>
                    </td>

                    <td className="py-3 px-3">
                      <select
                        value={item.categoryId}
                        onChange={(e) =>
                          onUpdateItem(item.id, {
                            categoryId: Number.parseInt(e.target.value, 10),
                          })
                        }
                        className="w-full px-2 py-1.5 text-xs bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      >
                        {ADOBE_STOCK_CATEGORIES.map((cat) => (
                          <option key={cat.id} value={cat.id}>
                            {cat.id} — {cat.name}
                          </option>
                        ))}
                      </select>
                    </td>

                    <td className="py-3 px-3">
                      <div className="inline-flex items-center gap-1.5 text-xs font-medium">
                        {item.status === 'completed' && (
                          <>
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                            <span className="text-emerald-700">Successful</span>
                          </>
                        )}
                        {item.status === 'processing' && (
                          <>
                            <Loader2 className="w-3.5 h-3.5 text-indigo-600 animate-spin shrink-0" />
                            <span className="text-indigo-700">Processing</span>
                          </>
                        )}
                        {item.status === 'failed' && (
                          <>
                            <AlertCircle className="w-3.5 h-3.5 text-red-600 shrink-0" />
                            <span className="text-red-700">Failed</span>
                          </>
                        )}
                        {item.status === 'pending' && (
                          <>
                            <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            <span className="text-slate-500">Pending</span>
                          </>
                        )}
                      </div>
                      {item.errorMessage && (
                        <p
                          className="mt-1 text-[11px] text-red-600 line-clamp-2"
                          title={item.errorMessage}
                        >
                          {item.errorMessage}
                        </p>
                      )}
                    </td>

                    <td className="py-3 pl-3 pr-4 text-right">
                      <div className="inline-flex items-center justify-end gap-1">
                        <button
                          type="button"
                          disabled={item.status === 'processing'}
                          onClick={() => onRegenerateItem(item.id)}
                          title="Regenerate metadata with Gemini"
                          aria-label={`Regenerate ${item.filename}`}
                          className="p-1.5 text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 rounded-md disabled:opacity-40"
                        >
                          <RefreshCw
                            className={`w-4 h-4 ${
                              item.status === 'processing' ? 'animate-spin' : ''
                            }`}
                          />
                        </button>
                        <button
                          type="button"
                          onClick={() => onInspectItem(item.id)}
                          title="Edit full details & releases"
                          aria-label={`Inspect ${item.filename}`}
                          className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md"
                        >
                          <Maximize2 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          disabled={item.status === 'processing'}
                          onClick={() => onDeleteItem(item.id)}
                          title="Delete row"
                          aria-label={`Delete ${item.filename}`}
                          className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-md disabled:opacity-40"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {totalPages > 1 && (
          <div className="px-4 py-3 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600">
            <span className="tabular-nums">
              Showing {(safePage - 1) * pageSize + 1}–
              {Math.min(safePage * pageSize, filteredItems.length)} of {filteredItems.length} rows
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
              <span className="font-mono tabular-nums">
                {safePage} / {totalPages}
              </span>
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
    </div>
  );
}
