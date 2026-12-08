import React, { useState, useEffect } from 'react';
import { 
  DownloadCloud, 
  Library, 
  Globe, 
  Play, 
  Pause, 
  X, 
  CheckCircle2, 
  AlertCircle,
  BookOpen,
  Star,
  ChevronDown,
  ChevronUp,
  List,
  Zap,
  Layers,
  Loader2,
  Trash2,
  Info,
  Check,
  Download,
  ArrowUpDown,
  Edit3,
  RotateCcw,
  FileText,
  Tag,
  User,
  Headphones
} from 'lucide-react';
import { findSourceByUrl } from './engines/sourcesRegistry';
import { downloadManager } from './engines/downloadManager';
import { DownloadTask, NovelWithChapters, SavedBook } from './types';
import { LibraryView } from './components/LibraryView';
import { OfflineReader } from './components/OfflineReader';
import { SourcesRegistryView } from './components/SourcesRegistryView';
import { AudioTestModal } from './components/AudioTestModal';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';
import { usePinnedSources } from './hooks/usePinnedSources';
import { useCustomSources } from './hooks/useCustomSources';
import { db } from './db';
import { sanitizeVietnameseText, sanitizeFileName } from './utils/vietnameseSanitizer';
import { downloadBlobSafely } from './utils/downloadHelper';

