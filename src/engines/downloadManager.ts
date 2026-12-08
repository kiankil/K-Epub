import { DownloadTask, ChapterItem, ExtractedChapterContent } from '../types';
import { db } from '../db';
import { generateCompliantEpub } from './epubGenerator';
import { sanitizeVietnameseText, sanitizeVietnameseHtml } from '../utils/vietnameseSanitizer';
import { generateFallbackBookCover, normalizeCoverToJpeg } from '../utils/coverGenerator';

type TaskListener = (task: DownloadTask | null) => void;

export class UnifiedDownloadManager {
  private activeTask: DownloadTask | null = null;
  private isPaused: boolean = false;
  private isAborted: boolean = false;
  private listeners: Set<TaskListener> = new Set();
  private delayBetweenBatchesMs: number = 300;

  constructor() {
    this.restoreActiveTask();
  }

  public subscribe(listener: TaskListener): () => void {
    this.listeners.add(listener);
    if (this.activeTask) {
      listener(this.activeTask);
    }
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify() {
    if (this.activeTask) {
      const snapshot: DownloadTask = {
        ...this.activeTask,
        chapters: this.activeTask.chapters.map(c => ({ ...c })),
        progress: { ...this.activeTask.progress }
      };
      this.listeners.forEach(fn => fn(snapshot));
      db.downloadTasks.put(snapshot).catch(err => {
        console.warn('Failed to save download task progress:', err);
      });
    } else {
      this.listeners.forEach(fn => fn(null));
    }
  }

  public async restoreActiveTask(): Promise<DownloadTask | null> {
    try {
      const tasks = await db.downloadTasks.orderBy('updatedAt').reverse().toArray();
      const inProgress = tasks.find(t => t.status === 'downloading' || t.status === 'paused');
      if (inProgress) {
        this.activeTask = {
          ...inProgress,
          status: 'paused'
        };
        this.isPaused = true;
        this.notify();
        return this.activeTask;
      }
    } catch {
      // ignore
    }
    return null;
  }

  public startTask(task: DownloadTask) {
    this.activeTask = task;
    this.isPaused = false;
    this.isAborted = false;
    this.runDownloadLoop();
  }

  public pauseTask() {
    this.isPaused = true;
    if (this.activeTask) {
      this.activeTask.status = 'paused';
      this.activeTask.updatedAt = Date.now();
      this.notify();
    }
  }

  public resumeTask() {
    if (this.activeTask && this.activeTask.status === 'paused') {
      this.isPaused = false;
      this.isAborted = false;
      this.activeTask.status = 'downloading';
      this.activeTask.updatedAt = Date.now();
      this.notify();
      this.runDownloadLoop();
    }
  }

  public cancelTask() {
    this.isAborted = true;
    this.isPaused = false;
    if (this.activeTask) {
      const taskId = this.activeTask.id;
      db.downloadTasks.delete(taskId).catch(() => {});
      this.activeTask = null;
    }
    // Clean disappearance: Notify listeners with null
    this.notify();
  }

  private async fetchSingleChapter(
    chapter: ChapterItem,
    task: DownloadTask
  ): Promise<ExtractedChapterContent | null> {
    let attempts = 0;
    while (attempts < 3 && !this.isAborted && !this.isPaused) {
      attempts++;
      try {
        const res = await fetch('/api/fetch-chapter', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            chapterUrl: chapter.url,
            sourceDomain: task.metadata.sourceDomain,
            contentSelector: task.metadata.contentSelector
          })
        });

        if (res.status === 429) {
          const data = await res.json().catch(() => ({}));
          const delay = (data?.retryAfter || 5) * 1000;
          console.warn(`Rate limit hit on chapter ${chapter.index}, waiting ${delay}ms`);
          await new Promise(r => setTimeout(r, delay));
          continue;
        }

        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          throw new Error(errData?.error || `HTTP ${res.status}`);
        }

        const data: ExtractedChapterContent = await res.json().catch(() => {
          throw new Error('Dữ liệu chương không đúng định dạng');
        });

        // Parse any illustration images in the chapter
        const imgMatches = Array.from(data.htmlContent.matchAll(/<img[^>]+src=["']([^"']+)["']/gi));
        const chapterImages: Array<{ originalUrl: string; localId: string; mimeType: string }> = [];
        let imgNum = 1;

        for (const match of imgMatches) {
          const rawSrc = match[1];
          if (rawSrc && !rawSrc.startsWith('data:') && !rawSrc.includes('shopee') && !rawSrc.includes('ads')) {
            const ext = rawSrc.includes('.png') ? 'png' : rawSrc.includes('.webp') ? 'webp' : 'jpg';
            const localId = `chap_${chapter.index}_img_${imgNum}.${ext}`;
            imgNum++;
            chapterImages.push({
              originalUrl: rawSrc,
              localId,
              mimeType: `image/${ext}`
            });
          }
        }
        data.images = chapterImages;

