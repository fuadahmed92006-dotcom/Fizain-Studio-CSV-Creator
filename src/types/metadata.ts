export type ImageStatus = 'pending' | 'processing' | 'completed' | 'failed';

export type NavSection = 'dashboard' | 'workspace' | 'editor' | 'settings';

export type GeminiModelId =
  | 'gemini-4-hydrogen'
  | 'gemini-3.1-flash-lite'
  | 'gemini-4-neon'
  | 'gemini-4-argon';

export type ThinkingLevelOption = 'low' | 'medium' | 'high';

export type StockSiteId =
  | 'adobe_stock'
  | 'shutterstock'
  | 'freepik'
  | 'vecteezy'
  | 'istock'
  | 'dreamstime'
  | '123rf'
  | 'depositphotos';

export interface StockSiteDefinition {
  id: StockSiteId;
  name: string;
  fileSlug: string;
  columnsSummary: string;
}

export const STOCK_PLATFORMS: readonly StockSiteDefinition[] = [
  {
    id: 'adobe_stock',
    name: 'Adobe Stock',
    fileSlug: 'adobe-stock',
    columnsSummary: 'Filename, Title, Keywords, Category (1-21), Releases',
  },
  {
    id: 'shutterstock',
    name: 'Shutterstock',
    fileSlug: 'shutterstock',
    columnsSummary: 'Filename, Description, Keywords, Categories, Illustration, Mature, Editorial',
  },
  {
    id: 'freepik',
    name: 'Freepik',
    fileSlug: 'freepik',
    columnsSummary: 'File name, Title, Keywords',
  },
  {
    id: 'vecteezy',
    name: 'Vecteezy',
    fileSlug: 'vecteezy',
    columnsSummary: 'Filename, Title, Description, Keywords, License',
  },
  {
    id: 'istock',
    name: 'iStock / Getty (ESP)',
    fileSlug: 'istock-esp',
    columnsSummary: 'file name, created date, title, description, country, brief code, keywords',
  },
  {
    id: 'dreamstime',
    name: 'Dreamstime',
    fileSlug: 'dreamstime',
    columnsSummary: 'Filename, Title, Description, Keywords',
  },
  {
    id: '123rf',
    name: '123RF',
    fileSlug: '123rf',
    columnsSummary: 'Filename, Title, Description, Keywords, Country',
  },
  {
    id: 'depositphotos',
    name: 'Depositphotos',
    fileSlug: 'depositphotos',
    columnsSummary: 'Filename, Description, Keywords',
  },
] as const;

export interface GeminiModelOption {
  id: GeminiModelId;
  label: string;
  tier: 'standard' | 'paid';
  summary: string;
}

export const GEMINI_MODELS: readonly GeminiModelOption[] = [
  {
    id: 'gemini-4-hydrogen',
    label: 'Gemini 4 Hydrogen',
    tier: 'standard',
    summary: 'Recommended default. Fast, balanced multimodal visual analysis.',
  },
  {
    id: 'gemini-3.1-flash-lite',
    label: 'Gemini 3.1 Flash Lite',
    tier: 'standard',
    summary: 'Ultra-fast lightweight model optimized for large image batches.',
  },
  {
    id: 'gemini-4-neon',
    label: 'Gemini 4 Neon',
    tier: 'paid',
    summary: 'High-reasoning flagship model for complex scenes (requires paid API key).',
  },
  {
    id: 'gemini-4-argon',
    label: 'Gemini 4 Argon',
    tier: 'paid',
    summary: 'Precision detail extraction for intricate subjects (requires paid API key).',
  },
] as const;

export interface ImageMetadataItem {
  id: string;
  file: File;
  filename: string;
  relativePath: string;
  sizeBytes: number;
  extension: string;
  thumbnailUrl: string;
  selected: boolean;
  status: ImageStatus;
  title: string;
  description: string;
  keywords: string[];
  categoryId: number;
  releases: string;
  errorMessage?: string;
  processedAt?: number;
}

export interface AppSettings {
  model: GeminiModelId;
  thinkingLevel: ThinkingLevelOption;
  batchSize: number;
  processingDelayMs: number;
  keywordLimit: number;
  autoRetryCount: number;
  selectedStockSites: StockSiteId[];
}

export const DEFAULT_SETTINGS: AppSettings = {
  model: 'gemini-4-hydrogen',
  thinkingLevel: 'low',
  batchSize: 5,
  processingDelayMs: 250,
  keywordLimit: 49,
  autoRetryCount: 2,
  selectedStockSites: ['adobe_stock'],
};

export interface SessionUsageStats {
  totalRequests: number;
  successfulRequests: number;
  failedRequests: number;
  totalTokens: number;
}

export interface ServerHealthStatus {
  ok: boolean;
  apiKeyConfigured: boolean;
  defaultModel: string;
}