export default function App() {
  const [urlInput, setUrlInput] = useState<string>('');
  const [inspecting, setInspecting] = useState<boolean>(false);
  const [inspectError, setInspectError] = useState<string | null>(null);
  const [novelData, setNovelData] = useState<NovelWithChapters | null>(null);
  
  // Editable Novel Metadata (Title, Author, Genres, Description)
  const [customTitle, setCustomTitle] = useState<string>('');
  const [customAuthor, setCustomAuthor] = useState<string>('');
  const [customGenres, setCustomGenres] = useState<string>('');
  const [customDescription, setCustomDescription] = useState<string>('');
  const [showMetadataEditor, setShowMetadataEditor] = useState<boolean>(true);

  // Modals
  const [showLibraryModal, setShowLibraryModal] = useState<boolean>(false);
  const [showSourcesModal, setShowSourcesModal] = useState<boolean>(false);
  const [showAudioModal, setShowAudioModal] = useState<boolean>(false);
  const [selectedAudioBook, setSelectedAudioBook] = useState<SavedBook | null>(null);

  // Save to Library toggle: default false as requested ("Nếu không ấn thì sẽ không thêm vào thư viện")
  const [saveToLibrary, setSaveToLibrary] = useState<boolean>(false);

  // Chapter range selections
  const [rangeMode, setRangeMode] = useState<'all' | 'custom' | '5' | '10' | '50' | '100' | '200' | '500'>('all');
  const [rangeStart, setRangeStart] = useState<number>(1);
  const [rangeEnd, setRangeEnd] = useState<number>(1);

  // Concurrency selection (1 to 25 chapters parallel at once)
  const [concurrency, setConcurrency] = useState<number>(5);

  // UI expand states
  const [showDescription, setShowDescription] = useState<boolean>(false);
  const [showLiveChapters, setShowLiveChapters] = useState<boolean>(true);
  const [showChapterPreview, setShowChapterPreview] = useState<boolean>(false);

  // Active Download Task
  const [currentTask, setCurrentTask] = useState<DownloadTask | null>(null);

  // Active Reader View
  const [readingBook, setReadingBook] = useState<SavedBook | null>(null);

  // Pinned sources & Custom sources management
  const { pinnedIds, isPinned, sortSources, togglePin } = usePinnedSources();
  const { allSources } = useCustomSources();

  // Find custom source details if matching
  const findMatchingSource = (rawUrl: string) => {
    if (!rawUrl.trim()) return null;
    try {
      const hostname = new URL(rawUrl.startsWith('http') ? rawUrl : `https://${rawUrl}`)
        .hostname.toLowerCase()
        .replace(/^www\./, '');
      const match = allSources.find(s => 
        s.domains.some(d => d.toLowerCase() === hostname || hostname.endsWith(`.${d.toLowerCase()}`))
      );
      if (match) return match;
    } catch {
      // ignore
    }
    return findSourceByUrl(rawUrl);
  };

  // Subscribe to download manager events
  useEffect(() => {
    const unsubscribe = downloadManager.subscribe((task) => {
      if (task && task.id) {
        setCurrentTask(task);
      } else {
        setCurrentTask(null);
      }
    });
    return unsubscribe;
  }, []);

  const handleInspect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!urlInput.trim()) return;

    setInspecting(true);
    setInspectError(null);
    setNovelData(null);

    const matched = findMatchingSource(urlInput);
    const customChapterSelector = (matched as any)?.chapterSelector;

    try {
      const res = await fetch('/api/inspect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          url: urlInput.trim(),
          chapterSelector: customChapterSelector
        })
      });

      let data: any = null;
      const rawText = await res.text();
      try {
        data = JSON.parse(rawText);
      } catch {
        if (
          rawText.includes('challenges.cloudflare.com') ||
          rawText.includes('Just a moment') ||
          rawText.includes('cf-mitigated') ||
          res.status === 403
        ) {
          throw new Error('Website này đang bật tường lửa Cloudflare Captcha / Bot Shield chống tải tự động. Bạn vui lòng thử tải truyện này từ các nguồn hỗ trợ khác (Truyenfull, Wikicv, Truyenmo, Truyensac...).');
        }
        throw new Error(`Máy chủ không phản hồi JSON (Mã lỗi ${res.status}). Vui lòng kiểm tra lại liên kết hoặc thử nguồn khác.`);
      }

      if (!res.ok || data?.error) {
        throw new Error(data?.error || `Lỗi kiểm tra website (HTTP ${res.status})`);
      }

      setNovelData(data);
      setCustomTitle(data.metadata?.title || '');
      setCustomAuthor(data.metadata?.author || '');
      setCustomGenres(data.metadata?.genres && data.metadata.genres.length > 0 ? data.metadata.genres.join(', ') : '');
      setCustomDescription(data.metadata?.description || '');
      setShowMetadataEditor(true);
      setRangeMode('all');
      setRangeStart(1);
      setRangeEnd(Math.max(1, data.chapters?.length || 1));
    } catch (err: any) {
      setInspectError(err.message || 'Không thể lấy thông tin truyện.');
    } finally {
      setInspecting(false);
    }
  };

  const handleResetMetadata = () => {
    if (!novelData) return;
    setCustomTitle(novelData.metadata?.title || '');
    setCustomAuthor(novelData.metadata?.author || '');
    setCustomGenres(novelData.metadata?.genres && novelData.metadata.genres.length > 0 ? novelData.metadata.genres.join(', ') : '');
    setCustomDescription(novelData.metadata?.description || '');
  };

  const handleClearMetadata = () => {
    setCustomTitle('');
    setCustomAuthor('');
    setCustomGenres('');
    setCustomDescription('');
  };

  const isMetadataCustomized = Boolean(
    novelData && (
      customTitle !== (novelData.metadata.title || '') ||
      customAuthor !== (novelData.metadata.author || '') ||
      customGenres !== (novelData.metadata.genres?.join(', ') || '') ||
      customDescription !== (novelData.metadata.description || '')
    )
  );

  const handlePresetSelect = (preset: '5' | '10' | '50' | '100' | '200' | '500' | 'all' | 'custom') => {
    if (!novelData) return;
    const total = novelData.chapters.length;
    setRangeMode(preset);

    if (preset === 'all') {
      setRangeStart(1);
      setRangeEnd(total);
    } else if (preset === '5') {
      setRangeStart(1);
      setRangeEnd(Math.min(5, total));
    } else if (preset === '10') {
      setRangeStart(1);
      setRangeEnd(Math.min(10, total));
    } else if (preset === '50') {
      setRangeStart(1);
      setRangeEnd(Math.min(50, total));
    } else if (preset === '100') {
      setRangeStart(1);
      setRangeEnd(Math.min(100, total));
    } else if (preset === '200') {
      setRangeStart(1);
      setRangeEnd(Math.min(200, total));
    } else if (preset === '500') {
      setRangeStart(1);
      setRangeEnd(Math.min(500, total));
    }
  };

  // Toggle order of chapters between natural ascending and descending
  const handleToggleChapterOrder = () => {
    if (!novelData) return;
    const reversed = [...novelData.chapters].reverse().map((c, idx) => ({
      ...c,
      index: idx + 1
    }));
    setNovelData({
      ...novelData,
      chapters: reversed
    });
  };

  const handleStartDownload = () => {
    if (!novelData) return;

    const matched = findMatchingSource(novelData.metadata.url || urlInput);
    const customContentSelector = (matched as any)?.contentSelector;

    const total = novelData.chapters.length;
    let start = 1;
    let end = total;

    if (rangeMode === 'custom') {
      start = Math.max(1, Math.min(rangeStart, total));
      end = Math.max(start, Math.min(rangeEnd, total));
    } else if (rangeMode === '5') {
      end = Math.min(5, total);
    } else if (rangeMode === '10') {
      end = Math.min(10, total);
    } else if (rangeMode === '50') {
      end = Math.min(50, total);
    } else if (rangeMode === '100') {
      end = Math.min(100, total);
    } else if (rangeMode === '200') {
      end = Math.min(200, total);
    } else if (rangeMode === '500') {
      end = Math.min(500, total);
    }

    const finalTitle = customTitle.trim() || novelData.metadata.title || 'Truyện chưa đặt tên';
    const finalAuthor = customAuthor.trim();
    const finalGenres = customGenres.trim()
      ? customGenres.split(',').map((g) => g.trim()).filter(Boolean)
      : [];
    const finalDescription = customDescription.trim();

    const task: DownloadTask = {
      id: `task-${Date.now()}`,
      metadata: {
        ...novelData.metadata,
        title: finalTitle,
        author: finalAuthor,
        genres: finalGenres,
        description: finalDescription,
        contentSelector: customContentSelector
      },
      selectedRange: {
        start,
        end,
        total: end - start + 1
      },
      chapters: novelData.chapters.map(c => ({ ...c, status: 'pending' })),
      progress: {
        total: end - start + 1,
        completed: 0,
        failed: 0,
        percent: 0,
        activeChapterIds: []
      },
      concurrency,
      saveToLibrary,
      duplicatesRemoved: novelData.duplicatesRemoved || 0,
      status: 'downloading',
      createdAt: Date.now(),
      updatedAt: Date.now()
    };

    downloadManager.startTask(task);
  };

  // Immediate cancel and disappearance
  const handleCancelDownload = () => {
    downloadManager.cancelTask();
    setCurrentTask(null);
  };

  // Directly download .EPUB file from completed task (works whether saved to library or not)
  const handleDirectDownloadEpub = async () => {
    if (!currentTask) return;
    try {
      let blob = currentTask.epubBlob;
      if (!blob && currentTask.epubBlobId) {
        const book = await db.books.get(currentTask.epubBlobId);
        blob = book?.epubBlob;
      }
      if (!blob) return;

      const title = customTitle.trim() || currentTask.metadata.title;
      const fileName = sanitizeFileName(title, '.epub');

      if (navigator.share && navigator.canShare) {
        try {
          const file = new File([blob], fileName, { type: 'application/epub+zip' });
          if (navigator.canShare({ files: [file] })) {
            await navigator.share({
              files: [file],
              title,
              text: `Sách EPUB: ${title} - ${currentTask.metadata.author}`
            });
            return;
          }
        } catch {
          // fallback to direct download
        }
      }

      // Safe robust download avoiding Chrome "Failed - Network error"
      downloadBlobSafely(blob, title, '.epub');
    } catch (err) {
      console.error('Failed to trigger direct EPUB download:', err);
    }
  };

  // Allow user to manually save a completed download into Library if they didn't check it initially
  const handleSaveCompletedTaskToLibrary = async () => {
    if (!currentTask || !currentTask.epubBlob) return;
    try {
      const bookId = `book-${Date.now()}`;
      await db.books.put({
        id: bookId,
        title: customTitle.trim() || currentTask.metadata.title,
        author: customAuthor.trim() || currentTask.metadata.author,
        coverUrl: currentTask.metadata.coverUrl,
        totalChapters: currentTask.selectedRange.total,
        sourceUrl: currentTask.metadata.url,
        sourceDomain: currentTask.metadata.sourceDomain,
        engine: currentTask.metadata.engine,
        createdAt: Date.now(),
        lastReadChapterIndex: 0,
        lastReadChapterTitle: currentTask.chapters[0]?.title || '',
        lastReadProgressPercent: 0,
        epubSize: currentTask.epubBlob.size,
        epubBlob: currentTask.epubBlob,
        genres: currentTask.metadata.genres,
        description: currentTask.metadata.description
      });
      setCurrentTask(prev => prev ? { ...prev, epubBlobId: bookId, saveToLibrary: true } : null);
    } catch (err) {
      console.error('Failed to save to library:', err);
    }
  };

  if (readingBook) {
    return (
      <>
        <OfflineReader book={readingBook} onBack={() => setReadingBook(null)} />
        <OfflineIndicator />
      </>
    );
  }

  const detectedSource = urlInput ? findMatchingSource(urlInput) : null;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans selection:bg-indigo-600 selection:text-white">
      {/* Top Header */}
      <header className="sticky top-0 z-30 backdrop-blur-md bg-slate-950/90 border-b border-slate-800/80 px-4 py-3 flex items-center justify-between pt-safe">
        <div className="flex items-center space-x-2.5">
          <div className="w-8 h-8 rounded-lg bg-indigo-600 flex items-center justify-center shadow-lg shadow-indigo-600/30">
            <BookOpen className="w-4 h-4 text-white" />
          </div>
          <div>
            <h1 className="text-base font-bold tracking-tight text-white flex items-center space-x-1.5">
              <span>K Reader</span>
              <span className="text-[10px] font-normal px-2 py-0.5 bg-indigo-500/10 border border-indigo-500/20 text-indigo-300 rounded-full">
                EPUB Tiếng Việt
              </span>
            </h1>
          </div>
        </div>

        {/* Action Buttons: PWA Install, Nguồn, Audio Test & Thư viện */}
        <div className="flex items-center space-x-2">
          <PWAInstallButton />

          <button
            onClick={() => setShowSourcesModal(true)}
            className="flex items-center space-x-1.5 px-3 py-1.5 bg-slate-900 border border-slate-700 hover:border-indigo-500 rounded-lg text-xs font-semibold text-slate-200 transition active:scale-95 shadow-sm"
          >
            <Globe className="w-3.5 h-3.5 text-indigo-400" />
            <span>Nguồn</span>
          </button>

          <button
            onClick={() => setShowAudioModal(true)}
            className="flex items-center space-x-1.5 px-3 py-1.5 bg-purple-950/40 border border-purple-500/40 hover:border-purple-400 rounded-lg text-xs font-semibold text-purple-200 transition active:scale-95 shadow-sm"
            title="Tải Audio"
          >
            <Headphones className="w-3.5 h-3.5 text-purple-400" />
            <span>Audio</span>
          </button>

          <button
            onClick={() => setShowLibraryModal(true)}
            className="flex items-center space-x-1.5 px-3 py-1.5 bg-indigo-600/90 hover:bg-indigo-600 active:scale-95 text-white rounded-lg text-xs font-semibold transition shadow-md shadow-indigo-600/20"
          >
            <Library className="w-3.5 h-3.5" />
            <span>Thư viện</span>
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 max-w-2xl w-full mx-auto px-4 py-5 space-y-6">
        {/* Navigation Actions for Thu Thập: Nguồn, Audio, Thư viện */}
        <div className="flex items-center justify-between bg-slate-900/60 p-2.5 rounded-2xl border border-slate-800">
          <div className="flex items-center space-x-2">
            <span className="text-xs font-semibold text-slate-300">Công cụ:</span>
          </div>

          <div className="flex items-center space-x-2">
            <button
              onClick={() => setShowSourcesModal(true)}
              className="flex items-center space-x-1.5 px-3.5 py-1.5 bg-slate-800 hover:bg-slate-700 active:scale-95 text-slate-200 border border-slate-700 hover:border-indigo-500 rounded-xl text-xs font-semibold transition shadow-sm"
            >
              <Globe className="w-3.5 h-3.5 text-indigo-400" />
              <span>Nguồn</span>
            </button>

            <button
              onClick={() => setShowAudioModal(true)}
              className="flex items-center space-x-1.5 px-3.5 py-1.5 bg-purple-950/40 hover:bg-purple-900/40 active:scale-95 text-purple-200 border border-purple-500/40 hover:border-purple-400 rounded-xl text-xs font-semibold transition shadow-sm"
              title="Tải Audio"
            >
              <Headphones className="w-3.5 h-3.5 text-purple-400" />
              <span>Audio</span>
            </button>

            <button
              onClick={() => setShowLibraryModal(true)}
              className="flex items-center space-x-1.5 px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-500 active:scale-95 text-white rounded-xl text-xs font-semibold transition shadow-md shadow-indigo-600/30"
            >
              <Library className="w-3.5 h-3.5" />
              <span>Thư viện</span>
            </button>
          </div>
        </div>

        {/* Quick Horizontal 10-item Source Quick Menu */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs text-slate-400 px-1">
            <span className="font-medium text-slate-300 flex items-center space-x-1.5">
              <span>Nguồn truyện nhanh (10 nguồn)</span>
              {pinnedIds.length > 0 && (
                <span className="text-[10px] text-amber-400 bg-amber-500/10 border border-amber-500/20 px-1.5 py-0.2 rounded font-normal flex items-center space-x-0.5">
                  <Star className="w-2.5 h-2.5 fill-amber-400 text-amber-400" />
                  <span>{pinnedIds.length} ghim</span>
                </span>
              )}
            </span>
            <button
              onClick={() => setShowSourcesModal(true)}
              className="text-indigo-400 hover:underline text-[11px]"
            >
              Xem tất cả nguồn
            </button>
          </div>

          <div className="grid grid-cols-5 sm:grid-cols-10 gap-1.5">
            {sortSources(allSources).slice(0, 10).map((src) => {
              const pinned = isPinned(src.id);
              const isCustom = 'isCustom' in src && src.isCustom;
              return (
                <div
                  key={src.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => setUrlInput(`https://${src.domain}`)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      setUrlInput(`https://${src.domain}`);
                    }
                  }}
                  className={`relative py-1.5 px-1 rounded-lg text-center active:scale-95 transition flex flex-col items-center justify-between text-[10px] font-medium truncate cursor-pointer select-none group min-h-[52px] ${
                    pinned
                      ? 'bg-amber-950/20 border border-amber-500/50 text-amber-200 hover:border-amber-400 shadow-sm shadow-amber-500/10'
                      : isCustom
                      ? 'bg-purple-950/20 border border-purple-500/40 text-purple-200 hover:border-purple-400'
                      : 'bg-slate-900 border border-slate-800 hover:border-indigo-500 text-slate-300'
                  }`}
                  title={`${src.name}${pinned ? ' (Đã ghim lên đầu)' : ''}${isCustom ? ' [Tự thêm]' : ''}`}
                >
                  <div className="w-full flex items-center justify-between px-0.5">
                    <span
                      className={`text-[8px] font-bold ${
                        pinned ? 'text-amber-400' : isCustom ? 'text-purple-400' : 'text-slate-500'
                      }`}
                    >
                      #{src.id}
                    </span>
                    <button
                      type="button"
                      aria-label={pinned ? `Bỏ ghim ${src.name}` : `Ghim ${src.name}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        togglePin(src.id);
                      }}
                      className="p-0.5 -mr-0.5 rounded hover:bg-slate-800 active:scale-125 transition"
                    >
                      <Star
                        className={`w-2.5 h-2.5 transition-colors ${
                          pinned ? 'fill-amber-400 text-amber-400' : 'text-slate-600 hover:text-amber-400'
                        }`}
                      />
                    </button>
                  </div>
                  <span className="truncate w-full mt-0.5">{src.name.split('.')[0]}</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* URL Input Form */}
        <form onSubmit={handleInspect} className="space-y-3">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-300 flex items-center justify-between">
              <span>Dán liên kết truyện cần tải</span>
              {detectedSource && (
                <span className="text-indigo-400 text-[11px] font-medium truncate max-w-[240px] flex items-center space-x-1">
                  <span>✓ {detectedSource.name}</span>
                  {'isCustom' in detectedSource && (detectedSource as any).isCustom && (
                    <span className="text-[9px] bg-purple-500/20 text-purple-300 border border-purple-500/30 px-1 rounded">
                      Tự thêm
                    </span>
                  )}
                </span>
              )}
            </label>
            <div className="flex space-x-2">
              <input
                type="url"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder="Dán bất kỳ liên kết truyện nào (41 nguồn mặc định, nguồn tự nhập, hoặc web khác)..."
                required
                className="flex-1 bg-slate-900 border border-slate-800 rounded-xl px-3.5 py-2.5 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-indigo-500 transition shadow-inner"
              />
              <button
                type="submit"
                disabled={inspecting}
                className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-500 active:scale-95 text-white rounded-xl text-xs font-bold transition shadow-lg shadow-indigo-600/25 disabled:opacity-50 shrink-0 flex items-center space-x-1.5"
                title="Kiểm tra thông tin truyện để tải EPUB hoặc Audio"
              >
                {inspecting ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Đang kiểm tra...</span>
                  </>
                ) : (
                  <span>Kiểm tra</span>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  setSelectedAudioBook(null);
                  setShowAudioModal(true);
                }}
                className="px-3.5 py-2.5 bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-500 hover:to-pink-500 active:scale-95 text-white rounded-xl text-xs font-bold transition shadow-lg shadow-purple-600/30 flex items-center space-x-1.5 shrink-0"
                title="Tải Audio"
              >
                <Headphones className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Audio</span>
              </button>
            </div>
          </div>

          {inspectError && (
            <div className="p-3 bg-rose-500/10 border border-rose-500/20 rounded-xl text-xs text-rose-300 flex items-start space-x-2">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <span>{inspectError}</span>
            </div>
          )}
        </form>

        {/* Novel Info & Download Range Card */}
        {novelData && (
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4 shadow-xl">
            {/* Novel Header Info: Cover, Title, Author, Source, Genres */}
            <div className="flex space-x-4">
              <div className="w-24 h-32 sm:w-28 sm:h-38 bg-slate-800 rounded-xl overflow-hidden shrink-0 border border-slate-700/60 shadow-md flex items-center justify-center relative">
                {novelData.metadata.coverUrl ? (
                  <img
                    src={novelData.metadata.coverUrl}
                    alt={novelData.metadata.title}
                    className="w-full h-full object-cover"
                    onError={(e) => {
                      (e.target as HTMLElement).style.display = 'none';
                    }}
                  />
                ) : (
                  <BookOpen className="w-8 h-8 text-slate-600" />
                )}
              </div>

              <div className="flex-1 min-w-0 space-y-1.5">
                <h3 className="font-bold text-base sm:text-lg text-white line-clamp-2 leading-snug">
                  {customTitle.trim() || novelData.metadata.title}
                </h3>
                <p className="text-xs text-slate-300 flex items-center space-x-1">
                  <span className="text-slate-500">Tác giả:</span>
                  <span className="font-medium text-slate-200">
                    {customAuthor.trim() || novelData.metadata.author || 'Chưa cập nhật'}
                  </span>
                </p>
                <p className="text-xs text-slate-300 flex items-center space-x-1.5 truncate">
                  <span className="text-slate-500">Nguồn quét:</span>
                  <span className="text-indigo-400 font-medium">{novelData.metadata.sourceDomain}</span>
                  <span className="text-[10px] text-slate-500 bg-slate-800/80 px-1.5 py-0.2 rounded border border-slate-700/40">
                    (sẽ bỏ nguồn trong file EPUB)
                  </span>
                </p>

                {/* Genres Tags */}
                {((customGenres.trim() ? customGenres.split(',').map(s => s.trim()).filter(Boolean) : novelData.metadata.genres) || []).length > 0 && (
                  <div className="flex flex-wrap gap-1 pt-1">
                    {((customGenres.trim() ? customGenres.split(',').map(s => s.trim()).filter(Boolean) : novelData.metadata.genres) || []).slice(0, 5).map((g, idx) => (
                      <span
                        key={idx}
                        className="text-[10px] px-2 py-0.5 rounded-md bg-slate-800/90 text-indigo-300 border border-slate-700/50"
                      >
                        {g}
                      </span>
                    ))}
                  </div>
                )}

                <div className="pt-1.5 flex items-center space-x-2 flex-wrap gap-1.5">
                  <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-indigo-500/10 border border-indigo-500/20 text-indigo-400">
                    {novelData.chapters.length} chương
                  </span>
                  {novelData.totalPagesEstimated && novelData.totalPagesEstimated > 1 && (
                    <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 flex items-center space-x-1 shadow-sm">
                      <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                      <span>Đã cào trọn bộ {novelData.totalPagesEstimated} trang mục lục</span>
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedAudioBook(null);
                      setShowAudioModal(true);
                    }}
                    className="flex items-center space-x-1.5 px-3 py-1 bg-purple-600/20 hover:bg-purple-600/30 border border-purple-500/40 hover:border-purple-500/60 text-purple-300 rounded-lg text-xs font-semibold transition active:scale-95 shadow-sm"
                    title="Xuất Audio truyện thành 1 file MP3 duy nhất hoặc nghe thử"
                  >
                    <Headphones className="w-3.5 h-3.5 text-purple-400" />
                    <span>Xuất Audio Truyện</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Deduplication & Pagination check feedback */}
            <div className={`p-2.5 rounded-xl border text-xs flex items-center justify-between ${
              novelData.totalPagesEstimated && novelData.totalPagesEstimated > 1
                ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-300'
                : novelData.duplicatesRemoved && novelData.duplicatesRemoved > 0
                ? 'bg-amber-500/10 border-amber-500/20 text-amber-300'
                : 'bg-emerald-500/10 border-emerald-500/20 text-emerald-300'
            }`}>
              <div className="flex items-center space-x-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>
                  {novelData.totalPagesEstimated && novelData.totalPagesEstimated > 1
                    ? `Đã tự động cào trọn bộ ${novelData.totalPagesEstimated} trang mục lục: Tổng ${novelData.chapters.length} chương hoàn chỉnh, không sót chương nào!`
                    : novelData.duplicatesRemoved && novelData.duplicatesRemoved > 0
                    ? `Kiểm tra trùng lặp: Đã tự động lọc bỏ ${novelData.duplicatesRemoved} chương trùng link/tiêu đề!`
                    : `Kiểm tra trùng lặp: ${novelData.chapters.length} chương hoàn chỉnh, không có chương nào bị trùng.`}
                </span>
              </div>
            </div>

            {/* Pre-download Editable Novel Metadata Section */}
            <div className="bg-slate-950/80 border border-slate-800/90 rounded-xl p-3.5 sm:p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-2">
                  <div className="p-1.5 rounded-lg bg-indigo-500/10 border border-indigo-500/20 text-indigo-400">
                    <Edit3 className="w-3.5 h-3.5" />
                  </div>
                  <div>
                    <span className="text-xs font-bold text-slate-200">
                      Thông tin truyện ghi vào EPUB
                    </span>
                    <span className="ml-2">
                      {isMetadataCustomized ? (
                        <span className="text-[10px] bg-amber-500/15 border border-amber-500/30 text-amber-300 px-2 py-0.5 rounded-full font-medium">
                          Đã tùy chỉnh
                        </span>
                      ) : (
                        <span className="text-[10px] bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 px-2 py-0.5 rounded-full font-medium">
                          Mặc định từ web
                        </span>
                      )}
                    </span>
                  </div>
                </div>

                <div className="flex items-center space-x-2">
                  <button
                    type="button"
                    onClick={handleResetMetadata}
                    className="flex items-center space-x-1 px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 active:scale-95 text-[11px] font-medium text-indigo-300 hover:text-indigo-200 transition border border-slate-800"
                    title="Khôi phục lại toàn bộ thông tin lấy từ website"
                  >
                    <RotateCcw className="w-3 h-3 text-indigo-400" />
                    <span>Khôi phục web</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleClearMetadata}
                    className="flex items-center space-x-1 px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-rose-950/30 active:scale-95 text-[11px] font-medium text-slate-400 hover:text-rose-300 transition border border-slate-800"
                    title="Xoá trắng để tự nhập hoặc để trống"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Xoá trắng</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowMetadataEditor(!showMetadataEditor)}
                    className="p-1 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-slate-200 transition"
                  >
                    {showMetadataEditor ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>

              <p className="text-[11px] text-slate-400 leading-normal">
                Hệ thống tự động điền các thông tin tìm thấy từ trang web. Bạn có thể chỉnh sửa tên, tác giả, thể loại, văn án hoặc để trống. Toàn bộ thông tin này sẽ được điền đầy đủ vào file EPUB và tự động bỏ nguồn website đi.
              </p>

              {showMetadataEditor && (
                <div className="space-y-3 pt-2 border-t border-slate-900">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {/* Tên truyện */}
                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold text-slate-300 flex items-center justify-between">
                        <span className="flex items-center space-x-1">
                          <BookOpen className="w-3 h-3 text-indigo-400" />
                          <span>Tên truyện</span>
                        </span>
                        {customTitle.trim() !== (novelData.metadata.title || '') && (
                          <span className="text-[9px] text-amber-400">Đã sửa</span>
                        )}
                      </label>
                      <input
                        type="text"
                        value={customTitle}
                        onChange={(e) => setCustomTitle(e.target.value)}
                        placeholder="Nhập tên truyện mong muốn (để trống nếu không có)..."
                        className="w-full bg-slate-900 border border-slate-800 focus:border-indigo-500 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none transition shadow-inner"
                      />
                    </div>

                    {/* Tác giả */}
                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold text-slate-300 flex items-center justify-between">
                        <span className="flex items-center space-x-1">
                          <User className="w-3 h-3 text-indigo-400" />
                          <span>Tác giả</span>
                        </span>
                        {customAuthor.trim() !== (novelData.metadata.author || '') && (
                          <span className="text-[9px] text-amber-400">Đã sửa</span>
                        )}
                      </label>
                      <input
                        type="text"
                        value={customAuthor}
                        onChange={(e) => setCustomAuthor(e.target.value)}
                        placeholder="Nhập tên tác giả (để trống nếu không có)..."
                        className="w-full bg-slate-900 border border-slate-800 focus:border-indigo-500 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none transition shadow-inner"
                      />
                    </div>
                  </div>

                  {/* Thể loại */}
                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-slate-300 flex items-center justify-between">
                      <span className="flex items-center space-x-1">
                        <Tag className="w-3 h-3 text-indigo-400" />
                        <span>Thể loại (phân cách bằng dấu phẩy)</span>
                      </span>
                      {customGenres.trim() !== (novelData.metadata.genres?.join(', ') || '') && (
                        <span className="text-[9px] text-amber-400">Đã sửa</span>
                      )}
                    </label>
                    <input
                      type="text"
                      value={customGenres}
                      onChange={(e) => setCustomGenres(e.target.value)}
                      placeholder="Ví dụ: Đam Mỹ, Đô Thị, Linh Dị, HE..."
                      className="w-full bg-slate-900 border border-slate-800 focus:border-indigo-500 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none transition shadow-inner"
                    />
                    {customGenres.trim() && (
                      <div className="flex flex-wrap gap-1 pt-1">
                        {customGenres
                          .split(',')
                          .map((g) => g.trim())
                          .filter(Boolean)
                          .map((g, idx) => (
                            <span
                              key={idx}
                              className="text-[10px] px-2 py-0.5 rounded-md bg-indigo-500/10 text-indigo-300 border border-indigo-500/20"
                            >
                              {g}
                            </span>
                          ))}
                      </div>
                    )}
                  </div>

                  {/* Văn án / Tóm tắt truyện */}
                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-slate-300 flex items-center justify-between">
                      <span className="flex items-center space-x-1">
                        <FileText className="w-3 h-3 text-indigo-400" />
                        <span>Văn án / Tóm tắt truyện</span>
                      </span>
                      {customDescription.trim() !== (novelData.metadata.description || '') && (
                        <span className="text-[9px] text-amber-400">Đã sửa</span>
                      )}
                    </label>
                    <textarea
                      rows={4}
                      value={customDescription}
                      onChange={(e) => setCustomDescription(e.target.value)}
                      placeholder="Nhập văn án hoặc tóm tắt giới thiệu truyện (để trống nếu không có)..."
                      className="w-full bg-slate-900 border border-slate-800 focus:border-indigo-500 rounded-xl p-3 text-xs text-slate-200 placeholder-slate-500 focus:outline-none transition shadow-inner leading-relaxed resize-y"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Quick preview of Văn án if collapsed */}
            {!showMetadataEditor && customDescription.trim() && (
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => setShowDescription(!showDescription)}
                  className="flex items-center space-x-1.5 text-xs font-semibold text-slate-400 hover:text-slate-200 transition mb-1"
                >
                  <Info className="w-3.5 h-3.5 text-indigo-400" />
                  <span>Văn án & Tóm tắt nội dung</span>
                  {showDescription ? <ChevronUp className="w-3 h-3 ml-1" /> : <ChevronDown className="w-3 h-3 ml-1" />}
                </button>
                {showDescription ? (
                  <div className="text-xs text-slate-300 bg-slate-950/70 p-3 rounded-xl border border-slate-800/80 leading-relaxed max-h-48 overflow-y-auto whitespace-pre-line">
                    {customDescription.trim()}
                  </div>
                ) : (
                  <p className="text-xs text-slate-400 line-clamp-2 leading-relaxed">
                    {customDescription.trim()}
                  </p>
                )}
              </div>
            )}

            {/* Natural Chapter Order & Classification Status Bar */}
            <div className="pt-2 border-t border-slate-800 flex items-center justify-between text-xs">
              <div className="flex items-center space-x-2">
                <span className="font-semibold text-slate-300">Thứ tự đọc:</span>
                <span className="text-emerald-400 font-medium">
                  {novelData.chapters[0]?.title ? `Bắt đầu: ${novelData.chapters[0].title}` : 'Chuẩn'}
                </span>
              </div>

              {/* Order flip toggle button */}
              <button
                type="button"
                onClick={handleToggleChapterOrder}
                className="flex items-center space-x-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 active:scale-95 text-slate-300 text-[11px] font-medium transition"
                title="Đảo chiều danh sách chương nếu cần"
              >
                <ArrowUpDown className="w-3 h-3 text-indigo-400" />
                <span>Đảo chiều danh sách</span>
              </button>
            </div>

            {/* Toggle Chapter List Preview */}
            <div className="pt-1">
              <button
                type="button"
                onClick={() => setShowChapterPreview(!showChapterPreview)}
                className="text-xs text-indigo-400 hover:text-indigo-300 font-medium flex items-center space-x-1"
              >
                <span>{showChapterPreview ? 'Thu gọn danh sách chương' : `Xem trước ${novelData.chapters.length} chương đã phân loại`}</span>
                {showChapterPreview ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
              </button>

              {showChapterPreview && (
                <div className="mt-2 max-h-48 overflow-y-auto bg-slate-950/80 p-2 rounded-xl border border-slate-800 space-y-1">
                  {novelData.chapters.slice(0, 50).map((c) => (
                    <div key={c.id} className="flex items-center justify-between text-xs py-1 px-2 hover:bg-slate-900 rounded">
                      <span className="truncate flex-1 pr-2 text-slate-300">
                        <strong className="text-slate-500 font-mono mr-1.5">#{c.index}</strong>
                        {c.title}
                      </span>
                      {c.classification?.type === 'prologue' && (
                        <span className="text-[10px] px-2 py-0.5 rounded bg-purple-500/20 text-purple-300 font-semibold shrink-0">
                          Mở đầu
                        </span>
                      )}
                      {c.classification?.type === 'epilogue' && (
                        <span className="text-[10px] px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 font-semibold shrink-0">
                          Phiên ngoại
                        </span>
                      )}
                    </div>
                  ))}
                  {novelData.chapters.length > 50 && (
                    <div className="text-center text-[11px] text-slate-500 pt-1">
                      ... và {novelData.chapters.length - 50} chương tiếp theo
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Range & Concurrency Presets */}
            <div className="pt-3 border-t border-slate-800 space-y-4">
              {/* Presets: 5 chương, 10 chương, 50 chương, 100 chương, Toàn bộ, Chọn khoảng */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-300">Chọn số lượng chương muốn tải:</span>
                  <span className="text-[11px] text-indigo-400">
                    Sẽ tải:{' '}
                    <strong className="text-white">
                      {rangeMode === 'all'
                        ? novelData.chapters.length
                        : rangeMode === 'custom'
                        ? Math.max(0, rangeEnd - rangeStart + 1)
                        : rangeMode === '5'
                        ? Math.min(5, novelData.chapters.length)
                        : rangeMode === '10'
                        ? Math.min(10, novelData.chapters.length)
                        : rangeMode === '50'
                        ? Math.min(50, novelData.chapters.length)
                        : Math.min(100, novelData.chapters.length)}
                    </strong>{' '}
                    chương (từ {novelData.chapters[0]?.title?.split(/[:\-]/)[0] || 'đầu'})
                  </span>
                </div>

                <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                  <button
                    type="button"
                    onClick={() => handlePresetSelect('5')}
                    className={`py-1.5 px-2 rounded-lg text-xs font-medium transition active:scale-95 border ${
                      rangeMode === '5'
                        ? 'bg-indigo-600 border-indigo-500 text-white shadow-sm'
                        : 'bg-slate-950/70 border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700'
                    }`}
                  >
                    5 chương
                  </button>

                  <button
                    type="button"
                    onClick={() => handlePresetSelect('10')}
                    className={`py-1.5 px-2 rounded-lg text-xs font-medium transition active:scale-95 border ${
                      rangeMode === '10'
                        ? 'bg-indigo-600 border-indigo-500 text-white shadow-sm'
                        : 'bg-slate-950/70 border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700'
                    }`}
                  >
                    10 chương
                  </button>

                  <button
                    type="button"
                    onClick={() => handlePresetSelect('50')}
                    className={`py-1.5 px-2 rounded-lg text-xs font-medium transition active:scale-95 border ${
                      rangeMode === '50'
                        ? 'bg-indigo-600 border-indigo-500 text-white shadow-sm'
                        : 'bg-slate-950/70 border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700'
                    }`}
                  >
                    50 chương
                  </button>

                  <button
                    type="button"
                    onClick={() => handlePresetSelect('100')}
                    className={`py-1.5 px-2 rounded-lg text-xs font-medium transition active:scale-95 border ${
                      rangeMode === '100'
                        ? 'bg-indigo-600 border-indigo-500 text-white shadow-sm'
                        : 'bg-slate-950/70 border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700'
                    }`}
                  >
                    100 chương
                  </button>

                  <button
                    type="button"
                    onClick={() => handlePresetSelect('200')}
                    className={`py-1.5 px-2 rounded-lg text-xs font-medium transition active:scale-95 border ${
                      rangeMode === '200'
                        ? 'bg-indigo-600 border-indigo-500 text-white shadow-sm'
                        : 'bg-slate-950/70 border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700'
                    }`}
                  >
                    200 chương
                  </button>

                  <button
                    type="button"
                    onClick={() => handlePresetSelect('500')}
                    className={`py-1.5 px-2 rounded-lg text-xs font-medium transition active:scale-95 border ${
                      rangeMode === '500'
                        ? 'bg-indigo-600 border-indigo-500 text-white shadow-sm'
                        : 'bg-slate-950/70 border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700'
                    }`}
                  >
                    500 chương
                  </button>

                  <button
                    type="button"
                    onClick={() => handlePresetSelect('all')}
                    className={`py-1.5 px-2 rounded-lg text-xs font-medium transition active:scale-95 border ${
                      rangeMode === 'all'
                        ? 'bg-indigo-600 border-indigo-500 text-white shadow-sm'
                        : 'bg-slate-950/70 border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700'
                    }`}
                  >
                    Tất cả ({novelData.chapters.length})
                  </button>

                  <button
                    type="button"
                    onClick={() => handlePresetSelect('custom')}
                    className={`py-1.5 px-2 rounded-lg text-xs font-medium transition active:scale-95 border ${
                      rangeMode === 'custom'
                        ? 'bg-indigo-600 border-indigo-500 text-white shadow-sm'
                        : 'bg-slate-950/70 border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700'
                    }`}
                  >
                    Chọn khoảng
                  </button>
                </div>
              </div>

              {/* Custom Range Input fields if 'custom' is active */}
              {rangeMode === 'custom' && (
                <div className="flex items-center space-x-2 text-xs bg-slate-950/60 p-2.5 rounded-xl border border-slate-800">
                  <span className="text-slate-400">Từ chương:</span>
                  <input
                    type="number"
                    min="1"
                    max={novelData.chapters.length}
                    value={rangeStart}
                    onChange={(e) => setRangeStart(parseInt(e.target.value) || 1)}
                    className="w-20 bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1 text-center font-bold text-white focus:outline-none focus:border-indigo-500"
                  />
                  <span className="text-slate-400">Đến chương:</span>
                  <input
                    type="number"
                    min="1"
                    max={novelData.chapters.length}
                    value={rangeEnd}
                    onChange={(e) => setRangeEnd(parseInt(e.target.value) || 1)}
                    className="w-20 bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1 text-center font-bold text-white focus:outline-none focus:border-indigo-500"
                  />
                  <span className="text-slate-500 text-[11px] truncate">
                    (Max: {novelData.chapters.length})
                  </span>
                </div>
              )}

              {/* High-Speed Concurrency Selector: 1, 3, 5, 8, 10, 15, 20 parallel threads */}
              <div className="bg-slate-950/60 p-3 rounded-2xl border border-slate-800/90 space-y-2">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 text-xs">
                  <div className="flex items-center space-x-2 text-slate-200">
                    <Zap className="w-4 h-4 text-amber-400 fill-amber-400/20" />
                    <span className="font-bold">Tốc độ &amp; Luồng tải đồng thời:</span>
                    <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                      concurrency >= 10
                        ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                        : concurrency >= 6
                        ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                        : 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/30'
                    }`}>
                      {concurrency} chương song song
                    </span>
                  </div>

                  {/* Stepper buttons - and + */}
                  <div className="flex items-center space-x-1.5 self-end sm:self-auto">
                    <button
                      type="button"
                      onClick={() => setConcurrency(Math.max(1, concurrency - 1))}
                      className="w-6 h-6 rounded-lg bg-slate-900 border border-slate-700 hover:border-slate-500 text-slate-300 flex items-center justify-center font-bold text-sm transition"
                    >
                      -
                    </button>
                    <input
                      type="number"
                      min={1}
                      max={25}
                      value={concurrency}
                      onChange={(e) => setConcurrency(Math.max(1, Math.min(25, parseInt(e.target.value) || 1)))}
                      className="w-12 bg-slate-900 border border-slate-700 rounded-lg py-0.5 text-center font-bold text-white text-xs focus:outline-none focus:border-indigo-500"
                    />
                    <button
                      type="button"
                      onClick={() => setConcurrency(Math.min(25, concurrency + 1))}
                      className="w-6 h-6 rounded-lg bg-slate-900 border border-slate-700 hover:border-slate-500 text-slate-300 flex items-center justify-center font-bold text-sm transition"
                    >
                      +
                    </button>
                  </div>
                </div>

                {/* Preset quick buttons */}
                <div className="flex flex-wrap gap-1 bg-slate-900/80 p-1 rounded-xl border border-slate-800">
                  <button
                    type="button"
                    onClick={() => setConcurrency(1)}
                    className={`px-2 py-1 rounded-lg text-xs transition ${
                      concurrency === 1 ? 'bg-indigo-600 text-white font-bold shadow-sm' : 'text-slate-400 hover:text-white'
                    }`}
                    title="1 luồng - Tải từng chương một (an toàn nhất, chống bị web chặn)"
                  >
                    1 luồng (An toàn)
                  </button>
                  <button
                    type="button"
                    onClick={() => setConcurrency(3)}
                    className={`px-2 py-1 rounded-lg text-xs transition ${
                      concurrency === 3 ? 'bg-indigo-600 text-white font-bold shadow-sm' : 'text-slate-400 hover:text-white'
                    }`}
                    title="3 luồng - Tải 3 chương song song (khuyên dùng)"
                  >
                    3 luồng (Chuẩn)
                  </button>
                  <button
                    type="button"
                    onClick={() => setConcurrency(5)}
                    className={`px-2 py-1 rounded-lg text-xs transition ${
                      concurrency === 5 ? 'bg-indigo-600 text-white font-bold shadow-sm' : 'text-slate-400 hover:text-white'
                    }`}
                    title="5 luồng - Tải 5 chương cùng lúc"
                  >
                    5 luồng (Nhanh)
                  </button>
                  <button
                    type="button"
                    onClick={() => setConcurrency(8)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold transition flex items-center space-x-1 ${
                      concurrency === 8 ? 'bg-amber-500 text-slate-950 shadow-md' : 'text-amber-400 hover:text-amber-200'
                    }`}
                    title="8 luồng - Tải 8 chương cùng lúc (Siêu nhanh)"
                  >
                    <span>8 luồng ⚡</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setConcurrency(10)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold transition flex items-center space-x-1 ${
                      concurrency === 10 ? 'bg-amber-500 text-slate-950 shadow-md' : 'text-amber-400 hover:text-amber-200'
                    }`}
                    title="10 luồng - Tải 10 chương cùng lúc (Cực nhanh)"
                  >
                    <span>10 luồng 🚀</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setConcurrency(15)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold transition flex items-center space-x-1 ${
                      concurrency === 15 ? 'bg-gradient-to-r from-rose-500 to-amber-500 text-white shadow-md' : 'text-rose-400 hover:text-rose-200'
                    }`}
                    title="15 luồng - Tải 15 chương cùng lúc (Turbo Max)"
                  >
                    <span>15 luồng 🔥</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setConcurrency(20)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold transition flex items-center space-x-1 ${
                      concurrency === 20 ? 'bg-gradient-to-r from-purple-500 to-rose-500 text-white shadow-md' : 'text-purple-400 hover:text-purple-200'
                    }`}
                    title="20 luồng - Tải 20 chương cùng lúc (Chớp nhoáng)"
                  >
                    <span>20 luồng ⚡⚡</span>
                  </button>
                </div>

                {concurrency > 5 && (
                  <div className="text-[11px] text-amber-300/90 flex items-center space-x-1.5 pt-0.5">
                    <Zap className="w-3 h-3 text-amber-400 shrink-0" />
                    <span>
                      Đang bật tải tốc độ cao {concurrency} chương đồng thời: Giúp hoàn tất bộ truyện {novelData.chapters.length} chương chỉ trong tích tắc!
                    </span>
                  </div>
                )}
              </div>

              {/* Option: Thêm vào Thư viện sách (Người dùng phải bấm chọn mới thêm vào thư viện) */}
              <div
                onClick={() => setSaveToLibrary(!saveToLibrary)}
                className={`flex items-center justify-between p-3 rounded-xl border cursor-pointer select-none transition ${
                  saveToLibrary
                    ? 'bg-indigo-950/30 border-indigo-500/60 shadow-sm'
                    : 'bg-slate-950/60 border-slate-800 hover:border-slate-700'
                }`}
              >
                <div className="flex items-start space-x-2.5">
                  <div
                    className={`mt-0.5 w-4 h-4 rounded flex items-center justify-center transition border ${
                      saveToLibrary
                        ? 'bg-indigo-600 border-indigo-500 text-white'
                        : 'bg-slate-900 border-slate-700'
                    }`}
                  >
                    {saveToLibrary && <Check className="w-3 h-3 stroke-[3]" />}
                  </div>
                  <div className="space-y-0.5">
                    <div className="flex items-center space-x-1.5">
                      <span className="text-xs font-bold text-slate-200">
                        Thêm vào Thư viện sách offline
                      </span>
                      {saveToLibrary ? (
                        <span className="text-[10px] px-1.5 py-0.2 rounded bg-indigo-500/20 text-indigo-300 font-semibold border border-indigo-500/30">
                          Đã chọn: Sẽ lưu
                        </span>
                      ) : (
                        <span className="text-[10px] px-1.5 py-0.2 rounded bg-slate-800 text-slate-400 font-medium border border-slate-700">
                          Chỉ tải về máy (Không lưu)
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-400 leading-snug">
                      {saveToLibrary
                        ? '✓ Sẽ lưu truyện vào Thư viện để đọc lại ngoại tuyến bất cứ khi nào.'
                        : '○ Không lưu vào Thư viện. Truyện sẽ chỉ tạo và tải trực tiếp file .EPUB về máy.'}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSaveToLibrary(!saveToLibrary);
                  }}
                  className={`ml-2 px-3 py-1 rounded-lg text-xs font-bold transition active:scale-95 shrink-0 ${
                    saveToLibrary
                      ? 'bg-indigo-600 text-white shadow-sm shadow-indigo-600/30'
                      : 'bg-slate-800 text-slate-300 hover:bg-slate-700 border border-slate-700'
                  }`}
                >
                  {saveToLibrary ? 'Bỏ lưu' : '+ Thêm vào Thư viện'}
                </button>
              </div>

              {/* Action Buttons: EPUB Download & VieNeu Audio Export */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                <button
                  onClick={handleStartDownload}
                  disabled={currentTask?.status === 'downloading'}
                  className="py-3.5 px-4 bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 active:scale-95 text-white rounded-xl text-xs sm:text-sm font-bold transition shadow-lg shadow-indigo-600/30 flex items-center justify-center space-x-2 disabled:opacity-50"
                >
                  <DownloadCloud className="w-4 h-4 shrink-0" />
                  <span className="truncate">
                    Tải & Đóng gói EPUB (
                    {rangeMode === 'all'
                      ? novelData.chapters.length
                      : rangeMode === 'custom'
                      ? Math.max(0, rangeEnd - rangeStart + 1)
                      : rangeMode === '5'
                      ? Math.min(5, novelData.chapters.length)
                      : rangeMode === '10'
                      ? Math.min(10, novelData.chapters.length)
                      : rangeMode === '50'
                      ? Math.min(50, novelData.chapters.length)
                      : rangeMode === '100'
                      ? Math.min(100, novelData.chapters.length)
                      : rangeMode === '200'
                      ? Math.min(200, novelData.chapters.length)
                      : Math.min(500, novelData.chapters.length)}{' '}
                    chương)
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setSelectedAudioBook(null);
                    setShowAudioModal(true);
                  }}
                  className="py-3.5 px-4 bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-500 hover:to-orange-500 active:scale-95 text-white rounded-xl text-xs sm:text-sm font-bold transition shadow-lg shadow-amber-600/30 flex items-center justify-center space-x-2"
                >
                  <Headphones className="w-4 h-4 shrink-0 text-amber-200" />
                  <span className="truncate">
                    🎧 Tạo & Tải Audio .MP3 (
                    {rangeMode === 'all'
                      ? novelData.chapters.length
                      : rangeMode === 'custom'
                      ? Math.max(0, rangeEnd - rangeStart + 1)
                      : rangeMode === '5'
                      ? Math.min(5, novelData.chapters.length)
                      : rangeMode === '10'
                      ? Math.min(10, novelData.chapters.length)
                      : rangeMode === '50'
                      ? Math.min(50, novelData.chapters.length)
                      : rangeMode === '100'
                      ? Math.min(100, novelData.chapters.length)
                      : rangeMode === '200'
                      ? Math.min(200, novelData.chapters.length)
                      : Math.min(500, novelData.chapters.length)}{' '}
                    chương)
                  </span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Active Download Progress Card & Live Chapter Inspector */}
        {currentTask && (
          <div className="bg-slate-900/95 border border-indigo-500/40 rounded-2xl p-4 sm:p-5 space-y-4 shadow-2xl relative overflow-hidden backdrop-blur-md">
            {/* Ambient progress glow */}
            <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-indigo-500 via-purple-500 to-pink-500 animate-pulse" />

            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2.5 truncate max-w-[70%]">
                <span className="w-2.5 h-2.5 rounded-full bg-indigo-500 animate-ping shrink-0" />
                <h4 className="font-bold text-sm sm:text-base text-white truncate">
                  {currentTask.metadata.title}
                </h4>
              </div>
              <span className="text-sm font-black text-indigo-400">
                {currentTask.progress.percent}%
              </span>
            </div>

            {/* Progress Bar */}
            <div className="w-full h-2.5 bg-slate-950 rounded-full overflow-hidden border border-slate-800/80 p-0.5">
              <div
                className="h-full bg-gradient-to-r from-indigo-500 to-violet-500 rounded-full transition-all duration-300"
                style={{ width: `${currentTask.progress.percent}%` }}
              />
            </div>

            {/* Download Status Text */}
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span className="truncate max-w-[280px] flex items-center space-x-1.5">
                {currentTask.status === 'generating_epub' ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 text-indigo-400 animate-spin" />
                    <span className="text-indigo-300 font-medium">Đang nhúng ảnh và tạo file EPUB chuẩn...</span>
                  </>
                ) : currentTask.status === 'completed' ? (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                    <span className="text-emerald-300 font-medium">
                      {currentTask.saveToLibrary !== false
                        ? 'Đã tải xong và lưu vào Thư viện!'
                        : 'Đã đóng gói EPUB thành công (Chưa lưu Thư viện)!'}
                    </span>
                  </>
                ) : currentTask.status === 'paused' ? (
                  <span className="text-amber-300 font-medium">Đã tạm dừng tải</span>
                ) : (
                  <>
                    <Loader2 className="w-3 h-3 text-indigo-400 animate-spin" />
                    <span>Đang tải: {currentTask.progress.currentChapterTitle || 'Chương...'}</span>
                  </>
                )}
              </span>
              <span className="font-semibold text-slate-300 shrink-0">
                {currentTask.progress.completed} / {currentTask.selectedRange.total} chương
              </span>
            </div>

            {/* Action Buttons: Pause, Resume, Read, Direct EPUB Download, and Cancel */}
            <div className="flex items-center justify-between pt-1 border-t border-slate-800/60 flex-wrap gap-2">
              <div className="flex items-center space-x-2 flex-wrap gap-1.5">
                {currentTask.status === 'downloading' && (
                  <button
                    onClick={() => downloadManager.pauseTask()}
                    className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 active:scale-95 rounded-lg text-xs font-semibold text-slate-200 flex items-center space-x-1.5 transition"
                  >
                    <Pause className="w-3.5 h-3.5 text-amber-400" />
                    <span>Tạm dừng</span>
                  </button>
                )}
                {currentTask.status === 'paused' && (
                  <button
                    onClick={() => downloadManager.resumeTask()}
                    className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 active:scale-95 rounded-lg text-xs font-semibold text-white flex items-center space-x-1.5 transition shadow-sm"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>Tiếp tục</span>
                  </button>
                )}
                {currentTask.status === 'completed' && (
                  <>
                    {currentTask.saveToLibrary !== false ? (
                      <button
                        onClick={() => setShowLibraryModal(true)}
                        className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 active:scale-95 rounded-lg text-xs font-semibold flex items-center space-x-1.5 text-white transition shadow-md shadow-emerald-600/30"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Mở đọc ngay</span>
                      </button>
                    ) : (
                      <button
                        onClick={handleSaveCompletedTaskToLibrary}
                        className="px-3 py-1.5 bg-indigo-950/60 hover:bg-indigo-900/60 border border-indigo-500/40 text-indigo-300 active:scale-95 rounded-lg text-xs font-semibold flex items-center space-x-1.5 transition"
                        title="Lưu cuốn sách này vào Thư viện sách offline"
                      >
                        <BookOpen className="w-3.5 h-3.5 text-indigo-400" />
                        <span>+ Thêm vào Thư viện</span>
                      </button>
                    )}

                    <button
                      onClick={handleDirectDownloadEpub}
                      className="px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-500 active:scale-95 rounded-lg text-xs font-semibold flex items-center space-x-1.5 text-white transition shadow-md shadow-indigo-600/30"
                      title="Tải trực tiếp tệp .EPUB về máy"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Tải file .EPUB</span>
                    </button>
                  </>
                )}
              </div>

              {/* Cancel Button - Immediately removes the progress card without lingering */}
              <button
                onClick={handleCancelDownload}
                className="px-3 py-1.5 bg-rose-500/10 hover:bg-rose-500/20 active:scale-95 border border-rose-500/20 text-rose-300 hover:text-rose-200 rounded-lg text-xs font-semibold flex items-center space-x-1.5 transition"
                title="Hủy tải truyện ngay lập tức"
              >
                <Trash2 className="w-3.5 h-3.5 text-rose-400" />
                <span>Hủy tải</span>
              </button>
            </div>

            {/* LIVE CHAPTER INSPECTOR: Details of which chapters are downloading */}
            <div className="pt-2 border-t border-slate-800/80">
              <button
                type="button"
                onClick={() => setShowLiveChapters(!showLiveChapters)}
                className="w-full flex items-center justify-between text-xs font-semibold text-slate-400 hover:text-slate-200 py-1 transition"
              >
                <div className="flex items-center space-x-2">
                  <List className="w-3.5 h-3.5 text-indigo-400" />
                  <span>
                    Chi tiết tiến trình từng chương ({currentTask.progress.completed}/{currentTask.selectedRange.total})
                  </span>
                </div>
                {showLiveChapters ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              </button>

              {showLiveChapters && (
                <div className="mt-2.5 max-h-56 overflow-y-auto space-y-1.5 pr-1 text-xs">
                  {currentTask.chapters
                    .filter(
                      c => c.index >= currentTask.selectedRange.start && c.index <= currentTask.selectedRange.end
                    )
                    .map((chap) => {
                      const isDownloading =
                        chap.status === 'downloading' ||
                        currentTask.progress.activeChapterIds?.includes(chap.id);
                      const isDone = chap.status === 'completed';
                      const isFailed = chap.status === 'failed';

                      return (
                        <div
                          key={chap.id}
                          className={`flex items-center justify-between p-2 rounded-lg border transition ${
                            isDownloading
                              ? 'bg-indigo-950/40 border-indigo-500/60 text-indigo-100 shadow-sm'
                              : isDone
                              ? 'bg-slate-950/60 border-slate-800/80 text-slate-300'
                              : isFailed
                              ? 'bg-rose-950/30 border-rose-500/40 text-rose-200'
                              : 'bg-slate-950/30 border-slate-900 text-slate-500'
                          }`}
                        >
                          <div className="flex items-center space-x-2 min-w-0 flex-1 pr-2">
                            <span
                              className={`text-[10px] font-mono px-1.5 py-0.5 rounded ${
                                isDownloading
                                  ? 'bg-indigo-600 text-white font-bold'
                                  : isDone
                                  ? 'bg-emerald-950 text-emerald-400'
                                  : isFailed
                                  ? 'bg-rose-950 text-rose-400'
                                  : 'bg-slate-900 text-slate-600'
                              }`}
                            >
                              #{chap.index}
                            </span>
                            <span className="truncate text-xs font-medium">
                              {chap.title}
                            </span>
                          </div>

                          <div className="shrink-0 flex items-center space-x-1.5">
                            {isDownloading && (
                              <span className="flex items-center space-x-1 text-[11px] text-indigo-300 font-bold bg-indigo-500/20 px-2 py-0.5 rounded-full border border-indigo-500/30">
                                <Loader2 className="w-3 h-3 animate-spin text-indigo-400" />
                                <span>Đang tải</span>
                              </span>
                            )}
                            {isDone && (
                              <span className="flex items-center space-x-1 text-[11px] text-emerald-400 font-medium bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-500/20">
                                <Check className="w-3 h-3 text-emerald-400" />
                                <span>Đã xong</span>
                              </span>
                            )}
                            {isFailed && (
                              <span className="flex items-center space-x-1 text-[11px] text-rose-400 font-medium bg-rose-500/10 px-2 py-0.5 rounded-full border border-rose-500/20">
                                <AlertCircle className="w-3 h-3 text-rose-400" />
                                <span>Lỗi</span>
                              </span>
                            )}
                            {!isDownloading && !isDone && !isFailed && (
                              <span className="text-[10px] text-slate-600 px-2 py-0.5 rounded-full">
                                Đang chờ
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                </div>
              )}
            </div>
          </div>
        )}
      </main>

      {/* Modal: Thư viện (Library) */}
      {showLibraryModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex flex-col justify-end sm:justify-center p-0 sm:p-4">
          <div className="bg-slate-950 sm:bg-slate-900 border-t sm:border border-slate-800 rounded-t-3xl sm:rounded-2xl max-h-[90vh] flex flex-col w-full max-w-2xl mx-auto overflow-hidden shadow-2xl">
            <div className="p-4 border-b border-slate-800 flex items-center justify-between shrink-0">
              <div className="flex items-center space-x-2">
                <Library className="w-4 h-4 text-indigo-400" />
                <h3 className="font-bold text-sm text-white">Thư viện sách Offline</h3>
              </div>
              <button
                onClick={() => setShowLibraryModal(false)}
                className="p-1.5 rounded-full hover:bg-white/10 text-slate-400 hover:text-white transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4">
              <LibraryView
                onOpenBook={(book) => {
                  setShowLibraryModal(false);
                  setReadingBook(book);
                }}
                onSwitchToCollector={() => setShowLibraryModal(false)}
                onOpenAudioExport={(book) => {
                  setShowLibraryModal(false);
                  setSelectedAudioBook(book);
                  setShowAudioModal(true);
                }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Modal: Nguồn (Sources Registry) */}
      {showSourcesModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex flex-col justify-end sm:justify-center p-0 sm:p-4">
          <div className="bg-slate-950 sm:bg-slate-900 border-t sm:border border-slate-800 rounded-t-3xl sm:rounded-2xl max-h-[90vh] flex flex-col w-full max-w-3xl mx-auto overflow-hidden shadow-2xl">
            <div className="p-4 border-b border-slate-800 flex items-center justify-between shrink-0">
              <div className="flex items-center space-x-2">
                <Globe className="w-4 h-4 text-indigo-400" />
                <h3 className="font-bold text-sm text-white">Danh sách Nguồn truyện</h3>
              </div>
              <button
                onClick={() => setShowSourcesModal(false)}
                className="p-1.5 rounded-full hover:bg-white/10 text-slate-400 hover:text-white transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4">
              <SourcesRegistryView
                onSelectDomain={(dom) => setUrlInput(`https://${dom}`)}
                onClose={() => setShowSourcesModal(false)}
              />
            </div>
          </div>
        </div>
      )}

      {/* Modal: Audio */}
      <AudioTestModal
        isOpen={showAudioModal}
        onClose={() => {
          setShowAudioModal(false);
          setSelectedAudioBook(null);
        }}
        currentNovel={novelData}
        currentCustomDescription={customDescription}
        currentCustomTitle={customTitle}
        initialSavedBook={selectedAudioBook}
        initialRange={{
          start: rangeMode === 'custom' ? rangeStart : 1,
          end:
            rangeMode === 'custom'
              ? rangeEnd
              : rangeMode === 'all'
              ? novelData?.chapters.length || 1
              : Math.min(Number(rangeMode) || 1, novelData?.chapters.length || 1)
        }}
      />

      <OfflineIndicator />
    </div>
  );
}
