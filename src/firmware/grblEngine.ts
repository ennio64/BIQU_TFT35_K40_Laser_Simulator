import {
  AxisSettings,
  BootParamCache,
  ControllerFlavor,
  ControllerSnapshot,
  LaserTraceSegment,
  MachineState,
  UartLogEntry,
  Vec3,
} from './types';

interface MotionTask {
  kind: 'move' | 'dwell' | 'home';
  targetMPos: Vec3;
  feedMmMin: number;
  isJog: boolean;
  isRapid: boolean;
  laserActive: boolean;
  laserPowerS: number;
  dwellRemainingMs: number;
  homeAxes?: { x: boolean; y: boolean; z: boolean };
  onComplete?: () => void;
}

export interface JobProgress {
  active: boolean;
  paused: boolean;
  finished: boolean;
  aborted: boolean;
  error: string | null;
  label: string;
  totalLines: number;
  executedLines: number;
  elapsedSec: number;
  estimatedTotalSec: number;
}

type Listener = () => void;

const MAX_UART_LOG = 250;
const MAX_TRACE_SEGMENTS = 12000;

export class GrblEngine {
  private connected = true;
  private state: MachineState = 'Idle';
  private mpos: Vec3 = { x: 0, y: 0, z: 0 };
  private wco: Vec3 = { x: 0, y: 0, z: 0 };
  private homed = { x: true, y: true, z: true };
  private coolant = { air: false, exhaust: false };
  private cabinLight = false;
  private laserOn = false;
  private laserMode = 5; // 3=M3, 4=M4, 5=M5
  private laserPowerS = 0;
  private modalAbsolute = true;
  private modalUnitScale = 1.0; // 1.0 mm, 25.4 in
  private modalMotion = 0; // 0, 1, 2, 3
  private modalFeed = 600;
  private activeFeed = 0;
  private alarmReason: string | null = null;
  private lastStatusReport = '<Idle|MPos:0.000,0.000,0.000|FS:0,0|WCO:0.000,0.000,0.000>';
  private lastStatusAt = Date.now();
  private speedMultiplier = 1;

  private controllerFlavor: ControllerFlavor = 'grblHAL';

  private axisSettings: AxisSettings = {
    maxFeedX: 3000,
    maxFeedY: 3000,
    maxFeedZ: 600,
    maxTravelX: 300,
    maxTravelY: 200,
    maxTravelZ: 50,
    laserMaxS: 1000,
    laserMode: true,
    homingMask22: 3,
    homeCycle44: 3,
    homeCycle45: 4,
    homeCycle46: 0,
  };

  private bootCache: BootParamCache = {
    booting: true,
    ready: false,
    phase: 'probing',
    detectedFlavor: null,
    firmwareVersion: null,
    readCount: 0,
    totalSteps: 9,
    param30: null,
    param32: null,
    param22: null,
    param44: null,
    param45: null,
    param46: null,
  };
  private bootTimers: number[] = [];

  private queue: MotionTask[] = [];
  private activeTask: MotionTask | null = null;
  private uartLog: UartLogEntry[] = [];
  private nextLogId = 1;
  private traceSegments: LaserTraceSegment[] = [];
  private listeners = new Set<Listener>();

  // Active streaming job state
  private jobLines: string[] = [];
  private jobLineIndex = 0;
  private jobStartedAt = 0;
  private jobPausedAccumMs = 0;
  private jobPauseStartedAt = 0;
  private jobProgress: JobProgress = {
    active: false,
    paused: false,
    finished: false,
    aborted: false,
    error: null,
    label: '',
    totalLines: 0,
    executedLines: 0,
    elapsedSec: 0,
    estimatedTotalSec: 0,
  };

  private tickHandle: number | null = null;
  private lastTickMs = performance.now();

