import React, { useState } from 'react';
import { Download, Smartphone, Share, PlusSquare, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className="flex items-center space-x-1.5 px-3 py-1.5 bg-emerald-600/90 hover:bg-emerald-500 active:scale-95 text-white rounded-lg text-xs font-semibold transition shadow-md shadow-emerald-600/20"
        title="Cài đặt ứng dụng PWA lên màn hình chính"
      >
        <Download className="w-3.5 h-3.5" />
        <span className="hidden sm:inline">Cài App</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="flex items-center space-x-1.5 px-3 py-1.5 bg-emerald-950/50 border border-emerald-500/40 hover:border-emerald-400 active:scale-95 text-emerald-200 rounded-lg text-xs font-semibold transition shadow-sm"
          title="Hướng dẫn cài đặt PWA trên iPhone / iPad"
        >
          <Smartphone className="w-3.5 h-3.5 text-emerald-400" />
          <span className="hidden sm:inline">Cài iOS</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
            <div className="w-full max-w-sm rounded-2xl bg-slate-900 border border-slate-800 p-5 shadow-2xl space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-2">
                  <div className="w-8 h-8 rounded-lg bg-indigo-600/20 border border-indigo-500/30 flex items-center justify-center text-indigo-400">
                    <Smartphone className="w-4 h-4" />
                  </div>
                  <h3 className="text-sm font-bold text-white">Cài K Reader lên iPhone / iPad</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-3 text-xs text-slate-300 leading-relaxed">
                <div className="flex items-start space-x-2.5 bg-slate-950/70 p-3 rounded-xl border border-slate-800">
                  <Share className="w-4 h-4 text-indigo-400 shrink-0 mt-0.5" />
                  <p>
                    1. Nhấn nút <strong className="text-white">Chia sẻ (Share)</strong> trên thanh công cụ của trình duyệt <strong className="text-white">Safari</strong>.
                  </p>
                </div>
                <div className="flex items-start space-x-2.5 bg-slate-950/70 p-3 rounded-xl border border-slate-800">
                  <PlusSquare className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <p>
                    2. Cuộn xuống và chọn <strong className="text-white">Thêm vào Màn hình chính (Add to Home Screen)</strong>, sau đó nhấn <strong className="text-white">Thêm</strong>.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full rounded-xl bg-indigo-600 hover:bg-indigo-500 py-2.5 text-xs font-bold text-white transition"
              >
                Đã hiểu
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
