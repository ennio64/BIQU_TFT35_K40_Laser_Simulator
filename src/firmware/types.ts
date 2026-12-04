export type MachineState =
  | 'Idle'
  | 'Run'
  | 'Jog'
  | 'Hold'
  | 'Alarm'
  | 'Door'
  | 'Home'
  | 'Check'
  | 'Sleep';

export type ScreenId =
  | 'main'
  | 'home'
  | 'move'
  | 'origin'
  | 'air'
  | 'laser'
  | 'focus'
  | 'lensSetup'
  | 'thickness'
  | 'materialTest'
  | 'materialParameters'
  | 'materialDefaults'
  | 'keypad'
  | 'job'
  | 'settings'
  | 'communication'
  | 'info'
  | 'memoryInfo'
  | 'advancedSetup'
  | 'jogDirections'
  | 'xyzDiagnostics'
  | 'debugTools'
  | 'touchCalibration';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export type ControllerFlavor = 'grblHAL' | 'FluidNC';

export type BootPhase = 'probing' | 'query_grblhal' | 'query_fluidnc' | 'ready';

export interface BootParamCache {
  bootSeqId: number;
  booting: boolean;
  ready: boolean;
  phase: BootPhase;
  detectedFlavor: ControllerFlavor | null;
  firmwareVersion: string | null;
  readCount: number;
  totalSteps: number;
  param30: number | null;
  param32: boolean | null;
  param22: number | null;
  param44: number | null;
  param45: number | null;
  param46: number | null;
}

export interface AxisSettings {
  maxFeedX: number; // $110
  maxFeedY: number; // $111
  maxFeedZ: number; // $112
  maxTravelX: number; // $130
  maxTravelY: number; // $131
  maxTravelZ: number; // $132
  laserMaxS: number; // $30
  laserMode: boolean; // $32
  homingMask22: number; // $22 (grblHAL: 3 = homing + single-axis enabled)
  homeCycle44: number; // $44 (grblHAL pass 1 axis mask: 3 = XY)
  homeCycle45: number; // $45 (grblHAL pass 2 axis mask: 4 = Z)
  homeCycle46: number; // $46 (grblHAL pass 3 axis mask)
}

export interface FirmwareSettings {
  jogXPositive: boolean;
  jogYPositive: boolean;
  jogZPositive: boolean;
  sdSerialLogEnabled: boolean;
  sdTestMatJobEnabled: boolean;
  forceHomingDebugEnabled: boolean;
}

export interface FocusProfile {
  calibrated: boolean;
  zeroFocusMm: number;
}

export interface FocusData {
  profile: [FocusProfile, FocusProfile, FocusProfile];
  materialThicknessMm: number;
  thicknessValid: boolean;
}

export interface MaterialTestSettings {
  speedMin: number;
  speedMax: number;
  powerMin: number;
  powerMax: number;
  powerText: number;
  gridSize: 3 | 5 | 7;
  engraveMode: boolean;
  widthMm: number;
  heightMm: number;
  textSpeed: number;
  perimeterSpeed: number;
  perimeterPower: number;
}

export interface MaterialTestDefaults {
  cutSpeedMin: number;
  cutSpeedMax: number;
  cutPowerMin: number;
  cutPowerMax: number;
  engraveSpeedMin: number;
  engraveSpeedMax: number;
  engravePowerMin: number;
  engravePowerMax: number;
  areaHeightMm: number;
  areaWidthMm: number;
  textSpeed: number;
  textPower: number;
  perimeterSpeed: number;
  perimeterPower: number;
}

export type MaterialFieldId =
  | 'speedMin'
  | 'speedMax'
  | 'powerMin'
  | 'powerMax'
  | 'widthMm'
  | 'heightMm'
  | 'cutSpeedMin'
  | 'cutSpeedMax'
  | 'cutPowerMin'
  | 'cutPowerMax'
  | 'engraveSpeedMin'
  | 'engraveSpeedMax'
  | 'engravePowerMin'
  | 'engravePowerMax'
  | 'areaHeightMm'
  | 'areaWidthMm'
  | 'textSpeed'
  | 'textPower'
  | 'perimeterSpeed'
  | 'perimeterPower';

export interface UartLogEntry {
  id: number;
  ts: string;
  dir: 'TX' | 'RX' | 'SYS';
  text: string;
}

export interface LaserTraceSegment {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  powerRatio: number; // 0..1
}

export interface ControllerSnapshot {
  connected: boolean;
  state: MachineState;
  mpos: Vec3;
  wco: Vec3;
  wpos: Vec3;
  homed: { x: boolean; y: boolean; z: boolean };
  coolant: { air: boolean; exhaust: boolean };
  cabinLight: boolean;
  laserOn: boolean;
  laserPowerS: number;
  feedRate: number;
  axisSettings: AxisSettings;
  controllerFlavor: ControllerFlavor;
  bootCache: BootParamCache;
  lastStatusReport: string;
  lastStatusAt: number;
  snapshotAgeMs: number;
  busy: boolean;
  alarmReason: string | null;
}

export interface SdEntry {
  name: string;
  path: string;
  isDirectory: boolean;
  size: number;
  content?: string;
}

export interface TouchRect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  id: number;
}
