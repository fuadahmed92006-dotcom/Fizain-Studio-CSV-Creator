import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fsSync from 'node:fs';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getApps, initializeApp } from 'firebase-admin/app';
import { getAuth as getAdminAuth } from 'firebase-admin/auth';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const IS_PRODUCTION =
  process.env.NODE_ENV === 'production' || Boolean(process.env.K_SERVICE);

function initFirebaseAdmin(): boolean {
  try {
    const configPath = path.join(__dirname, 'firebase-applet-config.json');
    if (!fsSync.existsSync(configPath)) return false;
    const raw = JSON.parse(fsSync.readFileSync(configPath, 'utf8')) as { projectId?: string };
    const projectId = raw.projectId?.trim();
    if (!projectId || projectId === 'remixed-project-id') return false;
    if (!getApps().length) {
      initializeApp({ projectId });
    }
    return true;
  } catch {
    return false;
  }
}

const FIREBASE_ADMIN_READY = initFirebaseAdmin();

async function requireFirebaseAuth(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  if (!FIREBASE_ADMIN_READY) {
    res.status(503).json({
      code: 'AUTH_NOT_CONFIGURED',
      message: 'Authentication service is not configured on this deployment.',
    });
    return;
  }

  const header = req.headers.authorization;
  const token =
    typeof header === 'string' && header.startsWith('Bearer ')
      ? header.slice(7).trim()
      : '';

  if (!token) {
    res.status(401).json({
      code: 'AUTH_REQUIRED',
      message: 'Please sign in with Google to analyze images and create CSV files.',
    });
    return;
  }

  try {
    await getAdminAuth().verifyIdToken(token);
    next();
  } catch {
    res.status(401).json({
      code: 'AUTH_INVALID',
      message: 'Your Google sign-in session expired. Please sign in again.',
    });
  }
}

const ALLOWED_MODELS = new Set([
  'gemini-4-hydrogen',
  'gemini-3.1-flash-lite',
  'gemini-4-neon',
  'gemini-4-argon',
  'gemini-4-carbon',
]);

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
]);

const IMAGEMAGICK_FORMAT_PREFIX: Record<string, string> = {
  psd: 'psd',
  heic: 'heic',
  heif: 'heic',
  tif: 'tiff',
  tiff: 'tiff',
  tga: 'tga',
  bmp: 'bmp',
  ico: 'ico',
  gif: 'gif',
  webp: 'webp',
  jpg: 'jpeg',
  jpeg: 'jpeg',
  png: 'png',
  svg: 'svg',
};

const ADOBE_CATEGORY_LIST_PROMPT = [
  '1: Animals',
  '2: Buildings and Architecture',
  '3: Business',
  '4: Drinks',
  '5: The Environment',
  '6: States of Mind',
  '7: Food',
  '8: Graphic Resources',
  '9: Hobbies and Leisure',
  '10: Industry',
  '11: Landscapes',
  '12: Lifestyle',
  '13: People',
  '14: Plants and Flowers',
  '15: Culture and Religion',
  '16: Science',
  '17: Social Issues',
  '18: Sports',
  '19: Technology',
  '20: Transport',
  '21: Travel',
].join('\n');

interface RawGeminiResult {
  title?: unknown;
  description?: unknown;
  keywords?: unknown;
  categoryId?: unknown;
}

interface SanitizedMetadata {
  title: string;
  description: string;
  keywords: string[];
  categoryId: number;
}

function createGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function resolveThinkingLevel(value: unknown): ThinkingLevel {
  if (value === 'high') return ThinkingLevel.HIGH;
  if (value === 'medium') return ThinkingLevel.MEDIUM;
  return ThinkingLevel.LOW;
}