        return data;
      } catch (err: any) {
        chapter.retryCount = attempts;
        if (attempts >= 3) {
          chapter.error = err.message;
        }
        await new Promise(r => setTimeout(r, 800 * Math.pow(1.5, attempts)));
      }
    }
    return null;
  }

  private async runDownloadLoop() {
    if (!this.activeTask) return;

    this.activeTask.status = 'downloading';
    this.notify();

    const task = this.activeTask;
    const chaptersToDownload = task.chapters.filter(
      c => c.index >= task.selectedRange.start && c.index <= task.selectedRange.end
    );

    const chapterResults: Map<number, ExtractedChapterContent> = new Map();
    // High-speed concurrent download support (up to 25 parallel chapter threads)
    const concurrency = Math.max(1, Math.min(25, task.concurrency || 3));
    // Dynamic throttle delay: higher concurrency uses lower delay for maximum throughput
    const workerThrottleMs = concurrency >= 15 ? 15 : concurrency >= 10 ? 35 : concurrency >= 8 ? 70 : concurrency >= 5 ? 120 : 250;

    let currentIndex = 0;
    const activeInFlight = new Set<string>();

    const updateActiveProgress = () => {
      task.progress.activeChapterIds = Array.from(activeInFlight);
      const processedCount = task.progress.completed + task.progress.failed;
      task.progress.percent = Math.round((processedCount / chaptersToDownload.length) * 100);
      task.updatedAt = Date.now();
      this.notify();
    };

    // Worker pool for concurrent downloading
    const worker = async () => {
      while (currentIndex < chaptersToDownload.length && !this.isAborted) {
        while (this.isPaused && !this.isAborted) {
          await new Promise(r => setTimeout(r, 300));
        }
        if (this.isAborted) return;

        const myIndex = currentIndex++;
        if (myIndex >= chaptersToDownload.length) break;

        const chapter = chaptersToDownload[myIndex];
        if (chapter.status === 'completed') continue;

        chapter.status = 'downloading';
        activeInFlight.add(chapter.id);
        task.progress.currentChapterTitle = chapter.title;
        updateActiveProgress();

        const result = await this.fetchSingleChapter(chapter, task);

        activeInFlight.delete(chapter.id);

        if (this.isAborted) return;

        if (result) {
          chapter.status = 'completed';
          chapterResults.set(chapter.index, result);
          task.progress.completed++;
        } else {
          chapter.status = 'failed';
          task.progress.failed++;
        }

        updateActiveProgress();
        await new Promise(r => setTimeout(r, workerThrottleMs));
      }
    };

    const workers = Array.from({ length: concurrency }, () => worker());
    await Promise.all(workers);

    if (this.isAborted) return;

    if (task.progress.failed > 0) {
      task.status = 'error';
      task.errorMessage = `Hoàn tất một phần: có ${task.progress.failed} chương không thể tải.`;
      this.notify();
      return;
    }

    // Step: Generate EPUB
    task.status = 'generating_epub';
    this.notify();

    try {
      let coverBlob: Blob | undefined = undefined;
      if (task.metadata.coverUrl) {
        try {
          const cRes = await fetch(`/api/proxy-image?url=${encodeURIComponent(task.metadata.coverUrl)}`);
          if (cRes.ok) {
            const rawBlob = await cRes.blob();
            if (rawBlob.size > 500) {
              // Normalize WebP/PNG/AVIF into 100% compliant baseline JPEG
              coverBlob = await normalizeCoverToJpeg(rawBlob);
            }
          }
        } catch (covErr) {
          console.warn('Online cover fetch failed, fallback will be used:', covErr);
        }
      }

      // If online cover didn't load or does not exist, guarantee an elegant book cover
      if (!coverBlob) {
        try {
          coverBlob = await generateFallbackBookCover(task.metadata.title, task.metadata.author);
        } catch (coverErr) {
          console.warn('Failed to generate fallback cover:', coverErr);
        }
      }

      // Sort strictly by index ascending: Mở đầu -> Chương 1 -> Chương 2... -> Phiên ngoại
      const sortedChaptersToDownload = [...chaptersToDownload].sort((a, b) => a.index - b.index);

      const formattedChapters = sortedChaptersToDownload
        .map(c => {
          const content = chapterResults.get(c.index);
          return content ? { 
            title: sanitizeVietnameseText(c.title), 
            content: {
              ...content,
              title: sanitizeVietnameseText(content.title || c.title),
              htmlContent: sanitizeVietnameseHtml(content.htmlContent)
            } 
          } : null;
        })
        .filter(Boolean) as Array<{ title: string; content: ExtractedChapterContent }>;

      const epubBlob = await generateCompliantEpub({
        metadata: task.metadata,
        chapters: formattedChapters,
        coverBlob,
        onProgress: (percent) => {
          task.progress.percent = percent;
          this.notify();
        }
      });

      // Attach in-memory EPUB blob for direct download
      task.epubBlob = epubBlob;

      // Save to IndexedDB Library ONLY if user requested (saveToLibrary !== false)
      if (task.saveToLibrary !== false) {
        const bookId = `book-${Date.now()}`;
        await db.books.put({
          id: bookId,
          title: task.metadata.title,
          author: task.metadata.author,
          coverUrl: task.metadata.coverUrl,
          coverBlob,
          totalChapters: formattedChapters.length,
          sourceUrl: task.metadata.url,
          sourceDomain: task.metadata.sourceDomain,
          engine: task.metadata.engine,
          createdAt: Date.now(),
          lastReadChapterIndex: 0,
          lastReadChapterTitle: formattedChapters[0]?.title || '',
          lastReadProgressPercent: 0,
          epubSize: epubBlob.size,
          epubBlob,
          genres: task.metadata.genres,
          description: task.metadata.description
        });
        task.epubBlobId = bookId;
      }

      task.status = 'completed';
      task.updatedAt = Date.now();
      this.notify();
    } catch (err: any) {
      console.error('Failed to generate EPUB:', err);
      task.status = 'error';
      task.errorMessage = `Lỗi tạo file EPUB: ${err.message}`;
      this.notify();
    }
  }
}

export const downloadManager = new UnifiedDownloadManager();
