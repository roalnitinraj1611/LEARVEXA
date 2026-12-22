export type ScannerFilterMode = 'original' | 'bw' | 'grayscale' | 'enhanced';

export type ScannerRotation = 0 | 90 | 180 | 270;

export type PdfPageSize = 'a4' | 'letter' | 'original';

export type PdfCompressionLevel = 'high' | 'balanced' | 'compact';

export type ExportFormat = 'pdf' | 'jpg' | 'png';

export type OcrLanguage = 'eng' | 'hin' | 'eng+hin';

export interface ScannerCorner {
  /** Normalized X coordinate (0..1) relative to original image width */
  x: number;
  /** Normalized Y coordinate (0..1) relative to original image height */
  y: number;
}

/** Corners strictly ordered as [TopLeft, TopRight, BottomRight, BottomLeft] */
export type ScannerQuad = [
  ScannerCorner,
  ScannerCorner,
  ScannerCorner,
  ScannerCorner,
];

export interface ScannerPageAdjustments {
  filter: ScannerFilterMode;
  brightness: number; // -100 to 100
  contrast: number; // -100 to 100
  sharpen: number; // 0 to 100
  rotation: ScannerRotation;
}

export interface ScannerPageRecord {
  id: string;
  documentId: string;
  orderIndex: number;
  /** Raw unmodified captured/imported image data URL (JPEG) */
  originalDataUrl: string;
  /** Deskewed & cropped image before filter/brightness/contrast adjustments */
  croppedDataUrl: string;
  /** Final rendered image after perspective crop + rotation + filter/adjustments */
  processedDataUrl: string;
  /** Small thumbnail for fast list & filmstrip rendering */
  thumbnailDataUrl: string;
  /** Original image pixel dimensions */
  originalWidth: number;
  originalHeight: number;
  /** Final processed pixel dimensions */
  width: number;
  height: number;
  /** Normalized quad corners on the original image */
  corners: ScannerQuad;
  /** Whether corners came from auto boundary detection */
  autoDetected: boolean;
  /** Confidence score (0..1) of automatic edge detection */
  detectionConfidence: number;
  adjustments: ScannerPageAdjustments;
  /** Extracted OCR text for this page */
  ocrText: string;
  ocrLanguage?: OcrLanguage;
  ocrUpdatedAt?: string;
  /** Approximate processed byte size */
  sizeBytes: number;
  createdAt: string;
  updatedAt: string;
}

export interface ScannerFolderRecord {
  id: string;
  name: string;
  color: string;
  createdAt: string;
}

export interface ScannerDocumentRecord {
  id: string;
  title: string;
  folderId: string | null;
  pageCount: number;
  totalSizeBytes: number;
  thumbnailDataUrl: string;
  /** Concatenated OCR text across pages for instant full-text library search */
  ocrTextIndex: string;
  ocrLanguages: OcrLanguage[];
  createdAt: string;
  updatedAt: string;
  /** Optional last export preferences remembered per doc */
  lastPageSize?: PdfPageSize;
  lastCompression?: PdfCompressionLevel;
}

export interface ScannerSortOption {
  value: 'newest' | 'oldest' | 'name_asc' | 'name_desc' | 'pages_desc' | 'size_desc';
  label: string;
}

export const DEFAULT_PAGE_ADJUSTMENTS: ScannerPageAdjustments = {
  filter: 'enhanced',
  brightness: 0,
  contrast: 10,
  sharpen: 15,
  rotation: 0,
};

export const FULL_FRAME_QUAD: ScannerQuad = [
  { x: 0, y: 0 },
  { x: 1, y: 0 },
  { x: 1, y: 1 },
  { x: 0, y: 1 },
];

export const FOLDER_COLORS = [
  '#00D68F',
  '#438BFF',
  '#06B6D4',
  '#F59E0B',
  '#A855F7',
  '#EF4444',
];

export const SCANNER_SORT_OPTIONS: ScannerSortOption[] = [
  { value: 'newest', label: 'Newest First' },
  { value: 'oldest', label: 'Oldest First' },
  { value: 'name_asc', label: 'Name A–Z' },
  { value: 'name_desc', label: 'Name Z–A' },
  { value: 'pages_desc', label: 'Most Pages' },
  { value: 'size_desc', label: 'Largest Size' },
];
