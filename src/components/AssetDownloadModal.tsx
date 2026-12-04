import React, { useState } from 'react';
import { Download, FileImage, X } from 'lucide-react';

interface AssetDownloadModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const ASSET_LIST = [
  { name: '02_B_ExitDis.bmp', desc: 'Exit Button (Disabled with Left Arrow)' },
  { name: '09_B_StartJobDis.bmp', desc: 'Start Job Button (Disabled)' },
  { name: '09_B_EngraveDis.bmp', desc: 'Engrave Button (Disabled)' },
  { name: '09_B_CutDis.bmp', desc: 'Cut Button (Disabled)' },
  { name: '02_B_Exit.bmp', desc: 'Exit Button (Active)' },
  { name: '09_B_StartJob.bmp', desc: 'Start Job Button (Active)' },
  { name: '09_B_Engrave.bmp', desc: 'Engrave Button (Active)' },
  { name: '09_B_Cut.bmp', desc: 'Cut Button (Active)' },
  { name: '00_I_LogoGrblHAL.bmp', desc: 'Official grblHAL Controller Logo' },
  { name: '00_I_LogoFluidNC.bmp', desc: 'Official FluidNC Controller Logo' },
  { name: 'K40Logo.bmp', desc: 'K40 Laser Boot Splash Screen (480x320)' },
  { name: '10_B_PreviewStartDis.bmp', desc: 'Job Preview Start (Disabled)' },
  { name: '10_B_PreviewBackDis.bmp', desc: 'Job Preview Back (Disabled)' },
];

export const AssetDownloadModal: React.FC<AssetDownloadModalProps> = ({ isOpen, onClose }) => {
  const [downloading, setDownloading] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleDownload = async (filename: string) => {
    setDownloading(filename);
    try {
      const res = await fetch(`/bmp/${filename}`);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch {
      window.open(`/bmp/${filename}`, '_blank');
    } finally {
      setDownloading(null);
    }
  };

  const handleDownloadAll = async () => {
    for (const asset of ASSET_LIST) {
      await handleDownload(asset.name);
      await new Promise((r) => setTimeout(r, 200));
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
      <div className="relative w-full max-w-3xl max-h-[90vh] flex flex-col rounded-xl border border-slate-700 bg-slate-900 text-slate-100 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
          <div className="flex items-center gap-2">
            <FileImage className="h-5 w-5 text-cyan-400" />
            <h2 className="text-lg font-bold text-white">Galleria Bitmap (BMP) & Loghi ufficiali</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white transition-colors cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex items-center justify-between bg-slate-950/60 px-6 py-3 border-b border-slate-800/80 text-xs text-slate-400">
          <span>Tutti i file `.bmp` richiesti (inclusi i pulsanti disattivati e loghi controller) sono disponibili per il download immediato.</span>
          <button
            type="button"
            onClick={handleDownloadAll}
            className="inline-flex items-center gap-1.5 rounded bg-cyan-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-cyan-500 transition-colors cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Scarica Tutti i BMP</span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 grid grid-cols-1 md:grid-cols-2 gap-4">
          {ASSET_LIST.map((item) => (
            <div
              key={item.name}
              className="flex items-center justify-between gap-4 rounded-lg border border-slate-800 bg-slate-950/40 p-3.5 hover:border-slate-700 transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="h-12 w-16 shrink-0 rounded bg-black border border-slate-800 flex items-center justify-center overflow-hidden">
                  <img
                    src={`/bmp/${item.name}`}
                    alt={item.name}
                    className="max-h-full max-w-full object-contain"
                    onError={(e) => {
                      (e.currentTarget as HTMLElement).style.display = 'none';
                    }}
                  />
                </div>
                <div className="min-w-0">
                  <p className="font-mono text-xs font-semibold text-cyan-300 truncate">{item.name}</p>
                  <p className="text-[11px] text-slate-400 truncate">{item.desc}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => handleDownload(item.name)}
                disabled={downloading === item.name}
                className="shrink-0 inline-flex items-center gap-1 rounded border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-cyan-500 hover:bg-slate-700 hover:text-white transition-colors cursor-pointer disabled:opacity-50"
              >
                <Download className="h-3.5 w-3.5 text-cyan-400" />
                <span>{downloading === item.name ? 'Scaricando...' : 'Scarica'}</span>
              </button>
            </div>
          ))}
        </div>

        <div className="border-t border-slate-800 px-6 py-4 flex items-center justify-between bg-slate-950/40 text-xs text-slate-500">
          <span>Percorso locale: <code className="text-slate-400">/public/bmp/*.bmp</code></span>
          <button
            type="button"
            onClick={onClose}
            className="rounded bg-slate-800 px-4 py-1.5 font-medium text-slate-300 hover:bg-slate-700 hover:text-white transition-colors cursor-pointer"
          >
            Chiudi
          </button>
        </div>
      </div>
    </div>
  );
};
