import React, { useEffect, useMemo, useState } from 'react';
import { BookOpen, Download, Monitor } from 'lucide-react';
import { ControllerBench } from './components/ControllerBench';
import { TftScreen } from './components/TftScreen';
import { UserGuide } from './components/UserGuide';
import { AssetDownloadModal } from './components/AssetDownloadModal';
import { grblEngine } from './firmware/grblEngine';
import {
  createMaterialTestSettingsFromDefaults,
  DEFAULT_MATERIAL_PARAMS,
} from './firmware/materialTestGenerator';
import { VirtualSdStore } from './firmware/sdCardStore';
import {
  FirmwareSettings,
  FocusData,
  MaterialTestDefaults,
  MaterialTestSettings,
  ScreenId,
} from './firmware/types';

const STORAGE_KEYS = {
  focus: 'biqu_tft35_focus_v1',
  matDefaults: 'biqu_tft35_mat_defaults_v1',
  fwSettings: 'biqu_tft35_fw_settings_v1',
};

const DEFAULT_FOCUS_DATA: FocusData = {
  profile: [
    { calibrated: true, zeroFocusMm: -15.0 },
    { calibrated: false, zeroFocusMm: 0 },
    { calibrated: false, zeroFocusMm: 0 },
  ],
  materialThicknessMm: 3.0,
  thicknessValid: true,
};

const DEFAULT_FW_SETTINGS: FirmwareSettings = {
  jogXPositive: true,
  jogYPositive: true,
  jogZPositive: true,
  sdSerialLogEnabled: true,
  sdTestMatJobEnabled: true,
  forceHomingDebugEnabled: false,
};

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (raw) return JSON.parse(raw) as T;
  } catch {
    // ignore storage errors
  }
  return fallback;
}

