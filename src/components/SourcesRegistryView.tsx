import React, { useState } from 'react';
import { SourceStatus, EngineType } from '../types';
import { Search, PlusCircle, Star, Trash2, X, Sparkles, Check, ChevronDown, ChevronUp } from 'lucide-react';
import { usePinnedSources } from '../hooks/usePinnedSources';
import { useCustomSources, CustomSource } from '../hooks/useCustomSources';

interface SourcesRegistryViewProps {
  onSelectDomain?: (domain: string) => void;
  onClose?: () => void;
}

export const SourcesRegistryView: React.FC<SourcesRegistryViewProps> = ({ onSelectDomain, onClose }) => {
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [filterType, setFilterType] = useState<string>('ALL'); // 'ALL' | 'PINNED' | 'CUSTOM' | status
  const [showAddModal, setShowAddModal] = useState<boolean>(false);
  const [showAdvanced, setShowAdvanced] = useState<boolean>(false);

  // New source form states
  const [newSourceName, setNewSourceName] = useState<string>('');
  const [newSourceDomain, setNewSourceDomain] = useState<string>('');
  const [newSourceEngine, setNewSourceEngine] = useState<EngineType>('unified');
  const [newChapterSelector, setNewChapterSelector] = useState<string>('');
  const [newContentSelector, setNewContentSelector] = useState<string>('');
  const [autoPinNew, setAutoPinNew] = useState<boolean>(true);
  const [formError, setFormError] = useState<string | null>(null);
  const [sourceToDelete, setSourceToDelete] = useState<any | null>(null);

  const { pinnedIds, togglePin, isPinned, sortSources } = usePinnedSources();
  const { allSources, customSources, addCustomSource, removeCustomSource } = useCustomSources();

  const statusColors: Record<SourceStatus, { bg: string; text: string }> = {
    FULLY_TESTED: { bg: 'bg-emerald-500/10 border-emerald-500/30', text: 'text-emerald-400' },
    CONTENT_SUPPORTED: { bg: 'bg-blue-500/10 border-blue-500/30', text: 'text-blue-400' },
    METADATA_SUPPORTED: { bg: 'bg-sky-500/10 border-sky-500/30', text: 'text-sky-400' },
    CHAPTER_LIST_SUPPORTED: { bg: 'bg-indigo-500/10 border-indigo-500/30', text: 'text-indigo-400' },
    DISCOVERED: { bg: 'bg-amber-500/10 border-amber-500/30', text: 'text-amber-400' },
    NOT_TESTED: { bg: 'bg-slate-500/10 border-slate-500/30', text: 'text-slate-400' },
    IMAGE_SUPPORTED: { bg: 'bg-purple-500/10 border-purple-500/30', text: 'text-purple-400' },
    LOGIN_REQUIRED: { bg: 'bg-amber-600/10 border-amber-600/30', text: 'text-amber-300' },
    PERMISSION_REQUIRED: { bg: 'bg-rose-500/10 border-rose-500/30', text: 'text-rose-400' },
    BLOCKED: { bg: 'bg-red-500/10 border-red-500/30', text: 'text-red-400' },
    UNSUPPORTED: { bg: 'bg-zinc-500/10 border-zinc-500/30', text: 'text-zinc-400' },
    TEMPORARILY_UNAVAILABLE: { bg: 'bg-orange-500/10 border-orange-500/30', text: 'text-orange-400' }
  };

  const handleAddCustomSource = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSourceDomain.trim()) {
      setFormError('Vui lòng nhập tên miền hoặc liên kết website.');
      return;
    }

    try {
      const created = addCustomSource({
        name: newSourceName.trim(),
        domain: newSourceDomain.trim(),
        engine: newSourceEngine,
        chapterSelector: newChapterSelector.trim() || undefined,
        contentSelector: newContentSelector.trim() || undefined
      });

      if (autoPinNew) {
        togglePin(created.id);
      }

      // Reset form
      setNewSourceName('');
      setNewSourceDomain('');
      setNewChapterSelector('');
      setNewContentSelector('');
      setFormError(null);
      setShowAddModal(false);
    } catch (err: any) {
      setFormError(err.message || 'Lỗi thêm nguồn.');
    }
  };

  // Filter sources
  const filtered = allSources.filter((s) => {
    const isCustom = Boolean('isCustom' in s && (s as any).isCustom);
    const matchesSearch =
      s.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      s.domain.toLowerCase().includes(searchTerm.toLowerCase());

    if (!matchesSearch) return false;

    if (filterType === 'PINNED') return isPinned(s.id);
    if (filterType === 'CUSTOM') return isCustom;
    if (filterType === 'ALL') return true;
    return s.status === filterType;
  });

  // Sort so pinned sources are brought to the very front
  const displaySources = sortSources(filtered);

  return (
    <div className="space-y-3.5">
      {/* Notice about dynamic sources & Star pinning instruction */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between text-xs text-slate-300 gap-2">
        <div className="flex items-center space-x-2">
          <Sparkles className="w-4 h-4 text-indigo-400 shrink-0" />
          <span>
            Hỗ trợ <strong>41 nguồn mặc định</strong> + <strong>tự do nhập thêm nguồn</strong> hoặc dán trực tiếp bất kỳ URL nào để tải.
          </span>
        </div>
        <div className="flex items-center space-x-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowAddModal(true)}
            className="flex items-center space-x-1.5 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-xs font-semibold shadow-md shadow-indigo-600/30 transition active:scale-95"
          >
            <PlusCircle className="w-3.5 h-3.5" />
            <span>Tự nhập nguồn mới</span>
          </button>
        </div>
      </div>

      {/* Modal / Dialog: Thêm nguồn tự nhập */}
      {showAddModal && (
        <div className="bg-slate-900 border-2 border-indigo-500/40 rounded-2xl p-4 space-y-3 shadow-xl">
          <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
            <div className="flex items-center space-x-2">
              <PlusCircle className="w-4 h-4 text-indigo-400" />
              <h4 className="text-xs font-bold text-white uppercase tracking-wider">
                Tự nhập thêm nguồn truyện mới
              </h4>
            </div>
            <button
              onClick={() => {
                setShowAddModal(false);
                setFormError(null);
              }}
              className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <form onSubmit={handleAddCustomSource} className="space-y-3 text-xs">
            {formError && (
              <div className="p-2.5 bg-rose-500/10 border border-rose-500/30 rounded-lg text-rose-300">
                {formError}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="font-semibold text-slate-300">
                  Tên website / nguồn <span className="text-slate-500 font-normal">(tuỳ chọn)</span>
                </label>
                <input
                  type="text"
                  placeholder="Ví dụ: Mê Truyện Chữ, Truyện YY..."
                  value={newSourceName}
                  onChange={(e) => setNewSourceName(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200 focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div className="space-y-1">
                <label className="font-semibold text-slate-300">
                  Tên miền hoặc Liên kết website <span className="text-rose-400">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ví dụ: metruyenchu.com.vn hoặc truyenyy.vip"
                  value={newSourceDomain}
                  onChange={(e) => setNewSourceDomain(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200 focus:outline-none focus:border-indigo-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
              <div className="space-y-1">
                <label className="font-semibold text-slate-300">Cơ chế trích xuất</label>
                <select
                  value={newSourceEngine}
                  onChange={(e) => setNewSourceEngine(e.target.value as EngineType)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-300 focus:outline-none focus:border-indigo-500"
                >
                  <option value="unified">Unified Heuristic (Tự động thích ứng mọi web)</option>
                  <option value="webtoepub">WebToEpub Parser</option>
                  <option value="hako">Hako Engine Parser</option>
                </select>
              </div>

              <div className="pt-4">
                <label className="flex items-center space-x-2 text-slate-300 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={autoPinNew}
                    onChange={(e) => setAutoPinNew(e.target.checked)}
                    className="rounded border-slate-700 text-indigo-600 focus:ring-0 w-4 h-4 bg-slate-950"
                  />
                  <span className="font-medium text-amber-300 flex items-center space-x-1">
                    <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                    <span>Ghim nguồn này lên vị trí đầu tiên</span>
                  </span>
                </label>
              </div>
            </div>

            {/* Toggle Advanced Selectors */}
            <div className="pt-1">
              <button
                type="button"
                onClick={() => setShowAdvanced(!showAdvanced)}
                className="flex items-center space-x-1 text-slate-400 hover:text-indigo-400 text-[11px] font-medium"
              >
                {showAdvanced ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                <span>{showAdvanced ? 'Ẩn bộ chọn CSS nâng cao' : 'Tuỳ chỉnh CSS Selector (dành cho website đặc thù)'}</span>
              </button>

              {showAdvanced && (
                <div className="mt-2 p-3 bg-slate-950/70 border border-slate-800/80 rounded-xl grid grid-cols-1 sm:grid-cols-2 gap-3 text-[11px]">
                  <div className="space-y-1">
                    <span className="text-slate-400 font-medium">Selector danh sách chương (tuỳ chọn)</span>
                    <input
                      type="text"
                      placeholder="Mặc định tự nhận diện (ví dụ: .list-chapter a)"
                      value={newChapterSelector}
                      onChange={(e) => setNewChapterSelector(e.target.value)}
                      className="w-full bg-slate-900 border border-slate-800 rounded-md px-2.5 py-1.5 text-slate-300 font-mono text-[11px]"
                    />
                  </div>
                  <div className="space-y-1">
                    <span className="text-slate-400 font-medium">Selector nội dung chương (tuỳ chọn)</span>
                    <input
                      type="text"
                      placeholder="Mặc định tự nhận diện (ví dụ: #chapter-c, .content)"
                      value={newContentSelector}
                      onChange={(e) => setNewContentSelector(e.target.value)}
                      className="w-full bg-slate-900 border border-slate-800 rounded-md px-2.5 py-1.5 text-slate-300 font-mono text-[11px]"
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center justify-end space-x-2 pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-xs"
              >
                Hủy
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 bg-indigo-600 hover:bg-indigo-500 active:scale-95 text-white font-semibold rounded-lg text-xs shadow-md shadow-indigo-600/30 transition flex items-center space-x-1.5"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Lưu nguồn vào danh sách</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Tìm kiếm nguồn truyện..."
            className="w-full pl-8 pr-3 py-1.5 bg-slate-900 border border-slate-800 rounded-lg text-xs focus:outline-none focus:border-indigo-500 text-slate-200"
          />
        </div>

        <div className="flex items-center space-x-1.5 overflow-x-auto pb-1 sm:pb-0">
          <button
            type="button"
            onClick={() => setFilterType(filterType === 'PINNED' ? 'ALL' : 'PINNED')}
            className={`flex items-center space-x-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition shrink-0 ${
              filterType === 'PINNED'
                ? 'bg-amber-500/20 border-amber-500/50 text-amber-300'
                : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
            }`}
          >
            <Star className={`w-3.5 h-3.5 ${filterType === 'PINNED' ? 'fill-amber-400 text-amber-400' : 'text-slate-400'}`} />
            <span>Ghim ({pinnedIds.length})</span>
          </button>

          {customSources.length > 0 && (
            <button
              type="button"
              onClick={() => setFilterType(filterType === 'CUSTOM' ? 'ALL' : 'CUSTOM')}
              className={`flex items-center space-x-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition shrink-0 ${
                filterType === 'CUSTOM'
                  ? 'bg-purple-500/20 border-purple-500/50 text-purple-300'
                  : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
              }`}
            >
              <Sparkles className="w-3 h-3 text-purple-400" />
              <span>Tự thêm ({customSources.length})</span>
            </button>
          )}

          <select
            value={['PINNED', 'CUSTOM'].includes(filterType) ? 'ALL' : filterType}
            onChange={(e) => setFilterType(e.target.value)}
            className="bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-300 focus:outline-none focus:border-indigo-500"
          >
            <option value="ALL">Tất cả ({allSources.length})</option>
            <option value="FULLY_TESTED">Đã kiểm thử</option>
            <option value="CONTENT_SUPPORTED">Hỗ trợ nội dung</option>
          </select>
        </div>
      </div>

      {/* 5-box horizontal grid: exactly 5 items per row */}
      <div className="grid grid-cols-5 gap-1.5">
        {displaySources.map((src) => {
          const badge = statusColors[src.status] || statusColors.NOT_TESTED;
          const pinned = isPinned(src.id);
          const isCustom = Boolean('isCustom' in src && (src as any).isCustom);

          return (
            <div
              key={src.id}
              role="button"
              tabIndex={0}
              onClick={() => {
                onSelectDomain?.(src.domain);
                onClose?.();
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  onSelectDomain?.(src.domain);
                  onClose?.();
                }
              }}
              title={`${src.name} - ${src.status}${pinned ? ' (Đã ghim lên đầu)' : ''}${isCustom ? ' [Nguồn tự nhập]' : ''}`}
              className={`relative p-1.5 rounded-lg border transition flex flex-col items-center justify-between text-center min-h-[68px] group shadow-sm cursor-pointer select-none active:scale-[0.98] ${
                pinned
                  ? 'bg-amber-950/20 border-amber-500/50 hover:border-amber-400 shadow-amber-500/10'
                  : isCustom
                  ? 'bg-purple-950/20 border-purple-500/40 hover:border-purple-400'
                  : 'bg-slate-900 border-slate-800 hover:border-indigo-500/60'
              }`}
            >
              {/* Header: ID, Delete (if custom) & Star Button */}
              <div className="w-full flex items-center justify-between mb-0.5">
                <span
                  className={`text-[9px] font-bold ${
                    pinned
                      ? 'text-amber-400 font-extrabold'
                      : isCustom
                      ? 'text-purple-400 font-bold'
                      : 'text-slate-500 group-hover:text-indigo-400'
                  }`}
                >
                  #{src.id}
                </span>

                <div className="flex items-center space-x-0.5 -mr-1 -mt-1">
                  {isCustom && (
                    <button
                      type="button"
                      aria-label="Xoá nguồn tự thêm này"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSourceToDelete(src);
                      }}
                      className="p-1 rounded text-slate-500 hover:text-rose-400 transition"
                      title="Xoá nguồn này"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}

                  <button
                    type="button"
                    aria-label={pinned ? `Bỏ ghim ${src.name}` : `Ghim ${src.name} lên đầu`}
                    onClick={(e) => {
                      e.stopPropagation();
                      togglePin(src.id);
                    }}
                    className="p-1 rounded hover:bg-slate-800 active:scale-125 transition"
                  >
                    <Star
                      className={`w-3.5 h-3.5 transition-all ${
                        pinned
                          ? 'fill-amber-400 text-amber-400 drop-shadow-[0_0_4px_rgba(251,191,36,0.5)]'
                          : 'text-slate-600 hover:text-amber-400 hover:fill-amber-400/20'
                      }`}
                    />
                  </button>
                </div>
              </div>

              {/* Source Name */}
              <span className="text-[11px] font-medium text-slate-200 line-clamp-1 leading-tight w-full break-words truncate">
                {src.name.replace(/\.(com|vn|net|me|org|cc|buzz|one|live|eu|cc|co|pages\.dev|id\.vn|com\.vn)$/i, '')}
              </span>

              {/* Footer: Engine Tag & Pinned/Custom indicator */}
              <div className="flex items-center justify-center space-x-1 mt-1">
                {isCustom ? (
                  <span className="text-[7.5px] px-1 py-0.2 rounded bg-purple-500/20 text-purple-300 font-medium border border-purple-500/30">
                    Tự thêm
                  </span>
                ) : (
                  <span className={`text-[8px] px-1 py-0.2 rounded border font-semibold ${badge.bg} ${badge.text}`}>
                    {src.engine === 'hako' ? 'Hako' : 'W2E'}
                  </span>
                )}
                {pinned && (
                  <span className="text-[7.5px] px-1 py-0.2 rounded bg-amber-500/20 text-amber-300 font-medium">
                    Ghim
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {displaySources.length === 0 && (
        <div className="p-8 text-center text-slate-500 text-xs">
          Không tìm thấy nguồn truyện phù hợp. Bạn có thể tự thêm nguồn bằng nút "+ Tự nhập nguồn mới" ở trên!
        </div>
      )}

      {/* In-app confirmation modal for deleting custom source */}
      {sourceToDelete && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-sm w-full p-5 space-y-4 shadow-2xl">
            <div className="flex items-center space-x-3 text-rose-400">
              <div className="p-2.5 bg-rose-500/10 rounded-xl border border-rose-500/20">
                <Trash2 className="w-5 h-5 text-rose-400" />
              </div>
              <div>
                <h3 className="font-bold text-sm text-white">Xoá nguồn tự nhập</h3>
                <p className="text-[11px] text-slate-400">Hành động này không thể hoàn tác</p>
              </div>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed bg-slate-950/60 p-3 rounded-xl border border-slate-800/80">
              Bạn có chắc chắn muốn xoá nguồn tự thêm <strong className="text-white">"{sourceToDelete.name}"</strong> ({sourceToDelete.domain}) không?
            </p>

            <div className="flex items-center justify-end space-x-2 pt-2 border-t border-slate-800/80">
              <button
                type="button"
                onClick={() => setSourceToDelete(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-300 hover:bg-slate-800 transition active:scale-95"
              >
                Hủy bỏ
              </button>

              <button
                type="button"
                onClick={() => {
                  removeCustomSource(sourceToDelete.id);
                  setSourceToDelete(null);
                }}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-500 active:scale-95 text-white transition shadow-lg shadow-rose-600/30 flex items-center space-x-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Xác nhận xoá</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
