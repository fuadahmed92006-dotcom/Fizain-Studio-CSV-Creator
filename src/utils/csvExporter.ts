import {
  clampAdobeCategoryId,
  getAdobeCategoryName,
  getShutterstockCategoryName,
} from '../data/adobeCategories';
import {
  STOCK_PLATFORMS,
  type ImageMetadataItem,
  type StockSiteId,
} from '../types/metadata';

export interface CsvExportSummary {
  filename: string;
  platformName: string;
  rowCount: number;
  byteSize: number;
}

const VECTOR_EXTENSIONS = new Set(['ai', 'eps', 'ps', 'svg', 'pdf']);

export function escapeCsvCell(rawValue: string): string {
  const normalized = rawValue.replace(/\r\n/g, ' ').replace(/[\r\n]/g, ' ');
  const needsQuotes =
    normalized.includes(',') || normalized.includes('"') || normalized.includes('\n');
  if (!needsQuotes) {
    return normalized;
  }
  return `"${normalized.replace(/"/g, '""')}"`;
}

function triggerCsvDownload(
  csvContent: string,
  filename: string,
  platformName: string,
): CsvExportSummary {
  const bom = '\uFEFF';
  const blob = new Blob([bom, csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);

  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1500);

  return {
    filename,
    platformName,
    rowCount: Math.max(0, csvContent.split('\r\n').length - 1),
    byteSize: blob.size,
  };
}

function formatDateStamp(): string {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const hh = String(now.getHours()).padStart(2, '0');
  const min = String(now.getMinutes()).padStart(2, '0');
  return `${yyyy}${mm}${dd}-${hh}${min}`;
}

