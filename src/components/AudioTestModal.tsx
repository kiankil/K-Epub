import React, { useState, useEffect, useRef } from 'react';
import JSZip from 'jszip';
import {
  Headphones,
  X,
  Play,
  Pause,
  RotateCcw,
  Download,
  Volume2,
  Sparkles,
  FileText,
  BookOpen,
  Check,
  AlertCircle,
  Loader2,
  Sliders,
  CheckCircle2,
  List,
  User,
  Radio,
  Layers,
  Square,
  Flame,
  Zap,
  Music,
  Filter,
  Link as LinkIcon,
  Globe,
  FolderDown,
  Clock,
  Trash2,
  FileAudio,
  Scissors,
  ChevronDown
} from 'lucide-react';
import { NovelWithChapters, SavedBook, ChapterItem } from '../types';
import { db } from '../db';
import { sanitizeFileName, sanitizeVietnameseText, sanitizeVietnameseHtml } from '../utils/vietnameseSanitizer';
import { downloadBlobSafely } from '../utils/downloadHelper';
import { VIENEU_VOICES, getVoiceById, VieNeuVoice } from '../engines/audioVoices';

export interface AudioPartItem {
  id: string;
  partIndex: number;
  totalParts: number;
  title: string;
  fileName: string;
  startChapterIndex: number;
  endChapterIndex: number;
  chapterCount: number;
  blob: Blob;
  url: string;
  sizeBytes: number;
  status: 'ready' | 'downloaded';
  createdAt: Date;
}

interface AudioTestModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentNovel?: NovelWithChapters | null;
  currentCustomDescription?: string;
  currentCustomTitle?: string;
  initialSavedBook?: SavedBook | null;
  initialRange?: { start: number; end: number };
}

