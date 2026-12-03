import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Cpu,
  DoorOpen,
  Eraser,
  Fan,
  Flame,
  Lightbulb,
  Link2,
  Link2Off,
  RotateCcw,
  Send,
  Terminal,
  Upload,
  Wind,
} from 'lucide-react';
import { grblEngine } from '../firmware/grblEngine';
import { VirtualSdStore } from '../firmware/sdCardStore';
import { ControllerSnapshot, LaserTraceSegment, UartLogEntry } from '../firmware/types';

interface ControllerBenchProps {
  snapshot: ControllerSnapshot;
  traceSegments: LaserTraceSegment[];
  uartLog: UartLogEntry[];
  speedMultiplier: number;
  sdStore: VirtualSdStore;
  onSdUpdated: () => void;
}

export const ControllerBench: React.FC<ControllerBenchProps> = ({
  snapshot,
  traceSegments,
  uartLog,
  speedMultiplier,
  sdStore,
  onSdUpdated,
}) => {
  const bedCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const logEndRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [cmdInput, setCmdInput] = useState('');
  const [doorOpen, setDoorOpen] = useState(false);

  // Sync door toggle with engine state
  useEffect(() => {
    setDoorOpen(snapshot.state === 'Door');
  }, [snapshot.state]);

  // Auto-scroll UART log
  useEffect(() => {
    logEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [uartLog.length]);

  // Render 2D K40 300x200mm laser bed & Z-axis column
  useEffect(() => {
    const canvas = bedCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const bedW = snapshot.axisSettings.maxTravelX || 300;
    const bedH = snapshot.axisSettings.maxTravelY || 200;
    const padLeft = 28;
    const padTop = 16;
    const padRight = 54;
    const padBottom = 24;
    const plotW = w - padLeft - padRight;
    const plotH = h - padTop - padBottom;
    const scale = Math.min(plotW / bedW, plotH / bedH);
    const ox = padLeft + (plotW - bedW * scale) / 2;
    const oy = padTop + (plotH - bedH * scale) / 2;
    const drawBedW = bedW * scale;
    const drawBedH = bedH * scale;

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#060c14';
    ctx.fillRect(0, 0, w, h);

    // Cabin light glow inside enclosure
    ctx.fillStyle = snapshot.cabinLight ? '#162436' : '#0b131e';
    ctx.fillRect(ox, oy, drawBedW, drawBedH);

    // Honeycomb 20mm grid
    ctx.strokeStyle = snapshot.cabinLight ? '#263a52' : '#162536';
    ctx.lineWidth = 1;
    for (let xMm = 0; xMm <= bedW; xMm += 20) {
      const gx = ox + xMm * scale;
      ctx.beginPath();
      ctx.moveTo(gx, oy);
      ctx.lineTo(gx, oy + drawBedH);
      ctx.stroke();
    }
    for (let yMm = 0; yMm <= bedH; yMm += 20) {
      const gy = oy + drawBedH - yMm * scale;
      ctx.beginPath();
      ctx.moveTo(ox, gy);
      ctx.lineTo(ox + drawBedW, gy);
      ctx.stroke();
    }

    // Bed border
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(ox, oy, drawBedW, drawBedH);

    // WCO Work Origin crosshair
    const wcoPx = ox + snapshot.wco.x * scale;
    const wcoPy = oy + drawBedH - snapshot.wco.y * scale;
    if (wcoPx >= ox && wcoPx <= ox + drawBedW && wcoPy >= oy && wcoPy <= oy + drawBedH) {
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(wcoPx - 8, wcoPy);
      ctx.lineTo(wcoPx + 8, wcoPy);
      ctx.moveTo(wcoPx, wcoPy - 8);
      ctx.lineTo(wcoPx, wcoPy + 8);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Laser burn trace segments
    for (const seg of traceSegments) {
      const x0 = ox + seg.x0 * scale;
      const y0 = oy + drawBedH - seg.y0 * scale;
      const x1 = ox + seg.x1 * scale;
      const y1 = oy + drawBedH - seg.y1 * scale;
      const alpha = 0.35 + seg.powerRatio * 0.65;
      ctx.strokeStyle = `rgba(251, 146, 60, ${alpha.toFixed(2)})`;
      ctx.lineWidth = 1 + seg.powerRatio * 1.4;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
    }

    // Gantry rail + Laser Head
    const headX = ox + snapshot.mpos.x * scale;
    const headY = oy + drawBedH - snapshot.mpos.y * scale;

    // X-bridge gantry bar
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(ox, headY);
    ctx.lineTo(ox + drawBedW, headY);
    ctx.stroke();

    // Laser active beam glow
    if (snapshot.laserOn && snapshot.laserPowerS > 0) {
      ctx.fillStyle = 'rgba(244, 63, 94, 0.35)';
      ctx.beginPath();
      ctx.arc(headX, headY, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fb7185';
      ctx.beginPath();
      ctx.arc(headX, headY, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Nozzle carriage
    ctx.fillStyle = '#22d3ee';
    ctx.strokeStyle = '#083344';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(headX, headY, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Axis captions
    ctx.fillStyle = '#94a3b8';
    ctx.font = '10px ui-monospace, monospace';
    ctx.fillText('0,0', ox - 2, oy + drawBedH + 14);
    ctx.fillText(`${bedW}mm`, ox + drawBedW - 30, oy + drawBedH + 14);
    ctx.fillText(`${bedH}mm`, 2, oy + 10);

    // Z-Axis Column on right
    const zx = ox + drawBedW + 18;
    const zy = oy;
    const zw = 18;
    const zh = drawBedH;
    ctx.fillStyle = '#0f172a';
    ctx.strokeStyle = '#334155';
    ctx.fillRect(zx, zy, zw, zh);
    ctx.strokeRect(zx, zy, zw, zh);

    const zMax = snapshot.axisSettings.maxTravelZ || 50;
    const zNorm = Math.max(0, Math.min(1, -snapshot.mpos.z / zMax));
    const zKnobY = zy + 6 + zNorm * (zh - 12);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(zx + 2, zKnobY - 4, zw - 4, 8);
    ctx.fillStyle = '#cbd5e1';
    ctx.fillText('Z', zx + 6, zy - 4);
    ctx.fillText(`${snapshot.mpos.z.toFixed(1)}`, zx - 2, zy + zh + 14);
  }, [snapshot, traceSegments]);

  const handleUploadGcode = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    sdStore.saveFile(`SD:/${file.name}`, text);
    onSdUpdated();
    e.target.value = '';
  };

  const handleSendManual = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cmdInput.trim()) return;
    grblEngine.sendCommand(cmdInput.trim());
    setCmdInput('');
  };

  return (
    <div className="flex flex-col gap-4 w-full max-w-[540px]">
      {/* Virtual K40 Laser Bed + Telemetry Card */}
      <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-4 shadow-xl">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-cyan-400" />
            <h2 className="text-sm font-semibold tracking-wide text-slate-100">
              K40 Laser Bed &amp; Controller Bench
            </h2>
          </div>
          <div className="flex items-center gap-1.5 text-xs font-mono">
            <span className="text-slate-400">Speed:</span>
            {[1, 2, 5, 10].map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => grblEngine.setSpeedMultiplier(m)}
                className={`rounded px-2 py-0.5 transition-colors cursor-pointer ${
                  speedMultiplier === m
                    ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/50'
                    : 'bg-slate-800 text-slate-400 border border-slate-700 hover:text-slate-200'
                }`}
              >
                {m}x
              </button>
            ))}
          </div>
        </div>

        {/* Bed Canvas */}
        <div className="overflow-hidden rounded-lg border border-slate-800 bg-[#060c14]">
          <canvas ref={bedCanvasRef} width={480} height={245} className="block w-full h-auto" />
        </div>

        {/* Hardware Indicator Strip */}
        <div className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono">
          <div
            className={`flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 ${
              snapshot.cabinLight
                ? 'border-amber-400/50 bg-amber-500/15 text-amber-300'
                : 'border-slate-800 bg-slate-950/60 text-slate-500'
            }`}
          >
            <Lightbulb className="h-3.5 w-3.5" />
            <span>Light {snapshot.cabinLight ? 'ON' : 'OFF'}</span>
          </div>
          <div
            className={`flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 ${
              snapshot.coolant.air
                ? 'border-cyan-400/50 bg-cyan-500/15 text-cyan-300'
                : 'border-slate-800 bg-slate-950/60 text-slate-500'
            }`}
          >
            <Wind className="h-3.5 w-3.5" />
            <span>Air {snapshot.coolant.air ? 'ON' : 'OFF'}</span>
          </div>
          <div
            className={`flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 ${
              snapshot.coolant.exhaust
                ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-300'
                : 'border-slate-800 bg-slate-950/60 text-slate-500'
            }`}
          >
            <Fan className="h-3.5 w-3.5" />
            <span>Exhaust {snapshot.coolant.exhaust ? 'ON' : 'OFF'}</span>
          </div>
          <div
            className={`flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 ${
              snapshot.laserOn
                ? 'border-rose-500/60 bg-rose-500/20 text-rose-300'
                : 'border-slate-800 bg-slate-950/60 text-slate-500'
            }`}
          >
            <Flame className="h-3.5 w-3.5" />
            <span>S={Math.round(snapshot.laserPowerS)}</span>
          </div>
        </div>

        {/* Fault / Hardware Simulation Controls */}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => grblEngine.setConnected(!snapshot.connected)}
            className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium cursor-pointer ${
              snapshot.connected
                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20'
                : 'border-rose-500/40 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20'
            }`}
          >
            {snapshot.connected ? <Link2 className="h-3.5 w-3.5" /> : <Link2Off className="h-3.5 w-3.5" />}
            {snapshot.connected ? 'UART Online' : 'UART Offline'}
          </button>

          <button
            type="button"
            onClick={() =>
              snapshot.state === 'Alarm'
                ? grblEngine.sendCommand('$X')
                : grblEngine.triggerAlarm('Simulated Limit Switch')
            }
            className="inline-flex items-center gap-1.5 rounded-md border border-amber-500/40 bg-amber-500/10 px-2.5 py-1 text-xs font-medium text-amber-300 hover:bg-amber-500/20 cursor-pointer"
          >
            <AlertTriangle className="h-3.5 w-3.5" />
            {snapshot.state === 'Alarm' ? 'Clear Alarm ($X)' : 'Trigger Alarm'}
          </button>

          <button
            type="button"
            onClick={() => grblEngine.triggerDoorOpen(!doorOpen)}
            className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium cursor-pointer ${
              doorOpen
                ? 'border-orange-400/60 bg-orange-500/20 text-orange-200'
                : 'border-slate-700 bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
          >
            <DoorOpen className="h-3.5 w-3.5" />
            {doorOpen ? 'Close Lid' : 'Open Lid'}
          </button>

          <button
            type="button"
            onClick={() => grblEngine.clearTrace()}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs font-medium text-slate-300 hover:bg-slate-700 cursor-pointer"
          >
            <Eraser className="h-3.5 w-3.5" />
            Clear Burn Trace
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept=".nc,.gcode,.gco,.tap,.ngc,.txt"
            onChange={handleUploadGcode}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="ml-auto inline-flex items-center gap-1.5 rounded-md border border-cyan-500/40 bg-cyan-500/10 px-2.5 py-1 text-xs font-medium text-cyan-300 hover:bg-cyan-500/20 cursor-pointer"
          >
            <Upload className="h-3.5 w-3.5" />
            Upload .NC/.GCODE to SD
          </button>
        </div>

        {/* Controller Firmware Profile & grblHAL Boot Cache Controls */}
        {(() => {
          const cacheStale =
            snapshot.bootCache.ready &&
            (snapshot.bootCache.param22 !== snapshot.axisSettings.homingMask22 ||
              snapshot.bootCache.param44 !== snapshot.axisSettings.homeCycle44 ||
              snapshot.bootCache.param45 !== snapshot.axisSettings.homeCycle45 ||
              snapshot.bootCache.param46 !== snapshot.axisSettings.homeCycle46);
          return (
            <div className="mt-3 rounded-lg border border-slate-800 bg-slate-950/75 p-2.5 text-xs space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Cpu className="h-3.5 w-3.5 text-cyan-400" />
                  <span className="font-semibold text-slate-200">Controller FW:</span>
                  {(['grblHAL', 'FluidNC'] as const).map((fw) => (
                    <button
                      key={fw}
                      type="button"
                      onClick={() => grblEngine.setControllerFlavor(fw)}
                      className={`rounded px-2 py-0.5 font-mono text-[11px] border cursor-pointer transition-colors ${
                        snapshot.controllerFlavor === fw
                          ? 'border-cyan-400/60 bg-cyan-500/20 text-cyan-200 font-semibold'
                          : 'border-slate-700 bg-slate-900 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {fw}
                    </button>
                  ))}
                </div>
                <span className="text-[11px] text-amber-300/90">
                  Classic Grbl: Not guaranteed
                </span>
              </div>

              {/* Common Controller Parameter (shared by both grblHAL & FluidNC) */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 pt-2 font-mono text-[11px]">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-slate-300 font-sans font-medium">
                    Common (grblHAL &amp; FluidNC):
                  </span>
                  <span className="text-slate-400">$32 Laser Mode</span>
                  {([true, false] as const).map((enabled) => (
                    <button
                      key={`p32-${enabled ? 1 : 0}`}
                      type="button"
                      onClick={() => grblEngine.setLaserMode32(enabled)}
                      className={`rounded px-2 py-0.5 border cursor-pointer transition-colors ${
                        snapshot.axisSettings.laserMode === enabled
                          ? enabled
                            ? 'border-emerald-500/70 bg-emerald-500/20 text-emerald-200 font-semibold'
                            : 'border-amber-500/70 bg-amber-500/20 text-amber-200 font-semibold'
                          : 'border-slate-700 bg-slate-900 text-slate-400 hover:text-slate-200'
                      }`}
                      title={
                        enabled
                          ? '$32=1: Laser Mode ON (JOB & Material Test entry allowed)'
                          : '$32=0: Laser Mode OFF (blocks JOB & Material Test entry with LASER MODE REQUIRED popup)'
                      }
                    >
                      $32={enabled ? 1 : 0} ({enabled ? 'ON' : 'OFF'})
                    </button>
                  ))}
                </div>
                <span
                  className={
                    snapshot.axisSettings.laserMode
                      ? 'text-emerald-400'
                      : 'text-amber-300 font-semibold'
                  }
                >
                  {snapshot.axisSettings.laserMode
                    ? 'JOB / MAT. TEST: Allowed'
                    : 'JOB / MAT. TEST: Blocked ($32 != 1)'}
                </span>
              </div>

              {snapshot.controllerFlavor === 'grblHAL' ? (
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 pt-2 font-mono text-[11px]">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-slate-400">$22:</span>
                    {[3, 1, 0].map((v) => (
                      <button
                        key={`p22-${v}`}
                        type="button"
                        onClick={() => grblEngine.setControllerGrblParam(22, v)}
                        className={`rounded px-1.5 py-0.5 border cursor-pointer ${
                          snapshot.axisSettings.homingMask22 === v
                            ? 'border-emerald-500/60 bg-emerald-500/20 text-emerald-200'
                            : 'border-slate-700 bg-slate-900 text-slate-400 hover:text-slate-200'
                        }`}
                        title={
                          v === 3
                            ? '$22=3: Homing + Single-axis enabled'
                            : v === 1
                              ? '$22=1: Single-axis disabled (shows MAIN popup)'
                              : '$22=0: Homing disabled (shows MAIN popup)'
                        }
                      >
                        ={v}
                      </button>
                    ))}

                    <span className="ml-1 text-slate-400">$44:</span>
                    {[3, 1, 4, 0].map((v) => (
                      <button
                        key={`p44-${v}`}
                        type="button"
                        onClick={() => grblEngine.setControllerGrblParam(44, v)}
                        className={`rounded px-1.5 py-0.5 border cursor-pointer ${
                          snapshot.axisSettings.homeCycle44 === v
                            ? 'border-emerald-500/60 bg-emerald-500/20 text-emerald-200'
                            : 'border-slate-700 bg-slate-900 text-slate-400 hover:text-slate-200'
                        }`}
                        title={
                          v === 3
                            ? '$44=3: Pass 1 = XY (HOME XY visible)'
                            : `$44=${v}: Pass 1 != XY (hides HOME XY only)`
                        }
                      >
                        ={v}
                      </button>
                    ))}

                    <span className="text-slate-500">
                      $45–46:{snapshot.axisSettings.homeCycle45}/{snapshot.axisSettings.homeCycle46}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => grblEngine.startBootSequence('Manual TFT Reboot')}
                    className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-sans font-medium cursor-pointer ${
                      cacheStale
                        ? 'border-amber-400/70 bg-amber-500/20 text-amber-200 animate-pulse'
                        : 'border-slate-700 bg-slate-800 text-slate-300 hover:text-white'
                    }`}
                    title="Re-reads $22 and $44-$46 into TFT boot cache without modifying controller EEPROM"
                  >
                    <RotateCcw className="h-3 w-3" />
                    {cacheStale ? 'Reboot TFT (Sync Cache)' : 'Reboot TFT'}
                  </button>
                </div>
              ) : (
                <div className="border-t border-slate-800/80 pt-1.5 text-[11px] text-slate-400">
                  Auto-detected via <span className="font-mono text-cyan-300">$I</span>: Boot queries{' '}
                  <span className="font-mono text-cyan-300">$110–$132, $30, $32, $I</span> (skips{' '}
                  <span className="font-mono">$22, $44–$46</span>) and <span className="font-mono text-cyan-300">HOME XY</span> sends{' '}
                  <span className="font-mono text-cyan-300">$HXY</span>.
                </div>
              )}

              {snapshot.controllerFlavor === 'grblHAL' && (
                <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono text-slate-500">
                  <span>
                    TFT Boot Cache:{' '}
                    {snapshot.bootCache.ready
                      ? `$32=${snapshot.bootCache.param32 ? 1 : 0} $22=${snapshot.bootCache.param22} $44=${snapshot.bootCache.param44} $45=${snapshot.bootCache.param45} $46=${snapshot.bootCache.param46}`
                      : `Reading (${snapshot.bootCache.readCount}/${snapshot.bootCache.totalSteps})...`}
                  </span>
                  <span>Auto-detected via $I · No auto-write</span>
                </div>
              )}
            </div>
          );
        })()}
      </div>

      {/* UART TX / RX Serial Monitor */}
      <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-4 shadow-xl">
        <div className="mb-2 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Terminal className="h-4 w-4 text-cyan-400" />
            <h3 className="text-sm font-semibold text-slate-100">
              grblHAL / FluidNC UART Console
            </h3>
          </div>
          <button
            type="button"
            onClick={() => grblEngine.clearUartLog()}
            className="text-[11px] font-mono text-slate-400 hover:text-slate-200 cursor-pointer"
          >
            Clear Log
          </button>
        </div>

        <div className="h-40 overflow-y-auto rounded-lg border border-slate-800 bg-slate-950 p-2.5 font-mono text-[11px] leading-relaxed">
          {uartLog.map((entry) => (
            <div key={entry.id} className="flex gap-2">
              <span className="shrink-0 text-slate-600">{entry.ts}</span>
              <span
                className={`shrink-0 font-bold ${
                  entry.dir === 'TX'
                    ? 'text-cyan-400'
                    : entry.dir === 'RX'
                      ? 'text-emerald-400'
                      : 'text-amber-400'
                }`}
              >
                {entry.dir}
              </span>
              <span className="break-all text-slate-200">{entry.text}</span>
            </div>
          ))}
          <div ref={logEndRef} />
        </div>

        <form onSubmit={handleSendManual} className="mt-2.5 flex gap-2">
          <input
            type="text"
            value={cmdInput}
            onChange={(e) => setCmdInput(e.target.value)}
            placeholder="Send GRBL command (e.g. $H, $G, $32=1, $32=0, M3 S100)"
            className="flex-1 rounded-md border border-slate-700 bg-slate-950 px-3 py-1.5 font-mono text-xs text-slate-100 placeholder-slate-500 focus:border-cyan-500 focus:outline-none"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1 rounded-md bg-cyan-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-cyan-500 cursor-pointer"
          >
            <Send className="h-3.5 w-3.5" />
            Send
          </button>
        </form>
      </div>
    </div>
  );
};
