import UTIF from 'utif';
import { auth } from '../firebase';

export const SUPPORTED_IMAGE_EXTENSIONS = new Set([
  'jpg',
  'jpeg',
  'jfif',
  'png',
  'webp',
  'tif',
  'tiff',
  'ai',
  'eps',
  'ps',
  'pdf',
  'svg',
  'psd',
  'heic',
  'heif',
  'avif',
  'bmp',
  'gif',
  'tga',
  'ico',
]);

const SERVER_RASTERIZE_EXTENSIONS = new Set([
  'ai',
  'eps',
  'ps',
  'pdf',
  'psd',
  'heic',
  'heif',
  'tga',
]);

const rasterizedBlobCache = new WeakMap<File, Blob>();

export function getFileExtension(filename: string): string {
  const parts = filename.toLowerCase().split('.');
  return parts.length > 1 ? parts[parts.length - 1] : '';
}

export function isSupportedImageFile(file: File): boolean {
  const ext = getFileExtension(file.name);
  if (SUPPORTED_IMAGE_EXTENSIONS.has(ext)) {
    return true;
  }
  return file.type.startsWith('image/');
}

export function isTiffFile(file: File): boolean {
  const ext = getFileExtension(file.name);
  return ext === 'tif' || ext === 'tiff';
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

async function readDirectoryEntries(reader: FileSystemDirectoryReader): Promise<FileSystemEntry[]> {
  const allEntries: FileSystemEntry[] = [];
  while (true) {
    const batch = await new Promise<FileSystemEntry[]>((resolve, reject) => {
      reader.readEntries(resolve, reject);
    });
    if (batch.length === 0) break;
    allEntries.push(...batch);
  }
  return allEntries;
}

async function traverseEntry(entry: FileSystemEntry, collected: File[]): Promise<void> {
  if (entry.isFile) {
    const fileEntry = entry as FileSystemFileEntry;
    const file = await new Promise<File>((resolve, reject) => {
      fileEntry.file(resolve, reject);
    });
    const relPath = entry.fullPath.replace(/^\/+/, '');
    if (relPath && !file.webkitRelativePath) {
      try {
        Object.defineProperty(file, 'webkitRelativePath', {
          value: relPath,
          configurable: true,
        });
      } catch {
        // Ignore if browser marks property non-configurable
      }
    }
    if (isSupportedImageFile(file)) {
      collected.push(file);
    }
    return;
  }

  if (entry.isDirectory) {
    const dirEntry = entry as FileSystemDirectoryEntry;
    const reader = dirEntry.createReader();
    const children = await readDirectoryEntries(reader);
    for (const child of children) {
      await traverseEntry(child, collected);
    }
  }
}

export async function extractFilesFromDataTransfer(dataTransfer: DataTransfer): Promise<File[]> {
  const items = dataTransfer.items;
  if (items && items.length > 0) {
    const entries: FileSystemEntry[] = [];
    for (let i = 0; i < items.length; i += 1) {
      const item = items[i];
      const entry = item.webkitGetAsEntry?.();
      if (entry) {
        entries.push(entry);
      }
    }
    if (entries.length > 0) {
      const collected: File[] = [];
      for (const entry of entries) {
        await traverseEntry(entry, collected);
      }
      return collected;
    }
  }

  const fallbackFiles: File[] = [];
  for (let i = 0; i < dataTransfer.files.length; i += 1) {
    const file = dataTransfer.files[i];
    if (isSupportedImageFile(file)) {
      fallbackFiles.push(file);
    }
  }
  return fallbackFiles;
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  const chunks: string[] = [];
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    chunks.push(String.fromCharCode(...slice));
  }
  return btoa(chunks.join(''));
}

function base64ToBlob(base64: string, mimeType: string): Blob {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
}

