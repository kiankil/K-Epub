import React, { useState, useEffect, useRef } from 'react';
import JSZip from 'jszip';
import { SavedBook, ReaderSettings } from '../types';
import { db, getStoredSettings, saveStoredSettings } from '../db';
import { 
  ArrowLeft, 
  ChevronLeft, 
  ChevronRight, 
  Settings2, 
  BookOpen, 
  Download,
  List,
  Type,
  Share2,
  Check,
  Headphones,
  Play,
  Pause,
  Square,
  Volume2,
  Sparkles,
  X
} from 'lucide-react';
import { sanitizeVietnameseHtml, sanitizeVietnameseText, sanitizeFileName } from '../utils/vietnameseSanitizer';
import { downloadBlobSafely } from '../utils/downloadHelper';
import { VIENEU_VOICES, getVoiceById } from '../engines/audioVoices';

interface OfflineReaderProps {
  book: SavedBook;
  onBack: () => void;
}

interface ChapterContent {
  title: string;
  html: string;
}

const FONT_MAP: Record<string, { label: string; fontCss: string; description: string }> = {
  serif: {
    label: 'Văn học (Palatino / Georgia)',
    fontCss: '"Palatino Linotype", Palatino, Charter, Georgia, "Times New Roman", serif',
    description: 'Font sách truyền thống, dấu tiếng Việt rõ nét không vỡ nét'
  },
  sans: {
    label: 'Hiện đại (Be Vietnam / Inter)',
    fontCss: '"Be Vietnam Pro", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, sans-serif',
    description: 'Hiện đại, sắc nét, tối ưu cho màn hình điện thoại & iPhone'
  },
  literata: {
    label: 'Sách giấy (Literata / Bookerly)',
    fontCss: 'Literata, Bookerly, Merriweather, Baskerville, serif',
    description: 'Phong cách Kindle & sách in, khoảng cách dấu chuẩn xác'
  },
  charter: {
    label: 'Báo chí (Charter / PT Serif)',
    fontCss: 'Charter, "PT Serif", Cambria, Georgia, serif',
    description: 'Font chữ báo chí quốc tế, độ tương phản cao, êm mắt'
  },
  mono: {
    label: 'Đơn cách (Monospace)',
    fontCss: '"Courier New", Consolas, monospace',
    description: 'Cố định khoảng cách từng ký tự'
  }
};

