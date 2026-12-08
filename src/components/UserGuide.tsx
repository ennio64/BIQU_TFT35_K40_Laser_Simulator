import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Calculator,
  CheckSquare,
  Compass,
  Crosshair,
  FolderOpen,
  Grid3X3,
  Layers,
  Play,
  Search,
  Settings,
  ShieldAlert,
  Sliders,
  Terminal,
  Wind,
  Zap,
} from 'lucide-react';
import {
  ControllerSnapshot,
  FirmwareSettings,
  FocusData,
  MaterialTestSettings,
  ScreenId,
} from '../firmware/types';

export type GuideChapterId =
  | 'overview'
  | 'motion'
  | 'safety'
  | 'laser'
  | 'focus'
  | 'material'
  | 'jobs';

interface UserGuideProps {
  currentScreen: ScreenId;
  main2Active: boolean;
  snapshot: ControllerSnapshot;
  focusData: FocusData;
  materialSettings: MaterialTestSettings;
  firmwareSettings: FirmwareSettings;
  onNavigateScreen: (screen: ScreenId, options?: { main2?: boolean }) => void;
  onSendCommand: (cmd: string) => void;
}

interface SearchItem {
  chapter: GuideChapterId;
  chapterLabel: string;
  title: string;
  keywords: string;
  summary: string;
  screen?: ScreenId;
  main2?: boolean;
}

const CHAPTERS: Array<{ id: GuideChapterId; num: string; title: string; subtitle: string }> = [
  { id: 'overview', num: '01', title: 'Overview & Main Menu', subtitle: 'MAIN 1 / MAIN 2, Coordinates, Lock/Unlock & Stop' },
  { id: 'motion', num: '02', title: 'Homing, Jog & Origin', subtitle: '$H homing, discrete/continuous jog & G92 work zero' },
  { id: 'safety', num: '03', title: 'Air, Exhaust & Interlocks', subtitle: 'M7/M8/M9 coolant control, lighting & lid safety' },
  { id: 'laser', num: '04', title: 'Test Laser Protocol', subtitle: 'Preset S-power, 2.0s fire hold & 5.0s cooldown' },
  { id: 'focus', num: '05', title: 'Auto-Focus & Lenses', subtitle: '3 lens profiles, material thickness & G53 Z move' },
  { id: 'material', num: '06', title: 'Material Test Matrix', subtitle: 'Cut/Engrave matrix, parameters, defaults & monitor' },
  { id: 'jobs', num: '07', title: 'SD Jobs, Settings & G-Code', subtitle: '4-stage job pipeline, debug tools & command table' },
];

const SEARCH_INDEX: SearchItem[] = [
  {
    chapter: 'overview',
    chapterLabel: 'Ch 01 · Overview',
    title: 'MAIN 1 / MAIN 2 Logo Toggle',
    keywords: 'main1 main2 logo box k40 laser switch screen',
    summary: 'Tap the K40 LASER logo panel on the right to switch between MAIN 1 (Setup/Motion) and MAIN 2 (Job/Production).',
    screen: 'main',
    main2: false,
  },
  {
    chapter: 'overview',
    chapterLabel: 'Ch 01 · Overview',
    title: 'MPos vs WPos Coordinate Toggle',
    keywords: 'mpos wpos machine work coordinates origin wco',
    summary: 'Tap the upper-left Coordinates Box on MAIN or JOG to toggle between Machine Coordinates (MPos) and Work Coordinates (WPos).',
    screen: 'main',
  },
  {
    chapter: 'overview',
    chapterLabel: 'Ch 01 · Overview',
    title: 'STOP, HOLD / CYCLE START & UNLOCK / LOCK',
    keywords: 'stop alarm unlock lock blinking hold resume cycle start $x ! ~',
    summary: 'STOP triggers feed hold + laser off (M5) + coolants off (M9). UNLOCK sends $X to clear an Alarm state.',
    screen: 'main',
    main2: true,
  },
  {
    chapter: 'motion',
    chapterLabel: 'Ch 02 · Motion',
    title: 'Homing Screen ($HX, $HY, $H / $HXY, $HZ)',
    keywords: 'home zero x y z xy $h $22 $44 $45 $46 grblhal fluidnc limit switch popup',
    summary: 'Boot caches $22 and $44-$46; $22=3 unlocks HOMING, $44=3 shows HOME XY ($H on grblHAL, $HXY on FluidNC).',
    screen: 'home',
  },
  {
    chapter: 'motion',
    chapterLabel: 'Ch 02 · Motion',
    title: 'Jogging & Step / Continuous Mode',
    keywords: 'move jog step 0.01 0.1 1 continuous $j= arrows x y z',
    summary: 'Move X, Y, Z axes in 0.01 mm, 0.1 mm, or 1.0 mm steps, or hold arrows in Continuous mode for $J= streaming.',
    screen: 'move',
  },
  {
    chapter: 'motion',
    chapterLabel: 'Ch 02 · Motion',
    title: 'Work Origin (G92 X0 Y0 Z0)',
    keywords: 'origin work zero g92 wco wpos offset corner',
    summary: 'Sets current nozzle position as Work Coordinate zero (WPos = 0) without moving the physical machine.',
    screen: 'origin',
  },
  {
    chapter: 'safety',
    chapterLabel: 'Ch 03 · Air & Safety',
    title: 'Air Assist (M7), Fume Exhaust (M8) & Stop (M9)',
    keywords: 'air assist exhaust fume m7 m8 m9 stop coolant relay',
    summary: 'Independently control air nozzle pump and exhaust blower relays, or shut both off with a single tap.',
    screen: 'air',
  },
  {
    chapter: 'safety',
    chapterLabel: 'Ch 03 · Air & Safety',
    title: 'Cabin Light & Lid Door Interlock',
    keywords: 'cabin light door lid interlock safety pause hold',
    summary: 'Opening the lid transitions FluidNC to Door state, suspending motion and cutting the laser until closed.',
    screen: 'main',
  },
  {
    chapter: 'laser',
    chapterLabel: 'Ch 04 · Test Laser',
    title: 'Test Laser Alignment Pulse (5% / 10% / 15%)',
    keywords: 'test laser pulse fire hold 2s cooldown 5s m3 g4 m5 power duration',
    summary: 'Requires selecting both Power and Duration, then holding FIRE for 2.0 seconds; enforces a 5.0-second cooldown.',
    screen: 'laser',
  },
  {
    chapter: 'focus',
    chapterLabel: 'Ch 05 · Auto-Focus',
    title: 'Focus Control, Lens Profiles & Go To Focus',
    keywords: 'focus lens 1 2 3 go to g53 z calibration thickness',
    summary: 'Moves Z automatically to zeroFocusMm - materialThicknessMm using G21 G53 G1 Z... F300.',
    screen: 'focus',
  },
  {
    chapter: 'focus',
    chapterLabel: 'Ch 05 · Auto-Focus',
    title: 'Lens Setup (0.01 / 0.1 / 1.0 mm Z, Set 0 Focus & Test Laser)',
    keywords: 'lens setup calibrate zero focus zup zdown set 0 test laser pulse back',
    summary: 'Fine-jog Z onto your bed reference, trigger Test Laser spot checks directly during calibration, save each lens focal plane, and tap Back.',
    screen: 'lensSetup',
  },
  {
    chapter: 'focus',
    chapterLabel: 'Ch 05 · Auto-Focus',
    title: 'Material Thickness Screen',
    keywords: 'thickness material mm save step 0.1 1.0 back',
    summary: 'Adjust material thickness in 0.1 mm or 1.0 mm increments, save to update the active Z focus offset, and tap Back.',
    screen: 'thickness',
  },
  {
    chapter: 'material',
    chapterLabel: 'Ch 06 · Material Test',
    title: 'Material Test Matrix, Frame & Live Monitor',
    keywords: 'material test cut engrave frame start job monitor gcode confirm abort',
    summary: 'Generates Speed vs Power calibration grids (3x3, 5x5, 7x7), previews frame bounds, and streams live with progress.',
    screen: 'materialTest',
  },
  {
    chapter: 'material',
    chapterLabel: 'Ch 06 · Material Test',
    title: 'Material Parameters & Numeric Keypad',
    keywords: 'parameters speed min max power width height matrix keypad defaults',
    summary: 'Tap anywhere on the matrix grid to edit speed/power bounds, test area dimensions, matrix size, or factory defaults.',
    screen: 'materialParameters',
  },
  {
    chapter: 'jobs',
    chapterLabel: 'Ch 07 · SD Jobs & Settings',
    title: 'SD Job Browser, Preview, Monitor & Abort',
    keywords: 'job sd card browser preview pause resume abort gcode testmat',
    summary: 'Browse SD:/ and SD:/TESTMAT/, inspect bounding-box vector preview, run jobs, and pause or abort safely.',
    screen: 'job',
  },
  {
    chapter: 'jobs',
    chapterLabel: 'Ch 07 · SD Jobs & Settings',
    title: 'Settings, Diagnostics & Advanced Setup',
    keywords: 'settings setup communication flash calibration advanced jog directions force homing reset save gcode log',
    summary: 'Inspect UART link & status stream, machine info, flash usage, axis jog polarity, Force Homing, Save Gcode/Log, or reset Focus.',
    screen: 'settings',
  },
];