export function App() {
  const sdStore = useMemo(() => new VirtualSdStore(), []);
  const [, setSdTick] = useState(0);

  const [snapshot, setSnapshot] = useState(() => grblEngine.getSnapshot());
  const [jobProgress, setJobProgress] = useState(() => grblEngine.getJobProgress());
  const [traceSegments, setTraceSegments] = useState(() => grblEngine.getTraceSegments());
  const [uartLog, setUartLog] = useState(() => grblEngine.getUartLog());
  const [speedMultiplier, setSpeedMultiplier] = useState(() => grblEngine.getSpeedMultiplier());

  const [workspaceView, setWorkspaceView] = useState<'bench' | 'guide'>('bench');
  const [screenStack, setScreenStack] = useState<ScreenId[]>(['main']);
  const [main2Active, setMain2Active] = useState<boolean>(false);
  const [navigationSignal, setNavigationSignal] = useState<number>(0);
  const [isAssetModalOpen, setIsAssetModalOpen] = useState<boolean>(false);

  const [focusData, setFocusData] = useState<FocusData>(() =>
    loadJson(STORAGE_KEYS.focus, DEFAULT_FOCUS_DATA)
  );
  const [materialDefaults, setMaterialDefaults] = useState<MaterialTestDefaults>(() =>
    loadJson(STORAGE_KEYS.matDefaults, DEFAULT_MATERIAL_PARAMS)
  );
  const [materialSettings, setMaterialSettings] = useState<MaterialTestSettings>(() =>
    createMaterialTestSettingsFromDefaults(
      loadJson(STORAGE_KEYS.matDefaults, DEFAULT_MATERIAL_PARAMS),
      false,
      5
    )
  );
  const [firmwareSettings, setFirmwareSettings] = useState<FirmwareSettings>(() =>
    loadJson(STORAGE_KEYS.fwSettings, DEFAULT_FW_SETTINGS)
  );

  useEffect(() => {
    return grblEngine.subscribe(() => {
      setSnapshot(grblEngine.getSnapshot());
      setJobProgress(grblEngine.getJobProgress());
      setTraceSegments(grblEngine.getTraceSegments());
      setUartLog(grblEngine.getUartLog());
      setSpeedMultiplier(grblEngine.getSpeedMultiplier());
    });
  }, []);

  const updateFocusData = (next: FocusData) => {
    setFocusData(next);
    try {
      localStorage.setItem(STORAGE_KEYS.focus, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const updateMaterialDefaults = (next: MaterialTestDefaults) => {
    setMaterialDefaults(next);
    try {
      localStorage.setItem(STORAGE_KEYS.matDefaults, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const updateFirmwareSettings = (next: FirmwareSettings) => {
    setFirmwareSettings(next);
    try {
      localStorage.setItem(STORAGE_KEYS.fwSettings, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const handleNavigateScreen = (screen: ScreenId, options?: { main2?: boolean }) => {
    if (options?.main2 !== undefined) {
      setMain2Active(options.main2);
    }
    if (screen === 'main') {
      setScreenStack(['main']);
    } else if (screen === 'materialParameters' || screen === 'materialDefaults') {
      setScreenStack(['main', 'materialTest', screen]);
    } else if (screen === 'lensSetup' || screen === 'thickness') {
      setScreenStack(['main', 'focus', screen]);
    } else if (screen === 'debugTools') {
      setScreenStack(['main', 'settings', 'advancedSetup']);
    } else if (screen === 'jogDirections' || screen === 'xyzDiagnostics') {
      setScreenStack(['main', 'settings', 'advancedSetup', screen]);
    } else {
      setScreenStack(['main', screen]);
    }
    setNavigationSignal((n) => n + 1);
  };

  const currentScreen = screenStack[screenStack.length - 1] ?? 'main';

  const statusTone = !snapshot.connected
    ? 'text-rose-300'
    : snapshot.state === 'Alarm'
      ? 'text-rose-300'
      : snapshot.state === 'Run' || snapshot.state === 'Jog'
        ? 'text-cyan-300'
        : snapshot.state === 'Hold' || snapshot.state === 'Door'
          ? 'text-amber-300'
          : 'text-emerald-300';

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="border-b border-slate-800/80 bg-slate-900/80 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-4 py-3 sm:px-6">
          <span className="text-base sm:text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0">
            K40 Laser Simulator
          </span>

          <nav className="flex items-center gap-6 text-sm font-medium whitespace-nowrap shrink-0">
            <button
              type="button"
              onClick={() => setWorkspaceView('bench')}
              className={`inline-flex items-center gap-1.5 border-b-2 py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                workspaceView === 'bench'
                  ? 'border-cyan-400 text-white'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              <Monitor className="h-3.5 w-3.5" />
              <span>Simulator Bench</span>
            </button>
            <button
              type="button"
              onClick={() => setWorkspaceView('guide')}
              className={`inline-flex items-center gap-1.5 border-b-2 py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                workspaceView === 'guide'
                  ? 'border-cyan-400 text-white'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              <BookOpen className="h-3.5 w-3.5" />
              <span>User Guide (EN)</span>
            </button>
            <button
              type="button"
              onClick={() => setIsAssetModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded border border-cyan-500/40 bg-cyan-500/10 px-3 py-1 text-xs font-semibold text-cyan-300 hover:bg-cyan-500/20 transition-colors cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Galleria BMP (Download)</span>
            </button>
          </nav>

          <div className="hidden md:flex items-center gap-3 text-xs font-mono tabular-nums whitespace-nowrap shrink-0">
            <span className={`font-semibold ${statusTone}`}>
              {snapshot.connected ? snapshot.state.toUpperCase() : 'OFFLINE'}
            </span>
            <span className="text-slate-600" aria-hidden="true">/</span>
            <span className="text-slate-400">
              X:{snapshot.mpos.x.toFixed(1)} Y:{snapshot.mpos.y.toFixed(1)} Z:{snapshot.mpos.z.toFixed(1)}
            </span>
          </div>
        </div>
      </header>

      {workspaceView === 'bench' ? (
        <main className="mx-auto flex max-w-7xl flex-col lg:flex-row items-center lg:items-start justify-center gap-6 px-4 py-6 sm:px-6">
          <div className="w-full max-w-[680px] flex flex-col items-center">
            <TftScreen
              sdStore={sdStore}
              snapshot={snapshot}
              jobProgress={jobProgress}
              firmwareSettings={firmwareSettings}
              onUpdateFirmwareSettings={updateFirmwareSettings}
              focusData={focusData}
              onUpdateFocusData={updateFocusData}
              materialSettings={materialSettings}
              onUpdateMaterialSettings={setMaterialSettings}
              materialDefaults={materialDefaults}
              onUpdateMaterialDefaults={updateMaterialDefaults}
              screenStack={screenStack}
              onPushScreen={(s) => setScreenStack((prev) => [...prev, s])}
              onPopScreen={() =>
                setScreenStack((prev) => (prev.length > 1 ? prev.slice(0, -1) : prev))
              }
              onResetToMain={() => setScreenStack(['main'])}
              main2Active={main2Active}
              onMain2Change={setMain2Active}
              navigationSignal={navigationSignal}
            />
            <p className="mt-3 text-center text-xs text-slate-400 max-w-xl">
              Tip: Tap the <span className="text-cyan-300 font-medium">K40 Logo</span> box on the screen to toggle between{' '}
              <span className="text-slate-200">MAIN 1</span> (Home, Jog, Origin, Light, Focus, Test Laser) and{' '}
              <span className="text-slate-200">MAIN 2</span> (Light, Air/Exhaust, Job, Material Test, Hold, Lock/Unlock).
            </p>
            <p className="mt-1.5 text-center text-xs text-slate-400 max-w-xl">
              Firmware available for <span className="text-slate-200 font-medium">BIQU TFT35 v1.2</span> &amp;{' '}
              <span className="text-slate-200 font-medium">MKS TFT35 v1.0</span> · Download:{' '}
              <a
                href="https://github.com/ennio64/K40_Laser_Simulator"
                target="_blank"
                rel="noopener noreferrer"
                className="text-cyan-400 hover:text-cyan-300 underline underline-offset-2"
              >
                github.com/ennio64/K40_Laser_Simulator
              </a>
            </p>
          </div>

          <ControllerBench
            snapshot={snapshot}
            traceSegments={traceSegments}
            uartLog={uartLog}
            speedMultiplier={speedMultiplier}
            sdStore={sdStore}
            onSdUpdated={() => setSdTick((t) => t + 1)}
          />
        </main>
      ) : (
        <main className="mx-auto grid max-w-7xl grid-cols-1 lg:grid-cols-12 items-start gap-6 px-4 py-6 sm:px-6">
          <div className="lg:col-span-5 lg:sticky lg:top-6 flex flex-col items-center gap-3">
            <TftScreen
              sdStore={sdStore}
              snapshot={snapshot}
              jobProgress={jobProgress}
              firmwareSettings={firmwareSettings}
              onUpdateFirmwareSettings={updateFirmwareSettings}
              focusData={focusData}
              onUpdateFocusData={updateFocusData}
              materialSettings={materialSettings}
              onUpdateMaterialSettings={setMaterialSettings}
              materialDefaults={materialDefaults}
              onUpdateMaterialDefaults={updateMaterialDefaults}
              screenStack={screenStack}
              onPushScreen={(s) => setScreenStack((prev) => [...prev, s])}
              onPopScreen={() =>
                setScreenStack((prev) => (prev.length > 1 ? prev.slice(0, -1) : prev))
              }
              onResetToMain={() => setScreenStack(['main'])}
              main2Active={main2Active}
              onMain2Change={setMain2Active}
              navigationSignal={navigationSignal}
            />
            <div className="w-full rounded-lg border border-slate-800 bg-slate-900/75 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="font-mono tabular-nums text-slate-300">
                Screen: <span className="text-cyan-300">{currentScreen}</span>
                {currentScreen === 'main' ? (main2Active ? ' (MAIN 2)' : ' (MAIN 1)') : ''}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleNavigateScreen('main', { main2: false })}
                  className="rounded border border-slate-700 bg-slate-800 px-2.5 py-1 text-slate-200 hover:bg-slate-700 cursor-pointer"
                >
                  Reset to MAIN 1
                </button>
                <button
                  type="button"
                  onClick={() => setWorkspaceView('bench')}
                  className="rounded border border-cyan-500/40 bg-cyan-500/10 px-2.5 py-1 text-cyan-300 hover:bg-cyan-500/20 cursor-pointer"
                >
                  Open Full Bench
                </button>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7">
            <UserGuide
              currentScreen={currentScreen}
              main2Active={main2Active}
              snapshot={snapshot}
              focusData={focusData}
              materialSettings={materialSettings}
              firmwareSettings={firmwareSettings}
              onNavigateScreen={handleNavigateScreen}
              onSendCommand={(cmd) => grblEngine.sendCommand(cmd)}
            />
          </div>
        </main>
      )}

      <footer className="border-t border-slate-800/80 bg-slate-950/80 py-4 text-center text-xs text-slate-500">
        <span>K40 Laser Controller Simulator</span>
        <span className="mx-2 text-slate-700" aria-hidden="true">·</span>
        <span>
          Firmware for <strong className="text-slate-300 font-medium">BIQU TFT35 v1.2</strong> &amp;{' '}
          <strong className="text-slate-300 font-medium">MKS TFT35 v1.0</strong>:{' '}
          <a
            href="https://github.com/ennio64/K40_Laser_Simulator"
            target="_blank"
            rel="noopener noreferrer"
            className="text-cyan-400 hover:text-cyan-300 underline underline-offset-2"
          >
            github.com/ennio64/K40_Laser_Simulator
          </a>
        </span>
        <span className="mx-2 text-slate-700" aria-hidden="true">·</span>
        <span className="font-semibold text-slate-300 tracking-wide">Credits: ENNIO SESANA 2026</span>
      </footer>

      <AssetDownloadModal isOpen={isAssetModalOpen} onClose={() => setIsAssetModalOpen(false)} />
    </div>
  );
}

export default App;