function formatIsoDate(): string {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function cleanKeywords(item: ImageMetadataItem, maxCount = 49): string {
  return item.keywords
    .map((k) => k.trim())
    .filter(Boolean)
    .slice(0, maxCount)
    .join(', ');
}

export function buildPlatformCsvString(
  platformId: StockSiteId,
  items: ImageMetadataItem[],
): string {
  const isoDate = formatIsoDate();

  switch (platformId) {
    case 'adobe_stock': {
      const header = 'Filename,Title,Keywords,Category,Releases';
      const rows = items.map((item) =>
        [
          escapeCsvCell(item.filename),
          escapeCsvCell(item.title.trim().slice(0, 200)),
          escapeCsvCell(cleanKeywords(item, 49)),
          escapeCsvCell(String(clampAdobeCategoryId(item.categoryId))),
          escapeCsvCell((item.releases || '').trim().slice(0, 30)),
        ].join(','),
      );
      return [header, ...rows].join('\r\n');
    }

    case 'shutterstock': {
      const header =
        'Filename,Description,Keywords,Categories,Illustration,Mature Content,Editorial';
      const rows = items.map((item) => {
        const desc = (item.description.trim() || item.title.trim()).slice(0, 200);
        const category = getShutterstockCategoryName(clampAdobeCategoryId(item.categoryId));
        const isIllustration = VECTOR_EXTENSIONS.has(item.extension.toLowerCase()) ? 'yes' : 'no';
        return [
          escapeCsvCell(item.filename),
          escapeCsvCell(desc),
          escapeCsvCell(cleanKeywords(item, 50)),
          escapeCsvCell(category),
          isIllustration,
          'no',
          'no',
        ].join(',');
      });
      return [header, ...rows].join('\r\n');
    }

    case 'freepik': {
      const header = 'File name,Title,Keywords';
      const rows = items.map((item) =>
        [
          escapeCsvCell(item.filename),
          escapeCsvCell(item.title.trim().slice(0, 200)),
          escapeCsvCell(cleanKeywords(item, 50)),
        ].join(','),
      );
      return [header, ...rows].join('\r\n');
    }

    case 'vecteezy': {
      const header = 'Filename,Title,Description,Keywords,License';
      const rows = items.map((item) =>
        [
          escapeCsvCell(item.filename),
          escapeCsvCell(item.title.trim().slice(0, 200)),
          escapeCsvCell(item.description.trim()),
          escapeCsvCell(cleanKeywords(item, 50)),
          'Pro',
        ].join(','),
      );
      return [header, ...rows].join('\r\n');
    }

    case 'istock': {
      const header = 'file name,created date,title,description,country,brief code,keywords';
      const rows = items.map((item) =>
        [
          escapeCsvCell(item.filename),
          isoDate,
          escapeCsvCell(item.title.trim().slice(0, 255)),
          escapeCsvCell(item.description.trim().slice(0, 2000)),
          '',
          '',
          escapeCsvCell(cleanKeywords(item, 50)),
        ].join(','),
      );
      return [header, ...rows].join('\r\n');
    }

    case 'dreamstime': {
      const header = 'Filename,Title,Description,Keywords';
      const rows = items.map((item) =>
        [
          escapeCsvCell(item.filename),
          escapeCsvCell(item.title.trim().slice(0, 250)),
          escapeCsvCell(item.description.trim()),
          escapeCsvCell(cleanKeywords(item, 50)),
        ].join(','),
      );
      return [header, ...rows].join('\r\n');
    }

    case '123rf': {
      const header = 'Filename,Title,Description,Keywords,Country';
      const rows = items.map((item) =>
        [
          escapeCsvCell(item.filename),
          escapeCsvCell(item.title.trim().slice(0, 150)),
          escapeCsvCell(item.description.trim()),
          escapeCsvCell(cleanKeywords(item, 50)),
          '',
        ].join(','),
      );
      return [header, ...rows].join('\r\n');
    }

    case 'depositphotos': {
      const header = 'Filename,Description,Keywords';
      const rows = items.map((item) =>
        [
          escapeCsvCell(item.filename),
          escapeCsvCell((item.description.trim() || item.title.trim()).slice(0, 250)),
          escapeCsvCell(cleanKeywords(item, 50)),
        ].join(','),
      );
      return [header, ...rows].join('\r\n');
    }
  }
}

export function exportAdobeStockCsv(items: ImageMetadataItem[]): CsvExportSummary {
  const csv = buildPlatformCsvString('adobe_stock', items);
  const filename = `fizain-studio-adobe-stock-${formatDateStamp()}.csv`;
  return triggerCsvDownload(csv, filename, 'Adobe Stock');
}

export async function exportSelectedPlatformsCsvs(
  platformIds: StockSiteId[],
  items: ImageMetadataItem[],
): Promise<CsvExportSummary[]> {
  const stamp = formatDateStamp();
  const summaries: CsvExportSummary[] = [];
  const targets = platformIds.length > 0 ? platformIds : (['adobe_stock'] as StockSiteId[]);

  for (let i = 0; i < targets.length; i += 1) {
    const id = targets[i];
    const meta = STOCK_PLATFORMS.find((p) => p.id === id);
    const slug = meta?.fileSlug ?? id;
    const name = meta?.name ?? id;
    const csv = buildPlatformCsvString(id, items);
    const filename = `fizain-studio-${slug}-${stamp}.csv`;
    summaries.push(triggerCsvDownload(csv, filename, name));
    if (i < targets.length - 1) {
      // Brief stagger prevents browser multi-download throttling
      await new Promise((r) => setTimeout(r, 180));
    }
  }

  return summaries;
}

export function buildAllMetadataCsvString(items: ImageMetadataItem[]): string {
  const header =
    'Filename,Title,Description,Keywords,Category ID,Category Name,Releases,Status';
  const rows = items.map((item) => {
    const catId = clampAdobeCategoryId(item.categoryId);
    const catName = getAdobeCategoryName(catId);
    return [
      escapeCsvCell(item.filename),
      escapeCsvCell(item.title.trim()),
      escapeCsvCell(item.description.trim()),
      escapeCsvCell(cleanKeywords(item, 49)),
      escapeCsvCell(String(catId)),
      escapeCsvCell(catName),
      escapeCsvCell((item.releases || '').trim()),
      escapeCsvCell(item.status),
    ].join(',');
  });

  return [header, ...rows].join('\r\n');
}

export function exportAllMetadataCsv(items: ImageMetadataItem[]): CsvExportSummary {
  const csv = buildAllMetadataCsvString(items);
  const filename = `fizain-studio-all-metadata-${formatDateStamp()}.csv`;
  return triggerCsvDownload(csv, filename, 'All Metadata');
}