async function rasterizeViaServer(file: File, attempt = 0): Promise<Blob> {
  const cached = rasterizedBlobCache.get(file);
  if (cached) return cached;

  const buffer = await file.arrayBuffer();
  const fileBase64 = arrayBufferToBase64(buffer);
  const extension = getFileExtension(file.name) || 'bin';

  try {
    const token = await auth.currentUser?.getIdToken();
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const res = await fetch('/api/rasterize-preview', {
      method: 'POST',
      headers,
      body: JSON.stringify({ fileBase64, extension }),
    });

    const payload = (await res.json()) as {
      base64?: string;
      mimeType?: string;
      message?: string;
    };

    if (!res.ok || !payload.base64) {
      throw new Error(payload.message || `Failed to rasterize .${extension} image.`);
    }

    const blob = base64ToBlob(payload.base64, payload.mimeType || 'image/png');
    rasterizedBlobCache.set(file, blob);
    return blob;
  } catch (err) {
    if (attempt < 1) {
      await new Promise((r) => setTimeout(r, 250));
      return rasterizeViaServer(file, attempt + 1);
    }
    throw err;
  }
}

async function decodeTiffToCanvas(file: File, maxDimension: number): Promise<HTMLCanvasElement> {
  const buffer = await file.arrayBuffer();
  const ifds = UTIF.decode(buffer);
  if (!ifds || ifds.length === 0) {
    throw new Error('Could not decode TIFF image headers.');
  }
  const firstPage = ifds[0];
  UTIF.decodeImage(buffer, firstPage);
  const rgba = UTIF.toRGBA8(firstPage);
  const width = firstPage.width;
  const height = firstPage.height;

  if (!width || !height || rgba.length === 0) {
    throw new Error('Invalid TIFF dimensions.');
  }

  const sourceCanvas = document.createElement('canvas');
  sourceCanvas.width = width;
  sourceCanvas.height = height;
  const srcCtx = sourceCanvas.getContext('2d');
  if (!srcCtx) throw new Error('Canvas 2D context unavailable.');

  const imageData = new ImageData(new Uint8ClampedArray(rgba), width, height);
  srcCtx.putImageData(imageData, 0, 0);

  const scale = Math.min(1, maxDimension / Math.max(width, height));
  const targetWidth = Math.max(1, Math.round(width * scale));
  const targetHeight = Math.max(1, Math.round(height * scale));

  if (scale === 1) {
    return sourceCanvas;
  }

  const targetCanvas = document.createElement('canvas');
  targetCanvas.width = targetWidth;
  targetCanvas.height = targetHeight;
  const targetCtx = targetCanvas.getContext('2d');
  if (!targetCtx) return sourceCanvas;
  targetCtx.fillStyle = '#ffffff';
  targetCtx.fillRect(0, 0, targetWidth, targetHeight);
  targetCtx.drawImage(sourceCanvas, 0, 0, targetWidth, targetHeight);
  return targetCanvas;
}

async function decodeBitmapFast(sourceBlob: Blob, maxDimension: number): Promise<ImageBitmap> {
  // Fast hardware-accelerated resize path when supported by Chromium/modern browsers
  try {
    const probe = await createImageBitmap(sourceBlob);
    const maxEdge = Math.max(probe.width, probe.height);
    if (maxEdge <= maxDimension) {
      return probe;
    }
    const resizeWidth =
      probe.width >= probe.height
        ? maxDimension
        : Math.max(1, Math.round((probe.width / probe.height) * maxDimension));
    const resizeHeight =
      probe.height > probe.width
        ? maxDimension
        : Math.max(1, Math.round((probe.height / probe.width) * maxDimension));
    probe.close();
    return await createImageBitmap(sourceBlob, {
      resizeWidth,
      resizeHeight,
      resizeQuality: maxDimension <= 300 ? 'low' : 'medium',
    });
  } catch {
    return await createImageBitmap(sourceBlob);
  }
}

