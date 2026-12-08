import React, { useState, useEffect } from 'react';
import { 
  BookMarked, 
  Search, 
  Trash2, 
  Share2, 
  BookOpen, 
  Clock, 
  HardDrive,
  DownloadCloud,
  Image as ImageIcon,
  Headphones
} from 'lucide-react';
import { SavedBook } from '../types';
import { db, getStorageQuotaEstimate } from '../db';
import { sanitizeFileName } from '../utils/vietnameseSanitizer';
import { generateFallbackBookCover, normalizeCoverToJpeg } from '../utils/coverGenerator';
import { downloadBlobSafely } from '../utils/downloadHelper';

interface LibraryViewProps {
  onOpenBook: (book: SavedBook) => void;
  onSwitchToCollector: () => void;
  onOpenAudioExport?: (book: SavedBook) => void;
}

export const LibraryView: React.FC<LibraryViewProps> = ({ onOpenBook, onSwitchToCollector, onOpenAudioExport }) => {
  const [books, setBooks] = useState<SavedBook[]>([]);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(true);
  const [storageInfo, setStorageInfo] = useState<{ usage: number; quota: number; percent: number; isNearFull: boolean }>({
    usage: 0,
    quota: 0,
    percent: 0,
    isNearFull: false
  });

  const loadBooks = async () => {
    try {
      const allBooks = await db.books.orderBy('createdAt').reverse().toArray();
      setBooks(allBooks);
      const storage = await getStorageQuotaEstimate();
      setStorageInfo(storage);
    } catch (err) {
      console.error('Failed to load books from DB:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadBooks();
  }, []);

  const [bookToDelete, setBookToDelete] = useState<SavedBook | null>(null);
  const [deleting, setDeleting] = useState<boolean>(false);

  const requestDeleteBook = (book: SavedBook, e: React.MouseEvent) => {
    e.stopPropagation();
    setBookToDelete(book);
  };

  const confirmDeleteBook = async () => {
    if (!bookToDelete) return;
    setDeleting(true);
    try {
      await db.books.delete(bookToDelete.id);
      setBookToDelete(null);
      await loadBooks();
    } catch (err) {
      console.error('Failed to delete book from DB:', err);
    } finally {
      setDeleting(false);
    }
  };

  const handleExportEpub = async (book: SavedBook, e: React.MouseEvent) => {
    e.stopPropagation();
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
        // Fallback
      }
    }

    // Safe robust download preventing Chrome "Failed - Network error"
    downloadBlobSafely(book.epubBlob, book.title, '.epub');
  };

  const filteredBooks = books.filter(b => 
    b.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
    b.author.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="space-y-6 pb-24">
      {/* Search and Storage Header */}
      <div className="space-y-3">
        <div className="relative">
          <Search className="w-4 h-4 absolute left-3.5 top-3.5 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Tìm kiếm truyện trong thư viện..."
            className="w-full pl-10 pr-4 py-2.5 bg-slate-900 border border-slate-800 rounded-xl text-sm focus:outline-none focus:border-indigo-500 transition"
          />
        </div>

        {/* Quota Indicator (iOS Safari alert) */}
        {storageInfo.quota > 0 && (
          <div className="flex items-center justify-between text-xs px-2 text-slate-400">
            <span className="flex items-center space-x-1.5">
              <HardDrive className="w-3.5 h-3.5" />
              <span>Dung lượng đã dùng: {Math.round(storageInfo.usage / (1024 * 1024))} MB</span>
            </span>
            {storageInfo.isNearFull && (
              <span className="text-amber-400 font-medium">⚠️ Dung lượng Safari gần đầy</span>
            )}
          </div>
        )}
      </div>

      {/* Book List */}
      {loading ? (
        <div className="text-center py-20 text-slate-400 text-sm">Đang tải thư viện sách...</div>
      ) : filteredBooks.length === 0 ? (
        <div className="text-center py-16 px-4 bg-slate-900/50 rounded-2xl border border-slate-800/80 space-y-4">
          <BookMarked className="w-12 h-12 mx-auto text-slate-600" />
          <div className="space-y-1">
            <h3 className="font-semibold text-base">Thư viện trống</h3>
            <p className="text-xs text-slate-400 max-w-sm mx-auto">
              Chưa có sách nào được tải. Dán liên kết truyện từ 41 nguồn để tạo file EPUB và lưu offline.
            </p>
          </div>
          <button
            onClick={onSwitchToCollector}
            className="inline-flex items-center space-x-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-500 active:scale-95 text-white rounded-lg text-xs font-semibold shadow-lg shadow-indigo-600/30 transition"
          >
            <DownloadCloud className="w-4 h-4" />
            <span>Tải truyện ngay</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {filteredBooks.map((book) => (
            <div
              key={book.id}
              onClick={() => onOpenBook(book)}
              className="bg-slate-900/80 border border-slate-800 hover:border-indigo-500/50 active:scale-[0.99] rounded-xl p-3 flex space-x-3 transition cursor-pointer group shadow-sm"
            >
              {/* Cover thumbnail */}
              <div className="w-20 h-28 bg-slate-800 rounded-lg overflow-hidden shrink-0 flex items-center justify-center border border-slate-700/50">
                {book.coverUrl ? (
                  <img
                    src={book.coverUrl}
                    alt={book.title}
                    className="w-full h-full object-cover"
                    onError={(e) => {
                      (e.target as HTMLElement).style.display = 'none';
                    }}
                  />
                ) : (
                  <BookOpen className="w-8 h-8 text-slate-500" />
                )}
              </div>

              {/* Book Info */}
              <div className="flex-1 min-w-0 flex flex-col justify-between">
                <div>
                  <h4 className="font-bold text-sm text-slate-100 group-hover:text-indigo-400 transition truncate">
                    {book.title}
                  </h4>
                  <p className="text-xs text-slate-400 truncate mt-0.5">{book.author}</p>
                  <div className="flex items-center space-x-2 mt-2">
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 border border-slate-700">
                      {book.totalChapters} chương
                    </span>
                    <span className="text-[10px] uppercase font-semibold text-indigo-400">
                      {book.engine}
                    </span>
                  </div>
                </div>

                {/* Reading Progress */}
                <div className="mt-3 space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] text-slate-400">
                    <span className="truncate max-w-[120px]">
                      {book.lastReadProgressPercent > 0 ? `Đã đọc ${book.lastReadProgressPercent}%` : 'Chưa đọc'}
                    </span>
                    <div className="flex items-center space-x-1 shrink-0">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenAudioExport?.(book);
                        }}
                        className="p-1 text-slate-400 hover:text-purple-400 transition"
                        title="Xuất Audio truyện (.MP3) trọn bộ hoặc theo chương"
                      >
                        <Headphones className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={(e) => handleExportEpub(book, e)}
                        className="p-1 text-slate-400 hover:text-indigo-400 transition"
                        title="Tải / Xuất tệp EPUB"
                      >
                        <Share2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={(e) => requestDeleteBook(book, e)}
                        className="p-1 text-slate-400 hover:text-rose-400 transition"
                        title="Xoá sách này"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="w-full h-1 bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-indigo-500 rounded-full"
                      style={{ width: `${book.lastReadProgressPercent}%` }}
                    />
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* In-App Delete Confirmation Modal (Replaces blocked window.confirm) */}
      {bookToDelete && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-sm w-full p-5 space-y-4 shadow-2xl">
            <div className="flex items-center space-x-3">
              <div className="p-2.5 bg-rose-500/10 rounded-xl border border-rose-500/20 text-rose-400">
                <Trash2 className="w-5 h-5 text-rose-400" />
              </div>
              <div>
                <h3 className="font-bold text-sm text-white">Xoá sách khỏi Thư viện</h3>
                <p className="text-[11px] text-slate-400">Hành động này không thể hoàn tác</p>
              </div>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed bg-slate-950/60 p-3 rounded-xl border border-slate-800/80">
              Bạn có chắc chắn muốn xoá vĩnh viễn cuốn sách <strong className="text-white">"{bookToDelete.title}"</strong> ({bookToDelete.totalChapters} chương) khỏi bộ nhớ máy này không?
            </p>

            <div className="flex items-center justify-end space-x-2 pt-2 border-t border-slate-800/80">
              <button
                type="button"
                onClick={() => setBookToDelete(null)}
                disabled={deleting}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-300 hover:bg-slate-800 transition active:scale-95"
              >
                Hủy bỏ
              </button>

              <button
                type="button"
                onClick={confirmDeleteBook}
                disabled={deleting}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-500 active:scale-95 text-white transition shadow-lg shadow-rose-600/30 flex items-center space-x-1.5"
              >
                {deleting ? (
                  <span>Đang xoá...</span>
                ) : (
                  <>
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Xác nhận xoá</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