function sanitizeResult(raw: RawGeminiResult, keywordLimit: number): SanitizedMetadata | null {
  const title = typeof raw.title === 'string' ? raw.title.replace(/\s+/g, ' ').trim() : '';
  const description =
    typeof raw.description === 'string' ? raw.description.replace(/\s+/g, ' ').trim() : '';

  if (!title || title.length < 3 || !description || description.length < 10) {
    return null;
  }

  const rawKeywords = Array.isArray(raw.keywords) ? raw.keywords : [];
  const seen = new Set<string>();
  const keywords: string[] = [];

  for (const kw of rawKeywords) {
    if (typeof kw !== 'string') continue;
    const cleaned = kw
      .replace(/[\r\n]+/g, ' ')
      .replace(/,+$/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();
    if (!cleaned || cleaned.length < 2) continue;
    if (seen.has(cleaned)) continue;
    seen.add(cleaned);
    keywords.push(cleaned);
    if (keywords.length >= keywordLimit) break;
  }

  if (keywords.length === 0) {
    return null;
  }

  let categoryId =
    typeof raw.categoryId === 'number'
      ? Math.round(raw.categoryId)
      : Number.parseInt(String(raw.categoryId ?? ''), 10);

  if (!Number.isFinite(categoryId) || categoryId < 1 || categoryId > 21) {
    categoryId = 8;
  }

  return {
    title: title.slice(0, 200),
    description: description.slice(0, 1000),
    keywords,
    categoryId,
  };
}

function extractJsonObject(text: string): RawGeminiResult | null {
  const trimmed = text.trim();
  try {
    return JSON.parse(trimmed) as RawGeminiResult;
  } catch {
    const start = trimmed.indexOf('{');
    const end = trimmed.lastIndexOf('}');
    if (start !== -1 && end > start) {
      try {
        return JSON.parse(trimmed.slice(start, end + 1)) as RawGeminiResult;
      } catch {
        return null;
      }
    }
    return null;
  }
}

function buildErrorPayload(err: unknown): {
  status: number;
  message: string;
  code: string;
  retryable: boolean;
} {
  const rawMessage = err instanceof Error ? err.message : String(err);
  const lower = rawMessage.toLowerCase();

  if (lower.includes('api_key_invalid') || lower.includes('api key not valid')) {
    return {
      status: 400,
      code: 'API_KEY_INVALID',
      retryable: false,
      message:
        'The configured Gemini API key is invalid. Please verify GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  if (lower.includes('permission_denied') || lower.includes('403')) {
    return {
      status: 403,
      code: 'PERMISSION_DENIED',
      retryable: false,
      message:
        'Permission denied by Gemini API. Check your GEMINI_API_KEY permissions or select a billing-enabled key in Settings > Secrets.',
    };
  }
  if (lower.includes('resource_exhausted') || lower.includes('429') || lower.includes('quota')) {
    return {
      status: 429,
      code: 'RATE_LIMIT',
      retryable: true,
      message:
        'Gemini API rate limit reached. Increase processing delay or adjust batch concurrency in Settings.',
    };
  }
  if (lower.includes('not_found') || lower.includes('404')) {
    return {
      status: 404,
      code: 'MODEL_NOT_FOUND',
      retryable: false,
      message: 'The selected Gemini model is unavailable. Switch to Gemini 4 Hydrogen in Settings.',
    };
  }

  return {
    status: 502,
    code: 'UPSTREAM_ERROR',
    retryable: true,
    message: rawMessage || 'Failed to analyze image with Gemini API.',
  };
}

function runCommandBuffer(
  command: string,
  args: string[],
  inputBuffer?: Buffer,
  timeoutMs = 20000,
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      shell: false,
      stdio: ['pipe', 'pipe', 'pipe'],
    });

    const stdoutChunks: Buffer[] = [];
    const stderrChunks: Buffer[] = [];
    let settled = false;

    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        child.kill('SIGKILL');
        reject(new Error(`${command} timed out after ${timeoutMs}ms.`));
      }
    }, timeoutMs);

    child.stdout.on('data', (chunk: Buffer) => {
      stdoutChunks.push(chunk);
    });

    child.stderr.on('data', (chunk: Buffer) => {
      stderrChunks.push(chunk);
    });

    child.on('error', (err) => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        reject(err);
      }
    });

    child.on('close', (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      const stdout = Buffer.concat(stdoutChunks);
      const stderr = Buffer.concat(stderrChunks).toString('utf8').trim();
      if (code === 0 && stdout.length > 0) {
        resolve(stdout);
      } else {
        reject(new Error(stderr || `${command} exited with code ${code ?? 'unknown'}.`));
      }
    });

    if (inputBuffer) {
      child.stdin.on('error', () => {
        // Ignore EPIPE if child exits early
      });
      child.stdin.end(inputBuffer);
    } else {
      child.stdin.end();
    }
  });
}