export const OfflineReader: React.FC<OfflineReaderProps> = ({ book, onBack }) => {
  const [loading, setLoading] = useState<boolean>(true);
  const [chapters, setChapters] = useState<ChapterContent[]>([]);
  const [currentIndex, setCurrentIndex] = useState<number>(book.lastReadChapterIndex || 0);
  const [settings, setSettings] = useState<ReaderSettings>({
    fontSize: 18,
    lineHeight: 1.8,
    fontFamily: 'serif',
    theme: 'dark',
    letterSpacing: 0
  });
  const [showSettings, setShowSettings] = useState<boolean>(false);
  const [showToc, setShowToc] = useState<boolean>(false);

  // Audio Narration State (VieNeu-TTS)
  const [showAudioBar, setShowAudioBar] = useState<boolean>(false);
  const [audioVoiceId, setAudioVoiceId] = useState<string>('vieneu-binh');
  const [isNarrating, setIsNarrating] = useState<boolean>(false);
  const [speechRate, setSpeechRate] = useState<number>(1.0);
  const [activeSpeechSentence, setActiveSpeechSentence] = useState<string>('');

  const stopNarration = () => {
    if (window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }
    setIsNarrating(false);
    setActiveSpeechSentence('');
  };

  useEffect(() => {
    return () => {
      stopNarration();
    };
  }, []);

  const toggleNarration = () => {
    if (!window.speechSynthesis) return;

    if (isNarrating) {
      stopNarration();
      return;
    }

    const currentChapter = chapters[currentIndex];
    if (!currentChapter) return;

    const tempDiv = document.createElement('div');
    tempDiv.innerHTML = currentChapter.html;
    tempDiv.querySelectorAll('script, style').forEach((el) => el.remove());
    const rawText = `${currentChapter.title}.\n\n${tempDiv.textContent || tempDiv.innerText || ''}`;

    const sentences = rawText
      .split(/(?<=[.!?\n])\s+/)
      .map((s) => s.trim())
      .filter((s) => s.length > 2);

    if (sentences.length === 0) return;

    window.speechSynthesis.cancel();
    setIsNarrating(true);

    const voiceObj = getVoiceById(audioVoiceId);
    const voices = window.speechSynthesis.getVoices();
    let matchedVoice = voices.find((v) => {
      const name = v.name.toLowerCase();
      const lang = v.lang.toLowerCase();
      const isVi = lang.includes('vi') || name.includes('vietnam');
      if (!isVi) return false;
      if (voiceObj.gender === 'male') return name.includes('nam') || name.includes('male') || name.includes('dung') || name.includes('an');
      if (voiceObj.gender === 'female') return name.includes('hoaimy') || name.includes('female') || name.includes('linh') || name.includes('google');
      return true;
    });

    if (!matchedVoice) {
      matchedVoice = voices.find((v) => v.lang.toLowerCase().includes('vi') || v.name.toLowerCase().includes('vietnam'));
    }

    let idx = 0;
    const speakNext = () => {
      if (idx >= sentences.length) {
        setIsNarrating(false);
        setActiveSpeechSentence('');
        return;
      }

      const text = sentences[idx];
      setActiveSpeechSentence(text);

      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = 'vi-VN';
      utterance.rate = speechRate;
      utterance.pitch = voiceObj.pitch || 1.0;
      if (matchedVoice) utterance.voice = matchedVoice;

      utterance.onend = () => {
        idx++;
        speakNext();
      };
      utterance.onerror = () => {
        setIsNarrating(false);
        setActiveSpeechSentence('');
      };

      window.speechSynthesis.speak(utterance);
    };

    speakNext();
  };

  useEffect(() => {
    getStoredSettings().then((saved) => {
      if (saved) {
        setSettings({
          fontSize: saved.fontSize || 18,
          lineHeight: saved.lineHeight || 1.8,
          fontFamily: saved.fontFamily || 'serif',
          theme: saved.theme || 'dark',
          letterSpacing: saved.letterSpacing || 0
        });
      }
    });
  }, []);

  // Parse EPUB chapters from stored Blob and sanitize Vietnamese diacritics
  useEffect(() => {
    let isMounted = true;
    async function loadEpubChapters() {
      setLoading(true);
      try {
        if (!book.epubBlob) {
          throw new Error('Không tìm thấy dữ liệu file sách');
        }
        const zip = await JSZip.loadAsync(book.epubBlob);
        const chapterFiles = Object.keys(zip.files)
          .filter(name => name.startsWith('OEBPS/Text/chapter_') && name.endsWith('.xhtml'))
          .sort((a, b) => {
            const numA = parseInt(a.match(/chapter_(\d+)/)?.[1] || '0', 10);
            const numB = parseInt(b.match(/chapter_(\d+)/)?.[1] || '0', 10);
            return numA - numB;
          });

        // Load embedded illustrations from zip to offline Blob URLs
        const imageFiles = Object.keys(zip.files).filter(name => name.startsWith('OEBPS/Images/'));
        const imageMap = new Map<string, string>();
        for (const imgPath of imageFiles) {
          const imgBlob = await zip.file(imgPath)?.async('blob');
          if (imgBlob) {
            const url = URL.createObjectURL(imgBlob);
            const fileName = imgPath.split('/').pop()!;
            imageMap.set(`../Images/${fileName}`, url);
            imageMap.set(`Images/${fileName}`, url);
            imageMap.set(fileName, url);
          }
        }

        const loadedChapters: ChapterContent[] = [];
        for (const file of chapterFiles) {
          const xhtml = await zip.file(file)?.async('text');
          if (xhtml) {
            const parser = new DOMParser();
            const doc = parser.parseFromString(xhtml, 'application/xhtml+xml');
            let rawTitle = doc.querySelector('.chapter-title')?.textContent?.trim() || 
                           doc.querySelector('title')?.textContent?.trim() || 
                           'Chương';

            // Clean title of dislodged diacritics
            const title = sanitizeVietnameseText(rawTitle);

            // Clean duplicate titles inside body
            doc.querySelectorAll('.chapter-title, .novel-breadcrumb').forEach(el => el.remove());

            // Replace image sources with offline blob URLs
            doc.querySelectorAll('img').forEach(img => {
              const src = img.getAttribute('src');
              if (src && imageMap.has(src)) {
                img.setAttribute('src', imageMap.get(src)!);
              }
            });

            const rawBodyHtml = doc.querySelector('.chapter-content')?.innerHTML || doc.body.innerHTML;
            // Sanitize Vietnamese HTML: fixes "thấ´y bầ`u trời vùng đầ`m lầ`y" -> "thấy bầu trời vùng đầm lầy"
            const bodyHtml = sanitizeVietnameseHtml(rawBodyHtml);

            loadedChapters.push({ title, html: bodyHtml });
          }
        }

        if (isMounted) {
          setChapters(loadedChapters);
          setLoading(false);
        }
      } catch (err: any) {
        console.error('Failed to unpack EPUB for offline reader:', err);
        if (isMounted) {
          setLoading(false);
        }
      }
    }

    loadEpubChapters();
    return () => {
      isMounted = false;
    };
  }, [book]);

  // Save read progress
  const handleChapterChange = (newIndex: number) => {
    if (newIndex < 0 || newIndex >= chapters.length) return;
    stopNarration();
    setCurrentIndex(newIndex);
    const progressPercent = Math.round(((newIndex + 1) / chapters.length) * 100);
    db.books.update(book.id, {
      lastReadChapterIndex: newIndex,
      lastReadChapterTitle: chapters[newIndex]?.title || '',
      lastReadProgressPercent: progressPercent
    }).catch(() => {});
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSettingChange = (newSettings: Partial<ReaderSettings>) => {
    const updated = { ...settings, ...newSettings };
    setSettings(updated);
    saveStoredSettings(updated);
  };

  // Export / Download EPUB to Device
  const handleExportEpub = async () => {
    if (!book.epubBlob) return;
    const fileName = sanitizeFileName(book.title, '.epub');

    if (navigator.share && navigator.canShare) {
      try {
        const file = new File([book.epubBlob], fileName, { type: 'application/epub+zip' });
        if (navigator.canShare({ files: [file] })) {
          await navigator.share({
            files: [file],
            title: book.title,
            text: `Sách EPUB: ${book.title} - ${book.author}`
          });
          return;
        }
      } catch {
        // Fallback to standard download
      }
    }

    // Standard Direct Download
    downloadBlobSafely(book.epubBlob, book.title, '.epub');
  };

  const currentThemeClasses = {
    dark: 'bg-slate-950 text-slate-100',
    light: 'bg-[#fafafa] text-slate-900',
    sepia: 'bg-[#f5edd6] text-[#4a3b2c]',
    oled: 'bg-[#000000] text-slate-200'
  }[settings.theme];

  const activeFont = FONT_MAP[settings.fontFamily] || FONT_MAP.serif;

  return (
    <div className={`min-h-screen flex flex-col transition-colors duration-200 ${currentThemeClasses}`}>
      {/* Top Reading Navigation Bar (iOS Safe Area Top) */}
      <header className="sticky top-0 z-40 backdrop-blur-md bg-opacity-95 border-b border-white/10 px-4 py-3 flex items-center justify-between pt-safe">
        <div className="flex items-center space-x-2">
          <button
            onClick={() => {
              stopNarration();
              onBack();
            }}
            className="p-2 -ml-2 rounded-full hover:bg-white/10 active:scale-95 transition"
            aria-label="Quay lại"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="max-w-[200px] sm:max-w-xs truncate">
            <h2 className="text-sm font-semibold truncate">{book.title}</h2>
            <p className="text-xs opacity-60 truncate">
              Chương {currentIndex + 1}/{chapters.length || 1}: {chapters[currentIndex]?.title}
            </p>
          </div>
        </div>

        <div className="flex items-center space-x-1">
          {/* VieNeu-TTS Voice Narration Toggle Button */}
          <button
            onClick={() => {
              setShowAudioBar(!showAudioBar);
              setShowSettings(false);
              setShowToc(false);
            }}
            className={`p-2 rounded-full hover:bg-white/10 active:scale-95 transition ${
              showAudioBar ? 'text-purple-400 bg-purple-500/20' : isNarrating ? 'text-purple-400 animate-pulse' : ''
            }`}
            title="Nghe đọc giọng AI VieNeu-TTS"
          >
            <Headphones className="w-5 h-5" />
          </button>

          <button
            onClick={() => {
              setShowToc(!showToc);
              setShowSettings(false);
              setShowAudioBar(false);
            }}
            className="p-2 rounded-full hover:bg-white/10 active:scale-95 transition"
            title="Mục lục"
          >
            <List className="w-5 h-5" />
          </button>

          <button
            onClick={() => {
              setShowSettings(!showSettings);
              setShowToc(false);
              setShowAudioBar(false);
            }}
            className={`p-2 rounded-full hover:bg-white/10 active:scale-95 transition ${showSettings ? 'text-indigo-400 bg-white/10' : ''}`}
            title="Tuỳ chỉnh font chữ & giao diện"
          >
            <Type className="w-5 h-5" />
          </button>

          <button
            onClick={handleExportEpub}
            className="flex items-center space-x-1 px-3 py-1.5 rounded-lg bg-indigo-600/90 hover:bg-indigo-600 active:scale-95 transition text-white text-xs font-semibold shadow-md shadow-indigo-600/20"
            title="Tải tệp .EPUB về máy"
          >
            <Download className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Tải EPUB</span>
          </button>
        </div>
      </header>

      {/* VieNeu-TTS Audio Player Drawer */}
      {showAudioBar && (
        <div className="p-3 sm:p-4 border-b border-purple-500/20 bg-slate-900/98 backdrop-blur-xl text-slate-100 space-y-3 max-w-2xl w-full mx-auto shadow-2xl">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <span className="p-1.5 rounded-lg bg-purple-500/20 text-purple-300">
                <Volume2 className="w-4 h-4" />
              </span>
              <div>
                <span className="text-xs font-bold text-white flex items-center space-x-1.5">
                  <span>VieNeu-TTS Đọc Chương:</span>
                  <strong className="text-purple-300 truncate max-w-[200px]">
                    {chapters[currentIndex]?.title}
                  </strong>
                </span>
                <p className="text-[10px] text-slate-400">
                  Tự động chuyển câu &amp; điều chỉnh ngữ điệu theo phong cách VieNeu
                </p>
              </div>
            </div>

            <button
              onClick={() => setShowAudioBar(false)}
              className="p-1 rounded-lg text-slate-400 hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Voice selector and play controls */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-slate-950/70 p-2.5 rounded-xl border border-slate-800">
            {/* Play / Stop buttons */}
            <div className="flex items-center space-x-2">
              <button
                type="button"
                onClick={toggleNarration}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center space-x-1.5 transition active:scale-95 ${
                  isNarrating
                    ? 'bg-amber-500 text-slate-950 shadow-md'
                    : 'bg-purple-600 hover:bg-purple-500 text-white shadow-md'
                }`}
              >
                {isNarrating ? (
                  <>
                    <Pause className="w-3.5 h-3.5 fill-current" />
                    <span>Tạm dừng</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                    <span>Đọc chương này</span>
                  </>
                )}
              </button>

              {isNarrating && (
                <button
                  type="button"
                  onClick={stopNarration}
                  className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 transition"
                  title="Dừng hẳn"
                >
                  <Square className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Select VieNeu Voice */}
            <div className="flex items-center space-x-2">
              <span className="text-[11px] text-slate-400 shrink-0">Giọng:</span>
              <select
                value={audioVoiceId}
                onChange={(e) => {
                  setAudioVoiceId(e.target.value);
                  if (isNarrating) {
                    stopNarration();
                  }
                }}
                className="bg-slate-900 border border-slate-700 text-purple-200 text-xs rounded-xl px-2.5 py-1.5 focus:outline-none focus:border-purple-500 font-medium"
              >
                {VIENEU_VOICES.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name} ({v.region})
                  </option>
                ))}
              </select>
            </div>

            {/* Speed selection */}
            <div className="flex items-center space-x-1 self-end sm:self-auto">
              {[0.8, 1.0, 1.15, 1.3].map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => {
                    setSpeechRate(r);
                    if (isNarrating) {
                      stopNarration();
                    }
                  }}
                  className={`px-2 py-0.5 rounded text-[10px] font-semibold transition ${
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

          {/* Active sentence preview */}
          {activeSpeechSentence && (
            <div className="text-[11px] text-purple-300 bg-purple-950/30 p-2 rounded-lg border border-purple-500/20 italic truncate">
              "{activeSpeechSentence}"
            </div>
          )}
        </div>
      )}

      {/* Settings Modal Drawer - Font Selection & Typography */}
      {showSettings && (
        <div className="p-4 sm:p-5 border-b border-white/10 bg-slate-900/98 backdrop-blur-xl text-slate-100 space-y-4 max-w-2xl w-full mx-auto shadow-2xl">
          {/* Font Family Selector (User request: Điều chỉnh font chữ hợp ý) */}
          <div className="space-y-2">
            <label className="text-xs font-bold text-slate-300 flex items-center justify-between">
              <span>Kiểu Font chữ tiếng Việt</span>
              <span className="text-[11px] text-indigo-400 font-normal">Hỗ trợ đầy đủ dấu thanh tiếng Việt</span>
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {Object.entries(FONT_MAP).map(([key, config]) => {
                const isSelected = settings.fontFamily === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => handleSettingChange({ fontFamily: key as any })}
                    className={`p-2.5 rounded-xl border text-left transition active:scale-95 flex flex-col justify-between ${
                      isSelected
                        ? 'bg-indigo-600/20 border-indigo-500 text-white shadow-sm'
                        : 'bg-slate-950/50 border-slate-800 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between w-full">
                      <span className="text-xs font-bold truncate">{config.label.split('(')[0]}</span>
                      {isSelected && <Check className="w-3.5 h-3.5 text-indigo-400 shrink-0" />}
                    </div>
                    <span 
                      className="text-xs opacity-75 mt-1 block truncate" 
                      style={{ fontFamily: config.fontCss }}
                    >
                      Ví dụ chữ: Bầu trời đầm lầy
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Font Size & Line Height */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
            {/* Font Size */}
            <div className="flex items-center justify-between text-xs bg-slate-950/60 p-2.5 rounded-xl border border-slate-800">
              <span className="font-semibold text-slate-300">Cỡ chữ: {settings.fontSize}px</span>
              <div className="flex items-center space-x-1.5">
                <button
                  type="button"
                  onClick={() => handleSettingChange({ fontSize: Math.max(14, settings.fontSize - 2) })}
                  className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 rounded-lg font-bold text-xs active:scale-95 transition"
                >
                  A-
                </button>
                <button
                  type="button"
                  onClick={() => handleSettingChange({ fontSize: Math.min(32, settings.fontSize + 2) })}
                  className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 rounded-lg font-bold text-xs active:scale-95 transition"
                >
                  A+
                </button>
              </div>
            </div>

            {/* Line Height (Khoảng cách dòng giúp dấu thanh không bị đè) */}
            <div className="flex items-center justify-between text-xs bg-slate-950/60 p-2.5 rounded-xl border border-slate-800">
              <span className="font-semibold text-slate-300">Giãn dòng (Dấu rõ nét)</span>
              <div className="flex items-center space-x-1">
                {[1.6, 1.8, 2.0, 2.2].map(lh => (
                  <button
                    key={lh}
                    type="button"
                    onClick={() => handleSettingChange({ lineHeight: lh })}
                    className={`px-2.5 py-1 rounded-lg text-xs font-medium transition ${
                      settings.lineHeight === lh
                        ? 'bg-indigo-600 text-white font-bold'
                        : 'bg-slate-800 text-slate-400 hover:text-white'
                    }`}
                  >
                    {lh}x
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Themes */}
          <div className="flex items-center justify-between text-xs pt-1">
            <span className="font-semibold text-slate-300">Giao diện nền:</span>
            <div className="flex items-center space-x-1.5">
              {[
                { id: 'dark', label: 'Tối', bg: 'bg-slate-900', text: 'text-white' },
                { id: 'oled', label: 'OLED', bg: 'bg-black', text: 'text-white' },
                { id: 'sepia', label: 'Giấy ngà', bg: 'bg-[#f5edd6]', text: 'text-[#4a3b2c]' },
                { id: 'light', label: 'Sáng', bg: 'bg-[#fafafa]', text: 'text-slate-900' }
              ].map(th => (
                <button
                  key={th.id}
                  type="button"
                  onClick={() => handleSettingChange({ theme: th.id as any })}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition border ${
                    settings.theme === th.id
                      ? 'border-indigo-500 ring-2 ring-indigo-500/30'
                      : 'border-slate-800 opacity-80 hover:opacity-100'
                  } ${th.bg} ${th.text}`}
                >
                  {th.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Table of Contents Drawer */}
      {showToc && (
        <div className="fixed inset-y-0 left-0 z-50 w-4/5 max-w-sm bg-slate-950 shadow-2xl p-4 flex flex-col border-r border-slate-800 text-slate-100">
          <div className="flex items-center justify-between pb-3 border-b border-slate-800">
            <h3 className="font-bold text-sm text-white">Mục lục ({chapters.length} chương)</h3>
            <button 
              onClick={() => setShowToc(false)} 
              className="text-xs text-indigo-400 hover:text-indigo-300 font-semibold px-2 py-1 rounded hover:bg-slate-900"
            >
              Đóng
            </button>
          </div>
          <div className="flex-1 overflow-y-auto divide-y divide-slate-900 mt-2">
            {chapters.map((ch, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => {
                  handleChapterChange(idx);
                  setShowToc(false);
                }}
                className={`w-full text-left py-2.5 px-2 text-xs truncate transition flex items-center space-x-2 ${
                  idx === currentIndex 
                    ? 'text-indigo-400 font-bold bg-indigo-950/40 rounded-lg' 
                    : 'text-slate-300 hover:bg-slate-900'
                }`}
              >
                <span className="text-[10px] text-slate-500 font-mono w-6 shrink-0">#{idx + 1}</span>
                <span className="truncate">{ch.title}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Main Reading Content Area */}
      <main className="flex-1 max-w-2xl w-full mx-auto px-5 py-6">
        {loading ? (
          <div className="flex flex-col items-center justify-center min-h-[50vh] space-y-3">
            <div className="w-8 h-8 border-3 border-indigo-500 border-t-transparent rounded-full animate-spin" />
            <p className="text-sm opacity-70">Đang giải nén và làm sạch font chữ tiếng Việt...</p>
          </div>
        ) : chapters.length === 0 ? (
          <div className="text-center py-20">
            <BookOpen className="w-12 h-12 mx-auto text-slate-500 mb-3" />
            <p className="text-sm opacity-70">Chưa có nội dung chương hoặc file đang được tải.</p>
          </div>
        ) : (
          <article className="space-y-6">
            {/* Header info */}
            <div className="text-center pb-4 border-b border-white/10 space-y-1.5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-indigo-400">
                {book.title}
              </div>
              <h1 className="text-xl md:text-2xl font-bold leading-snug">
                {chapters[currentIndex]?.title}
              </h1>
              {book.author && (
                <div className="text-xs opacity-70 font-medium">Tác giả: {book.author}</div>
              )}
            </div>

            {/* Content with selectable Vietnamese font family, size and line height */}
            <div
              style={{
                fontSize: `${settings.fontSize}px`,
                lineHeight: settings.lineHeight,
                fontFamily: activeFont.fontCss,
                letterSpacing: `${settings.letterSpacing || 0}px`,
                textRendering: 'optimizeLegibility'
              }}
              className="prose prose-invert max-w-none space-y-4 select-text leading-relaxed font-normal"
              dangerouslySetInnerHTML={{ __html: chapters[currentIndex]?.html || '' }}
            />
          </article>
        )}
      </main>

      {/* Chapter Navigation Footer (iOS Bottom Bar) */}
      {!loading && chapters.length > 0 && (
        <footer className="sticky bottom-0 backdrop-blur-md bg-opacity-90 border-t border-white/10 px-4 py-3 flex items-center justify-between z-30 pb-safe">
          <button
            onClick={() => handleChapterChange(currentIndex - 1)}
            disabled={currentIndex <= 0}
            className="flex items-center space-x-1 px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 active:scale-95 disabled:opacity-30 disabled:pointer-events-none transition text-xs font-semibold"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Chương trước</span>
          </button>

          <span className="text-xs opacity-75 font-semibold">
            {currentIndex + 1} / {chapters.length}
          </span>

          <button
            onClick={() => handleChapterChange(currentIndex + 1)}
            disabled={currentIndex >= chapters.length - 1}
            className="flex items-center space-x-1 px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 active:scale-95 disabled:opacity-30 disabled:pointer-events-none transition text-xs font-semibold"
          >
            <span>Chương tiếp</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </footer>
      )}
    </div>
  );
};