export const UserGuide: React.FC<UserGuideProps> = ({
  currentScreen,
  main2Active,
  snapshot,
  focusData,
  materialSettings,
  firmwareSettings,
  onNavigateScreen,
  onSendCommand,
}) => {
  const [activeChapter, setActiveChapter] = useState<GuideChapterId>('overview');
  const [searchQuery, setSearchQuery] = useState('');
  const [checkedSteps, setCheckedSteps] = useState<Record<string, boolean>>({});

  // Interactive Focus Calculator state (initialized from live profile)
  const [calcLens, setCalcLens] = useState<0 | 1 | 2>(0);
  const [calcZeroMm, setCalcZeroMm] = useState<number>(
    focusData.profile[0].calibrated ? focusData.profile[0].zeroFocusMm : -15.0
  );
  const [calcThickMm, setCalcThickMm] = useState<number>(focusData.materialThicknessMm);

  // Interactive Matrix Inspector selected cell
  const [selectedCell, setSelectedCell] = useState<{ r: number; c: number }>({ r: 2, c: 2 });

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return SEARCH_INDEX.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.keywords.toLowerCase().includes(q) ||
        item.summary.toLowerCase().includes(q)
    );
  }, [searchQuery]);

  const toggleStep = (id: string) => {
    setCheckedSteps((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const maxZ = snapshot.axisSettings.maxTravelZ || 50;
  const computedFocusZ = Math.max(-maxZ, Math.min(0, calcZeroMm - calcThickMm));
  const computedGcode = `G21 G53 G1 Z${computedFocusZ.toFixed(3)} F300`;

  const gridN = materialSettings.gridSize;
  const clampedR = Math.min(selectedCell.r, gridN - 1);
  const clampedC = Math.min(selectedCell.c, gridN - 1);
  const cellSpeed = Math.round(
    materialSettings.speedMin +
      ((materialSettings.speedMax - materialSettings.speedMin) * clampedR) /
        Math.max(1, gridN - 1)
  );
  const cellPowerPct = Math.round(
    materialSettings.powerMin +
      ((materialSettings.powerMax - materialSettings.powerMin) * clampedC) /
        Math.max(1, gridN - 1)
  );
  const cellLaserS = Math.round((cellPowerPct * (snapshot.axisSettings.laserMaxS || 1000)) / 100);

  const OpenScreenBtn: React.FC<{
    label: string;
    screen: ScreenId;
    main2?: boolean;
  }> = ({ label, screen, main2 }) => {
    const isCurrent =
      currentScreen === screen && (main2 === undefined || main2 === main2Active);
    return (
      <button
        type="button"
        onClick={() => onNavigateScreen(screen, main2 !== undefined ? { main2 } : undefined)}
        className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
          isCurrent
            ? 'border-cyan-400/60 bg-cyan-500/20 text-cyan-200'
            : 'border-cyan-500/40 bg-cyan-500/10 text-cyan-300 hover:bg-cyan-500/20'
        }`}
      >
        <Play className="h-3 w-3" />
        <span>{isCurrent ? `Viewing ${label}` : `Open ${label} in TFT35`}</span>
      </button>
    );
  };

  return (
    <section className="w-full flex flex-col gap-5">
      {/* Header & Search Bar */}
      <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs text-cyan-400 font-medium">
              <BookOpen className="h-3.5 w-3.5" />
              <span>Interactive Operator Manual · English</span>
            </div>
            <h2 className="mt-1 text-xl sm:text-2xl font-bold tracking-tight text-white">
              K40 Laser Firmware Guide
            </h2>
            <p className="mt-1 text-sm text-slate-400 max-w-2xl">
              Explore every touchscreen menu, laser safety interlock, lens focus workflow, and controller command. Compatible with <strong className="text-slate-200">grblHAL</strong> and <strong className="text-slate-200">FluidNC</strong> (operation with <span className="text-amber-300 font-medium">classic Grbl is not guaranteed</span>).
            </p>
            <p className="mt-1.5 text-xs text-slate-300">
              Firmware available for <strong className="text-white">BIQU TFT35 v1.2</strong> &amp;{' '}
              <strong className="text-white">MKS TFT35 v1.0</strong> — downloadable at{' '}
              <a
                href="https://github.com/ennio64/K40_Laser_Simulator"
                target="_blank"
                rel="noopener noreferrer"
                className="text-cyan-400 hover:text-cyan-300 underline underline-offset-2"
              >
                https://github.com/ennio64/K40_Laser_Simulator
              </a>
            </p>
            <div className="mt-2 inline-flex flex-wrap items-center gap-2 rounded-md border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-[11px] text-amber-200">
              <span className="font-semibold text-emerald-300">Supported: grblHAL &amp; FluidNC</span>
              <span className="text-slate-500">·</span>
              <span>Not guaranteed on classic Grbl (0.9 / 1.1h)</span>
            </div>
          </div>

          <div className="relative w-full sm:w-72 shrink-0">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search screens, G-code ($H, G92...)"
              className="w-full rounded-lg border border-slate-700 bg-slate-950 pl-9 pr-3 py-2 text-xs text-slate-100 placeholder-slate-500 focus:border-cyan-500 focus:outline-none"
            />
          </div>
        </div>

        {/* Instant Search Results */}
        {searchQuery.trim().length > 0 && (
          <div className="mt-4 border-t border-slate-800 pt-4">
            <div className="mb-2 flex items-center justify-between text-xs text-slate-400">
              <span>
                {searchResults.length} matching topic{searchResults.length === 1 ? '' : 's'} for &ldquo;{searchQuery.trim()}&rdquo;
              </span>
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="text-cyan-400 hover:text-cyan-300 cursor-pointer"
              >
                Clear search
              </button>
            </div>
            {searchResults.length === 0 ? (
              <p className="text-xs text-slate-500 py-2">
                No matching sections found. Try searching for &ldquo;focus&rdquo;, &ldquo;G92&rdquo;, &ldquo;material&rdquo;, &ldquo;laser&rdquo;, or &ldquo;alarm&rdquo;.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {searchResults.map((res) => (
                  <button
                    key={res.title}
                    type="button"
                    onClick={() => {
                      setActiveChapter(res.chapter);
                      if (res.screen) {
                        onNavigateScreen(
                          res.screen,
                          res.main2 !== undefined ? { main2: res.main2 } : undefined
                        );
                      }
                      setSearchQuery('');
                    }}
                    className="text-left rounded-lg border border-slate-800 bg-slate-950/70 p-3 hover:border-cyan-500/50 transition-colors cursor-pointer"
                  >
                    <div className="text-[11px] font-medium text-cyan-400">{res.chapterLabel}</div>
                    <div className="mt-0.5 text-sm font-semibold text-white flex items-center justify-between gap-2">
                      <span>{res.title}</span>
                      <ArrowRight className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                    </div>
                    <p className="mt-1 text-xs text-slate-400 line-clamp-2">{res.summary}</p>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Chapter Switcher */}
        <div className="mt-5 flex flex-wrap gap-1.5 border-t border-slate-800 pt-4">
          {CHAPTERS.map((ch) => {
            const active = activeChapter === ch.id;
            return (
              <button
                key={ch.id}
                type="button"
                onClick={() => setActiveChapter(ch.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer border ${
                  active
                    ? 'border-cyan-500/60 bg-cyan-500/15 text-cyan-200'
                    : 'border-slate-800 bg-slate-950/60 text-slate-400 hover:text-slate-200 hover:border-slate-700'
                }`}
              >
                <span className="font-mono text-[11px] mr-1.5 opacity-75">{ch.num}.</span>
                {ch.title}
              </button>
            );
          })}
        </div>
      </div>

      {/* Chapter Content Surface */}
      <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-5 sm:p-6">
        {activeChapter === 'overview' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-800 pb-4">
              <div>
                <div className="text-xs text-slate-400">Chapter 01 · Navigation & Status Bar</div>
                <h3 className="mt-1 text-lg font-bold text-white">
                  Main Interface Architecture (MAIN 1 &amp; MAIN 2)
                </h3>
              </div>
              <div className="flex flex-wrap gap-2">
                <OpenScreenBtn label="MAIN 1" screen="main" main2={false} />
                <OpenScreenBtn label="MAIN 2" screen="main" main2={true} />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-3">
                <h4 className="text-sm font-semibold text-cyan-300 flex items-center gap-2">
                  <Layers className="h-4 w-4" />
                  Persistent Frame Elements
                </h4>
                <dl className="space-y-2.5 text-sm">
                  <div className="border-b border-slate-800/80 pb-2">
                    <dt className="font-semibold text-white">Top Bar · K40 LASER &amp; SETUP</dt>
                    <dd className="text-xs text-slate-400 mt-0.5">
                      Tap the right-side <span className="text-slate-200 font-medium">SETUP</span> gear icon on any screen to open System Settings, UART Communication, Flash Info, or Advanced Setup.
                    </dd>
                  </div>
                  <div className="border-b border-slate-800/80 pb-2">
                    <dt className="font-semibold text-white">Coordinates Box (MPos / WPos Toggle)</dt>
                    <dd className="text-xs text-slate-400 mt-0.5">
                      Displays live X, Y, Z positions at 0.01 mm precision. Tap the box directly on <span className="text-slate-200">MAIN</span> or <span className="text-slate-200">JOG</span> to switch between Machine Coordinates (<code className="text-cyan-300">MPos</code>) and Work Coordinates (<code className="text-cyan-300">WPos = MPos - WCO</code>).
                    </dd>
                  </div>
                  <div className="border-b border-slate-800/80 pb-2">
                    <dt className="font-semibold text-white">K40 Logo Box (MAIN 1 ↔ MAIN 2)</dt>
                    <dd className="text-xs text-slate-400 mt-0.5">
                      Tap the right-hand <span className="text-slate-200 font-medium">K40 Logo</span> panel to flip between setup tools (<span className="text-slate-200">MAIN 1</span>) and production controls (<span className="text-slate-200">MAIN 2</span>).
                    </dd>
                  </div>
                  <div>
                    <dt className="font-semibold text-white">Bottom Status Fascia</dt>
                    <dd className="text-xs text-slate-400 mt-0.5">
                      Reports real-time FluidNC link status (<span className="text-emerald-300">ConnON</span> / <span className="text-rose-300">ConnOFF</span>) and machine state: <code className="text-slate-200">Idle</code>, <code className="text-cyan-300">Run</code>, <code className="text-cyan-300">Jog</code>, <code className="text-amber-300">Hold</code>, <code className="text-rose-300">Alarm</code>, <code className="text-amber-300">Door</code>, or <code className="text-slate-200">Home</code>.
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="space-y-3">
                <h4 className="text-sm font-semibold text-cyan-300 flex items-center gap-2">
                  <ShieldAlert className="h-4 w-4" />
                  Button Map Comparison
                </h4>
                <div className="overflow-x-auto rounded-lg border border-slate-800">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-950 text-slate-400 border-b border-slate-800">
                      <tr>
                        <th className="px-3 py-2 font-medium">Page</th>
                        <th className="px-3 py-2 font-medium">Controls &amp; Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/80 text-slate-300">
                      <tr>
                        <td className="px-3 py-2 font-semibold text-white whitespace-nowrap">MAIN 1</td>
                        <td className="px-3 py-2">
                          <span className="text-cyan-300">Home</span>, <span className="text-cyan-300">Jog</span>, <span className="text-cyan-300">Origin</span>, <span className="text-cyan-300">Cabin Light</span>, <span className="text-cyan-300">Focus</span>, <span className="text-cyan-300">Test Laser</span>, <span className="text-rose-300">STOP</span>
                        </td>
                      </tr>
                      <tr>
                        <td className="px-3 py-2 font-semibold text-white whitespace-nowrap">MAIN 2</td>
                        <td className="px-3 py-2">
                          <span className="text-cyan-300">Cabin Light</span>, <span className="text-cyan-300">Air/Exhaust</span>, <span className="text-cyan-300">JOB</span>, <span className="text-cyan-300">TestMat</span>, <span className="text-amber-300">Hold/Cycle Start</span>, <span className="text-emerald-300">Unlock/Lock</span>, <span className="text-rose-300">STOP</span>
                        </td>
                      </tr>
                      <tr>
                        <td className="px-3 py-2 font-semibold text-rose-300 whitespace-nowrap">STOP</td>
                        <td className="px-3 py-2 font-mono text-[11px]">
                          Sends Feed Hold (!), M5 (laser off), M9 (air/exhaust off), and aborts queued jobs.
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                {/* Interactive First-Boot Checklist */}
                <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3.5 space-y-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-white">
                    <CheckSquare className="h-3.5 w-3.5 text-emerald-400" />
                    <span>Interactive Quick-Start Bench Walkthrough</span>
                  </div>
                  <div className="space-y-1.5 text-xs">
                    {[
                      {
                        id: 's1',
                        text: 'Verify FluidNC UART telemetry link is online',
                        actionLabel: 'Ping (?)',
                        onAction: () => onSendCommand('?'),
                      },
                      {
                        id: 's2',
                        text: 'If machine is in Alarm state, unlock controller ($X) or Home XY',
                        actionLabel: snapshot.state === 'Alarm' ? 'Send $X' : 'Open HOME',
                        onAction: () =>
                          snapshot.state === 'Alarm'
                            ? onSendCommand('$X')
                            : onNavigateScreen('home'),
                      },
                      {
                        id: 's3',
                        text: 'Switch to MAIN 2 to access Material Test & SD Jobs',
                        actionLabel: 'Show MAIN 2',
                        onAction: () => onNavigateScreen('main', { main2: true }),
                      },
                    ].map((step) => (
                      <div
                        key={step.id}
                        className="flex items-center justify-between gap-2 rounded border border-slate-800/90 bg-slate-900/60 px-2.5 py-1.5"
                      >
                        <label className="flex items-center gap-2 cursor-pointer text-slate-300">
                          <input
                            type="checkbox"
                            checked={!!checkedSteps[step.id]}
                            onChange={() => toggleStep(step.id)}
                            className="accent-cyan-500 rounded"
                          />
                          <span className={checkedSteps[step.id] ? 'line-through text-slate-500' : ''}>
                            {step.text}
                          </span>
                        </label>
                        <button
                          type="button"
                          onClick={step.onAction}
                          className="rounded border border-slate-700 bg-slate-800 px-2 py-0.5 text-[11px] font-medium text-cyan-300 hover:bg-slate-700 whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          {step.actionLabel}
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {activeChapter === 'motion' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-800 pb-4">
              <div>
                <div className="text-xs text-slate-400">Chapter 02 · Axes & Coordinates</div>
                <h3 className="mt-1 text-lg font-bold text-white">Homing, Jogging &amp; Work Origin</h3>
              </div>
              <div className="flex flex-wrap gap-2">
                <OpenScreenBtn label="HOME" screen="home" />
                <OpenScreenBtn label="JOG" screen="move" />
                <OpenScreenBtn label="ORIGIN" screen="origin" />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
              <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-4 space-y-2">
                <div className="flex items-center gap-2 text-sm font-semibold text-white">
                  <Compass className="h-4 w-4 text-cyan-400" />
                  <span>1. Home ($H)</span>
                </div>
                <p className="text-slate-400 leading-relaxed">
                  At boot, the TFT queries <code className="text-cyan-300">$110–$132</code>, <code className="text-cyan-300">$30</code>, <code className="text-cyan-300">$32</code>, and <code className="text-cyan-300">$I</code> on all controllers: on <strong className="text-slate-200">grblHAL</strong> it additionally reads and caches <code className="text-slate-200">$22</code> and <code className="text-slate-200">$44–$46</code> (never auto-modifying EEPROM), while on <strong className="text-slate-200">FluidNC</strong> it skips <code className="text-slate-200">$22/$44–$46</code> and uses <code className="text-cyan-300">$HXY</code>.
                </p>
                <ul className="space-y-1 font-mono text-[11px] text-slate-300 pt-1">
                  <li>Zero X / Y / Z → <code className="text-cyan-300">$HX</code>, <code className="text-cyan-300">$HY</code>, <code className="text-cyan-300">$HZ</code></li>
                  <li>Zero XY → <code className="text-cyan-300">$H</code> (grblHAL) / <code className="text-cyan-300">$HXY</code> (FluidNC)</li>
                  <li>grblHAL <code className="text-amber-300">$22 != 3</code> → popup <span className="text-amber-200">&ldquo;CHECK CONTROLLER / Single axis homing not configured&rdquo;</span>, locks HOMING</li>
                  <li>grblHAL <code className="text-amber-300">$44 != 3</code> → hides only HOME XY</li>
                </ul>
              </div>

              <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-4 space-y-2">
                <div className="flex items-center gap-2 text-sm font-semibold text-white">
                  <Sliders className="h-4 w-4 text-cyan-400" />
                  <span>2. Jog Control</span>
                </div>
                <p className="text-slate-400 leading-relaxed">
                  Select precision increments (<span className="font-mono text-slate-200">0.01</span>, <span className="font-mono text-slate-200">0.1</span>, <span className="font-mono text-slate-200">1.0 mm</span>) or switch to <span className="text-cyan-300">Continuous</span> mode.
                </p>
                <ul className="space-y-1 text-slate-300 pt-1">
                  <li>Discrete tap: emits <code className="font-mono text-[11px] text-cyan-300">$J=G91 X/Y/Z... F1200</code></li>
                  <li>Continuous press: streams motion until release, then immediately emits Jog Cancel (<code className="font-mono text-[11px] text-cyan-300">0x85</code>)</li>
                  <li>Invert axis sign anytime in <span className="text-slate-200">Settings → Advanced → Jog Directions</span>.</li>
                </ul>
              </div>

              <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-4 space-y-2">
                <div className="flex items-center gap-2 text-sm font-semibold text-white">
                  <Crosshair className="h-4 w-4 text-amber-400" />
                  <span>3. Work Origin (G92)</span>
                </div>
                <p className="text-slate-400 leading-relaxed">
                  Align the laser beam corner on your workpiece, then zero Work Coordinates (<span className="font-mono text-slate-200">WPos</span>) without changing Machine Coordinates (<span className="font-mono text-slate-200">MPos</span>).
                </p>
                <ul className="space-y-1 font-mono text-[11px] text-slate-300 pt-1">
                  <li>Zero X → <code className="text-amber-300">G92 X0</code></li>
                  <li>Zero Y → <code className="text-amber-300">G92 Y0</code></li>
                  <li>Zero XY → <code className="text-amber-300">G92 X0 Y0</code></li>
                  <li>Zero Z → <code className="text-amber-300">G92 Z0</code></li>
                </ul>
              </div>
            </div>
          </div>
        )}

        {activeChapter === 'safety' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-800 pb-4">
              <div>
                <div className="text-xs text-slate-400">Chapter 03 · Auxiliary Relays &amp; Interlocks</div>
                <h3 className="mt-1 text-lg font-bold text-white">Air Assist, Exhaust &amp; Lid Safety</h3>
              </div>
              <OpenScreenBtn label="AIR / EXHAUST" screen="air" />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 text-sm">
              <div className="space-y-3">
                <h4 className="font-semibold text-white flex items-center gap-2">
                  <Wind className="h-4 w-4 text-cyan-400" />
                  Coolant &amp; Fume Extraction Commands
                </h4>
                <p className="text-xs text-slate-400 leading-relaxed">
                  The <span className="text-slate-200">Air &amp; Exhaust</span> menu toggles two independent FluidNC output relays so you can pressurize the nozzle optics before cutting and run extraction after jobs finish.
                </p>
                <div className="overflow-hidden rounded-lg border border-slate-800 text-xs">
                  <table className="w-full text-left">
                    <thead className="bg-slate-950 text-slate-400 border-b border-slate-800">
                      <tr>
                        <th className="px-3 py-2 font-medium">Control</th>
                        <th className="px-3 py-2 font-medium">Command</th>
                        <th className="px-3 py-2 font-medium">Purpose</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/80 text-slate-300">
                      <tr>
                        <td className="px-3 py-2 font-semibold text-cyan-300">Air Assist</td>
                        <td className="px-3 py-2 font-mono">M7 / M9</td>
                        <td className="px-3 py-2">Keeps smoke off the focal lens and prevents flare-ups.</td>
                      </tr>
                      <tr>
                        <td className="px-3 py-2 font-semibold text-emerald-300">Exhaust Fan</td>
                        <td className="px-3 py-2 font-mono">M8 / M9</td>
                        <td className="px-3 py-2">Extracts combustion fumes from the K40 cabinet.</td>
                      </tr>
                      <tr>
                        <td className="px-3 py-2 font-semibold text-rose-300">Stop Coolants</td>
                        <td className="px-3 py-2 font-mono">M9</td>
                        <td className="px-3 py-2">Immediately shuts off both Air Assist and Exhaust outputs.</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="space-y-3">
                <h4 className="font-semibold text-white flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 text-amber-400" />
                  Machine Safety Interlocks
                </h4>
                <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-4 space-y-2.5 text-xs">
                  <div className="font-semibold text-amber-300">INTERLOCK · Lid Open (Door State)</div>
                  <p className="text-slate-300 leading-relaxed">
                    Opening the K40 lid (try <span className="text-white font-medium">Open Lid</span> on the bench hardware strip) immediately cuts laser emission and places FluidNC into <code className="font-mono text-amber-300">Door</code> state.
                  </p>
                  <p className="text-slate-400">
                    Close the lid and press <span className="text-slate-200 font-medium">Cycle Start</span> (<code className="font-mono text-cyan-300">~</code>) on MAIN 2 to resume safely.
                  </p>
                </div>

                <div className="rounded-lg border border-rose-500/30 bg-rose-500/5 p-4 space-y-2 text-xs">
                  <div className="font-semibold text-rose-300">ALARM STATE · Blinking Lock Button</div>
                  <p className="text-slate-300 leading-relaxed">
                    When a limit switch trips or communication drops, <span className="text-white font-medium">MAIN 2</span> flashes the red/yellow Lock tile. Clear faults via <span className="text-slate-200">UNLOCK ($X)</span> or run a Homing cycle (<span className="text-slate-200">$H</span>).
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}

        {activeChapter === 'laser' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-800 pb-4">
              <div>
                <div className="text-xs text-slate-400">Chapter 04 · Optical Mirror Alignment</div>
                <h3 className="mt-1 text-lg font-bold text-white">Test Laser Two-Stage Arming &amp; Firing</h3>
              </div>
              <OpenScreenBtn label="TEST LASER" screen="laser" />
            </div>

            <div className="rounded-lg border border-rose-500/30 bg-rose-500/5 p-4 text-xs text-slate-300 flex items-start gap-3">
              <Zap className="h-4 w-4 text-rose-400 shrink-0 mt-0.5" />
              <div>
                <div className="font-semibold text-rose-300">SAFETY CRITICAL · CO2 Test Firing</div>
                <p className="mt-1 leading-relaxed text-slate-300">
                  Accidental taps never energize the tube. Both a <strong className="text-white">Power</strong> and a <strong className="text-white">Duration</strong> must be armed first, followed by holding the <strong className="text-white">FIRE</strong> button continuously for <strong className="text-cyan-300">2.0 seconds</strong>.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
              <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-4">
                <div className="text-slate-400">Step 1 · Select Power</div>
                <div className="mt-1 font-semibold text-white">5% · 10% · 15%</div>
                <p className="mt-1.5 text-slate-400 leading-relaxed">
                  Maps directly to FluidNC <code className="font-mono text-cyan-300">S50</code>, <code className="font-mono text-cyan-300">S100</code>, or <code className="font-mono text-cyan-300">S150</code> (assuming default <code className="font-mono">$30=1000</code>). Use 5–10% for thermal paper mirror checks.
                </p>
              </div>
              <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-4">
                <div className="text-slate-400">Step 2 · Select Duration</div>
                <div className="mt-1 font-semibold text-white">0.1 s · 0.5 s · 1.0 s</div>
                <p className="mt-1.5 text-slate-400 leading-relaxed">
                  Emits <code className="font-mono text-cyan-300">M3 S...</code>, dwells with <code className="font-mono text-cyan-300">G4 P0.1/0.5/1.0</code>, then immediately disarms with <code className="font-mono text-cyan-300">M5</code>.
                </p>
              </div>
              <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-4">
                <div className="text-slate-400">Step 3 · Hold &amp; Cooldown</div>
                <div className="mt-1 font-semibold text-white">2.0 s Hold → 5.0 s Lockout</div>
                <p className="mt-1.5 text-slate-400 leading-relaxed">
                  Releasing before 2.0 seconds cancels the pulse. After firing, a mandatory 5.0-second cooldown prevents rapid double-firing.
                </p>
              </div>
            </div>

            <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-4 text-xs text-slate-300 leading-relaxed">
              <strong className="text-white">Context-Aware Return (EXIT):</strong> You can open <span className="text-cyan-300">Test Laser</span> from either <span className="text-slate-100">MAIN 1</span> or the <span className="text-slate-100">TEST LASER</span> button inside <span className="text-slate-100">Lens Setup</span>. Pressing <span className="text-amber-300 font-semibold">EXIT</span> pops back directly to whichever screen opened it.
            </div>
          </div>
        )}

        {activeChapter === 'focus' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-800 pb-4">
              <div>
                <div className="text-xs text-slate-400">Chapter 05 · Z-Axis Focal Calibration</div>
                <h3 className="mt-1 text-lg font-bold text-white">Auto-Focus &amp; Three-Lens Workflow</h3>
              </div>
              <div className="flex flex-wrap gap-2">
                <OpenScreenBtn label="FOCUS" screen="focus" />
                <OpenScreenBtn label="LENS SETUP" screen="lensSetup" />
                <OpenScreenBtn label="THICKNESS" screen="thickness" />
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="space-y-3 text-xs leading-relaxed text-slate-300">
                <h4 className="text-sm font-semibold text-white">Calibration Sequence</h4>
                <ol className="space-y-2.5 list-decimal list-inside">
                  <li>
                    <strong className="text-white">Home Z Axis:</strong> Run <span className="font-mono text-cyan-300">$HZ</span> in <span className="text-slate-100">HOME</span> (or enable <span className="text-slate-100">Force Homing</span> in Debug Tools while bench-testing). Unhomed Z disables Z moves and <span className="text-cyan-300">Go To Focus</span>.
                  </li>
                  <li>
                    <strong className="text-white">Calibrate Each Lens (Lens Setup):</strong> Pick <span className="text-cyan-300">Lens 1 / 2 / 3</span>, select Z jog increment (<span className="font-mono">0.01</span>, <span className="font-mono">0.1</span>, or <span className="font-mono">1.0 mm</span>), use <span className="text-cyan-300 font-semibold">TEST LASER</span> to verify spot size on scrap material (<span className="text-slate-200">EXIT</span> returns right back to <span className="text-slate-100">Lens Setup</span>), press <span className="text-emerald-300 font-semibold">Set 0 Focus</span>, then tap <span className="text-amber-300 font-semibold">Back</span>.
                  </li>
                  <li>
                    <strong className="text-white">Enter Stock Height (Thickness):</strong> Open <span className="text-slate-100">Thickness</span>, step in <span className="font-mono">0.1 mm</span> or <span className="font-mono">1.0 mm</span> increments, tap <span className="text-emerald-300 font-semibold">Save</span>, and tap <span className="text-amber-300 font-semibold">Back</span>.
                  </li>
                  <li>
                    <strong className="text-white">Move Nozzle (Go To Focus):</strong> Select the calibrated lens on the <span className="text-slate-100">Focus</span> page and press <span className="text-amber-300 font-semibold">Go To Focus</span>.
                  </li>
                </ol>
              </div>

              {/* Interactive Focus Formula Sandbox */}
              <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm font-semibold text-white">
                    <Calculator className="h-4 w-4 text-cyan-400" />
                    <span>Interactive Z-Focus Calculator</span>
                  </div>
                  <div className="flex gap-1">
                    {([0, 1, 2] as const).map((idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          setCalcLens(idx);
                          if (focusData.profile[idx].calibrated) {
                            setCalcZeroMm(focusData.profile[idx].zeroFocusMm);
                          }
                        }}
                        className={`px-2 py-0.5 rounded text-[11px] font-mono border cursor-pointer ${
                          calcLens === idx
                            ? 'border-cyan-500/60 bg-cyan-500/20 text-cyan-200'
                            : 'border-slate-700 bg-slate-900 text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        Lens {idx + 1}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2.5 text-xs">
                  <div>
                    <div className="flex justify-between text-slate-300 mb-1">
                      <span>Lens {calcLens + 1} Zero Reference (MPos Z)</span>
                      <span className="font-mono tabular-nums text-cyan-300">{calcZeroMm.toFixed(1)} mm</span>
                    </div>
                    <input
                      type="range"
                      min={-40}
                      max={0}
                      step={0.5}
                      value={calcZeroMm}
                      onChange={(e) => setCalcZeroMm(parseFloat(e.target.value))}
                      className="w-full accent-cyan-400 cursor-pointer"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between text-slate-300 mb-1">
                      <span>Material Thickness</span>
                      <span className="font-mono tabular-nums text-amber-300">{calcThickMm.toFixed(1)} mm</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={25}
                      step={0.5}
                      value={calcThickMm}
                      onChange={(e) => setCalcThickMm(parseFloat(e.target.value))}
                      className="w-full accent-amber-400 cursor-pointer"
                    />
                  </div>
                </div>

                <div className="rounded border border-slate-800 bg-slate-900 p-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-[11px] text-slate-400">
                      Target Z = clamp({calcZeroMm.toFixed(1)} − {calcThickMm.toFixed(1)}, -{maxZ}, 0)
                    </div>
                    <div className="mt-0.5 font-mono text-xs font-semibold text-emerald-300">
                      {computedGcode}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={!(snapshot.homed.z || firmwareSettings.forceHomingDebugEnabled)}
                    onClick={() => onSendCommand(computedGcode)}
                    className={`px-2.5 py-1 rounded text-xs font-semibold border cursor-pointer ${
                      snapshot.homed.z || firmwareSettings.forceHomingDebugEnabled
                        ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                        : 'border-slate-800 bg-slate-950 text-slate-500 cursor-not-allowed'
                    }`}
                  >
                    {snapshot.homed.z || firmwareSettings.forceHomingDebugEnabled
                      ? 'Send Z Move'
                      : 'Home Z First'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {activeChapter === 'material' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-800 pb-4">
              <div>
                <div className="text-xs text-slate-400">Chapter 06 · Speed vs Power Calibration</div>
                <h3 className="mt-1 text-lg font-bold text-white">Material Test Matrix Generator</h3>
              </div>
              <div className="flex flex-wrap gap-2">
                <OpenScreenBtn label="MATERIAL TEST" screen="materialTest" />
                <OpenScreenBtn label="PARAMETERS" screen="materialParameters" />
                <OpenScreenBtn label="DEFAULTS" screen="materialDefaults" />
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="space-y-3 text-xs leading-relaxed text-slate-300">
                <h4 className="text-sm font-semibold text-white flex items-center gap-2">
                  <Grid3X3 className="h-4 w-4 text-cyan-400" />
                  Operating Controls &amp; Pipeline
                </h4>
                <dl className="space-y-2">
                  <div>
                    <dt className="font-semibold text-white">Tap Matrix Grid → Material Parameters</dt>
                    <dd className="text-slate-400">
                      Tapping anywhere on the matrix edits <code className="font-mono text-slate-200">Speed Min/Max</code>, <code className="font-mono text-slate-200">Power Min/Max (%)</code>, physical <code className="font-mono text-slate-200">Width × Height (mm)</code>, and matrix resolution (<span className="text-cyan-300">3×3</span>, <span className="text-cyan-300">5×5</span>, or <span className="text-cyan-300">7×7</span>).
                    </dd>
                  </div>
                  <div>
                    <dt className="font-semibold text-white">CUT vs ENGRAVE Mode (M3 / M4)</dt>
                    <dd className="text-slate-400">
                      CUT squares and the outer perimeter cut use <code className="font-mono text-cyan-300">M3</code>; ENGRAVE hatch fills and axis labels use dynamic <code className="font-mono text-amber-300">M4</code> power and automatically load your saved engrave defaults.
                    </dd>
                  </div>
                  <div>
                    <dt className="font-semibold text-white">FRAME Dry-Run</dt>
                    <dd className="text-slate-400">
                      Traces the outer <span className="font-mono text-slate-200">{materialSettings.widthMm.toFixed(0)}×{materialSettings.heightMm.toFixed(0)} mm</span> footprint at safe low power (<code className="font-mono text-slate-200">M5</code>) before firing and automatically opens the blue <span className="text-sky-300 font-medium">INFO</span> completion popup once the contour finishes.
                    </dd>
                  </div>
                  <div>
                    <dt className="font-semibold text-white">MAIN Entry &amp; START JOB ($32=1 Required)</dt>
                    <dd className="text-slate-400">
                      Requires Laser Mode <code className="font-mono text-cyan-300">$32=1</code>: if <code className="font-mono text-amber-300">$32 != 1</code>, opening <span className="text-amber-300 font-medium">JOB</span> or <span className="text-amber-300 font-medium">MATERIAL TEST</span> from <span className="text-slate-200">MAIN</span> (and starting a job) is blocked with the <code className="font-mono text-amber-200">LASER MODE REQUIRED / Set controller parameter $32=1</code> warning popup. When <code className="font-mono text-cyan-300">$32=1</code>, <span className="text-emerald-300 font-medium">START JOB</span> pre-builds the G-code file, confirms duration, and runs the 7-segment Progress Monitor with <span className="text-rose-300 font-medium">ABORT JOB</span>.
                    </dd>
                  </div>
                </dl>
              </div>

              {/* Interactive Matrix Cell Inspector synced with live materialSettings */}
              <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-4 space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-white">
                    Live Cell Inspector ({gridN}×{gridN} · {materialSettings.engraveMode ? 'ENGRAVE' : 'CUT'})
                  </span>
                  <span className="text-slate-400 font-mono">Click any cell</span>
                </div>

                <div
                  className="grid gap-1.5 mx-auto max-w-[260px]"
                  style={{ gridTemplateColumns: `repeat(${gridN}, minmax(0, 1fr))` }}
                >
                  {Array.from({ length: gridN }).map((_, r) =>
                    Array.from({ length: gridN }).map((__, c) => {
                      const isSel = r === clampedR && c === clampedC;
                      return (
                        <button
                          key={`${r}-${c}`}
                          type="button"
                          onClick={() => setSelectedCell({ r, c })}
                          className={`aspect-square rounded border text-[10px] font-mono tabular-nums transition-colors cursor-pointer ${
                            isSel
                              ? 'border-cyan-400 bg-cyan-500/25 text-white font-bold'
                              : 'border-slate-700 bg-slate-900 text-slate-400 hover:border-slate-500'
                          }`}
                          title={`Row ${r + 1}, Col ${c + 1}`}
                        >
                          {r + 1},{c + 1}
                        </button>
                      );
                    })
                  )}
                </div>

                <div className="grid grid-cols-3 gap-2 rounded border border-slate-800 bg-slate-900 p-2.5 text-center font-mono text-xs tabular-nums">
                  <div>
                    <div className="text-[10px] text-slate-400">Row {clampedR + 1} Feed</div>
                    <div className="font-semibold text-white">{cellSpeed} mm/min</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-400">Col {clampedC + 1} Power</div>
                    <div className="font-semibold text-cyan-300">{cellPowerPct}%</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-400">FluidNC S</div>
                    <div className="font-semibold text-amber-300">S{cellLaserS}</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {activeChapter === 'jobs' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-800 pb-4">
              <div>
                <div className="text-xs text-slate-400">Chapter 07 · SD Execution &amp; System Reference</div>
                <h3 className="mt-1 text-lg font-bold text-white">SD Job Runner, Settings &amp; FluidNC Commands</h3>
              </div>
              <div className="flex flex-wrap gap-2">
                <OpenScreenBtn label="JOB" screen="job" />
                <OpenScreenBtn label="SETTINGS" screen="settings" />
                <OpenScreenBtn label="ADVANCED SETUP" screen="advancedSetup" />
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 text-xs">
              <div className="space-y-3">
                <h4 className="text-sm font-semibold text-white flex items-center gap-2">
                  <FolderOpen className="h-4 w-4 text-cyan-400" />
                  4-Stage SD Job Pipeline
                </h4>
                <ol className="space-y-2 text-slate-300 list-decimal list-inside leading-relaxed">
                  <li>
                    <strong className="text-white">SD Browser:</strong> Browse root <code className="font-mono text-cyan-300">SD:/</code> and <code className="font-mono text-cyan-300">SD:/TESTMAT/</code>, or upload custom <code className="font-mono">.nc / .gcode</code> files directly from your computer via the right-hand bench panel.
                  </li>
                  <li>
                    <strong className="text-white">Vector Geometry Preview:</strong> Automatically parses toolpath bounds (<code className="font-mono">min/max X,Y</code>), line count, and renders rapid (<code className="font-mono">G0</code>) vs laser burn (<code className="font-mono">G1</code>) paths. Press <span className="text-emerald-300 font-semibold">Start</span> → confirm <span className="text-emerald-300 font-semibold">Execute</span>.
                  </li>
                  <li>
                    <strong className="text-white">Live Job Monitor:</strong> Displays active line index, elapsed/remaining timers, <code className="font-mono">MPos</code>, Feed, Laser S, and provides hardware-safe <span className="text-amber-300 font-semibold">Pause / Resume</span> and modal-protected <span className="text-rose-300 font-semibold">Abort</span>.
                  </li>
                  <li>
                    <strong className="text-white">Completion / Error Summary:</strong> Automatically turns off the laser (<code className="font-mono">M5</code>) and reports final completion or cancellation status.
                  </li>
                </ol>

                <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3.5 space-y-1.5">
                  <div className="font-semibold text-white flex items-center gap-2">
                    <Settings className="h-3.5 w-3.5 text-cyan-400" />
                    Settings &amp; Advanced Setup Highlights
                  </div>
                  <p className="text-slate-400 leading-relaxed">
                    Use <span className="text-slate-200">Communication</span> for live UART status reports, and <span className="text-slate-200">Advanced Setup</span> for <span className="text-slate-200">Jog Directions</span>, <span className="text-slate-200">XYZ Diagnostics</span>, <span className="text-cyan-300">Force Homing</span>, <span className="text-slate-200">Reset Focus Data</span>, <span className="text-slate-200">Save Gcode</span>, and <span className="text-slate-200">Save Log</span>.
                  </p>
                </div>
              </div>

              <div className="space-y-3">
                <h4 className="text-sm font-semibold text-white flex items-center gap-2">
                  <Terminal className="h-4 w-4 text-cyan-400" />
                  grblHAL / FluidNC Command Reference (Not guaranteed on Classic Grbl)
                </h4>
                <div className="overflow-hidden rounded-lg border border-slate-800">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-950 text-slate-400 border-b border-slate-800">
                      <tr>
                        <th className="px-3 py-2 font-medium">Command</th>
                        <th className="px-3 py-2 font-medium">Action in Firmware &amp; Simulator</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/80 text-slate-300">
                      {[
                        ['$22, $44-$46', 'Read & cached at boot (grblHAL); never auto-modified'],
                        ['$32=1 / $32=0', 'Laser Mode ($32=1 checked on MAIN before JOB / Material Test & START JOB)'],
                        ['$H / $HXY', 'HOME XY: $H on grblHAL ($44=3), $HXY on FluidNC'],
                        ['$HX / $HY / $HZ', 'Run individual X, Y, or Z homing cycle'],
                        ['$X', 'Unlock Alarm state without re-homing'],
                        ['$J=G91 X10 F1200', 'Jog relative distance (0x85 cancels)'],
                        ['G92 X0 Y0', 'Zero Work Coordinates (updates WCO)'],
                        ['G21 G53 G1 Z-18 F300', 'Absolute machine Z move for lens focus'],
                        ['M3 / M4 S100 / M5', 'M3 Cut & Perimeter · M4 Engrave & Labels · M5 Off'],
                        ['M7 / M8 / M9', 'Air Assist ON / Exhaust ON / Both OFF'],
                        ['? / ! / ~', 'Status Query / Feed Hold / Cycle Start'],
                      ].map(([cmd, desc]) => (
                        <tr key={cmd}>
                          <td className="px-3 py-1.5 font-mono text-[11px] text-cyan-300 whitespace-nowrap">
                            {cmd}
                          </td>
                          <td className="px-3 py-1.5 text-slate-300">{desc}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-slate-500">
        <span>K40 Laser Firmware Documentation</span>
        <span className="font-semibold text-slate-300">Credits: ENNIO SESANA 2026</span>
      </div>
    </section>
  );
};