function detectMagicFormat(buf: Buffer): string | null {
  if (buf.length < 4) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpeg';
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return 'png';
  if (buf.subarray(0, 4).toString('latin1') === '8BPS') return 'psd';
  if (buf.subarray(0, 4).toString('latin1') === 'GIF8') return 'gif';
  if (
    (buf[0] === 0x49 && buf[1] === 0x49 && buf[2] === 0x2a && buf[3] === 0x00) ||
    (buf[0] === 0x4d && buf[1] === 0x4d && buf[2] === 0x00 && buf[3] === 0x2a)
  ) {
    return 'tiff';
  }
  if (
    buf.length >= 12 &&
    buf.subarray(0, 4).toString('latin1') === 'RIFF' &&
    buf.subarray(8, 12).toString('latin1') === 'WEBP'
  ) {
    return 'webp';
  }
  if (
    buf.length >= 12 &&
    buf.subarray(4, 8).toString('latin1') === 'ftyp' &&
    /^(heic|heix|hevc|mif1|msf1)$/i.test(buf.subarray(8, 12).toString('latin1'))
  ) {
    return 'heic';
  }
  const head = buf.subarray(0, 1024).toString('latin1');
  if (head.includes('%PDF-')) return 'pdf';
  if (buf[0] === 0xc5 && buf[1] === 0xd0 && buf[2] === 0xd3 && buf[3] === 0xc6) return 'dos-eps';
  if (head.includes('%!PS-Adobe') || head.trimStart().startsWith('%!')) return 'ps';
  if (head.includes('<svg')) return 'svg';
  return null;
}

function extractPostScriptFromDosEps(buf: Buffer): Buffer {
  if (buf.length < 30 || !(buf[0] === 0xc5 && buf[1] === 0xd0 && buf[2] === 0xd3 && buf[3] === 0xc6)) {
    return buf;
  }
  const psOffset = buf.readUInt32LE(4);
  const psLength = buf.readUInt32LE(8);
  if (psOffset > 0 && psLength > 0 && psOffset + psLength <= buf.length) {
    return buf.subarray(psOffset, psOffset + psLength);
  }
  return buf;
}

function extractTiffPreviewFromDosEps(buf: Buffer): Buffer | null {
  if (buf.length < 30 || !(buf[0] === 0xc5 && buf[1] === 0xd0 && buf[2] === 0xd3 && buf[3] === 0xc6)) {
    return null;
  }
  const tiffOffset = buf.readUInt32LE(20);
  const tiffLength = buf.readUInt32LE(24);
  if (tiffOffset > 0 && tiffLength > 0 && tiffOffset + tiffLength <= buf.length) {
    return buf.subarray(tiffOffset, tiffOffset + tiffLength);
  }
  return null;
}

async function normalizePngSizeIfLarge(pngBuffer: Buffer): Promise<Buffer> {
  if (pngBuffer.length <= 1_400_000) {
    return pngBuffer;
  }
  return await runCommandBuffer(
    'convert',
    ['png:-', '-background', 'white', '-alpha', 'remove', '-alpha', 'off', '-resize', '1024x1024>', 'png:-'],
    pngBuffer,
  );
}

async function rasterizePdfWithGhostscript(buf: Buffer): Promise<Buffer> {
  const tempPath = path.join(os.tmpdir(), `fizain-tmp-${crypto.randomUUID()}.pdf`);
  await fs.writeFile(tempPath, buf);
  try {
    try {
      const png = await runCommandBuffer('gs', [
        '-q',
        '-sstdout=%stderr',
        '-dSAFER',
        '-dNOPAUSE',
        '-dBATCH',
        '-sDEVICE=png16m',
        '-r110',
        '-dGraphicsAlphaBits=2',
        '-dTextAlphaBits=2',
        '-dUseCropBox',
        '-dFirstPage=1',
        '-dLastPage=1',
        '-sOutputFile=-',
        tempPath,
      ]);
      return await normalizePngSizeIfLarge(png);
    } catch {
      const pngFit = await runCommandBuffer('gs', [
        '-q',
        '-sstdout=%stderr',
        '-dSAFER',
        '-dNOPAUSE',
        '-dBATCH',
        '-sDEVICE=png16m',
        '-dPDFFitPage',
        '-g1024x1024',
        '-dGraphicsAlphaBits=2',
        '-dTextAlphaBits=2',
        '-dFirstPage=1',
        '-dLastPage=1',
        '-sOutputFile=-',
        tempPath,
      ]);
      return await normalizePngSizeIfLarge(pngFit);
    }
  } finally {
    await fs.unlink(tempPath).catch(() => {});
  }
}