  constructor() {
    this.pushLog('SYS', 'K40 Virtual Controller initialized @ 115200 baud (grblHAL / FluidNC)');
    this.updateStatusReport();
    this.startBootSequence('Power-on boot');
    this.startLoop();
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit(): void {
    this.listeners.forEach((fn) => fn());
  }

  private pushLog(dir: 'TX' | 'RX' | 'SYS', text: string): void {
    const now = new Date();
    const ts = now.toTimeString().slice(0, 8);
    this.uartLog = [
      ...this.uartLog.slice(-(MAX_UART_LOG - 1)),
      { id: this.nextLogId++, ts, dir, text },
    ];
  }

  getUartLog(): UartLogEntry[] {
    return this.uartLog;
  }

  clearUartLog(): void {
    this.uartLog = [];
    this.emit();
  }

  getTraceSegments(): LaserTraceSegment[] {
    return this.traceSegments;
  }

  clearTrace(): void {
    this.traceSegments = [];
    this.emit();
  }

  getJobProgress(): JobProgress {
    return { ...this.jobProgress };
  }

  getSpeedMultiplier(): number {
    return this.speedMultiplier;
  }

  setSpeedMultiplier(mult: number): void {
    this.speedMultiplier = Math.max(1, Math.min(20, mult));
    this.emit();
  }

  getSnapshot(): ControllerSnapshot {
    return {
      connected: this.connected,
      state: this.state,
      mpos: { ...this.mpos },
      wco: { ...this.wco },
      wpos: {
        x: this.mpos.x - this.wco.x,
        y: this.mpos.y - this.wco.y,
        z: this.mpos.z - this.wco.z,
      },
      homed: { ...this.homed },
      coolant: { ...this.coolant },
      cabinLight: this.cabinLight,
      laserOn: this.laserOn && this.state !== 'Hold' && this.state !== 'Door' && this.state !== 'Alarm',
      laserPowerS: this.laserPowerS,
      feedRate: this.state === 'Hold' ? 0 : this.activeFeed,
      axisSettings: { ...this.axisSettings },
      controllerFlavor: this.controllerFlavor,
      bootCache: { ...this.bootCache },
      lastStatusReport: this.lastStatusReport,
      lastStatusAt: this.lastStatusAt,
      snapshotAgeMs: Date.now() - this.lastStatusAt,
      busy: this.activeTask !== null || this.queue.length > 0,
      alarmReason: this.alarmReason,
    };
  }

  private clearBootTimers(): void {
    for (const id of this.bootTimers) {
      window.clearTimeout(id);
    }
    this.bootTimers = [];
  }

  startBootSequence(reason = 'TFT Boot'): void {
    this.clearBootTimers();
    const expectedTotal = this.controllerFlavor === 'grblHAL' ? 13 : 9;
    this.bootCache = {
      booting: true,
      ready: false,
      phase: 'probing',
      detectedFlavor: null,
      firmwareVersion: null,
      readCount: 0,
      totalSteps: expectedTotal,
      param30: null,
      param32: null,
      param22: null,
      param44: null,
      param45: null,
      param46: null,
    };
    this.pushLog('SYS', `${reason}: ControllerMonitor querying $110-$112, $130-$132, $30, $32, $I...`);
    this.emit();

    if (!this.connected) return;

    const baseQueries = ['$110', '$111', '$112', '$130', '$131', '$132', '$30', '$32', '$I'] as const;
    const stepMs = 45;

    baseQueries.forEach((cmd, idx) => {
      this.bootTimers.push(
        window.setTimeout(() => {
          if (!this.connected) return;
          this.sendCommand(cmd);
          if (cmd === '$30') {
            this.bootCache.param30 = this.axisSettings.laserMaxS;
          } else if (cmd === '$32') {
            this.bootCache.param32 = this.axisSettings.laserMode;
          } else if (cmd === '$I') {
            const detected: ControllerFlavor = this.controllerFlavor;
            this.bootCache.detectedFlavor = detected;
            this.bootCache.firmwareVersion =
              detected === 'grblHAL' ? '1.1f.20250101:grblHAL K40' : '3.7f.FluidNC v4.1.1';
          }
          this.bootCache.readCount = idx + 1;

          if (cmd === '$I') {
            const detected = this.controllerFlavor;
            if (detected === 'grblHAL') {
              this.bootCache.phase = 'query_grblhal';
              this.bootCache.totalSteps = 13;
              this.pushLog('SYS', 'Detected grblHAL ($I): continuing boot query for $22, $44-$46...');
              this.emit();

              const grblQueries: Array<'$22' | '$44' | '$45' | '$46'> = ['$22', '$44', '$45', '$46'];
              grblQueries.forEach((gq, gIdx) => {
                this.bootTimers.push(
                  window.setTimeout(() => {
                    if (!this.connected) return;
                    this.sendCommand(gq);
                    if (gq === '$22') this.bootCache.param22 = this.axisSettings.homingMask22;
                    else if (gq === '$44') this.bootCache.param44 = this.axisSettings.homeCycle44;
                    else if (gq === '$45') this.bootCache.param45 = this.axisSettings.homeCycle45;
                    else if (gq === '$46') this.bootCache.param46 = this.axisSettings.homeCycle46;
                    this.bootCache.readCount = 9 + gIdx + 1;
                    if (gIdx === grblQueries.length - 1) {
                      this.bootCache.phase = 'ready';
                      this.bootCache.booting = false;
                      this.bootCache.ready = true;
                      this.pushLog(
                        'SYS',
                        `grblHAL boot cache ready: $32=${this.bootCache.param32 ? 1 : 0} $22=${this.bootCache.param22} $44=${this.bootCache.param44} $45=${this.bootCache.param45} $46=${this.bootCache.param46}`
                      );
                    }
                    this.emit();
                  }, (gIdx + 1) * stepMs)
                );
              });
            } else {
              this.bootCache.phase = 'query_fluidnc';
              this.bootCache.totalSteps = 9;
              this.bootCache.phase = 'ready';
              this.bootCache.booting = false;
              this.bootCache.ready = true;
              this.pushLog(
                'SYS',
                `FluidNC boot cache ready ($32=${this.bootCache.param32 ? 1 : 0}, skips $22/$44-$46, uses $HXY)`
              );
              this.emit();
            }
          } else {
            this.emit();
          }
        }, (idx + 1) * stepMs)
      );
    });
  }

  setControllerFlavor(flavor: ControllerFlavor): void {
    if (this.controllerFlavor === flavor) return;
    this.controllerFlavor = flavor;
    this.pushLog('SYS', `Controller profile switched to ${flavor}`);
    this.startBootSequence(`Switch to ${flavor}`);
  }

  setControllerGrblParam(param: 22 | 44 | 45 | 46, value: number): void {
    const clean = Math.max(0, Math.min(255, Math.round(value)));
    if (param === 22) this.axisSettings.homingMask22 = clean;
    else if (param === 44) this.axisSettings.homeCycle44 = clean;
    else if (param === 45) this.axisSettings.homeCycle45 = clean;
    else if (param === 46) this.axisSettings.homeCycle46 = clean;
    this.pushLog('SYS', `Controller EEPROM updated externally: $${param}=${clean} (TFT cache updates on boot)`);
    this.emit();
  }

  setLaserMode32(enabled: boolean): void {
    if (this.axisSettings.laserMode === enabled) return;
    this.axisSettings.laserMode = enabled;
    this.pushLog('SYS', `Controller $32=${enabled ? 1 : 0} (Laser mode ${enabled ? 'enabled' : 'disabled'})`);
    this.emit();
  }

  setConnected(connected: boolean): void {
    this.connected = connected;
    this.pushLog('SYS', connected ? 'UART Link Connected' : 'UART Link Disconnected');
    if (connected) {
      this.startBootSequence('UART Reconnect');
    } else {
      this.clearBootTimers();
      this.emit();
    }
  }

  triggerAlarm(reason = 'Hard limit / Safety Interlock'): void {
    this.queue = [];
    this.activeTask = null;
    this.laserOn = false;
    this.laserMode = 5;
    this.laserPowerS = 0;
    this.activeFeed = 0;
    this.state = 'Alarm';
    this.alarmReason = reason;
    if (this.jobProgress.active) {
      this.jobProgress.active = false;
      this.jobProgress.aborted = true;
      this.jobProgress.error = reason;
    }
    this.pushLog('RX', `ALARM:1 (${reason})`);
    this.updateStatusReport();
    this.emit();
  }

  triggerDoorOpen(open: boolean): void {
    if (open) {
      this.laserOn = false;
      this.state = 'Door';
      this.pushLog('RX', '[MSG:Enclosure door open]');
    } else if (this.state === 'Door') {
      this.state = this.activeTask ? 'Hold' : 'Idle';
      this.pushLog('RX', '[MSG:Enclosure door closed]');
    }
    this.updateStatusReport();
    this.emit();
  }

  invalidateHoming(): void {
    this.homed = { x: false, y: false, z: false };
    this.pushLog('SYS', 'Homing flags cleared (un-homed)');
    this.emit();
  }

  isBusy(): boolean {
    return this.activeTask !== null || this.queue.length > 0;
  }

  private startLoop(): void {
    const step = (now: number) => {
      const rawDtMs = Math.min(100, Math.max(0, now - this.lastTickMs));
      this.lastTickMs = now;
      const dtMs = rawDtMs * this.speedMultiplier;
      this.tick(dtMs);
      this.tickHandle = requestAnimationFrame(step);
    };
    this.tickHandle = requestAnimationFrame(step);
  }

  dispose(): void {
    if (this.tickHandle !== null) {
      cancelAnimationFrame(this.tickHandle);
      this.tickHandle = null;
    }
  }

  private tick(dtMs: number): void {
    if (!this.connected) return;

    let changed = false;

    // Pump queued G-code job lines smoothly
    if (this.jobProgress.active && !this.jobProgress.paused) {
      this.jobProgress.elapsedSec = Math.max(
        0,
        (Date.now() - this.jobStartedAt - this.jobPausedAccumMs) / 1000
      );
      while (
        this.jobProgress.active &&
        !this.jobProgress.paused &&
        this.queue.length < 16 &&
        this.jobLineIndex < this.jobLines.length
      ) {
        const line = this.jobLines[this.jobLineIndex++];
        this.jobProgress.executedLines = this.jobLineIndex;
        this.sendCommand(line, true);
        changed = true;
      }

      if (
        this.jobLineIndex >= this.jobLines.length &&
        !this.activeTask &&
        this.queue.length === 0 &&
        this.jobProgress.active
      ) {
        this.jobProgress.active = false;
        this.jobProgress.finished = true;
        this.jobProgress.elapsedSec = Math.max(
          0,
          (Date.now() - this.jobStartedAt - this.jobPausedAccumMs) / 1000
        );
        this.pushLog('SYS', `Job finished: ${this.jobProgress.label}`);
        changed = true;
      }
    }

    if (this.state === 'Hold' || this.state === 'Door' || this.state === 'Alarm') {
      if (changed) this.emit();
      return;
    }

    if (!this.activeTask && this.queue.length > 0) {
      this.activeTask = this.queue.shift()!;
      if (this.activeTask.kind === 'home') {
        this.state = 'Home';
      } else if (this.activeTask.isJog) {
        this.state = 'Jog';
      } else {
        this.state = 'Run';
      }
      changed = true;
    }

    if (this.activeTask && dtMs > 0) {
      const task = this.activeTask;
      if (task.kind === 'dwell') {
        task.dwellRemainingMs -= dtMs;
        this.activeFeed = 0;
        if (task.dwellRemainingMs <= 0) {
          task.onComplete?.();
          this.activeTask = null;
        }
        changed = true;
      } else {
        const dx = task.targetMPos.x - this.mpos.x;
        const dy = task.targetMPos.y - this.mpos.y;
        const dz = task.targetMPos.z - this.mpos.z;
        const dist = Math.hypot(dx, dy, dz);
        const speedMmPerSec = Math.max(1, task.feedMmMin / 60);
        const maxStep = speedMmPerSec * (dtMs / 1000);

        if (dist <= maxStep || dist < 0.0005) {
          const prevX = this.mpos.x;
          const prevY = this.mpos.y;
          this.mpos = { ...task.targetMPos };
          if (task.laserActive && task.laserPowerS > 0 && !task.isRapid) {
            this.recordTrace(prevX, prevY, this.mpos.x, this.mpos.y, task.laserPowerS);
          }
          if (task.kind === 'home' && task.homeAxes) {
            if (task.homeAxes.x) this.homed.x = true;
            if (task.homeAxes.y) this.homed.y = true;
            if (task.homeAxes.z) this.homed.z = true;
          }
          task.onComplete?.();
          this.activeTask = null;
          this.activeFeed = 0;
          changed = true;
        } else {
          const ratio = maxStep / dist;
          const prevX = this.mpos.x;
          const prevY = this.mpos.y;
          this.mpos = {
            x: this.mpos.x + dx * ratio,
            y: this.mpos.y + dy * ratio,
            z: this.mpos.z + dz * ratio,
          };
          this.activeFeed = task.feedMmMin;
          if (task.laserActive && task.laserPowerS > 0 && !task.isRapid) {
            this.recordTrace(prevX, prevY, this.mpos.x, this.mpos.y, task.laserPowerS);
          }
          changed = true;
        }
      }
    }

    if (!this.activeTask && this.queue.length === 0) {
      if (this.state === 'Run' || this.state === 'Jog' || this.state === 'Home') {
        this.state = 'Idle';
        this.activeFeed = 0;
        changed = true;
      }
    }

    if (changed) {
      this.updateStatusReport();
      this.emit();
    }
  }

  private recordTrace(x0: number, y0: number, x1: number, y1: number, powerS: number): void {
    if (Math.hypot(x1 - x0, y1 - y0) < 0.01) return;
    const ratio = Math.max(0.05, Math.min(1, powerS / Math.max(1, this.axisSettings.laserMaxS)));
    if (this.traceSegments.length >= MAX_TRACE_SEGMENTS) {
      this.traceSegments = this.traceSegments.slice(-Math.floor(MAX_TRACE_SEGMENTS * 0.75));
    }
    this.traceSegments.push({ x0, y0, x1, y1, powerRatio: ratio });
  }

  private updateStatusReport(): void {
    const m = `${this.mpos.x.toFixed(3)},${this.mpos.y.toFixed(3)},${this.mpos.z.toFixed(3)}`;
    const w = `${this.wco.x.toFixed(3)},${this.wco.y.toFixed(3)},${this.wco.z.toFixed(3)}`;
    const laserEmitting =
      this.laserOn && this.state !== 'Hold' && this.state !== 'Door' && this.state !== 'Alarm';
    const feedOut = this.state === 'Hold' ? 0 : Math.round(this.activeFeed);
    const sOut = laserEmitting ? Math.round(this.laserPowerS) : 0;
    this.lastStatusReport = `<${this.state}|MPos:${m}|FS:${feedOut},${sOut}|WCO:${w}>`;
    this.lastStatusAt = Date.now();
  }

  sendRealtimeByte(byte: number): void {
    if (!this.connected) return;
    if (byte === 0x18) {
      this.pushLog('TX', '<0x18 Soft-Reset>');
      this.queue = [];
      this.activeTask = null;
      this.laserOn = false;
      this.laserMode = 5;
      this.laserPowerS = 0;
      this.coolant = { air: false, exhaust: false };
      this.activeFeed = 0;
      if (this.jobProgress.active) {
        this.jobProgress.active = false;
        this.jobProgress.paused = false;
        this.jobProgress.aborted = true;
      }
      this.state = 'Idle';
      this.alarmReason = null;
      this.pushLog('RX', "Grbl 3.7f ['$' for help] (FluidNC Virtual)");
    } else if (byte === 0x85) {
      this.pushLog('TX', '<0x85 Jog Cancel>');
      this.queue = this.queue.filter((t) => !t.isJog);
      if (this.activeTask?.isJog) {
        this.activeTask = null;
      }
      if (this.state === 'Jog') {
        this.state = 'Idle';
        this.activeFeed = 0;
      }
    } else if (byte === 0x21) {
      // '!'
      this.pushLog('TX', '!');
      if (this.state === 'Run') {
        this.state = 'Hold';
        if (this.jobProgress.active && !this.jobProgress.paused) {
          this.jobProgress.paused = true;
          this.jobPauseStartedAt = Date.now();
        }
      }
    } else if (byte === 0x7e) {
      // '~'
      this.pushLog('TX', '~');
      if (this.state === 'Hold' || this.state === 'Door') {
        this.state = this.activeTask || this.queue.length > 0 ? 'Run' : 'Idle';
        if (this.jobProgress.active && this.jobProgress.paused) {
          this.jobPausedAccumMs += Date.now() - this.jobPauseStartedAt;
          this.jobProgress.paused = false;
        }
      }
    } else if (byte === 0x3f) {
      // '?'
      this.updateStatusReport();
      this.pushLog('RX', this.lastStatusReport);
    }
    this.updateStatusReport();
    this.emit();
  }

  sendCommand(rawCmd: string, quiet = false): void {
    const cmd = rawCmd.trim();
    if (!cmd) return;
    if (!this.connected) {
      this.pushLog('SYS', `TX blocked (disconnected): ${cmd}`);
      this.emit();
      return;
    }

    if (!quiet) {
      this.pushLog('TX', cmd);
    }

    if (cmd === '?') {
      this.updateStatusReport();
      this.pushLog('RX', this.lastStatusReport);
      this.emit();
      return;
    }

    if (cmd === '!') {
      this.sendRealtimeByte(0x21);
      return;
    }
    if (cmd === '~') {
      this.sendRealtimeByte(0x7e);
      return;
    }

    const upper = cmd.toUpperCase();

    if (upper === '$X') {
      this.state = 'Idle';
      this.alarmReason = null;
      this.pushLog('RX', '[MSG:Caution: Unlocked]');
      this.pushLog('RX', 'ok');
      this.updateStatusReport();
      this.emit();
      return;
    }

    if (upper === '$G') {
      const mLaser = this.laserMode === 3 ? 'M3' : this.laserMode === 4 ? 'M4' : 'M5';
      const mCool =
        this.coolant.air && this.coolant.exhaust
          ? 'M7 M8'
          : this.coolant.air
            ? 'M7'
            : this.coolant.exhaust
              ? 'M8'
              : 'M9';
      const gc = `[GC:G${this.modalMotion} G54 G17 ${this.modalUnitScale === 1 ? 'G21' : 'G20'} ${this.modalAbsolute ? 'G90' : 'G91'} G94 ${mLaser} ${mCool} T0 F${Math.round(this.modalFeed)} S${Math.round(this.laserPowerS)}]`;
      this.pushLog('RX', gc);
      this.pushLog('RX', 'ok');
      this.emit();
      return;
    }

    if (upper === '$I') {
      if (this.controllerFlavor === 'grblHAL') {
        this.pushLog('RX', '[VER:1.1f.20250101:grblHAL K40]');
        this.pushLog('RX', '[OPT:VNM,35,254]');
        this.pushLog('RX', '[NEWOPT:ENUMS,RT+,HOME]');
      } else {
        this.pushLog('RX', '[VER:3.7f.FluidNC v4.1.1:]');
        this.pushLog('RX', '[OPT:PHS]');
      }
      this.pushLog('RX', 'ok');
      this.emit();
      return;
    }

    if (upper === '$$') {
      const s = this.axisSettings;
      if (this.controllerFlavor === 'grblHAL') {
        this.pushLog('RX', `$22=${s.homingMask22}`);
      }
      this.pushLog('RX', `$30=${s.laserMaxS}`);
      this.pushLog('RX', `$32=${s.laserMode ? 1 : 0}`);
      if (this.controllerFlavor === 'grblHAL') {
        this.pushLog('RX', `$44=${s.homeCycle44}`);
        this.pushLog('RX', `$45=${s.homeCycle45}`);
        this.pushLog('RX', `$46=${s.homeCycle46}`);
      }
      this.pushLog('RX', `$110=${s.maxFeedX}`);
      this.pushLog('RX', `$111=${s.maxFeedY}`);
      this.pushLog('RX', `$112=${s.maxFeedZ}`);
      this.pushLog('RX', `$130=${s.maxTravelX}`);
      this.pushLog('RX', `$131=${s.maxTravelY}`);
      this.pushLog('RX', `$132=${s.maxTravelZ}`);
      this.pushLog('RX', 'ok');
      this.emit();
      return;
    }

    const commonParamMatch = upper.match(/^\$(30|32|110|111|112|130|131|132)(?:=(\d+(?:\.\d+)?))?$/);
    if (commonParamMatch) {
      const p = Number(commonParamMatch[1]) as 30 | 32 | 110 | 111 | 112 | 130 | 131 | 132;
      if (commonParamMatch[2] !== undefined) {
        const val = Number(commonParamMatch[2]);
        if (p === 32) {
          if (val !== 0 && val !== 1) {
            this.pushLog('RX', 'error:3 (Invalid $32 value, expected 0 or 1)');
            this.emit();
            return;
          }
          this.axisSettings.laserMode = val === 1;
          if (this.bootCache.ready) this.bootCache.param32 = this.axisSettings.laserMode;
        } else if (p === 30) {
          this.axisSettings.laserMaxS = Math.max(1, val);
          if (this.bootCache.ready) this.bootCache.param30 = this.axisSettings.laserMaxS;
        } else if (p === 110) this.axisSettings.maxFeedX = Math.max(10, val);
        else if (p === 111) this.axisSettings.maxFeedY = Math.max(10, val);
        else if (p === 112) this.axisSettings.maxFeedZ = Math.max(10, val);
        else if (p === 130) this.axisSettings.maxTravelX = Math.max(10, val);
        else if (p === 131) this.axisSettings.maxTravelY = Math.max(10, val);
        else if (p === 132) this.axisSettings.maxTravelZ = Math.max(1, val);
      } else {
        const val =
          p === 30
            ? this.axisSettings.laserMaxS
            : p === 32
              ? this.axisSettings.laserMode ? 1 : 0
              : p === 110
                ? this.axisSettings.maxFeedX
                : p === 111
                  ? this.axisSettings.maxFeedY
                  : p === 112
                    ? this.axisSettings.maxFeedZ
                    : p === 130
                      ? this.axisSettings.maxTravelX
                      : p === 131
                        ? this.axisSettings.maxTravelY
                        : this.axisSettings.maxTravelZ;
        this.pushLog('RX', `$${p}=${val}`);
      }
      this.pushLog('RX', 'ok');
      this.emit();
      return;
    }

    const singleParamMatch = upper.match(/^\$(22|44|45|46)(?:=(\d+))?$/);
    if (singleParamMatch) {
      if (this.controllerFlavor !== 'grblHAL') {
        this.pushLog('RX', 'error:3 (grblHAL setting only)');
        this.emit();
        return;
      }
      const p = Number(singleParamMatch[1]) as 22 | 44 | 45 | 46;
      if (singleParamMatch[2] !== undefined) {
        const val = Math.max(0, Math.min(255, Number(singleParamMatch[2])));
        if (p === 22) this.axisSettings.homingMask22 = val;
        else if (p === 44) this.axisSettings.homeCycle44 = val;
        else if (p === 45) this.axisSettings.homeCycle45 = val;
        else if (p === 46) this.axisSettings.homeCycle46 = val;
      } else {
        const val =
          p === 22
            ? this.axisSettings.homingMask22
            : p === 44
              ? this.axisSettings.homeCycle44
              : p === 45
                ? this.axisSettings.homeCycle45
                : this.axisSettings.homeCycle46;
        this.pushLog('RX', `$${p}=${val}`);
      }
      this.pushLog('RX', 'ok');
      this.emit();
      return;
    }

    if (upper.startsWith('$H')) {
      if (this.state === 'Alarm') {
        this.alarmReason = null;
      }
      const passZ =
        this.controllerFlavor === 'FluidNC' ||
        ((this.axisSettings.homeCycle45 | this.axisSettings.homeCycle46) & 4) !== 0;
      const axes = {
        x: upper === '$H' || upper === '$HX' || upper === '$HXY',
        y: upper === '$H' || upper === '$HY' || upper === '$HXY',
        z: upper === '$HZ' || (upper === '$H' && passZ),
      };
      const target: Vec3 = {
        x: axes.x ? 0 : this.mpos.x,
        y: axes.y ? 0 : this.mpos.y,
        z: axes.z ? 0 : this.mpos.z,
      };
      this.queue.push({
        kind: 'home',
        targetMPos: target,
        feedMmMin: 1800,
        isJog: false,
        isRapid: true,
        laserActive: false,
        laserPowerS: 0,
        dwellRemainingMs: 0,
        homeAxes: axes,
      });
      this.pushLog('RX', 'ok');
      this.emit();
      return;
    }

    if (upper.startsWith('$J=')) {
      if (this.state === 'Alarm') {
        this.pushLog('RX', 'error:9 (G-code locked out during alarm)');
        this.emit();
        return;
      }
      this.parseMotionLine(upper.slice(3), true);
      if (!quiet) this.pushLog('RX', 'ok');
      this.emit();
      return;
    }

    // Standard G-code line
    if (this.state === 'Alarm') {
      this.pushLog('RX', 'error:9 (Alarm lock)');
      this.emit();
      return;
    }

    this.parseMotionLine(upper, false);
    if (!quiet) this.pushLog('RX', 'ok');
    this.emit();
  }

  private parseMotionLine(line: string, isJog: boolean): void {
    const tokens = line.match(/[A-Z][-+]?\d*\.?\d*/g) ?? [];
    let abs = isJog ? this.modalAbsolute : this.modalAbsolute;
    let scale = this.modalUnitScale;
    let useMachineCoords = false;
    let isG92 = false;
    let dwellSec: number | null = null;
    let feed = isJog ? 1500 : this.modalFeed;
    let motion = this.modalMotion;

    let hasX = false;
    let hasY = false;
    let hasZ = false;
    let valX = 0;
    let valY = 0;
    let valZ = 0;

    for (const tok of tokens) {
      const code = tok[0];
      const num = parseFloat(tok.slice(1));
      if (!Number.isFinite(num)) continue;

      if (code === 'G') {
        if (Math.abs(num - 90) < 0.01) abs = true;
        else if (Math.abs(num - 91) < 0.01) abs = false;
        else if (Math.abs(num - 20) < 0.01) scale = 25.4;
        else if (Math.abs(num - 21) < 0.01) scale = 1.0;
        else if (Math.abs(num - 53) < 0.01) useMachineCoords = true;
        else if (Math.abs(num - 92) < 0.01) isG92 = true;
        else if (Math.abs(num - 4) < 0.01) dwellSec = 0;
        else if (Math.abs(num - 0) < 0.01) motion = 0;
        else if (Math.abs(num - 1) < 0.01) motion = 1;
        else if (Math.abs(num - 2) < 0.01) motion = 2;
        else if (Math.abs(num - 3) < 0.01) motion = 3;
      } else if (code === 'M') {
        const m = Math.round(num);
        if (m === 3) {
          this.laserMode = 3;
          this.laserOn = true;
        } else if (m === 4) {
          this.laserMode = 4;
          this.laserOn = true;
        } else if (m === 5) {
          this.laserMode = 5;
          this.laserOn = false;
        } else if (m === 7) {
          this.coolant.air = true;
        } else if (m === 8) {
          this.coolant.exhaust = true;
        } else if (m === 9) {
          this.coolant.air = false;
          this.coolant.exhaust = false;
        } else if (m === 64) {
          this.cabinLight = true;
        } else if (m === 65) {
          this.cabinLight = false;
        } else if (m === 2 || m === 30) {
          this.laserOn = false;
          this.laserMode = 5;
          this.coolant = { air: false, exhaust: false };
        }
      } else if (code === 'S') {
        this.laserPowerS = Math.max(0, Math.min(this.axisSettings.laserMaxS, num));
      } else if (code === 'F') {
        feed = Math.max(10, num);
        if (!isJog) this.modalFeed = feed;
      } else if (code === 'P') {
        if (dwellSec !== null) dwellSec = num;
      } else if (code === 'X') {
        hasX = true;
        valX = num * scale;
      } else if (code === 'Y') {
        hasY = true;
        valY = num * scale;
      } else if (code === 'Z') {
        hasZ = true;
        valZ = num * scale;
      }
    }

    if (!isJog) {
      this.modalAbsolute = abs;
      this.modalUnitScale = scale;
      this.modalMotion = motion;
    }

    if (dwellSec !== null) {
      const current = this.getPlannedEndMPos();
      this.queue.push({
        kind: 'dwell',
        targetMPos: current,
        feedMmMin: 0,
        isJog: false,
        isRapid: false,
        laserActive: this.laserOn,
        laserPowerS: this.laserPowerS,
        dwellRemainingMs: Math.max(10, dwellSec * 1000),
      });
      return;
    }

    if (isG92) {
      if (hasX) this.wco.x = this.mpos.x - valX;
      if (hasY) this.wco.y = this.mpos.y - valY;
      if (hasZ) this.wco.z = this.mpos.z - valZ;
      this.updateStatusReport();
      return;
    }

    if (hasX || hasY || hasZ) {
      const base = this.getPlannedEndMPos();
      const target: Vec3 = { ...base };
      if (abs) {
        if (useMachineCoords) {
          if (hasX) target.x = valX;
          if (hasY) target.y = valY;
          if (hasZ) target.z = valZ;
        } else {
          if (hasX) target.x = valX + this.wco.x;
          if (hasY) target.y = valY + this.wco.y;
          if (hasZ) target.z = valZ + this.wco.z;
        }
      } else {
        if (hasX) target.x += valX;
        if (hasY) target.y += valY;
        if (hasZ) target.z += valZ;
      }

      // Soft machine bed limits
      target.x = Math.max(0, Math.min(this.axisSettings.maxTravelX, target.x));
      target.y = Math.max(0, Math.min(this.axisSettings.maxTravelY, target.y));
      target.z = Math.max(-this.axisSettings.maxTravelZ, Math.min(this.axisSettings.maxTravelZ, target.z));

      const isRapid = !isJog && motion === 0;
      const moveFeed = isRapid ? this.axisSettings.maxFeedX : feed;
      this.queue.push({
        kind: 'move',
        targetMPos: target,
        feedMmMin: moveFeed,
        isJog,
        isRapid,
        laserActive: this.laserOn && (this.laserMode === 3 || this.laserMode === 4),
        laserPowerS: this.laserPowerS,
        dwellRemainingMs: 0,
      });
    }
  }

  private getPlannedEndMPos(): Vec3 {
    if (this.queue.length > 0) {
      return { ...this.queue[this.queue.length - 1].targetMPos };
    }
    if (this.activeTask) {
      return { ...this.activeTask.targetMPos };
    }
    return { ...this.mpos };
  }

  startJob(label: string, lines: string[], estimatedTotalSec = 0): void {
    this.jobLines = lines;
    this.jobLineIndex = 0;
    this.jobStartedAt = Date.now();
    this.jobPausedAccumMs = 0;
    this.jobPauseStartedAt = 0;
    this.jobProgress = {
      active: true,
      paused: false,
      finished: false,
      aborted: false,
      error: null,
      label,
      totalLines: lines.length,
      executedLines: 0,
      elapsedSec: 0,
      estimatedTotalSec,
    };
    this.pushLog('SYS', `Job started: ${label} (${lines.length} lines)`);
    this.emit();
  }

  toggleJobPause(): void {
    if (!this.jobProgress.active) return;
    if (this.jobProgress.paused) {
      this.sendRealtimeByte(0x7e);
    } else {
      this.sendRealtimeByte(0x21);
    }
  }

  abortJob(): void {
    this.sendRealtimeByte(0x18);
    this.sendCommand('$X');
    this.jobProgress.active = false;
    this.jobProgress.paused = false;
    this.jobProgress.aborted = true;
    this.pushLog('SYS', `Job aborted: ${this.jobProgress.label}`);
    this.emit();
  }

  resetJobState(): void {
    this.jobProgress = {
      active: false,
      paused: false,
      finished: false,
      aborted: false,
      error: null,
      label: '',
      totalLines: 0,
      executedLines: 0,
      elapsedSec: 0,
      estimatedTotalSec: 0,
    };
    this.emit();
  }
}

export const grblEngine = new GrblEngine();