export const AudioTestModal: React.FC<AudioTestModalProps> = ({
  isOpen,
  onClose,
  currentNovel,
  currentCustomDescription,
  currentCustomTitle,
  initialSavedBook,
  initialRange
}) => {
  // Navigation tabs: 'export_novel' (Export full novel / chapters) vs 'test_sample' (Test preview & tuning)
  const [activeTab, setActiveTab] = useState<'export_novel' | 'test_sample'>('export_novel');

  // Direct Novel URL Input state (Paste link to download audio directly!)
  const [directUrlInput, setDirectUrlInput] = useState<string>('');
  const [isDirectInspecting, setIsDirectInspecting] = useState<boolean>(false);
  const [directInspectError, setDirectInspectError] = useState<string | null>(null);
  const [directNovel, setDirectNovel] = useState<NovelWithChapters | null>(null);

  // Selected VieNeu Voice
  const [selectedVoiceId, setSelectedVoiceId] = useState<string>('vieneu-binh');
  const [speechRate, setSpeechRate] = useState<number>(1.0);
  const [voiceFilter, setVoiceFilter] = useState<'all' | 'male' | 'female' | 'bac' | 'nam' | 'mc'>('all');
  const [showVoicePicker, setShowVoicePicker] = useState<boolean>(false);

  // Sample Audio Auditioning (Playing real .wav from VieNeu-TTS)
  const [playingSampleId, setPlayingSampleId] = useState<string | null>(null);
  const sampleAudioRef = useRef<HTMLAudioElement | null>(null);

  // Novel metadata and book selection
  const [novelTitle, setNovelTitle] = useState<string>('Truyện Audio');
  const [savedBooks, setSavedBooks] = useState<SavedBook[]>([]);
  const [selectedBook, setSelectedBook] = useState<SavedBook | null>(null);

  // Available chapters for the selected novel
  const [chaptersList, setChaptersList] = useState<Array<{ index: number; title: string; url?: string; rawContent?: string }>>([]);
  const [loadingChapters, setLoadingChapters] = useState<boolean>(false);

  // Export scope selection
  const [rangeMode, setRangeMode] = useState<'all' | '5' | '10' | '50' | '100' | '200' | '500' | 'custom'>('all');
  const [rangeStart, setRangeStart] = useState<number>(1);
  const [rangeEnd, setRangeEnd] = useState<number>(1);

  // Audio Part Splitting & Staging State (Xuất theo phần & Mục chờ tải)
  const [splitMode, setSplitMode] = useState<'none' | '25' | '50' | '100' | 'custom'>('100');
  const [customSplitSize, setCustomSplitSize] = useState<number>(100);
  const [autoDownloadOnComplete, setAutoDownloadOnComplete] = useState<boolean>(true);
  const [completedParts, setCompletedParts] = useState<AudioPartItem[]>([]);
  const [activePlayingPartId, setActivePlayingPartId] = useState<string | null>(null);

  // Batch Audio Export Progress State
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [exportProgress, setExportProgress] = useState<{
    currentPartIndex: number;
    totalParts: number;
    currentChapterIndex: number;
    totalChapters: number;
    currentChapterTitle: string;
    percent: number;
    partPercent: number;
    statusText: string;
    bytesGenerated: number;
  }>({
    currentPartIndex: 0,
    totalParts: 0,
    currentChapterIndex: 0,
    totalChapters: 0,
    currentChapterTitle: '',
    percent: 0,
    partPercent: 0,
    statusText: '',
    bytesGenerated: 0
  });

  // Exported unified audio result
  const [exportedAudioBlob, setExportedAudioBlob] = useState<Blob | null>(null);
  const [exportedAudioUrl, setExportedAudioUrl] = useState<string | null>(null);

  // Sample testing state (Tab 2)
  const [inputText, setInputText] = useState<string>('');
  const [cleanedText, setCleanedText] = useState<string>('');
  const [sentenceChunks, setSentenceChunks] = useState<string[]>([]);
  const [activeChunkIndex, setActiveChunkIndex] = useState<number>(-1);
  const [isGeneratingTestAudio, setIsGeneratingTestAudio] = useState<boolean>(false);
  const [liveReadingVoiceId, setLiveReadingVoiceId] = useState<string | null>(null);
  const [sampleAudioUrl, setSampleAudioUrl] = useState<string | null>(null);

  // General playback state
  const [isPlaying, setIsPlaying] = useState<boolean>(false);

  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Audio elements & AbortController refs
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  const currentVoiceObj = getVoiceById(selectedVoiceId);

  // Active novel reference (directNovel > currentNovel)
  const activeNovelData = directNovel || currentNovel;

  // Initialize books and current novel data
  useEffect(() => {
    if (!isOpen) {
      stopAudio();
      stopSampleAudio();
      return;
    }

    db.books.toArray().then((books) => setSavedBooks(books)).catch(() => {});

    if (initialSavedBook) {
      setSelectedBook(initialSavedBook);
      setNovelTitle(initialSavedBook.title);
      loadSavedBookChapters(initialSavedBook);
      setActiveTab('export_novel');
    } else if (currentNovel) {
      setSelectedBook(null);
      const title = currentCustomTitle?.trim() || currentNovel.metadata.title;
      setNovelTitle(title);
      const chaps = currentNovel.chapters.map((c) => ({
        index: c.index,
        title: c.title,
        url: c.url
      }));
      setChaptersList(chaps);
      if (initialRange) {
        setRangeStart(initialRange.start);
        setRangeEnd(initialRange.end);
        setRangeMode('custom');
      } else {
        setRangeEnd(currentNovel.chapters.length);
        setRangeMode('all');
      }
      setActiveTab('export_novel');
    }

    // Default sample text for test tab
    if (!inputText) {
      const defaultSample = `Tiểu Tổ Tông Huyền Môn.
Chương một: Thầy bói dưới chân cầu vượt.
Chuyên bói bát quái, đặt tên theo ngũ hành, hàng yêu trừ ma, xua sát bắt quỷ, đào mộ điểm huyệt xem phong thủy.
Khách qua đường dừng chân, tò mò nhìn thiếu niên dáng vẻ thanh thoát đang ngồi ngay ngắn sau bàn bói toán.
Cậu mỉm cười nói: Vị thí chủ này, hôm nay người có duyên ắt gặp vận may.`;
      setInputText(defaultSample);
      handlePreprocess(defaultSample);
    }
  }, [isOpen, currentNovel, initialSavedBook, initialRange]);

  // Load chapters from an offline SavedBook (via JSZip or metadata)
  const loadSavedBookChapters = async (book: SavedBook) => {
    setLoadingChapters(true);
    try {
      if (book.epubBlob) {
        const zip = await JSZip.loadAsync(book.epubBlob);
        const chapterFiles = Object.keys(zip.files)
          .filter((name) => name.startsWith('OEBPS/Text/chapter_') && name.endsWith('.xhtml'))
          .sort((a, b) => {
            const numA = parseInt(a.match(/chapter_(\d+)/)?.[1] || '0', 10);
            const numB = parseInt(b.match(/chapter_(\d+)/)?.[1] || '0', 10);
            return numA - numB;
          });

        const chaps: Array<{ index: number; title: string; rawContent?: string }> = [];
        let idx = 1;

        for (const file of chapterFiles) {
          const xhtml = await zip.file(file)?.async('text');
          if (xhtml) {
            const parser = new DOMParser();
            const doc = parser.parseFromString(xhtml, 'application/xhtml+xml');
            const rawTitle =
              doc.querySelector('.chapter-title')?.textContent?.trim() ||
              doc.querySelector('title')?.textContent?.trim() ||
              `Chương ${idx}`;
            const title = sanitizeVietnameseText(rawTitle);

            // Extract plain text for audio reading
            doc.querySelectorAll('.chapter-title, .novel-breadcrumb, script, style').forEach((el) => el.remove());
            const textContent = doc.body.textContent || '';

            chaps.push({
              index: idx,
              title,
              rawContent: textContent
            });
            idx++;
          }
        }

        if (chaps.length > 0) {
          setChaptersList(chaps);
          setRangeEnd(chaps.length);
          return;
        }
      }

      // Fallback
      const count = book.totalChapters || 10;
      const placeholderChaps = Array.from({ length: count }, (_, i) => ({
        index: i + 1,
        title: `Chương ${i + 1}`
      }));
      setChaptersList(placeholderChaps);
      setRangeEnd(count);
    } catch (err) {
      console.warn('Failed to parse offline epub chapters:', err);
    } finally {
      setLoadingChapters(false);
    }
  };

  // Direct Novel Inspect: User pastes any novel URL to create audio
  const handleDirectInspect = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!directUrlInput.trim()) return;

    setIsDirectInspecting(true);
    setDirectInspectError(null);
    setSelectedBook(null);

    try {
      const res = await fetch('/api/inspect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: directUrlInput.trim() })
      });

      const data = await res.json();
      if (!res.ok || data.error) {
        throw new Error(data.error || 'Không thể lấy thông tin truyện từ liên kết này');
      }

      setDirectNovel(data);
      setNovelTitle(data.metadata?.title || 'Truyện Audio');
      const chaps = (data.chapters || []).map((c: any) => ({
        index: c.index,
        title: c.title,
        url: c.url
      }));
      setChaptersList(chaps);
      setRangeMode('all');
      setRangeStart(1);
      setRangeEnd(chaps.length);
      setSuccessMessage(`Đã nạp thành công "${data.metadata?.title}" (${chaps.length} chương)!`);
    } catch (err: any) {
      setDirectInspectError(err.message || 'Lỗi nạp truyện.');
    } finally {
      setIsDirectInspecting(false);
    }
  };

  const stopAudio = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    if (window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }
    setIsPlaying(false);
    setActiveChunkIndex(-1);
  };

  const stopSampleAudio = () => {
    if (sampleAudioRef.current) {
      sampleAudioRef.current.pause();
      sampleAudioRef.current.currentTime = 0;
    }
    setPlayingSampleId(null);
  };

  const playVoiceSample = (voice: VieNeuVoice) => {
    if (!voice.sampleUrl) return;

    if (playingSampleId === voice.id) {
      stopSampleAudio();
      return;
    }

    stopAudio();
    stopSampleAudio();

    if (!sampleAudioRef.current) {
      sampleAudioRef.current = new Audio();
    }

    sampleAudioRef.current.src = voice.sampleUrl;
    sampleAudioRef.current.onended = () => setPlayingSampleId(null);
    sampleAudioRef.current.onerror = () => setPlayingSampleId(null);

    sampleAudioRef.current.play().then(() => {
      setPlayingSampleId(voice.id);
    }).catch((err) => {
      console.warn('Could not play voice sample:', err);
      setPlayingSampleId(null);
    });
  };

  // Live Read with Voice: Speaks the actual story text using this exact voice via Neural TTS
  const handleLiveReadVoice = async (voice: VieNeuVoice) => {
    stopAudio();
    stopSampleAudio();
    setLiveReadingVoiceId(voice.id);
    setSelectedVoiceId(voice.id);
    setErrorMessage(null);

    const baseText = cleanedText || inputText || voice.sampleQuote || 'Tiểu Tổ Tông Huyền Môn. Đây là giọng đọc thử nghiệm thực tế.';
    const textToRead = baseText.slice(0, 350);

    try {
      const res = await fetch('/api/audio-test/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: textToRead,
          title: `Thu_Giong_${voice.speaker}`,
          voice: voice.id,
          speed: speechRate
        })
      });

      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson.error || 'Lỗi đọc thử giọng');
      }

      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      if (sampleAudioUrl) URL.revokeObjectURL(sampleAudioUrl);
      setSampleAudioUrl(url);

      if (audioRef.current) {
        audioRef.current.src = url;
        audioRef.current.play().then(() => setIsPlaying(true)).catch(() => {});
      }
    } catch (err: any) {
      setErrorMessage(`Không thể đọc thử giọng ${voice.name}: ${err.message}`);
    } finally {
      setLiveReadingVoiceId(null);
    }
  };

  // Preprocess text on backend: removes noise punctuation, chapter numbers to words, natural pauses
  const handlePreprocess = async (rawToProcess?: string) => {
    const textToClean = rawToProcess !== undefined ? rawToProcess : inputText;
    if (!textToClean.trim()) return;

    setErrorMessage(null);
    try {
      const res = await fetch('/api/audio-test/preprocess', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: textToClean })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Lỗi chuẩn hóa văn bản');

      setCleanedText(data.cleaned);
      setSentenceChunks(data.chunks || []);
    } catch (err: any) {
      setErrorMessage(err.message || 'Không thể chuẩn hóa văn bản.');
    }
  };

  const handleRangePreset = (mode: 'all' | '5' | '10' | '50' | '100' | '200' | '500' | 'custom') => {
    setRangeMode(mode);
    const total = chaptersList.length;
    if (mode === 'all') {
      setRangeStart(1);
      setRangeEnd(total);
    } else if (mode === '5') {
      setRangeStart(1);
      setRangeEnd(Math.min(5, total));
    } else if (mode === '10') {
      setRangeStart(1);
      setRangeEnd(Math.min(10, total));
    } else if (mode === '50') {
      setRangeStart(1);
      setRangeEnd(Math.min(50, total));
    } else if (mode === '100') {
      setRangeStart(1);
      setRangeEnd(Math.min(100, total));
    } else if (mode === '200') {
      setRangeStart(1);
      setRangeEnd(Math.min(200, total));
    } else if (mode === '500') {
      setRangeStart(1);
      setRangeEnd(Math.min(500, total));
    }
  };

  // Get selected range of chapters to export
  const getSelectedChapters = () => {
    if (chaptersList.length === 0) return [];
    if (rangeMode === 'all') return chaptersList;
    if (rangeMode === '5') return chaptersList.slice(0, Math.min(5, chaptersList.length));
    if (rangeMode === '10') return chaptersList.slice(0, Math.min(10, chaptersList.length));
    if (rangeMode === '50') return chaptersList.slice(0, Math.min(50, chaptersList.length));
    if (rangeMode === '100') return chaptersList.slice(0, Math.min(100, chaptersList.length));
    if (rangeMode === '200') return chaptersList.slice(0, Math.min(200, chaptersList.length));
    if (rangeMode === '500') return chaptersList.slice(0, Math.min(500, chaptersList.length));
    const start = Math.max(1, rangeStart);
    const end = Math.min(chaptersList.length, rangeEnd);
    return chaptersList.filter((c) => c.index >= start && c.index <= end);
  };

  // Compute smart volume/part plans based on splitMode
  const computeAudioPartsPlan = () => {
    const chapters = getSelectedChapters();
    if (chapters.length === 0) return [];

    let chunkSize = chapters.length;
    if (splitMode === '25') chunkSize = 25;
    else if (splitMode === '50') chunkSize = 50;
    else if (splitMode === '100') chunkSize = 100;
    else if (splitMode === 'custom') chunkSize = Math.max(1, customSplitSize || 50);

    const partsPlan: Array<{
      partIndex: number;
      totalParts: number;
      title: string;
      startChapterIndex: number;
      endChapterIndex: number;
      chapters: typeof chapters;
    }> = [];

    const totalParts = Math.ceil(chapters.length / chunkSize);
    for (let i = 0; i < chapters.length; i += chunkSize) {
      const chunk = chapters.slice(i, i + chunkSize);
      const pIndex = Math.floor(i / chunkSize) + 1;
      const startIdx = chunk[0].index;
      const endIdx = chunk[chunk.length - 1].index;
      partsPlan.push({
        partIndex: pIndex,
        totalParts,
        title: totalParts === 1 ? `Toàn bộ (${chunk.length} chương)` : `Phần ${pIndex}: Chương ${startIdx} - ${endIdx}`,
        startChapterIndex: startIdx,
        endChapterIndex: endIdx,
        chapters: chunk
      });
    }

    return partsPlan;
  };

  // Play a completed part audio directly
  const playPartAudio = (part: AudioPartItem) => {
    if (activePlayingPartId === part.id) {
      if (audioRef.current) {
        if (isPlaying) {
          audioRef.current.pause();
          setIsPlaying(false);
        } else {
          audioRef.current.play().then(() => setIsPlaying(true)).catch(() => {});
        }
      }
      return;
    }

    stopAudio();
    stopSampleAudio();
    setActivePlayingPartId(part.id);

    if (audioRef.current) {
      audioRef.current.src = part.url;
      audioRef.current.play().then(() => setIsPlaying(true)).catch(() => {});
    }
  };

  // Download a single completed part
  const downloadSinglePart = (part: AudioPartItem) => {
    downloadBlobSafely(part.blob, part.fileName, '.mp3');
    setCompletedParts((prev) =>
      prev.map((p) => (p.id === part.id ? { ...p, status: 'downloaded' } : p))
    );
  };

  // Download all completed parts sequentially
  const downloadAllCompletedParts = async () => {
    if (completedParts.length === 0) return;
    for (let i = 0; i < completedParts.length; i++) {
      const part = completedParts[i];
      downloadBlobSafely(part.blob, part.fileName, '.mp3');
      if (i < completedParts.length - 1) {
        await new Promise((r) => setTimeout(r, 600)); // safe delay between consecutive browser downloads
      }
    }
    setCompletedParts((prev) => prev.map((p) => ({ ...p, status: 'downloaded' })));
    setSuccessMessage(`Đã kích hoạt tải về toàn bộ ${completedParts.length} phần audio vào máy.`);
  };

  // Clear completed parts queue
  const clearCompletedParts = () => {
    completedParts.forEach((p) => {
      try {
        URL.revokeObjectURL(p.url);
      } catch {}
    });
    setCompletedParts([]);
    setActivePlayingPartId(null);
  };

  // Batch Export Full Novel / Selected Chapters with Multi-Part Splitting & Queue Staging
  const handleStartAudioExport = async () => {
    const targetChapters = getSelectedChapters();
    if (targetChapters.length === 0) {
      setErrorMessage('Không có chương nào được chọn để xuất audio.');
      return;
    }

    const partsPlan = computeAudioPartsPlan();
    if (partsPlan.length === 0) {
      setErrorMessage('Không thể tính toán kế hoạch chia phần.');
      return;
    }

    stopAudio();
    stopSampleAudio();
    setIsExporting(true);
    setErrorMessage(null);
    setSuccessMessage(null);
    setExportedAudioBlob(null);
    if (exportedAudioUrl) {
      URL.revokeObjectURL(exportedAudioUrl);
      setExportedAudioUrl(null);
    }

    abortControllerRef.current = new AbortController();
    const abortSignal = abortControllerRef.current.signal;

    setExportProgress({
      currentPartIndex: 1,
      totalParts: partsPlan.length,
      currentChapterIndex: 0,
      totalChapters: targetChapters.length,
      currentChapterTitle: targetChapters[0].title,
      percent: 0,
      partPercent: 0,
      statusText: `Khởi động giọng [${currentVoiceObj.name}]...`,
      bytesGenerated: 0
    });

    let overallChapterCounter = 0;
    let accumulatedTotalBytes = 0;
    let successfulPartsCount = 0;

    try {
      for (let pIdx = 0; pIdx < partsPlan.length; pIdx++) {
        if (abortSignal.aborted) {
          throw new Error('Đã hủy tiến trình xuất audio theo yêu cầu.');
        }

        const part = partsPlan[pIdx];
        const partChapterBlobs: Blob[] = [];

        for (let cIdx = 0; cIdx < part.chapters.length; cIdx++) {
          if (abortSignal.aborted) {
            throw new Error('Đã hủy tiến trình xuất audio theo yêu cầu.');
          }

          const chapter = part.chapters[cIdx];
          overallChapterCounter++;
          const overallPercent = Math.max(1, Math.min(99, Math.round(((overallChapterCounter - 0.5) / targetChapters.length) * 100)));
          const partPercent = Math.max(1, Math.min(99, Math.round(((cIdx + 0.5) / part.chapters.length) * 100)));

          setExportProgress((prev) => ({
            ...prev,
            currentPartIndex: part.partIndex,
            totalParts: part.totalParts,
            currentChapterIndex: overallChapterCounter,
            currentChapterTitle: chapter.title,
            percent: overallPercent,
            partPercent: partPercent,
            statusText: partsPlan.length > 1
              ? `Phần ${part.partIndex}/${part.totalParts} • Đang nạp Chương ${overallChapterCounter}/${targetChapters.length}: ${chapter.title}`
              : `Đang nạp Chương ${overallChapterCounter}/${targetChapters.length}: ${chapter.title}`
          }));

          let chapterText = '';

          // 1. Obtain Chapter Text with retry
          if (chapter.rawContent) {
            chapterText = chapter.rawContent;
          } else if (chapter.url) {
            const currentMeta = activeNovelData?.metadata;
            for (let attempt = 0; attempt < 2; attempt++) {
              try {
                const res = await fetch('/api/fetch-chapter', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    chapterUrl: chapter.url,
                    sourceDomain: currentMeta?.sourceDomain,
                    contentSelector: currentMeta?.contentSelector
                  }),
                  signal: abortSignal
                });

                if (res.ok) {
                  const data = await res.json();
                  const tempDiv = document.createElement('div');
                  tempDiv.innerHTML = data.htmlContent || '';
                  chapterText = tempDiv.textContent || tempDiv.innerText || '';
                  if (chapterText.trim()) break;
                }
              } catch (err: any) {
                if (abortSignal.aborted) throw err;
                await new Promise((r) => setTimeout(r, 100));
              }
            }
          }

          if (!chapterText.trim()) {
            chapterText = `${chapter.title}. Nội dung chương tiếp tục.`;
          }

          // Clean & Format chapter text
          const cleanedChapterText = `${chapter.title}.\n\n${chapterText}`.slice(0, 15000);

          setExportProgress((prev) => ({
            ...prev,
            statusText: partsPlan.length > 1
              ? `Phần ${part.partIndex}/${part.totalParts} • Đang render âm thanh Chương ${overallChapterCounter}/${targetChapters.length}: ${chapter.title}`
              : `Đang render âm thanh Chương ${overallChapterCounter}/${targetChapters.length}: ${chapter.title}`
          }));

          // 2. Request MP3 generation from server
          let mp3BlobForChap: Blob | null = null;
          for (let retry = 0; retry < 2; retry++) {
            try {
              const genRes = await fetch('/api/audio-test/generate', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  text: cleanedChapterText,
                  title: chapter.title,
                  voice: selectedVoiceId,
                  speed: speechRate
                }),
                signal: abortSignal
              });

              if (genRes.ok) {
                const mp3ArrayBuffer = await genRes.arrayBuffer();
                if (mp3ArrayBuffer.byteLength > 100) {
                  mp3BlobForChap = new Blob([mp3ArrayBuffer], { type: 'audio/mpeg' });
                  accumulatedTotalBytes += mp3ArrayBuffer.byteLength;
                  break;
                }
              }
            } catch (genErr: any) {
              if (abortSignal.aborted) throw genErr;
              await new Promise((r) => setTimeout(r, 100));
            }
          }

          if (mp3BlobForChap) {
            partChapterBlobs.push(mp3BlobForChap);
          } else {
            // Graceful fallback with title only
            try {
              const fallbackRes = await fetch('/api/audio-test/generate', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  text: `${chapter.title}. Nội dung chương tiếp tục.`,
                  title: chapter.title,
                  voice: selectedVoiceId,
                  speed: speechRate
                }),
                signal: abortSignal
              });
              if (fallbackRes.ok) {
                const fbBuf = await fallbackRes.arrayBuffer();
                if (fbBuf.byteLength > 0) {
                  partChapterBlobs.push(new Blob([fbBuf], { type: 'audio/mpeg' }));
                  accumulatedTotalBytes += fbBuf.byteLength;
                }
              }
            } catch {}
          }

          const chapterDonePercent = Math.min(100, Math.round((overallChapterCounter / targetChapters.length) * 100));
          const partDonePercent = Math.min(100, Math.round(((cIdx + 1) / part.chapters.length) * 100));

          setExportProgress((prev) => ({
            ...prev,
            percent: chapterDonePercent,
            partPercent: partDonePercent,
            bytesGenerated: accumulatedTotalBytes,
            statusText: `Đã xong Chương ${overallChapterCounter}/${targetChapters.length} (${chapterDonePercent}%)`
          }));

          await new Promise((r) => setTimeout(r, 20));
        } // end chapters in this part

        // PART COMPLETE: Merge chapters of this part into a unified MP3 file
        if (partChapterBlobs.length > 0) {
          const unifiedPartBlob = new Blob(partChapterBlobs, { type: 'audio/mpeg' });
          const partObjectUrl = URL.createObjectURL(unifiedPartBlob);

          const chapterRangeName = part.startChapterIndex === part.endChapterIndex
            ? `Chương ${part.startChapterIndex}`
            : `Chương ${part.startChapterIndex}-${part.endChapterIndex}`;
          const partFileName = `${novelTitle} - ${chapterRangeName}`;

          let isDownloaded = false;
          // Feature: "Render tới đâu tải về tới đó"
          if (autoDownloadOnComplete) {
            downloadBlobSafely(unifiedPartBlob, partFileName, '.mp3');
            isDownloaded = true;
          }

          const newPartItem: AudioPartItem = {
            id: `part-${part.partIndex}-${Date.now()}`,
            partIndex: part.partIndex,
            totalParts: part.totalParts,
            title: chapterRangeName,
            fileName: partFileName,
            startChapterIndex: part.startChapterIndex,
            endChapterIndex: part.endChapterIndex,
            chapterCount: part.chapters.length,
            blob: unifiedPartBlob,
            url: partObjectUrl,
            sizeBytes: unifiedPartBlob.size,
            status: isDownloaded ? 'downloaded' : 'ready',
            createdAt: new Date()
          };

          setCompletedParts((prev) => [...prev, newPartItem]);
          successfulPartsCount++;

          if (partsPlan.length === 1) {
            setExportedAudioBlob(unifiedPartBlob);
            setExportedAudioUrl(partObjectUrl);
          }
        }
      } // end all parts

      if (successfulPartsCount === 0) {
        throw new Error('Không có phần âm thanh nào được tạo.');
      }

      const totalMb = (accumulatedTotalBytes / (1024 * 1024)).toFixed(2);
      if (partsPlan.length === 1) {
        setSuccessMessage(`Đã xuất thành công 1 File Audio Toàn Bộ (${totalMb} MB, ${targetChapters.length} chương)! File ${autoDownloadOnComplete ? 'đang được tải về máy' : 'sẵn sàng trong mục chờ tải'}.`);
      } else {
        setSuccessMessage(`Đã hoàn tất toàn bộ ${successfulPartsCount} phần audio (${totalMb} MB, ${targetChapters.length} chương)! ${autoDownloadOnComplete ? 'Các file đã tự động tải về máy lần lượt khi render xong' : 'Các phần nằm ở mục chờ tải bên dưới để bạn tải về'}.`);
      }
    } catch (err: any) {
      if (err.name === 'AbortError' || err.message?.includes('hủy')) {
        setErrorMessage('Đã dừng tiến trình xuất audio. Các phần đã hoàn thành trước đó vẫn được bảo toàn trong Mục chờ tải về.');
      } else {
        setErrorMessage(`Lỗi xuất audio: ${err.message}`);
      }
    } finally {
      setIsExporting(false);
      abortControllerRef.current = null;
    }
  };

  const handleCancelExport = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
  };

  // Generate Sample Audio for Tab 2
  const handleGenerateSampleAudio = async () => {
    const textToSend = cleanedText.trim() || inputText.trim();
    if (!textToSend) {
      setErrorMessage('Vui lòng nhập văn bản cần đọc.');
      return;
    }

    stopAudio();
    stopSampleAudio();
    setIsGeneratingTestAudio(true);
    setErrorMessage(null);

    try {
      const res = await fetch('/api/audio-test/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: textToSend,
          title: `${novelTitle} - ${currentVoiceObj.speaker}`,
          voice: selectedVoiceId,
          speed: speechRate
        })
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || `Lỗi tạo âm thanh mẫu (Mã lỗi ${res.status})`);
      }

      const blob = await res.blob();
      if (sampleAudioUrl) URL.revokeObjectURL(sampleAudioUrl);
      const url = URL.createObjectURL(blob);
      setSampleAudioUrl(url);

      setTimeout(() => {
        if (audioRef.current) {
          audioRef.current.src = url;
          audioRef.current.play().then(() => setIsPlaying(true)).catch(() => {});
        }
      }, 100);
    } catch (err: any) {
      setErrorMessage(err.message || 'Không thể tạo âm thanh mẫu.');
    } finally {
      setIsGeneratingTestAudio(false);
    }
  };

  // Browser Web Speech narration adapted to current voice
  const handlePlayBrowserSpeech = () => {
    if (!window.speechSynthesis) {
      setErrorMessage('Trình duyệt của bạn không hỗ trợ Web Speech API.');
      return;
    }

    if (isPlaying) {
      window.speechSynthesis.cancel();
      setIsPlaying(false);
      return;
    }

    const chunks = sentenceChunks.length > 0 ? sentenceChunks : [cleanedText || inputText];
    if (chunks.length === 0) return;

    window.speechSynthesis.cancel();
    stopSampleAudio();
    setIsPlaying(true);
    setActiveChunkIndex(0);

    const voices = window.speechSynthesis.getVoices();
    let matchedVoice = voices.find((v) => {
      const name = v.name.toLowerCase();
      const lang = v.lang.toLowerCase();
      const isVi = lang.includes('vi') || name.includes('vietnam');
      if (!isVi) return false;
      if (currentVoiceObj.gender === 'male') return name.includes('nam') || name.includes('male') || name.includes('dung') || name.includes('an');
      if (currentVoiceObj.gender === 'female') return name.includes('hoaimy') || name.includes('female') || name.includes('linh') || name.includes('google');
      return true;
    });

    if (!matchedVoice) {
      matchedVoice = voices.find((v) => v.lang.toLowerCase().includes('vi') || v.name.toLowerCase().includes('vietnam'));
    }

    let currentIdx = 0;
    const playNext = () => {
      if (currentIdx >= chunks.length) {
        setIsPlaying(false);
        setActiveChunkIndex(-1);
        return;
      }

      setActiveChunkIndex(currentIdx);
      const utterance = new SpeechSynthesisUtterance(chunks[currentIdx]);
      utterance.lang = 'vi-VN';
      utterance.rate = speechRate;
      utterance.pitch = currentVoiceObj.pitch || 1.0;

      if (matchedVoice) utterance.voice = matchedVoice;

      utterance.onend = () => {
        currentIdx++;
        playNext();
      };

      utterance.onerror = () => {
        setIsPlaying(false);
        setActiveChunkIndex(-1);
      };

      window.speechSynthesis.speak(utterance);
    };

    playNext();
  };

  const toggleAudioPlayback = (targetUrl: string) => {
    if (!audioRef.current) return;
    if (isPlaying) {
      audioRef.current.pause();
      setIsPlaying(false);
    } else {
      if (audioRef.current.src !== targetUrl) {
        audioRef.current.src = targetUrl;
      }
      audioRef.current.play().then(() => setIsPlaying(true)).catch(() => {});
    }
  };

  const selectedTargetChapters = getSelectedChapters();
  const partsPlan = computeAudioPartsPlan();

  // Filter voices according to active category
  const filteredVoices = VIENEU_VOICES.filter((v) => {
    if (voiceFilter === 'all') return true;
    if (voiceFilter === 'male') return v.gender === 'male';
    if (voiceFilter === 'female') return v.gender === 'female';
    if (voiceFilter === 'bac') return v.region === 'Bắc';
    if (voiceFilter === 'nam') return v.region === 'Nam';
    if (voiceFilter === 'mc') return v.id.includes('mc') || v.id.includes('ngoc-huyen');
    return true;
  });

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
      <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-4xl w-full p-4 sm:p-6 space-y-4 shadow-2xl relative my-auto max-h-[94vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-800 shrink-0">
          <div className="flex items-center space-x-2.5">
            <div className="p-2 rounded-xl bg-purple-600 text-white shadow-md shadow-purple-600/30">
              <Headphones className="w-5 h-5" />
            </div>
            <h2 className="text-base sm:text-lg font-bold text-white tracking-tight">
              Audio
            </h2>
          </div>

          <button
            onClick={() => {
              stopAudio();
              stopSampleAudio();
              onClose();
            }}
            className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Switcher: Tải Audio vs Nghe Thử */}
        <div className="flex space-x-2 border-b border-slate-800/80 pb-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              stopAudio();
              setActiveTab('export_novel');
            }}
            className={`flex items-center space-x-2 px-3.5 py-1.5 rounded-xl text-xs font-bold transition active:scale-95 cursor-pointer ${
              activeTab === 'export_novel'
                ? 'bg-purple-600 text-white shadow-md shadow-purple-600/30'
                : 'bg-slate-950/60 text-slate-400 hover:text-slate-200 border border-slate-800'
            }`}
          >
            <Download className="w-3.5 h-3.5" />
            <span>Tải audio</span>
          </button>

          <button
            type="button"
            onClick={() => {
              stopAudio();
              setActiveTab('test_sample');
            }}
            className={`flex items-center space-x-2 px-3.5 py-1.5 rounded-xl text-xs font-bold transition active:scale-95 cursor-pointer ${
              activeTab === 'test_sample'
                ? 'bg-purple-600 text-white shadow-md shadow-purple-600/30'
                : 'bg-slate-950/60 text-slate-400 hover:text-slate-200 border border-slate-800'
            }`}
          >
            <Radio className="w-3.5 h-3.5" />
            <span>Nghe thử</span>
          </button>
        </div>

        {/* Scrollable Main Area */}
        <div className="flex-1 overflow-y-auto space-y-4 pr-1">
          {/* TAB 1: TẢI AUDIO TRUYỆN */}
          {activeTab === 'export_novel' && (
            <div className="space-y-4">
              {/* DIRECT URL INPUT BOX: Link */}
              <div className="bg-slate-950/80 border border-slate-800 rounded-2xl p-3 space-y-2">
                <form onSubmit={handleDirectInspect} className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-slate-300 shrink-0">Link:</span>
                  <div className="relative flex-1">
                    <input
                      type="url"
                      value={directUrlInput}
                      onChange={(e) => setDirectUrlInput(e.target.value)}
                      placeholder="Dán link truyện (Truyenfull, Wikicv, Hako, Truyenmo...)"
                      className="w-full bg-slate-900 border border-slate-700 rounded-xl pl-3 pr-8 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-purple-500 font-medium"
                    />
                    {directUrlInput && (
                      <button
                        type="button"
                        onClick={() => setDirectUrlInput('')}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  <button
                    type="submit"
                    disabled={isDirectInspecting || !directUrlInput.trim()}
                    className="px-4 py-2 bg-purple-600 hover:bg-purple-500 text-white rounded-xl text-xs font-bold transition flex items-center space-x-1.5 active:scale-95 disabled:opacity-50 shrink-0 shadow-md shadow-purple-600/30 cursor-pointer"
                  >
                    {isDirectInspecting ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Đang tạo...</span>
                      </>
                    ) : (
                      <span>Tạo</span>
                    )}
                  </button>
                </form>

                {directInspectError && (
                  <div className="p-2 bg-rose-500/10 border border-rose-500/20 text-rose-300 rounded-xl text-xs flex items-center space-x-2">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0 text-rose-400" />
                    <span>{directInspectError}</span>
                  </div>
                )}
              </div>

              {/* CÀI ĐẶT AUDIO & TRUYỆN ĐANG CHỌN (GỘP CHUNG MỘT MỤC GỌN GÀNG) */}
              <div className="bg-slate-950/80 border border-slate-800 rounded-2xl p-3.5 space-y-3">
                {/* Novel Info row */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2.5 border-b border-slate-800/80">
                  <div className="flex items-center space-x-2 truncate">
                    <BookOpen className="w-4 h-4 text-purple-400 shrink-0" />
                    <strong className="text-white text-xs truncate max-w-[280px]">
                      {novelTitle}
                    </strong>
                    {chaptersList.length > 0 && (
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-300 font-bold shrink-0 border border-purple-500/30">
                        {chaptersList.length} chương
                      </span>
                    )}
                  </div>

                  {savedBooks.length > 0 && (
                    <select
                      value={selectedBook?.id || ''}
                      onChange={(e) => {
                        const book = savedBooks.find((b) => b.id === e.target.value);
                        if (book) {
                          setSelectedBook(book);
                          setNovelTitle(book.title);
                          loadSavedBookChapters(book);
                        }
                      }}
                      className="bg-slate-900 border border-slate-700 text-slate-300 text-xs rounded-xl px-2.5 py-1.5 focus:outline-none focus:border-purple-500 cursor-pointer"
                    >
                      <option value="">Chọn từ Thư viện ({savedBooks.length} sách)...</option>
                      {savedBooks.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.title} ({b.totalChapters} chương)
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                {/* Chọn giọng đọc (Gọn gàng trong cùng một mục, không sổ ra làm rối) */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-slate-900/60 p-2.5 rounded-xl border border-slate-800">
                  <div className="flex items-center space-x-2">
                    <Volume2 className="w-4 h-4 text-purple-400 shrink-0" />
                    <span className="text-xs font-semibold text-slate-300">Chọn giọng đọc:</span>
                  </div>

                  <div className="flex items-center gap-2">
                    {/* Collapsible dropdown button */}
                    <div className="relative">
                      <button
                        type="button"
                        onClick={() => setShowVoicePicker(!showVoicePicker)}
                        className="px-3 py-1.5 bg-slate-950 border border-slate-700 hover:border-purple-500 rounded-xl text-xs font-bold text-white flex items-center space-x-2 transition cursor-pointer"
                      >
                        <span className="w-2 h-2 rounded-full bg-purple-400 shrink-0" />
                        <span className="truncate max-w-[180px] sm:max-w-[240px]">{currentVoiceObj.name}</span>
                        <ChevronDown className={`w-3.5 h-3.5 text-slate-400 transition-transform ${showVoicePicker ? 'rotate-180' : ''}`} />
                      </button>

                      {showVoicePicker && (
                        <>
                          <div
                            className="fixed inset-0 z-40"
                            onClick={() => setShowVoicePicker(false)}
                          />
                          <div className="absolute right-0 top-full mt-1.5 z-50 w-72 sm:w-80 bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl p-2 space-y-1 max-h-72 overflow-y-auto">
                            <div className="text-[11px] font-bold text-slate-400 px-2 py-1 border-b border-slate-800 flex justify-between">
                              <span>Chọn giọng đọc</span>
                              <button
                                type="button"
                                onClick={() => setShowVoicePicker(false)}
                                className="text-slate-400 hover:text-white cursor-pointer"
                              >
                                ✕
                              </button>
                            </div>
                            {VIENEU_VOICES.map((v) => {
                              const isSelected = selectedVoiceId === v.id;
                              return (
                                <button
                                  key={v.id}
                                  type="button"
                                  onClick={() => {
                                    setSelectedVoiceId(v.id);
                                    setShowVoicePicker(false);
                                  }}
                                  className={`w-full text-left p-2 rounded-xl text-xs transition flex items-center justify-between cursor-pointer ${
                                    isSelected
                                      ? 'bg-purple-600 text-white font-bold'
                                      : 'hover:bg-slate-800 text-slate-300'
                                  }`}
                                >
                                  <div className="flex items-center space-x-2 truncate">
                                    <span className={`w-1.5 h-1.5 rounded-full ${isSelected ? 'bg-white' : 'bg-purple-400'}`} />
                                    <span className="truncate">{v.name}</span>
                                  </div>
                                  <span className={`text-[10px] px-1.5 py-0.5 rounded ${isSelected ? 'bg-purple-700 text-white' : 'bg-slate-800 text-slate-400'}`}>
                                    {v.region}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        </>
                      )}
                    </div>

                    {/* Quick test sample voice button */}
                    {currentVoiceObj.sampleUrl && (
                      <button
                        type="button"
                        onClick={() => playVoiceSample(currentVoiceObj)}
                        className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-purple-300 rounded-xl text-xs font-semibold flex items-center space-x-1 transition cursor-pointer"
                        title="Nghe thử giọng mẫu"
                      >
                        {playingSampleId === currentVoiceObj.id ? (
                          <>
                            <Pause className="w-3.5 h-3.5 text-amber-400" />
                            <span className="text-[11px]">Dừng</span>
                          </>
                        ) : (
                          <>
                            <Play className="w-3.5 h-3.5 text-purple-400" />
                            <span className="text-[11px]">Thử</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>
                </div>

                {/* Tốc độ đọc */}
                <div className="flex items-center justify-between text-xs pt-1 border-t border-slate-800/80">
                  <span className="text-slate-400">Tốc độ đọc:</span>
                  <div className="flex space-x-1">
                    {[0.8, 1.0, 1.15, 1.3].map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => setSpeechRate(r)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                          speechRate === r
                            ? 'bg-purple-600 text-white font-bold'
                            : 'bg-slate-900 text-slate-400 hover:text-white'
                        }`}
                      >
                        {r}x
                      </button>
                    ))}
                  </div>
                </div>

                {/* Chapter Scope Selection */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-300">Phạm vi chương muốn xuất:</span>
                    <span className="text-purple-400 font-bold">
                      Sẽ xuất: {selectedTargetChapters.length} chương {partsPlan.length > 1 ? `(${partsPlan.length} phần .MP3)` : '(1 file .MP3)'}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleRangePreset('all')}
                      className={`py-2 px-2 rounded-xl text-xs font-bold transition border ${
                        rangeMode === 'all'
                          ? 'bg-purple-600 border-purple-500 text-white shadow-md'
                          : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                      }`}
                    >
                      Toàn bộ ({chaptersList.length || 'Tất cả'})
                    </button>

                    <button
                      type="button"
                      onClick={() => handleRangePreset('5')}
                      className={`py-2 px-2 rounded-xl text-xs font-bold transition border ${
                        rangeMode === '5'
                          ? 'bg-purple-600 border-purple-500 text-white shadow-md'
                          : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                      }`}
                    >
                      5 chương
                    </button>

                    <button
                      type="button"
                      onClick={() => handleRangePreset('10')}
                      className={`py-2 px-2 rounded-xl text-xs font-bold transition border ${
                        rangeMode === '10'
                          ? 'bg-purple-600 border-purple-500 text-white shadow-md'
                          : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                      }`}
                    >
                      10 chương
                    </button>

                    <button
                      type="button"
                      onClick={() => handleRangePreset('50')}
                      className={`py-2 px-2 rounded-xl text-xs font-bold transition border ${
                        rangeMode === '50'
                          ? 'bg-purple-600 border-purple-500 text-white shadow-md'
                          : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                      }`}
                    >
                      50 chương
                    </button>

                    <button
                      type="button"
                      onClick={() => handleRangePreset('100')}
                      className={`py-2 px-2 rounded-xl text-xs font-bold transition border ${
                        rangeMode === '100'
                          ? 'bg-purple-600 border-purple-500 text-white shadow-md'
                          : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                      }`}
                    >
                      100 chương
                    </button>

                    <button
                      type="button"
                      onClick={() => handleRangePreset('200')}
                      className={`py-2 px-2 rounded-xl text-xs font-bold transition border ${
                        rangeMode === '200'
                          ? 'bg-purple-600 border-purple-500 text-white shadow-md'
                          : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                      }`}
                    >
                      200 chương
                    </button>

                    <button
                      type="button"
                      onClick={() => handleRangePreset('500')}
                      className={`py-2 px-2 rounded-xl text-xs font-bold transition border ${
                        rangeMode === '500'
                          ? 'bg-purple-600 border-purple-500 text-white shadow-md'
                          : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                      }`}
                    >
                      500 chương
                    </button>

                    <button
                      type="button"
                      onClick={() => handleRangePreset('custom')}
                      className={`py-2 px-2 rounded-xl text-xs font-bold transition border ${
                        rangeMode === 'custom'
                          ? 'bg-purple-600 border-purple-500 text-white shadow-md'
                          : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                      }`}
                    >
                      Khoảng...
                    </button>
                  </div>

                  {/* Custom Range Input */}
                  {rangeMode === 'custom' && (
                    <div className="flex items-center space-x-2 text-xs bg-slate-900/90 p-2.5 rounded-xl border border-slate-800">
                      <span className="text-slate-400">Từ chương:</span>
                      <input
                        type="number"
                        min="1"
                        max={chaptersList.length || 1000}
                        value={rangeStart}
                        onChange={(e) => setRangeStart(parseInt(e.target.value) || 1)}
                        className="w-20 bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1 text-center font-bold text-white focus:outline-none focus:border-purple-500"
                      />
                      <span className="text-slate-400">Đến chương:</span>
                      <input
                        type="number"
                        min="1"
                        max={chaptersList.length || 1000}
                        value={rangeEnd}
                        onChange={(e) => setRangeEnd(parseInt(e.target.value) || 1)}
                        className="w-20 bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1 text-center font-bold text-white focus:outline-none focus:border-purple-500"
                      />
                      <span className="text-slate-500 text-[11px]">
                        (Tổng truyện có {chaptersList.length} chương)
                      </span>
                    </div>
                  )}
                </div>

                {/* SMART AUDIO PART SPLITTING (XUẤT THEO PHẦN ĐỂ TRÁNH QUÁ NẶNG MÁY) */}
                <div className="pt-2 border-t border-slate-800/80 space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <div className="flex items-center space-x-1.5">
                      <Scissors className="w-3.5 h-3.5 text-purple-400" />
                      <span className="font-semibold text-slate-200">
                        Phương pháp xuất audio (Chia phần thông minh):
                      </span>
                    </div>
                    <span className="text-[11px] px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-300 font-bold border border-purple-500/30">
                      {partsPlan.length} Phần Audio
                    </span>
                  </div>

                  {/* Split mode presets */}
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setSplitMode('none')}
                      className={`py-2 px-2 rounded-xl text-xs font-semibold transition border flex flex-col items-center justify-center ${
                        splitMode === 'none'
                          ? 'bg-purple-600 border-purple-500 text-white shadow-md font-bold'
                          : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                      }`}
                    >
                      <span>Gộp 1 file</span>
                      <span className="text-[10px] opacity-75">1 File duy nhất</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setSplitMode('25')}
                      className={`py-2 px-2 rounded-xl text-xs font-semibold transition border flex flex-col items-center justify-center ${
                        splitMode === '25'
                          ? 'bg-purple-600 border-purple-500 text-white shadow-md font-bold'
                          : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                      }`}
                    >
                      <span>25 chương</span>
                      <span className="text-[10px] opacity-75">/ 1 phần</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setSplitMode('50')}
                      className={`py-2 px-2 rounded-xl text-xs font-semibold transition border flex flex-col items-center justify-center ${
                        splitMode === '50'
                          ? 'bg-purple-600 border-purple-500 text-white shadow-md font-bold'
                          : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                      }`}
                    >
                      <span>50 chương</span>
                      <span className="text-[10px] opacity-75">/ 1 phần</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setSplitMode('100')}
                      className={`py-2 px-2 rounded-xl text-xs font-semibold transition border relative flex flex-col items-center justify-center ${
                        splitMode === '100'
                          ? 'bg-purple-600 border-purple-500 text-white shadow-md font-bold'
                          : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                      }`}
                    >
                      <span className="flex items-center space-x-1">
                        <span>100 chương</span>
                      </span>
                      <span className="text-[10px] opacity-75">Khuyên dùng</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setSplitMode('custom')}
                      className={`py-2 px-2 rounded-xl text-xs font-semibold transition border flex flex-col items-center justify-center ${
                        splitMode === 'custom'
                          ? 'bg-purple-600 border-purple-500 text-white shadow-md font-bold'
                          : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                      }`}
                    >
                      <span>Tự chọn</span>
                      <span className="text-[10px] opacity-75">Nhập số chương</span>
                    </button>
                  </div>

                  {/* Custom Split input */}
                  {splitMode === 'custom' && (
                    <div className="flex items-center space-x-2 text-xs bg-slate-900/90 p-2.5 rounded-xl border border-slate-800">
                      <span className="text-slate-400">Số chương mỗi phần audio:</span>
                      <input
                        type="number"
                        min="5"
                        max="500"
                        value={customSplitSize}
                        onChange={(e) => setCustomSplitSize(Math.max(5, parseInt(e.target.value) || 50))}
                        className="w-20 bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1 text-center font-bold text-white focus:outline-none focus:border-purple-500"
                      />
                      <span className="text-slate-500 text-[11px]">chương / phần</span>
                    </div>
                  )}

                  {/* Dynamic Plan Preview Breakdown */}
                  {partsPlan.length > 0 && (
                    <div className="bg-slate-900/60 p-2.5 rounded-xl border border-slate-800/80 space-y-1.5 text-xs">
                      <div className="flex items-center justify-between text-slate-300">
                        <span className="font-semibold flex items-center space-x-1.5">
                          <Layers className="w-3.5 h-3.5 text-purple-400" />
                          <span>
                            Dự kiến: {partsPlan.length === 1 ? '1 file duy nhất' : `${partsPlan.length} phần audio riêng biệt`}
                          </span>
                        </span>
                        <span className="text-[11px] text-purple-300">
                          {partsPlan.length > 1
                            ? `Khoảng ~${(30 * (selectedTargetChapters.length / partsPlan.length) / 50).toFixed(0)} MB / phần (tránh quá nặng máy)`
                            : `Khoảng ~${(30 * selectedTargetChapters.length / 50).toFixed(0)} MB`}
                        </span>
                      </div>

                      {/* Part Chips Horizontal Scroll */}
                      {partsPlan.length > 1 && (
                        <div className="flex gap-1.5 overflow-x-auto py-1 pr-1 scrollbar-thin">
                          {partsPlan.slice(0, 12).map((p) => (
                            <div
                              key={p.partIndex}
                              className="px-2 py-1 rounded-lg bg-slate-950 border border-slate-800 text-[10px] text-slate-300 whitespace-nowrap shrink-0 flex items-center space-x-1"
                            >
                              <span className="w-1.5 h-1.5 rounded-full bg-purple-400" />
                              <strong className="text-white">P.{p.partIndex}:</strong>
                              <span>Ch.{p.startChapterIndex}-{p.endChapterIndex}</span>
                            </div>
                          ))}
                          {partsPlan.length > 12 && (
                            <div className="px-2 py-1 rounded-lg bg-slate-950 border border-slate-800 text-[10px] text-purple-400 whitespace-nowrap shrink-0 font-bold">
                              +{partsPlan.length - 12} phần nữa...
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {/* DOWNLOAD BEHAVIOR TOGGLE (RENDER TỚI ĐÂU TẢI TỚI ĐÓ HOẶC NẰM Ở MỤC CHỜ TẢI) */}
                  <div className="bg-purple-950/20 border border-purple-500/30 rounded-xl p-2.5 flex items-start justify-between gap-3">
                    <div className="space-y-0.5">
                      <label className="flex items-center space-x-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={autoDownloadOnComplete}
                          onChange={(e) => setAutoDownloadOnComplete(e.target.checked)}
                          className="w-4 h-4 rounded text-purple-600 focus:ring-purple-500 border-slate-700 bg-slate-900 cursor-pointer accent-purple-600"
                        />
                        <span className="text-xs font-bold text-white">
                          Render tới đâu tải về tới đó (Tự động tải về máy khi xong mỗi phần)
                        </span>
                      </label>
                      <p className="text-[11px] text-slate-400 pl-6 leading-relaxed">
                        {autoDownloadOnComplete
                          ? 'Khuyên dùng: Tải ngay từng phần về máy giúp giải phóng bộ nhớ RAM, không sợ quá tải và không lo mất tiến trình nếu lỡ tắt tab.'
                          : 'Tắt tự động tải: Các phần audio khi render xong sẽ nằm ở Mục chờ tải về bên dưới để bạn chủ động nghe thử hoặc tải về thủ công.'}
                      </p>
                    </div>
                    <span className="text-[10px] px-2 py-0.5 rounded-full font-bold shrink-0 mt-0.5 border border-purple-500/40 bg-purple-500/20 text-purple-300">
                      {autoDownloadOnComplete ? 'Tải tự động' : 'Vào mục chờ'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Realtime Batch Export Status Card (Dual Progress - Rõ ràng chương & phần trăm) */}
              {isExporting && (
                <div className="bg-gradient-to-br from-purple-950/70 via-slate-900 to-indigo-950/60 border-2 border-purple-500 rounded-2xl p-4 sm:p-5 space-y-3.5 shadow-2xl shadow-purple-950/50 ring-2 ring-purple-500/30">
                  {/* Header: Status + Big Percentage */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center space-x-2">
                        <span className="relative flex h-2.5 w-2.5">
                          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-purple-400 opacity-75" />
                          <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-purple-500" />
                        </span>
                        <span className="text-[11px] font-bold uppercase tracking-wider text-purple-300">
                          Đang Render Audio Truyện
                        </span>
                      </div>

                      {/* Highlighted Current Chapter Info */}
                      <div className="text-sm sm:text-base font-extrabold text-white flex items-baseline gap-2 flex-wrap pt-0.5">
                        <span className="bg-purple-600 text-white px-2 py-0.5 rounded-lg text-xs font-black shrink-0">
                          Chương {exportProgress.currentChapterIndex} / {exportProgress.totalChapters}
                        </span>
                        <span className="text-slate-100 line-clamp-1 font-bold">
                          {exportProgress.currentChapterTitle || 'Đang chuẩn bị nội dung...'}
                        </span>
                      </div>
                    </div>

                    {/* Big Bold Percentage */}
                    <div className="flex flex-col items-end shrink-0 pl-2">
                      <div className="text-2xl sm:text-3xl font-black text-transparent bg-clip-text bg-gradient-to-r from-purple-400 via-pink-400 to-indigo-300">
                        {exportProgress.percent}%
                      </div>
                      <span className="text-[10px] text-slate-400 font-medium">Hoàn thành</span>
                    </div>
                  </div>

                  {/* Overall Progress Bar */}
                  <div className="space-y-1">
                    <div className="w-full h-3 bg-slate-950 rounded-full overflow-hidden border border-slate-700/80 p-0.5 shadow-inner">
                      <div
                        className="h-full bg-gradient-to-r from-purple-600 via-indigo-500 to-pink-500 rounded-full transition-all duration-300 relative overflow-hidden"
                        style={{ width: `${Math.max(2, exportProgress.percent)}%` }}
                      >
                        <div className="absolute inset-0 bg-white/20 animate-pulse" />
                      </div>
                    </div>
                    <div className="flex justify-between text-[11px] text-slate-400 px-0.5 font-medium">
                      <span>Đã xong: <strong className="text-white">{exportProgress.currentChapterIndex}/{exportProgress.totalChapters} chương</strong></span>
                      <strong className="text-purple-300">{exportProgress.percent}%</strong>
                    </div>
                  </div>

                  {/* Part Progress Bar (If multi-part) */}
                  {exportProgress.totalParts > 1 && (
                    <div className="bg-slate-950/70 p-2.5 rounded-xl border border-slate-800 space-y-1.5">
                      <div className="flex justify-between text-[11px]">
                        <span className="text-purple-300 font-semibold">
                          Phần {exportProgress.currentPartIndex} / {exportProgress.totalParts}:
                        </span>
                        <strong className="text-white">{exportProgress.partPercent}% của phần này</strong>
                      </div>
                      <div className="w-full h-2 bg-slate-900 rounded-full overflow-hidden border border-slate-800">
                        <div
                          className="h-full bg-purple-500 rounded-full transition-all duration-300"
                          style={{ width: `${Math.max(2, exportProgress.partPercent)}%` }}
                        />
                      </div>
                    </div>
                  )}

                  {/* Current Activity and Actions Footer */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between text-xs text-slate-300 pt-1 border-t border-slate-800/80 gap-2">
                    <div className="flex items-center space-x-2 truncate">
                      <Loader2 className="w-3.5 h-3.5 text-purple-400 animate-spin shrink-0" />
                      <span className="truncate text-purple-200 font-medium">
                        {exportProgress.statusText}
                      </span>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                      <span className="text-[11px] text-slate-400">
                        Đã tạo: <strong className="text-white">{(exportProgress.bytesGenerated / (1024 * 1024)).toFixed(2)} MB</strong>
                      </span>
                      <button
                        type="button"
                        onClick={handleCancelExport}
                        className="px-3 py-1 bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 border border-rose-500/30 rounded-lg text-xs font-semibold flex items-center space-x-1 transition active:scale-95 cursor-pointer"
                      >
                        <Square className="w-3 h-3 text-rose-400" />
                        <span>Dừng lại</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* MỤC CHỜ TẢI VỀ / DANH SÁCH CÁC PHẦN AUDIO ĐÃ RENDER */}
              {completedParts.length > 0 && (
                <div className="bg-slate-950/90 border border-purple-500/40 rounded-2xl p-4 space-y-3.5 shadow-xl">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-800/80 pb-2.5">
                    <div className="flex items-center space-x-2">
                      <FolderDown className="w-4 h-4 text-purple-400 shrink-0" />
                      <span className="text-xs font-bold text-white">
                        Mục Chờ Tải Về ({completedParts.length} phần audio):
                      </span>
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-300 font-bold border border-purple-500/30">
                        {(completedParts.reduce((acc, p) => acc + p.sizeBytes, 0) / (1024 * 1024)).toFixed(2)} MB
                      </span>
                    </div>

                    <div className="flex items-center space-x-2">
                      <button
                        type="button"
                        onClick={downloadAllCompletedParts}
                        className="px-3 py-1.5 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white rounded-xl text-xs font-bold flex items-center space-x-1.5 transition active:scale-95 shadow-md shadow-emerald-600/20"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Tải tất cả các phần ({completedParts.length})</span>
                      </button>

                      <button
                        type="button"
                        onClick={clearCompletedParts}
                        className="p-1.5 text-slate-400 hover:text-rose-400 rounded-xl hover:bg-slate-900 transition"
                        title="Xóa danh sách chờ để giải phóng bộ nhớ"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* List of completed parts */}
                  <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                    {completedParts.map((part) => {
                      const isThisPlaying = activePlayingPartId === part.id && isPlaying;

                      return (
                        <div
                          key={part.id}
                          className="bg-slate-900/80 hover:bg-slate-900 border border-slate-800 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 transition"
                        >
                          <div className="flex items-center space-x-2.5 min-w-0">
                            <div className="w-8 h-8 rounded-lg bg-purple-950/60 border border-purple-500/30 flex items-center justify-center shrink-0 text-purple-400">
                              <FileAudio className="w-4 h-4" />
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center space-x-2">
                                <h4 className="text-xs font-bold text-white truncate">
                                  {part.title}
                                </h4>
                                {part.status === 'downloaded' ? (
                                  <span className="text-[10px] px-1.5 py-0.2 rounded bg-emerald-500/20 text-emerald-300 font-semibold flex items-center space-x-0.5 shrink-0">
                                    <CheckCircle2 className="w-2.5 h-2.5 text-emerald-400" />
                                    <span>Đã tải</span>
                                  </span>
                                ) : (
                                  <span className="text-[10px] px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-300 font-semibold flex items-center space-x-0.5 shrink-0">
                                    <Clock className="w-2.5 h-2.5 text-amber-400" />
                                    <span>Chờ tải</span>
                                  </span>
                                )}
                              </div>
                              <p className="text-[11px] text-slate-400 truncate">
                                {part.chapterCount} chương • {(part.sizeBytes / (1024 * 1024)).toFixed(2)} MB • MP3 24kHz
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center space-x-2 shrink-0 justify-end">
                            {/* Play/Pause Button */}
                            <button
                              type="button"
                              onClick={() => playPartAudio(part)}
                              className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold flex items-center space-x-1 transition active:scale-95 ${
                                isThisPlaying
                                  ? 'bg-amber-500 text-slate-950 font-bold shadow-md shadow-amber-500/20 animate-pulse'
                                  : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
                              }`}
                            >
                              {isThisPlaying ? (
                                <>
                                  <Pause className="w-3.5 h-3.5 fill-current" />
                                  <span>Tạm dừng</span>
                                </>
                              ) : (
                                <>
                                  <Play className="w-3.5 h-3.5 fill-current text-purple-400" />
                                  <span>Nghe thử</span>
                                </>
                              )}
                            </button>

                            {/* Download Button */}
                            <button
                              type="button"
                              onClick={() => downloadSinglePart(part)}
                              className="px-3 py-1.5 bg-purple-600 hover:bg-purple-500 text-white rounded-xl text-xs font-bold flex items-center space-x-1.5 transition active:scale-95 shadow-md shadow-purple-600/20"
                            >
                              <Download className="w-3.5 h-3.5" />
                              <span>Tải về</span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Start Export Button / Active Progress Bar */}
              {!isExporting ? (
                <button
                  type="button"
                  onClick={handleStartAudioExport}
                  disabled={selectedTargetChapters.length === 0}
                  className="w-full py-3.5 bg-purple-600 hover:bg-purple-500 active:scale-95 text-white rounded-2xl text-xs sm:text-sm font-bold transition shadow-lg shadow-purple-600/30 flex items-center justify-center space-x-2 disabled:opacity-50 cursor-pointer"
                >
                  <Headphones className="w-4 h-4" />
                  <span>
                    Tạo Audio ({selectedTargetChapters.length} chương)
                  </span>
                </button>
              ) : (
                <div className="w-full py-3 px-4 bg-purple-950/80 border-2 border-purple-500/80 rounded-2xl flex items-center justify-between text-xs sm:text-sm font-bold text-white shadow-xl ring-1 ring-purple-500/40">
                  <div className="flex items-center space-x-2.5 truncate">
                    <Loader2 className="w-4 h-4 text-purple-400 animate-spin shrink-0" />
                    <span className="truncate">
                      Đang render: Chương {exportProgress.currentChapterIndex}/{exportProgress.totalChapters} ({exportProgress.percent}%)
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleCancelExport}
                    className="px-3 py-1 bg-rose-500/20 hover:bg-rose-500/40 text-rose-300 border border-rose-500/40 rounded-lg text-xs font-semibold shrink-0 cursor-pointer transition"
                  >
                    Dừng
                  </button>
                </div>
              )}

              {/* Success Result & Audio Player */}
              {exportedAudioUrl && (
                <div className="bg-emerald-950/20 border border-emerald-500/40 rounded-2xl p-4 space-y-3.5 shadow-xl">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-2 text-emerald-400 text-xs font-bold">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>ĐÃ TẠO XONG 1 FILE AUDIO DUY NHẤT THÀNH CÔNG!</span>
                    </div>
                    {exportedAudioBlob && (
                      <span className="text-[11px] px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-bold border border-emerald-500/30">
                        {(exportedAudioBlob.size / (1024 * 1024)).toFixed(2)} MB
                      </span>
                    )}
                  </div>

                  <div className="bg-slate-950/80 p-3 rounded-xl border border-slate-800 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-white truncate max-w-[260px]">
                        {novelTitle} - {currentVoiceObj.name}
                      </span>
                      <span className="text-slate-400 text-[11px]">
                        {selectedTargetChapters.length} chương hoàn chỉnh
                      </span>
                    </div>

                    {/* Standard HTML5 Audio Player */}
                    <audio
                      controls
                      src={exportedAudioUrl}
                      className="w-full h-10 rounded-lg accent-purple-500"
                    />
                  </div>

                  {/* Guaranteed Direct Download Button */}
                  <a
                    href={exportedAudioUrl}
                    download={sanitizeFileName(`${novelTitle} - ${selectedTargetChapters.length > 0 ? (selectedTargetChapters[0].index === selectedTargetChapters[selectedTargetChapters.length - 1].index ? `Chuong ${selectedTargetChapters[0].index}` : `Chuong ${selectedTargetChapters[0].index}-${selectedTargetChapters[selectedTargetChapters.length - 1].index}`) : 'Audio'}`, '.mp3')}
                    className="w-full py-3 bg-emerald-600 hover:bg-emerald-500 active:scale-95 text-white rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center space-x-2 shadow-lg shadow-emerald-600/30 transition cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    <span>
                      Tải file MP3 ({(exportedAudioBlob ? (exportedAudioBlob.size / (1024 * 1024)).toFixed(2) : '0')} MB)
                    </span>
                  </a>
                </div>
              )}
            </div>
          )}

          {/* TAB 2: TEST & SAMPLE PREVIEW */}
          {activeTab === 'test_sample' && (
            <div className="space-y-4">
              {/* Input Text Box */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <label className="font-semibold text-slate-300">Nhập đoạn văn bản cần đọc thử:</label>
                  <button
                    type="button"
                    onClick={() => handlePreprocess()}
                    className="text-purple-400 hover:text-purple-300 text-[11px] flex items-center space-x-1"
                  >
                    <Sparkles className="w-3 h-3" />
                    <span>Lọc dấu &amp; ngắt câu tự động</span>
                  </button>
                </div>

                <textarea
                  value={inputText}
                  onChange={(e) => {
                    setInputText(e.target.value);
                    handlePreprocess(e.target.value);
                  }}
                  rows={4}
                  className="w-full bg-slate-950/80 border border-slate-800 rounded-xl p-3 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-purple-500 transition"
                  placeholder="Dán nội dung truyện, trích đoạn cần nghe thử giọng..."
                />
              </div>

              {/* Cleaned text preview */}
              {cleanedText && (
                <div className="bg-slate-950/50 border border-slate-800/80 rounded-xl p-3 space-y-1.5">
                  <div className="text-[11px] font-bold text-slate-400 flex items-center space-x-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Văn bản đã xử lý giọng đọc (Đã loại bỏ ký tự rác, dấu chấm lửng):</span>
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed max-h-28 overflow-y-auto">
                    {sentenceChunks.map((chunk, idx) => (
                      <span
                        key={idx}
                        className={`mr-1 px-1 py-0.5 rounded transition ${
                          activeChunkIndex === idx
                            ? 'bg-purple-600/40 text-purple-200 font-semibold'
                            : ''
                        }`}
                      >
                        {chunk}
                      </span>
                    ))}
                  </p>
                </div>
              )}

              {/* Test Action Buttons */}
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleGenerateSampleAudio}
                  disabled={isGeneratingTestAudio}
                  className="px-4 py-2.5 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 active:scale-95 text-white rounded-xl text-xs font-bold transition shadow-md flex items-center space-x-2 disabled:opacity-50"
                >
                  {isGeneratingTestAudio ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Play className="w-4 h-4" />
                  )}
                  <span>Nghe thử ({currentVoiceObj.name})</span>
                </button>

                <button
                  type="button"
                  onClick={handlePlayBrowserSpeech}
                  className="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 active:scale-95 text-slate-200 rounded-xl text-xs font-bold transition border border-slate-700 flex items-center space-x-2"
                >
                  <Volume2 className="w-4 h-4 text-indigo-400" />
                  <span>{isPlaying ? 'Dừng đọc' : 'Đọc qua trình duyệt'}</span>
                </button>

                {sampleAudioUrl && (
                  <div className="w-full bg-slate-950/80 border border-slate-800 rounded-xl p-3 space-y-2 mt-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-emerald-400 flex items-center space-x-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Đã tạo tệp MP3 đọc thử ({currentVoiceObj.name}):</span>
                      </span>
                    </div>

                    <audio
                      controls
                      src={sampleAudioUrl}
                      className="w-full h-9 rounded-lg"
                      autoPlay
                    />

                    <a
                      href={sampleAudioUrl}
                      download={sanitizeFileName(`${novelTitle} - Doan Nghe Thu`, '.mp3')}
                      className="w-full py-2.5 bg-purple-600 hover:bg-purple-500 active:scale-95 text-white rounded-xl text-xs font-bold transition flex items-center justify-center space-x-2 shadow-md cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Tải tệp MP3 đọc thử</span>
                    </a>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Feedback Alerts */}
          {errorMessage && (
            <div className="p-3 bg-rose-500/10 border border-rose-500/20 text-rose-300 rounded-xl text-xs flex items-center space-x-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
              <span>{errorMessage}</span>
            </div>
          )}

          {successMessage && (
            <div className="p-3 bg-emerald-500/10 border border-emerald-500/20 text-emerald-300 rounded-xl text-xs flex items-center space-x-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
              <span>{successMessage}</span>
            </div>
          )}
        </div>

        {/* Hidden HTML Audio Element for reliable MP3 playback */}
        <audio
          ref={audioRef}
          onEnded={() => setIsPlaying(false)}
          onPause={() => setIsPlaying(false)}
          onPlay={() => setIsPlaying(true)}
          className="hidden"
        />
      </div>
    </div>
  );
};