async function decodeBlobToCanvas(
  sourceBlob: Blob,
  maxDimension: number,
  fillWhiteBackground: boolean,
  isSvg = false,
): Promise<HTMLCanvasElement> {
  if (!isSvg && typeof createImageBitmap === 'function') {
    const bitmap = await decodeBitmapFast(sourceBlob, maxDimension);
    try {
      const scale = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height));
      const targetWidth = Math.max(1, Math.round(bitmap.width * scale));
      const targetHeight = Math.max(1, Math.round(bitmap.height * scale));

      const canvas = document.createElement('canvas');
      canvas.width = targetWidth;
      canvas.height = targetHeight;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas 2D context unavailable.');
      if (fillWhiteBackground) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, targetWidth, targetHeight);
      }
      ctx.drawImage(bitmap, 0, 0, targetWidth, targetHeight);
      return canvas;
    } finally {
      bitmap.close();
    }
  }

  const objectUrl = URL.createObjectURL(sourceBlob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Failed to decode image in browser.'));
      el.src = objectUrl;
    });
    const naturalWidth = img.naturalWidth || 1024;
    const naturalHeight = img.naturalHeight || 1024;
    const scale = Math.min(1, maxDimension / Math.max(naturalWidth, naturalHeight));
    const targetWidth = Math.max(1, Math.round(naturalWidth * scale));
    const targetHeight = Math.max(1, Math.round(naturalHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable.');
    if (fillWhiteBackground) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, targetWidth, targetHeight);
    }
    ctx.drawImage(img, 0, 0, targetWidth, targetHeight);
    return canvas;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

async function resolveCanvasForFile(
  file: File,
  maxDimension: number,
  fillWhiteBackground: boolean,
): Promise<HTMLCanvasElement> {
  const ext = getFileExtension(file.name);

  if (SERVER_RASTERIZE_EXTENSIONS.has(ext)) {
    const pngBlob = await rasterizeViaServer(file);
    return decodeBlobToCanvas(pngBlob, maxDimension, fillWhiteBackground, false);
  }

  if (isTiffFile(file)) {
    try {
      return await decodeTiffToCanvas(file, maxDimension);
    } catch {
      const pngBlob = await rasterizeViaServer(file);
      return decodeBlobToCanvas(pngBlob, maxDimension, fillWhiteBackground, false);
    }
  }

  try {
    return await decodeBlobToCanvas(file, maxDimension, fillWhiteBackground, ext === 'svg');
  } catch {
    // Auto-fix fallback via server ImageMagick/Ghostscript (handles CMYK JPEGs, misnamed files, etc.)
    const pngBlob = await rasterizeViaServer(file);
    return decodeBlobToCanvas(pngBlob, maxDimension, fillWhiteBackground, false);
  }
}

function canvasToBlob(canvas: HTMLCanvasElement, mimeType: string, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Failed to encode canvas image.'));
      },
      mimeType,
      quality,
    );
  });
}

export async function createThumbnailUrl(file: File): Promise<string> {
  try {
    const ext = getFileExtension(file.name);
    const canvas = await resolveCanvasForFile(file, 240, ext === 'svg');
    const mime = ext === 'png' ? 'image/png' : 'image/jpeg';
    const blob = await canvasToBlob(canvas, mime, 0.8);
    return URL.createObjectURL(blob);
  } catch {
    const ext = getFileExtension(file.name);
    if (!SERVER_RASTERIZE_EXTENSIONS.has(ext) && !isTiffFile(file)) {
      return URL.createObjectURL(file);
    }
    return '';
  }
}

export async function prepareImageForAnalysis(
  file: File,
): Promise<{ base64: string; mimeType: string }> {
  const ext = getFileExtension(file.name);
  const keepPng =
    ext === 'png' || ext === 'svg' || SERVER_RASTERIZE_EXTENSIONS.has(ext);
  const canvas = await resolveCanvasForFile(file, 1024, !keepPng || ext === 'svg');

  const outputMime = keepPng ? 'image/png' : 'image/jpeg';
  const dataUrl = canvas.toDataURL(outputMime, 0.86);
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) {
    throw new Error('Failed to encode image for visual analysis.');
  }
  const base64 = dataUrl.slice(commaIdx + 1);
  return { base64, mimeType: outputMime };
}