async function rasterizePostScriptWithGhostscript(buf: Buffer): Promise<Buffer> {
  const psBuffer = extractPostScriptFromDosEps(buf);
  try {
    const png = await runCommandBuffer(
      'gs',
      [
        '-q',
        '-sstdout=%stderr',
        '-dSAFER',
        '-dNOPAUSE',
        '-dBATCH',
        '-sDEVICE=png16m',
        '-r110',
        '-dGraphicsAlphaBits=2',
        '-dTextAlphaBits=2',
        '-dEPSCrop',
        '-dFirstPage=1',
        '-dLastPage=1',
        '-sOutputFile=-',
        '-',
      ],
      psBuffer,
    );
    return await normalizePngSizeIfLarge(png);
  } catch {
    try {
      const pngFit = await runCommandBuffer(
        'gs',
        [
          '-q',
          '-sstdout=%stderr',
          '-dSAFER',
          '-dNOPAUSE',
          '-dBATCH',
          '-sDEVICE=png16m',
          '-dEPSFitPage',
          '-g1024x1024',
          '-dGraphicsAlphaBits=2',
          '-dTextAlphaBits=2',
          '-dFirstPage=1',
          '-dLastPage=1',
          '-sOutputFile=-',
          '-',
        ],
        psBuffer,
      );
      return await normalizePngSizeIfLarge(pngFit);
    } catch (psErr) {
      const tiffSlice = extractTiffPreviewFromDosEps(buf);
      if (tiffSlice) {
        return await runCommandBuffer(
          'convert',
          ['tiff:-', '-colorspace', 'sRGB', '-auto-orient', '-resize', '1024x1024>', 'png:-'],
          tiffSlice,
        );
      }
      throw psErr;
    }
  }
}

async function rasterizeFileBufferToPng(buf: Buffer, extension: string): Promise<Buffer> {
  const ext = extension.toLowerCase().replace(/^\./, '');
  const magic = detectMagicFormat(buf);

  // Route by actual magic bytes first so misnamed .ai / .jpeg files never fail
  if (magic === 'pdf' || ext === 'pdf') {
    try {
      return await rasterizePdfWithGhostscript(buf);
    } catch (pdfErr) {
      if (buf.subarray(0, 2048).toString('latin1').includes('%!PS-Adobe')) {
        return await rasterizePostScriptWithGhostscript(buf);
      }
      throw pdfErr;
    }
  }

  if (magic === 'dos-eps' || magic === 'ps' || ext === 'eps' || ext === 'ps' || ext === 'ai') {
    return await rasterizePostScriptWithGhostscript(buf);
  }

  const effectiveExt = magic || ext;
  const formatPrefix = IMAGEMAGICK_FORMAT_PREFIX[effectiveExt];
  const inputSpec = formatPrefix ? `${formatPrefix}:-` : '-';

  try {
    return await runCommandBuffer(
      'convert',
      [
        effectiveExt === 'psd' ? `${inputSpec}[0]` : inputSpec,
        '-colorspace',
        'sRGB',
        '-auto-orient',
        '-strip',
        '-background',
        'white',
        '-flatten',
        '-resize',
        '1024x1024>',
        'png:-',
      ],
      buf,
    );
  } catch {
    // Auto-fix fallback for corrupt EXIF/headers or mislabeled extensions
    return await runCommandBuffer(
      'convert',
      [
        '-define',
        'jpeg:ignore-warnings=true',
        '-',
        '-colorspace',
        'sRGB',
        '-auto-orient',
        '-strip',
        '-background',
        'white',
        '-flatten',
        '-resize',
        '1024x1024>',
        'png:-',
      ],
      buf,
    );
  }
}

