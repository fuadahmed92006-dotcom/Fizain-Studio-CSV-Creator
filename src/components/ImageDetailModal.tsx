import { useState, type KeyboardEvent } from 'react';
import { X, RefreshCw, Copy, Check, Image as ImageIcon, Plus } from 'lucide-react';
import { ADOBE_STOCK_CATEGORIES } from '../data/adobeCategories';
import type { ImageMetadataItem } from '../types/metadata';
import { formatBytes } from '../utils/imageProcessor';

interface ImageDetailModalProps {
  item: ImageMetadataItem | null;
  keywordLimit: number;
  onClose: () => void;
  onUpdateItem: (id: string, patch: Partial<ImageMetadataItem>) => void;
  onRegenerateItem: (id: string) => void;
}

export function ImageDetailModal({
  item,
  keywordLimit,
  onClose,
  onUpdateItem,
  onRegenerateItem,
}: ImageDetailModalProps) {
  const [newKeyword, setNewKeyword] = useState('');
  const [copiedField, setCopiedField] = useState<string | null>(null);

  if (!item) return null;

  const handleCopy = async (field: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(field);
      setTimeout(() => setCopiedField(null), 1500);
    } catch {
      // Clipboard write unavailable
    }
  };

  const handleAddKeywords = () => {
    const tokens = newKeyword
      .split(',')
      .map((k) => k.trim().toLowerCase())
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
    setNewKeyword('');
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleAddKeywords();
    }
  };

  const removeKeyword = (index: number) => {
    onUpdateItem(item.id, {
      keywords: item.keywords.filter((_, idx) => idx !== index),
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="detail-modal-filename"
    >
      <div className="w-full max-w-4xl max-h-[90vh] overflow-y-auto bg-white rounded-xl border border-slate-200 shadow-2xl">
        <div className="sticky top-0 z-10 flex items-center justify-between px-6 py-4 bg-white border-b border-slate-200">
          <div className="min-w-0">
            <h3
              id="detail-modal-filename"
              className="font-mono text-sm font-semibold text-slate-900 truncate"
            >
              {item.filename}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
              {item.extension.toUpperCase()} · {formatBytes(item.sizeBytes)} · Status: {item.status}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onRegenerateItem(item.id)}
              disabled={item.status === 'processing'}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-indigo-700 bg-indigo-50 rounded-lg hover:bg-indigo-100 disabled:opacity-50 transition-colors whitespace-nowrap"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${item.status === 'processing' ? 'animate-spin' : ''}`}
              />
              Regenerate
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close modal"
              className="p-2 text-slate-400 hover:text-slate-700 rounded-lg"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5">
            <div className="aspect-[4/3] w-full rounded-lg border border-slate-200 bg-slate-50 overflow-hidden flex items-center justify-center">
              {item.thumbnailUrl ? (
                <img
                  src={item.thumbnailUrl}
                  alt={item.filename}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-contain"
                />
              ) : (
                <div className="flex flex-col items-center gap-2 text-slate-400 p-4 text-center">
                  <ImageIcon className="w-8 h-8" />
                  <span className="text-xs">Preview unavailable for this image format</span>
                </div>
              )}
            </div>

            {item.errorMessage && (
              <div className="mt-4 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                {item.errorMessage}
              </div>
            )}

            <div className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Adobe Stock Category
                </label>
                <select
                  value={item.categoryId}
                  onChange={(e) =>
                    onUpdateItem(item.id, { categoryId: Number.parseInt(e.target.value, 10) })
                  }
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  {ADOBE_STOCK_CATEGORIES.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.id} — {cat.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Releases (Optional .jpg filename)
                </label>
                <input
                  type="text"
                  value={item.releases}
                  maxLength={30}
                  placeholder="e.g. model_release_01.jpg"
                  onChange={(e) => onUpdateItem(item.id, { releases: e.target.value })}
                  className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 space-y-5">
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-medium text-slate-700">
                  Title{' '}
                  <span className="font-mono text-slate-400 tabular-nums">
                    ({item.title.length} / 200 chars · 70 recommended)
                  </span>
                </label>
                <button
                  type="button"
                  onClick={() => handleCopy('title', item.title)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-indigo-600"
                >
                  {copiedField === 'title' ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      Copy
                    </>
                  )}
                </button>
              </div>
              <input
                type="text"
                value={item.title}
                maxLength={200}
                onChange={(e) => onUpdateItem(item.id, { title: e.target.value })}
                placeholder="Enter commercial stock title..."
                className="w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-medium text-slate-700">Visual Description</label>
                <button
                  type="button"
                  onClick={() => handleCopy('description', item.description)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-indigo-600"
                >
                  {copiedField === 'description' ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      Copy
                    </>
                  )}
                </button>
              </div>
              <textarea
                rows={3}
                value={item.description}
                onChange={(e) => onUpdateItem(item.id, { description: e.target.value })}
                placeholder="Detailed description of visible subject and scene..."
                className="w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-medium text-slate-700">
                  Keywords{' '}
                  <span className="font-mono text-slate-400 tabular-nums">
                    ({item.keywords.length} / {keywordLimit})
                  </span>
                </label>
                <button
                  type="button"
                  onClick={() => handleCopy('keywords', item.keywords.join(', '))}
                  className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-indigo-600"
                >
                  {copiedField === 'keywords' ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      Copy CSV list
                    </>
                  )}
                </button>
              </div>

              <div className="flex gap-2 mb-2.5">
                <input
                  type="text"
                  value={newKeyword}
                  onChange={(e) => setNewKeyword(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder="Add keyword or comma-separated tags..."
                  className="flex-1 px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
                <button
                  type="button"
                  onClick={handleAddKeywords}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add
                </button>
              </div>

              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg max-h-48 overflow-y-auto flex flex-wrap gap-1.5">
                {item.keywords.length === 0 ? (
                  <span className="text-xs text-slate-400">No keywords yet.</span>
                ) : (
                  item.keywords.map((kw, idx) => (
                    <span
                      key={`${kw}-${idx}`}
                      className={`inline-flex items-center gap-1 px-2 py-1 text-xs rounded-md border ${
                        idx < 10
                          ? 'bg-indigo-50 border-indigo-200 text-indigo-800 font-medium'
                          : 'bg-white border-slate-200 text-slate-700'
                      }`}
                    >
                      <span>{kw}</span>
                      <button
                        type="button"
                        onClick={() => removeKeyword(idx)}
                        aria-label={`Remove keyword ${kw}`}
                        className="text-slate-400 hover:text-red-600"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))
                )}
              </div>
              <p className="mt-1.5 text-xs text-slate-500">
                Top 10 priority keywords are highlighted first for Adobe Stock search ranking.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
