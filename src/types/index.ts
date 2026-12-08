/**
 * K Reader Web Collector - Types & Domain Models
 * Dual Engine Architecture (Hako & WebToEpub)
 */

export type SourceStatus =
  | 'NOT_TESTED'
  | 'DISCOVERED'
  | 'METADATA_SUPPORTED'
  | 'CHAPTER_LIST_SUPPORTED'
  | 'CONTENT_SUPPORTED'
  | 'IMAGE_SUPPORTED'
  | 'FULLY_TESTED'
  | 'LOGIN_REQUIRED'
  | 'PERMISSION_REQUIRED'
  | 'BLOCKED'
  | 'UNSUPPORTED'
  | 'TEMPORARILY_UNAVAILABLE';

export type EngineType = 'hako' | 'webtoepub' | 'unified';

export interface SourceDefinition {
  id: number;
  name: string;
  domain: string;
  domains: string[];
  engine: EngineType;
  status: SourceStatus;
  description: string;
  notes?: string;
  requiresSpecialHandling?: boolean;
}

export interface NovelMetadata {
  url: string;
  sourceDomain: string;
  sourceId: number;
  engine: EngineType;
  title: string;
  author: string;
  description?: string;
  coverUrl?: string;
  genres?: string[];
  status?: string;
  language?: string;
  contentSelector?: string;
}

export interface ChapterClassification {
  type: 'prologue' | 'main' | 'epilogue' | 'other';
  typeLabel: string;
  chapterNumber: number | null;
}

export interface ChapterItem {
  id: string;
  index: number;
  title: string;
  url: string;
  classification?: ChapterClassification;
  status?: 'pending' | 'downloading' | 'completed' | 'failed' | 'skipped';
  error?: string;
  retryCount?: number;
}

export interface NovelWithChapters {
  metadata: NovelMetadata;
  chapters: ChapterItem[];
  duplicatesRemoved?: number;
  totalPagesEstimated?: number;
}

export interface ExtractedChapterContent {
  title: string;
  htmlContent: string;
  images: Array<{
    originalUrl: string;
    localId: string;
    mimeType: string;
    dataUrl?: string;
  }>;
}

export interface DownloadTask {
  id: string; // novelUrl or unique ID
  metadata: NovelMetadata;
  selectedRange: {
    start: number; // 1-indexed
    end: number;
    total: number;
  };
  chapters: ChapterItem[];
  progress: {
    total: number;
    completed: number;
    failed: number;
    currentChapterTitle?: string;
    activeChapterIds?: string[];
    percent: number;
  };
  concurrency?: number;
  duplicatesRemoved?: number;
  status: 'idle' | 'fetching_info' | 'downloading' | 'paused' | 'generating_epub' | 'completed' | 'error';
  errorMessage?: string;
  createdAt: number;
  updatedAt: number;
  epubBlobId?: string; // stored in IndexedDB when saveToLibrary is true
  epubBlob?: Blob; // in-memory EPUB blob for direct download
  saveToLibrary?: boolean; // if false, will not persist to IndexedDB
}

export interface SavedBook {
  id: string;
  title: string;
  author: string;
  coverUrl?: string;
  coverBlob?: Blob;
  totalChapters: number;
  sourceUrl: string;
  sourceDomain: string;
  engine: EngineType;
  createdAt: number;
  lastReadChapterIndex: number;
  lastReadChapterTitle?: string;
  lastReadProgressPercent: number;
  epubSize: number;
  epubBlob?: Blob;
  genres?: string[];
  description?: string;
}

export interface ReaderSettings {
  fontSize: number; // in px, e.g. 18
  lineHeight: number; // e.g. 1.75
  fontFamily: 'serif' | 'sans' | 'literata' | 'charter' | 'mono';
  theme: 'light' | 'dark' | 'sepia' | 'oled';
  letterSpacing?: number;
}