async function analyzeWithGemini(
  ai: GoogleGenAI,
  imageBase64: string,
  mimeType: string,
  model: string,
  thinkingLevel: ThinkingLevel,
  keywordLimit: number,
  attempt = 0,
): Promise<{ metadata: SanitizedMetadata; totalTokens: number }> {
  const systemInstruction = [
    'You are an expert Adobe Stock, Shutterstock, Freepik, Vecteezy, and iStock metadata specialist.',
    'Analyze ONLY the visible content of the provided image or vector illustration.',
    'Never guess unseen details, locations, brand names, trademarks, or copyrighted characters.',
    'Write natural, clear commercial English suitable for stock marketplace search discovery.',
    '',
    'Requirements:',
    '1. title: Specific, descriptive commercial title (ideally 40-70 characters, max 200). No keyword stuffing, no trailing punctuation clutter, no assumptions.',
    '2. description: Clear 1-2 sentence visual description explaining the main subject, setting, colors, lighting, and composition.',
    `3. keywords: Array of up to ${keywordLimit} unique lowercase keywords/short phrases ordered strictly from most important to least important. The first 10 keywords must capture the core subject, action, setting, and style. Avoid duplicates, brand names, and unrelated terms.`,
    '4. categoryId: Choose the single best matching Adobe Stock numerical category ID (1-21) from this official list:',
    ADOBE_CATEGORY_LIST_PROMPT,
  ].join('\n');

  const promptText =
    attempt > 0
      ? `Analyze this image visually and return valid JSON strictly matching the schema with title, description, up to ${keywordLimit} relevant keywords, and integer categoryId (1-21).`
      : `Analyze this image visually and generate stock metadata (title, description, up to ${keywordLimit} ranked keywords, and categoryId 1-21).`;

  try {
    const response = await ai.models.generateContent({
      model,
      contents: {
        parts: [
          {
            inlineData: {
              mimeType,
              data: imageBase64,
            },
          },
          {
            text: promptText,
          },
        ],
      },
      config: {
        systemInstruction,
        thinkingConfig: { thinkingLevel },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: {
              type: Type.STRING,
              description: 'Concise, natural English commercial stock title describing visible content.',
            },
            description: {
              type: Type.STRING,
              description: 'Clear visual description of the subject, details, lighting, and scene.',
            },
            keywords: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: `Up to ${keywordLimit} unique relevant stock keywords ordered by importance.`,
            },
            categoryId: {
              type: Type.INTEGER,
              description: 'Official Adobe Stock category number from 1 to 21.',
            },
          },
          required: ['title', 'description', 'keywords', 'categoryId'],
        },
      },
    });

    const text = response.text ?? '';
    const parsed = extractJsonObject(text);
    const sanitized = parsed ? sanitizeResult(parsed, keywordLimit) : null;

    if (!sanitized) {
      throw new Error('MALFORMED_JSON_OUTPUT');
    }

    const totalTokens = response.usageMetadata?.totalTokenCount ?? 0;
    return { metadata: sanitized, totalTokens };
  } catch (err) {
    const mapped = buildErrorPayload(err);
    const isMalformed = err instanceof Error && err.message === 'MALFORMED_JSON_OUTPUT';
    if ((mapped.retryable || isMalformed) && attempt < 2) {
      const waitMs = 350 * (attempt + 1);
      await new Promise((r) => setTimeout(r, waitMs));
      return analyzeWithGemini(
        ai,
        imageBase64,
        mimeType,
        model,
        thinkingLevel,
        keywordLimit,
        attempt + 1,
      );
    }
    throw err;
  }
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '45mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    const ai = createGeminiClient();
    res.json({
      ok: true,
      apiKeyConfigured: Boolean(ai),
      defaultModel: 'gemini-4-hydrogen',
    });
  });

  app.post('/api/rasterize-preview', requireFirebaseAuth, async (req: Request, res: Response) => {
    const body = req.body as {
      fileBase64?: unknown;
      extension?: unknown;
    };

    const fileBase64 = typeof body.fileBase64 === 'string' ? body.fileBase64.trim() : '';
    const extension = typeof body.extension === 'string' ? body.extension.trim() : '';

    if (!fileBase64 || fileBase64.length > 42 * 1024 * 1024) {
      res.status(400).json({
        code: 'INVALID_FILE_PAYLOAD',
        message: 'File data is missing or exceeds the 30MB file size limit for preview rendering.',
      });
      return;
    }

    if (!/^[a-zA-Z0-9]{1,8}$/.test(extension)) {
      res.status(400).json({
        code: 'INVALID_EXTENSION',
        message: 'Invalid file extension.',
      });
      return;
    }

    try {
      const inputBuffer = Buffer.from(fileBase64, 'base64');
      const pngBuffer = await rasterizeFileBufferToPng(inputBuffer, extension);
      res.json({
        base64: pngBuffer.toString('base64'),
        mimeType: 'image/png',
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to render image file.';
      res.status(422).json({
        code: 'RASTERIZE_FAILED',
        message: `Could not decode .${extension.toLowerCase()} file: ${msg}`,
      });
    }
  });

  app.post('/api/analyze-image', requireFirebaseAuth, async (req: Request, res: Response) => {
    const ai = createGeminiClient();
    if (!ai) {
      res.status(503).json({
        code: 'API_KEY_MISSING',
        message:
          'Gemini API key is not configured on the server. Add GEMINI_API_KEY in AI Studio Settings > Secrets.',
      });
      return;
    }

    const body = req.body as {
      imageBase64?: unknown;
      mimeType?: unknown;
      model?: unknown;
      thinkingLevel?: unknown;
      keywordLimit?: unknown;
    };

    const imageBase64 = typeof body.imageBase64 === 'string' ? body.imageBase64.trim() : '';
    const mimeType = typeof body.mimeType === 'string' ? body.mimeType.trim().toLowerCase() : '';
    const requestedModel = typeof body.model === 'string' ? body.model.trim() : 'gemini-4-hydrogen';
    const model = ALLOWED_MODELS.has(requestedModel) ? requestedModel : 'gemini-4-hydrogen';
    const thinkingLevel = resolveThinkingLevel(body.thinkingLevel);

    const parsedLimit =
      typeof body.keywordLimit === 'number'
        ? Math.round(body.keywordLimit)
        : Number.parseInt(String(body.keywordLimit ?? '49'), 10);
    const keywordLimit =
      Number.isFinite(parsedLimit) && parsedLimit >= 5 && parsedLimit <= 49 ? parsedLimit : 49;

    if (!imageBase64 || imageBase64.length > 16 * 1024 * 1024) {
      res.status(400).json({
        code: 'INVALID_IMAGE_PAYLOAD',
        message: 'Image data is missing or exceeds the 16MB request limit.',
      });
      return;
    }

    if (!ALLOWED_MIME_TYPES.has(mimeType)) {
      res.status(400).json({
        code: 'UNSUPPORTED_MIME_TYPE',
        message: `Unsupported image MIME type (${mimeType || 'unknown'}).`,
      });
      return;
    }

    try {
      const result = await analyzeWithGemini(
        ai,
        imageBase64,
        mimeType,
        model,
        thinkingLevel,
        keywordLimit,
      );
      res.json({
        title: result.metadata.title,
        description: result.metadata.description,
        keywords: result.metadata.keywords,
        categoryId: result.metadata.categoryId,
        modelUsed: model,
        totalTokens: result.totalTokens,
      });
    } catch (err) {
      const mapped = buildErrorPayload(err);
      res.status(mapped.status).json({
        code: mapped.code,
        message: mapped.message,
      });
    }
  });

  const distDir = path.resolve(__dirname, 'dist');
  const serveBuiltDist = () => {
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  };

  if (IS_PRODUCTION) {
    serveBuiltDist();
  } else {
    try {
      const { createServer: createViteServer } = await import('vite');
      const vite = await createViteServer({
        server: { middlewareMode: true },
        appType: 'spa',
      });
      app.use(vite.middlewares);
    } catch {
      serveBuiltDist();
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Fizain Studio CSV Creator server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
