import React, { useEffect, useRef, useState } from 'react';
import { drawBmp, preloadAllBmpAssets, preloadBmpAsset } from '../firmware/assets';
import {
  drawAlphaCentered,
  drawFirmwareText,
  drawPopupWrappedText,
  drawSegmentTextCentered,
  formatCoord10,
  formatCoordCompact,
  LCD_BG_HEX,
  SEGMENT_CYAN,
} from '../firmware/bitmapFont';
import { grblEngine, JobProgress } from '../firmware/grblEngine';
import {
  DEFAULT_MATERIAL_PARAMS,
  estimateMaterialTestDurationSec,
  generateFrameGcodeLines,
  generateMaterialTestGcodeLines,
  validateMaterialTestSettings,
} from '../firmware/materialTestGenerator';
import { analyzeGcodeFile, AnalyzedGcode, VirtualSdStore } from '../firmware/sdCardStore';
import {
  drawStartupConnectScreen,
  drawStartupFailedScreen,
  drawStartupWarningScreen,
  getStartupMismatches,
  StartupStage,
} from '../firmware/startupScreen';
import {
  ControllerSnapshot,
  FirmwareSettings,
  FocusData,
  MaterialFieldId,
  MaterialTestDefaults,
  MaterialTestSettings,
  ScreenId,
  SdEntry,
  TouchRect,
} from '../firmware/types';

export const LCD_WIDTH = 480;
export const LCD_HEIGHT = 320;

interface TftScreenProps {
  sdStore: VirtualSdStore;
  snapshot: ControllerSnapshot;
  jobProgress: JobProgress;
  firmwareSettings: FirmwareSettings;
  onUpdateFirmwareSettings: (next: FirmwareSettings) => void;
  focusData: FocusData;
  onUpdateFocusData: (next: FocusData) => void;
  materialSettings: MaterialTestSettings;
  onUpdateMaterialSettings: (next: MaterialTestSettings) => void;
  materialDefaults: MaterialTestDefaults;
  onUpdateMaterialDefaults: (next: MaterialTestDefaults) => void;
  screenStack: ScreenId[];
  onPushScreen: (s: ScreenId) => void;
  onPopScreen: () => void;
  onResetToMain: () => void;
  main2Active?: boolean;
  onMain2Change?: (next: boolean) => void;
  navigationSignal?: number;
}

type MaterialModal =
  | { kind: 'none' }
  | { kind: 'confirm' }
  | { kind: 'info'; message: string }
  | { kind: 'warning'; message: string }
  | { kind: 'error'; message: string }
  | { kind: 'monitor'; eventText: string };

const STATUS_BMP: Record<string, string> = {
  Idle: '00_I_StatIdle.bmp',
  Run: '00_I_StatRun.bmp',
  Jog: '00_I_StatJog.bmp',
  Hold: '00_I_StatHold.bmp',
  Alarm: '00_I_StatAlarm.bmp',
  Door: '00_I_StatDoor.bmp',
  Home: '00_I_StatHoming.bmp',
  Check: '00_I_StatCheck.bmp',
  Sleep: '00_I_StatSleep.bmp',
};

function hitTest(rects: TouchRect[], x: number, y: number): number {
  for (const r of rects) {
    if (x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1) {
      return r.id;
    }
  }
  return -1;
}

function getMatFieldMeta(
  id: MaterialFieldId,
  s: MaterialTestSettings,
  d: MaterialTestDefaults
): { title: string; allowDecimal: boolean; initial: string; min: number; max: number } {
  switch (id) {
    case 'speedMin':
      return { title: 'SPEED MIN', allowDecimal: false, initial: String(s.speedMin), min: 1, max: Math.max(1, s.speedMax - 1) };
    case 'speedMax':
      return { title: 'SPEED MAX', allowDecimal: false, initial: String(s.speedMax), min: s.speedMin + 1, max: 10000 };
    case 'powerMin':
      return { title: 'POWER MIN (%)', allowDecimal: false, initial: String(s.powerMin), min: 1, max: s.powerMax };
    case 'powerMax':
      return { title: 'POWER MAX (%)', allowDecimal: false, initial: String(s.powerMax), min: s.powerMin, max: 100 };
    case 'widthMm':
      return { title: 'WIDTH (mm)', allowDecimal: true, initial: String(Number(s.widthMm.toFixed(2))), min: 10, max: 500 };
    case 'heightMm':
      return { title: 'HEIGHT (mm)', allowDecimal: true, initial: String(Number(s.heightMm.toFixed(2))), min: 10, max: 500 };
    case 'cutSpeedMin':
      return { title: 'CUT MIN SPEED', allowDecimal: false, initial: String(d.cutSpeedMin), min: 1, max: 9999 };
    case 'cutSpeedMax':
      return { title: 'CUT MAX SPEED', allowDecimal: false, initial: String(d.cutSpeedMax), min: 2, max: 10000 };
    case 'cutPowerMin':
      return { title: 'CUT MIN POWER (%)', allowDecimal: false, initial: String(d.cutPowerMin), min: 1, max: 100 };
    case 'cutPowerMax':
      return { title: 'CUT MAX POWER (%)', allowDecimal: false, initial: String(d.cutPowerMax), min: 1, max: 100 };
    case 'engraveSpeedMin':
      return { title: 'ENGRAVE MIN SPEED', allowDecimal: false, initial: String(d.engraveSpeedMin), min: 1, max: 9999 };
    case 'engraveSpeedMax':
      return { title: 'ENGRAVE MAX SPEED', allowDecimal: false, initial: String(d.engraveSpeedMax), min: 2, max: 10000 };
    case 'engravePowerMin':
      return { title: 'ENGRAVE MIN POWER (%)', allowDecimal: false, initial: String(d.engravePowerMin), min: 1, max: 100 };
    case 'engravePowerMax':
      return { title: 'ENGRAVE MAX POWER (%)', allowDecimal: false, initial: String(d.engravePowerMax), min: 1, max: 100 };
    case 'areaHeightMm':
      return { title: 'TEST AREA H (mm)', allowDecimal: false, initial: String(d.areaHeightMm), min: 20, max: 500 };
    case 'areaWidthMm':
      return { title: 'TEST AREA W (mm)', allowDecimal: false, initial: String(d.areaWidthMm), min: 20, max: 500 };
    case 'textSpeed':
      return { title: 'TEXT SPEED', allowDecimal: false, initial: String(d.textSpeed), min: 1, max: 10000 };
    case 'textPower':
      return { title: 'TEXT POWER (%)', allowDecimal: false, initial: String(d.textPower), min: 1, max: 100 };
    case 'perimeterSpeed':
      return { title: 'PERIMETER SPEED', allowDecimal: false, initial: String(d.perimeterSpeed), min: 1, max: 10000 };
    case 'perimeterPower':
      return { title: 'PERIMETER PWR (%)', allowDecimal: false, initial: String(d.perimeterPower), min: 1, max: 100 };
  }
}

export const TftScreen: React.FC<TftScreenProps> = ({
  sdStore,
  snapshot,
  jobProgress,
  firmwareSettings,
  onUpdateFirmwareSettings,
  focusData,
  onUpdateFocusData,
  materialSettings,
  onUpdateMaterialSettings,
  materialDefaults,
  onUpdateMaterialDefaults,
  screenStack,
  onPushScreen,
  onPopScreen,
  onResetToMain,
  main2Active: controlledMain2Active,
  onMain2Change,
  navigationSignal,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [logoReady, setLogoReady] = useState(false);
  const [assetsReady, setAssetsReady] = useState(false);
  const [bootStage, setBootStage] = useState<StartupStage>('logo');
  const bootStageStartRef = useRef<number>(Date.now());
  const lastBootRetryAtRef = useRef<number>(0);

  // Screen-local interactive states matching firmware statics
  const [internalMain2Active, setInternalMain2Active] = useState(false);
  const main2Active = controlledMain2Active ?? internalMain2Active;
  const setMain2Active = (updater: boolean | ((prev: boolean) => boolean)) => {
    const next = typeof updater === 'function' ? updater(main2Active) : updater;
    if (onMain2Change) onMain2Change(next);
    else setInternalMain2Active(next);
  };
  const [mainShowWPos, setMainShowWPos] = useState(false);
  const [jogShowWPos, setJogShowWPos] = useState(false);
  const [jogStepIndex, setJogStepIndex] = useState<0 | 1 | 2>(1);
  const [jogContinuous, setJogContinuous] = useState(false);
  const [jogPressedArrow, setJogPressedArrow] = useState<number>(-1);
  const jogContinuousActiveRef = useRef(false);

  // Laser Test state
  const [laserPowerIdx, setLaserPowerIdx] = useState<number>(-1);
  const [laserTimeIdx, setLaserTimeIdx] = useState<number>(-1);
  const [laserFireHoldStart, setLaserFireHoldStart] = useState<number | null>(null);
  const [laserFireState, setLaserFireState] = useState<'off' | 'ready' | 'firing'>('off');
  const [laserCooldownUntil, setLaserCooldownUntil] = useState<number>(0);

  // Focus state
  const [selectedLens, setSelectedLens] = useState<0 | 1 | 2>(0);
  const [lensStepIdx, setLensStepIdx] = useState<0 | 1 | 2>(1);
  const [thicknessStepIdx, setThicknessStepIdx] = useState<0 | 1>(0);
  const [workingThickness, setWorkingThickness] = useState<number>(focusData.materialThicknessMm);
  const [focusHighlightKey, setFocusHighlightKey] = useState<string | null>(null);
  const focusHighlightTimerRef = useRef<number | null>(null);

  // Material Test + Keypad state
  const [matModal, setMatModal] = useState<MaterialModal>({ kind: 'none' });
  const [framePendingInfo, setFramePendingInfo] = useState<boolean>(false);
  const [matPressedBtn, setMatPressedBtn] = useState<string | null>(null);
  const [keypadField, setKeypadField] = useState<MaterialFieldId>('speedMin');
  const [keypadValue, setKeypadValue] = useState<string>('200');
  const [keypadFirstDigit, setKeypadFirstDigit] = useState<boolean>(true);
  const [keypadInvalid, setKeypadInvalid] = useState<boolean>(false);
  const [defaultsBackPressed, setDefaultsBackPressed] = useState<boolean>(false);

  // Job Browser state (exact 6-stage Job.c workflow)
  const [jobDir, setJobDir] = useState<string>('SD:');
  const [jobSelectedPath, setJobSelectedPath] = useState<string | null>(null);
  const [jobAnalyzed, setJobAnalyzed] = useState<AnalyzedGcode | null>(null);
  const [jobStage, setJobStage] = useState<
    'browser' | 'preview' | 'confirm' | 'running' | 'abortConfirm' | 'result'
  >('browser');
  const [jobPageOffset, setJobPageOffset] = useState<number>(0);
  const [jobPreviewFraming, setJobPreviewFraming] = useState<boolean>(false);

  // Exit button yellow highlight timer
  const [exitYellow, setExitYellow] = useState<boolean>(false);
  const [calibStep, setCalibStep] = useState<number>(0);
  const [focusResetConfirm, setFocusResetConfirm] = useState<'none' | 'confirm' | 'done'>('none');
  const [mainWarningPopup, setMainWarningPopup] = useState<'none' | 'home' | 'laserMode'>('none');
  const [tickNow, setTickNow] = useState<number>(() => Date.now());

  const currentScreen = screenStack[screenStack.length - 1] ?? 'main';

  useEffect(() => {
    preloadBmpAsset('K40Logo.bmp').then(() => setLogoReady(true));
    preloadAllBmpAssets().then(() => setAssetsReady(true));
  }, []);

  // Show K40Logo.bmp full-screen for 3 seconds at power-on / TFT reboot, then run startup handshake
  useEffect(() => {
    if (!logoReady) return;
    bootStageStartRef.current = Date.now();
    lastBootRetryAtRef.current = 0;
    setBootStage('logo');
    const timer = window.setTimeout(() => {
      bootStageStartRef.current = Date.now();
      lastBootRetryAtRef.current = 0;
      setBootStage('connect');
    }, 3000);
    return () => window.clearTimeout(timer);
  }, [snapshot.bootCache.bootSeqId, logoReady]);

  // Startup handshake state machine mirroring main.c startupConnectController() + warning check
  useEffect(() => {
    if (bootStage !== 'connect' && bootStage !== 'failed') return;
    if (!assetsReady) return;

    const now = Date.now();
    if (snapshot.connected && now - lastBootRetryAtRef.current >= 2500) {
      if (snapshot.state === 'Hold') {
        grblEngine.sendRealtimeByte(0x7e);
        lastBootRetryAtRef.current = now;
      } else if (snapshot.state === 'Alarm' || snapshot.state === 'Door') {
        grblEngine.sendCommand('$X');
        lastBootRetryAtRef.current = now;
      }
    }

    const controllerReady =
      snapshot.connected && snapshot.state === 'Idle' && snapshot.bootCache.ready;
    const elapsed = now - bootStageStartRef.current;

    if (bootStage === 'connect') {
      if (controllerReady && elapsed >= 2000) {
        const mismatches = getStartupMismatches(snapshot);
        setBootStage(mismatches.length > 0 ? 'warning' : 'done');
      } else if (!controllerReady && elapsed >= 4500) {
        setBootStage('failed');
      }
    } else if (bootStage === 'failed' && controllerReady) {
      const mismatches = getStartupMismatches(snapshot);
      setBootStage(mismatches.length > 0 ? 'warning' : 'done');
    }
  }, [bootStage, snapshot, tickNow, assetsReady]);

  // Periodic timer for blinking Lock icon, Laser 2s fire hold, cooldown, Monitor clock
  useEffect(() => {
    const id = window.setInterval(() => {
      setTickNow(Date.now());
    }, 80);
    return () => window.clearInterval(id);
  }, []);

  // Sync workingThickness when entering thickness screen or resetting modal on external jump
  useEffect(() => {
    if (navigationSignal) {
      setMatModal({ kind: 'none' });
      setFramePendingInfo(false);
      setJobStage('browser');
      setCalibStep(0);
      setFocusResetConfirm('none');
      setMainWarningPopup('none');
    }
  }, [navigationSignal]);

  useEffect(() => {
    if (currentScreen !== 'main' && mainWarningPopup !== 'none') {
      setMainWarningPopup('none');
    }
    if (currentScreen !== 'materialTest' && framePendingInfo) {
      setFramePendingInfo(false);
    }
    if ((currentScreen !== 'job' || jobStage !== 'preview') && jobPreviewFraming) {
      setJobPreviewFraming(false);
    }
    if (currentScreen !== 'advancedSetup' && focusResetConfirm !== 'none') {
      setFocusResetConfirm('none');
    }
    if (currentScreen === 'thickness') {
      setWorkingThickness(focusData.materialThicknessMm);
    }
    if (currentScreen === 'job' && jobStage === 'browser') {
      setJobPageOffset(0);
    }
  }, [currentScreen, focusData.materialThicknessMm, jobStage, focusResetConfirm, mainWarningPopup, framePendingInfo, jobPreviewFraming]);

  // Keep Material Test monitor synced with job completion/abort
  useEffect(() => {
    if (matModal.kind === 'monitor') {
      if (jobProgress.finished) {
        setMatModal({
          kind: 'info',
          message: firmwareSettings.sdTestMatJobEnabled
            ? 'JOB COMPLETE\nGCODE SAVED TO SD'
            : 'JOB COMPLETE',
        });
      } else if (jobProgress.aborted) {
        setMatModal({ kind: 'warning', message: 'JOB ABORTED BY USER' });
      }
    }
  }, [matModal.kind, jobProgress.finished, jobProgress.aborted, firmwareSettings.sdTestMatJobEnabled]);

  // Automatically show blue INFO popup when FRAME contour finishes
  useEffect(() => {
    if (!framePendingInfo) return;
    if (currentScreen !== 'materialTest' || !snapshot.connected || snapshot.state === 'Alarm') {
      setFramePendingInfo(false);
      return;
    }
    if (!grblEngine.isBusy() && !snapshot.busy && snapshot.state === 'Idle') {
      setFramePendingInfo(false);
      setMatModal({
        kind: 'info',
        message: 'FRAME COMPLETE\nBoundary trace finished',
      });
    }
  }, [framePendingInfo, currentScreen, snapshot.connected, snapshot.state, snapshot.busy]);

  // Automatically clear Job Preview framing state when boundary trace finishes
  useEffect(() => {
    if (!jobPreviewFraming) return;
    if (currentScreen !== 'job' || jobStage !== 'preview' || !snapshot.connected || snapshot.state === 'Alarm') {
      setJobPreviewFraming(false);
      return;
    }
    if (!grblEngine.isBusy() && !snapshot.busy && snapshot.state === 'Idle') {
      setJobPreviewFraming(false);
    }
  }, [jobPreviewFraming, currentScreen, jobStage, snapshot.connected, snapshot.state, snapshot.busy]);

  // Match MaterialTest.c (250 ticks = 2.5s): auto-close FRAME COMPLETE info popup
  useEffect(() => {
    if (
      currentScreen !== 'materialTest' ||
      matModal.kind !== 'info' ||
      !matModal.message.startsWith('FRAME COMPLETE')
    ) {
      return;
    }
    const timer = window.setTimeout(() => {
      setMatModal({ kind: 'none' });
    }, 2500);
    return () => window.clearTimeout(timer);
  }, [currentScreen, matModal]);

  // Check laser 2-second hold trigger
  useEffect(() => {
    if (
      currentScreen === 'laser' &&
      laserFireHoldStart !== null &&
      laserFireState !== 'firing' &&
      laserPowerIdx >= 0 &&
      laserTimeIdx >= 0 &&
      tickNow >= laserCooldownUntil
    ) {
      if (tickNow - laserFireHoldStart >= 2000) {
        const powerS = [50, 100, 150][laserPowerIdx];
        const durSec = [0.1, 0.5, 1.0][laserTimeIdx];
        setLaserFireHoldStart(null);
        setLaserFireState('firing');
        grblEngine.sendCommand(`M3 S${powerS}`);
        grblEngine.sendCommand(`G4 P${durSec.toFixed(1)}`);
        grblEngine.sendCommand('M5');
        const cooldownEnd = Date.now() + Math.round(durSec * 1000) + 5000;
        setLaserCooldownUntil(cooldownEnd);
        window.setTimeout(() => {
          setLaserFireState('off');
        }, Math.round(durSec * 1000) + 150);
      }
    }
  }, [tickNow, currentScreen, laserFireHoldStart, laserFireState, laserPowerIdx, laserTimeIdx, laserCooldownUntil]);

  useEffect(() => {
    if (currentScreen !== 'laser' && laserFireHoldStart !== null) {
      setLaserFireHoldStart(null);
    }
  }, [currentScreen, laserFireHoldStart]);

  // Check job state transitions for Job screen
  useEffect(() => {
    if (currentScreen === 'job' && jobStage === 'running') {
      if (jobProgress.finished || jobProgress.aborted) {
        setJobStage('result');
      }
    }
  }, [currentScreen, jobStage, jobProgress.finished, jobProgress.aborted]);

  const triggerExitPop = () => {
    setExitYellow(true);
    window.setTimeout(() => {
      setExitYellow(false);
      onPopScreen();
    }, 180);
  };

  const triggerFocusHighlight = (key: string, after?: () => void) => {
    if (focusHighlightTimerRef.current) {
      window.clearTimeout(focusHighlightTimerRef.current);
    }
    setFocusHighlightKey(key);
    focusHighlightTimerRef.current = window.setTimeout(() => {
      setFocusHighlightKey(null);
      after?.();
    }, 280);
  };

  // RENDER CANVAS
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || (!assetsReady && !logoReady)) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.imageSmoothingEnabled = false;

    if (bootStage === 'logo') {
      if (!drawBmp(ctx, 'K40Logo.bmp', 0, 0, LCD_WIDTH, LCD_HEIGHT)) {
        ctx.fillStyle = '#000000';
        ctx.fillRect(0, 0, LCD_WIDTH, LCD_HEIGHT);
      }
      return;
    }

    if (!assetsReady) {
      ctx.fillStyle = LCD_BG_HEX;
      ctx.fillRect(0, 0, LCD_WIDTH, LCD_HEIGHT);
      return;
    }

    if (bootStage === 'connect') {
      drawStartupConnectScreen(ctx, snapshot, tickNow);
      return;
    }

    if (bootStage === 'failed') {
      drawStartupFailedScreen(ctx, snapshot, tickNow);
      return;
    }

    if (bootStage === 'warning') {
      const mismatches = getStartupMismatches(snapshot);
      drawStartupWarningScreen(
        ctx,
        snapshot.bootCache.detectedFlavor ?? snapshot.controllerFlavor,
        mismatches
      );
      return;
    }

    const drawBaseChrome = (showSettings = true) => {
      ctx.fillStyle = LCD_BG_HEX;
      ctx.fillRect(0, 0, LCD_WIDTH, LCD_HEIGHT);
      drawBmp(ctx, '00_P_TopBar.bmp', 3, 0, 474, 45);
      drawBmp(ctx, '00_P_BottomBar.bmp', 3, 293, 474, 27);
      drawBmp(
        ctx,
        snapshot.connected ? '00_I_StatConnON.bmp' : '00_I_StatConnOFF.bmp',
        206,
        8,
        162,
        34
      );
      if (snapshot.connected) {
        const statImg = STATUS_BMP[snapshot.state] ?? '00_I_StatIdle.bmp';
        drawBmp(ctx, statImg, 32, 297, 358, 18);
      }
      if (!showSettings) {
        ctx.fillStyle = '#081828';
        ctx.fillRect(388, 6, 86, 33);
      }
    };

    const drawCoordBox = (yOffset: number, useWPos: boolean) => {
      drawBmp(ctx, '00_P_CoordinatesBox.bmp', 3, yOffset, 195, 105);
      drawBmp(ctx, useWPos ? '00_I_WPos.bmp' : '00_I_MPos.bmp', 50, yOffset + 1, 50, 21);
      if (!snapshot.connected) return;
      const vec = useWPos ? snapshot.wpos : snapshot.mpos;
      const rowY = yOffset === 49 ? [79, 105, 130] : [190, 216, 241];
      drawSegmentTextCentered(ctx, 55, rowY[0], 102, 15, formatCoord10(vec.x), 14, SEGMENT_CYAN, true, false);
      drawSegmentTextCentered(ctx, 55, rowY[1], 102, 15, formatCoord10(vec.y), 14, SEGMENT_CYAN, true, false);
      drawSegmentTextCentered(ctx, 55, rowY[2], 102, 15, formatCoord10(vec.z), 14, SEGMENT_CYAN, true, false);
    };

    const fillRoundRect = (
      rx: number,
      ry: number,
      rw: number,
      rh: number,
      rr: number,
      fill: string,
      stroke?: string,
      lineWidth = 1
    ) => {
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(rx, ry, rw, rh, rr);
      ctx.fillStyle = fill;
      ctx.fill();
      if (stroke) {
        ctx.strokeStyle = stroke;
        ctx.lineWidth = lineWidth;
        ctx.stroke();
      }
      ctx.restore();
    };

    const drawExitBtn = (x = 359, y = 247, disabled = false) => {
      if (disabled) {
        if (!drawBmp(ctx, '02_B_ExitDis.bmp', x, y, 115, 38)) {
          ctx.save();
          fillRoundRect(x, y, 115, 38, 6, '#1A212B', '#3B485C', 1.5);
          drawFirmwareText(ctx, x + 42, y + 13, 'EXIT', '#7C93AA', 13);
          ctx.restore();
        }
      } else {
        drawBmp(ctx, exitYellow ? '02_B_ExitYellow.bmp' : '02_B_ExitBlue.bmp', x, y, 115, 38);
      }
    };

    const canGoToFocus = () =>
      focusData.profile[selectedLens].calibrated &&
      focusData.thicknessValid &&
      (snapshot.homed.z || firmwareSettings.forceHomingDebugEnabled);

    const lensActionsAllowed = () =>
      snapshot.connected &&
      snapshot.state === 'Idle' &&
      (snapshot.homed.z || firmwareSettings.forceHomingDebugEnabled);

    const zeroSaveNeeded = () => {
      if (!snapshot.connected) return false;
      const prof = focusData.profile[selectedLens];
      if (!prof.calibrated) return true;
      return Math.abs(snapshot.mpos.z - prof.zeroFocusMm) > 0.005;
    };

    // Boot handshake stages are handled above before main screen dispatch.

    // SCREEN RENDER DISPATCH
    if (currentScreen === 'main') {
      drawBaseChrome();
      drawCoordBox(49, mainShowWPos);
      drawBmp(ctx, '00_P_MainLogoBox.bmp', 202, 49, 275, 105);
      drawBmp(ctx, '00_B_Stop.bmp', 242, 225, 232, 60);

      if (!main2Active) {
        drawBmp(ctx, '00_B_Home.bmp', 6, 160, 114, 60);
        drawBmp(ctx, '00_B_Jog.bmp', 124, 160, 114, 60);
        drawBmp(ctx, '00_B_Origin.bmp', 242, 160, 114, 60);
        drawBmp(
          ctx,
          snapshot.cabinLight ? '00_B_CABIN_LIGHT_ON.bmp' : '00_B_CABIN_LIGHT_OFF.bmp',
          360,
          160,
          114,
          60
        );
        drawBmp(ctx, '00_B_Focus.bmp', 6, 225, 114, 60);
        drawBmp(ctx, '00_B_TestLaser.bmp', 124, 225, 114, 60);
      } else {
        drawBmp(
          ctx,
          snapshot.cabinLight ? '00_B_CABIN_LIGHT_ON.bmp' : '00_B_CABIN_LIGHT_OFF.bmp',
          6,
          160,
          114,
          60
        );
        drawBmp(ctx, '00_B_AirExhaust.bmp', 124, 160, 114, 60);
        drawBmp(ctx, '00_B_JOB.bmp', 242, 160, 114, 60);
        drawBmp(ctx, '00_B_TestMat.bmp', 360, 160, 114, 60);
        drawBmp(
          ctx,
          snapshot.state === 'Hold' ? '00_B_CYCLE_START_GREEN.bmp' : '00_B_HOLD_YELLOW.bmp',
          6,
          225,
          114,
          60
        );
        const locked = !snapshot.connected || snapshot.state === 'Alarm';
        if (!locked) {
          drawBmp(ctx, '00_B_UNLOCK_GREEN.bmp', 124, 225, 114, 60);
        } else {
          const phase = tickNow % 1000;
          drawBmp(
            ctx,
            phase < 750 ? '00_B_LOCK_RED.bmp' : '00_B_LOCK_YELLOW.bmp',
            124,
            225,
            114,
            60
          );
        }
      }

      if (mainWarningPopup !== 'none') {
        drawBmp(ctx, '09_P_WARNING.bmp', 90, 70, 300, 180);
        ctx.fillStyle = '#FF8C00';
        ctx.fillRect(104, 148, 272, 38);
        ctx.save();
        ctx.fillStyle = '#000000';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.font = 'bold 14px "JetBrains Mono", "Fira Code", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
        ctx.fillText(
          mainWarningPopup === 'laserMode' ? 'LASER MODE REQUIRED' : 'CHECK CONTROLLER',
          240,
          149
        );
        ctx.font = 'bold 12px "JetBrains Mono", "Fira Code", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
        ctx.fillText(
          mainWarningPopup === 'laserMode'
            ? 'Set controller parameter $32=1'
            : 'Single axis homing not configured',
          240,
          169
        );
        ctx.restore();
      }
      return;
    }

    if (currentScreen === 'home') {
      drawBaseChrome();
      drawCoordBox(49, false);
      drawBmp(ctx, '01_B_ZeroX.bmp', 214, 49, 129, 76);
      drawBmp(ctx, '01_B_ZeroY.bmp', 347, 49, 129, 76);
      const showHomeXY =
        snapshot.controllerFlavor === 'FluidNC' || snapshot.bootCache.param44 === 3;
      if (showHomeXY) {
        drawBmp(ctx, '01_B_ZeroXY.bmp', 214, 136, 129, 77);
      }
      drawBmp(ctx, '01_B_ZeroZ.bmp', 347, 136, 129, 77);
      drawBmp(ctx, '01_T_Title.bmp', 41, 199, 119, 44);
      drawExitBtn(359, 247);
      return;
    }

    if (currentScreen === 'move') {
      drawBaseChrome();
      drawCoordBox(49, jogShowWPos);
      drawBmp(ctx, '02_P_StepPanel.bmp', 354, 46, 125, 179);
      drawBmp(ctx, '02_T_Title.bmp', 19, 211, 83, 39);

      // Step buttons
      drawBmp(ctx, !jogContinuous && jogStepIndex === 0 ? '02_B_Step001_ON.bmp' : '02_B_Step001_OFF.bmp', 382, 53, 88, 38);
      drawBmp(ctx, !jogContinuous && jogStepIndex === 1 ? '02_B_Step01_ON.bmp' : '02_B_Step01_OFF.bmp', 382, 95, 88, 37);
      drawBmp(ctx, !jogContinuous && jogStepIndex === 2 ? '02_B_Step1_ON.bmp' : '02_B_Step1_OFF.bmp', 382, 137, 88, 38);
      drawBmp(ctx, jogContinuous ? '02_B_Continuous_ON.bmp' : '02_B_Continuous_OFF.bmp', 354, 184, 117, 37);

      // Direction arrows
      drawBmp(ctx, jogPressedArrow === 0 ? '02_B_Xminus_ON.bmp' : '02_B_Xminus_OFF.bmp', 149, 166, 64, 53);
      drawBmp(ctx, jogPressedArrow === 1 ? '02_B_Xplus_ON.bmp' : '02_B_Xplus_OFF.bmp', 255, 166, 66, 54);
      drawBmp(ctx, jogPressedArrow === 2 ? '02_B_Yminus_ON.bmp' : '02_B_Yminus_OFF.bmp', 205, 216, 60, 68);
      drawBmp(ctx, jogPressedArrow === 3 ? '02_B_Yplus_ON.bmp' : '02_B_Yplus_OFF.bmp', 205, 110, 60, 67);
      drawBmp(ctx, jogPressedArrow === 4 ? '02_B_Zminus_ON.bmp' : '02_B_Zminus_OFF.bmp', 288, 218, 60, 67);
      drawBmp(ctx, jogPressedArrow === 5 ? '02_B_Zplus_ON.bmp' : '02_B_Zplus_OFF.bmp', 288, 96, 58, 62);

      // Axis labels on top
      drawBmp(ctx, '02_I_XminusLabel.bmp', 122, 181, 28, 27);
      drawBmp(ctx, '02_I_XplusLabel.bmp', 319, 181, 31, 27);
      drawBmp(ctx, '02_I_YminusLabel.bmp', 252, 261, 27, 24);
      drawBmp(ctx, '02_I_YplusLabel.bmp', 218, 84, 35, 29);
      drawBmp(ctx, '02_I_ZminusLabel.bmp', 330, 220, 24, 25);
      drawBmp(ctx, '02_I_ZplusLabel.bmp', 306, 68, 34, 26);

      drawExitBtn(361, 246);
      return;
    }

    if (currentScreen === 'origin') {
      drawBaseChrome();
      drawCoordBox(49, false);
      drawCoordBox(158, true);
      drawBmp(ctx, '03_B_ZeroX.bmp', 214, 49, 129, 76);
      drawBmp(ctx, '03_B_ZeroY.bmp', 347, 49, 129, 76);
      drawBmp(ctx, '03_B_ZeroXY.bmp', 214, 136, 129, 77);
      drawBmp(ctx, '03_B_ZeroZ.bmp', 347, 136, 129, 77);
      drawBmp(ctx, '03_T_Title.bmp', 213, 234, 119, 34);
      drawExitBtn(359, 247);
      return;
    }

    if (currentScreen === 'air') {
      drawBaseChrome();
      drawBmp(ctx, '04_T_Title.bmp', 54, 234, 232, 34);
      drawBmp(ctx, snapshot.coolant.air ? '04_B_AirAssist_ON.bmp' : '04_B_AirAssist_OFF.bmp', 10, 109, 144, 103);
      drawBmp(
        ctx,
        snapshot.coolant.air || snapshot.coolant.exhaust ? '04_B_Stop_ON.bmp' : '04_B_Stop_OFF.bmp',
        161,
        107,
        159,
        107
      );
      drawBmp(ctx, snapshot.coolant.exhaust ? '04_B_Exhaust_ON.bmp' : '04_B_Exhaust_OFF.bmp', 325, 109, 145, 103);
      drawExitBtn(359, 247);
      return;
    }

    if (currentScreen === 'laser') {
      drawBaseChrome();
      drawBmp(ctx, '05_I_Power.bmp', 82, 65, 80, 21);
      drawBmp(ctx, '05_I_Duration.bmp', 323, 65, 72, 21);
      drawBmp(ctx, '05_T_Title.bmp', 14, 255, 161, 28);

      const pOff = ['05_B_Power05_OFF.bmp', '05_B_Power10_OFF.bmp', '05_B_Power15_OFF.bmp'];
      const pOn = ['05_B_Power05_ON.bmp', '05_B_Power10_ON.bmp', '05_B_Power15_ON.bmp'];
      const tOff = ['05_B_Time01s_OFF.bmp', '05_B_Time05s_OFF.bmp', '05_B_Time10s_OFF.bmp'];
      const tOn = ['05_B_Time01s_ON.bmp', '05_B_Time05s_ON.bmp', '05_B_Time10s_ON.bmp'];
      const px = [12, 85, 158];
      const tx = [248, 321, 394];

      for (let i = 0; i < 3; i++) {
        drawBmp(ctx, laserPowerIdx === i ? pOn[i] : pOff[i], px[i], 88, 74, 46);
        drawBmp(ctx, laserTimeIdx === i ? tOn[i] : tOff[i], tx[i], 88, 74, 46);
      }

      const coolingDown = tickNow < laserCooldownUntil;
      const fireArmed = laserPowerIdx >= 0 && laserTimeIdx >= 0 && !coolingDown;
      let fireBmp = '05_B_Fire_OFF.bmp';
      if (laserFireState === 'firing' || laserFireHoldStart !== null) {
        fireBmp = '05_B_Fire_RED.bmp';
      } else if (fireArmed) {
        fireBmp = '05_B_Fire_ON.bmp';
      }
      drawBmp(ctx, fireBmp, 128, 147, 224, 92);

      if (laserFireHoldStart !== null && fireArmed && laserFireState !== 'firing') {
        const pct = Math.min(1, (tickNow - laserFireHoldStart) / 2000);
        ctx.fillStyle = '#FF3B30';
        ctx.fillRect(136, 242, Math.round(208 * pct), 6);
        ctx.strokeStyle = '#FF8080';
        ctx.strokeRect(136, 242, 208, 6);
      } else if (coolingDown) {
        const rem = ((laserCooldownUntil - tickNow) / 1000).toFixed(1);
        drawAlphaCentered(ctx, 128, 242, 224, 16, `COOLDOWN ${rem}S`, '#FFAA00', 2);
      } else if (fireArmed) {
        drawAlphaCentered(ctx, 128, 242, 224, 16, 'HOLD FIRE 2.0S', '#00FFFF', 2);
      }

      drawExitBtn(360, 248);
      return;
    }

    if (currentScreen === 'focus') {
      drawBaseChrome();
      drawBmp(ctx, '06_P_ZeroPanel.bmp', 13, 133, 158, 45);
      drawBmp(ctx, '06_P_MaterialPanel.bmp', 176, 133, 147, 45);
      drawBmp(ctx, '06_P_ZPosPanel.bmp', 327, 133, 140, 45);
      drawBmp(ctx, '06_T_Title.bmp', 8, 249, 117, 37);

      const lx = [56, 184, 313];
      for (let i = 0; i < 3; i++) {
        const prof = focusData.profile[i];
        let bmp = `06_B_Grey_Lens${i + 1}.bmp`;
        if (focusHighlightKey === `lens_${i}` && prof.calibrated) {
          bmp = `06_B_Green_Lens${i + 1}.bmp`;
        } else if (prof.calibrated) {
          bmp = i === selectedLens ? `06_B_Green_Lens${i + 1}.bmp` : `06_B_Orange_Lens${i + 1}.bmp`;
        }
        drawBmp(ctx, bmp, lx[i], 68, 110, 43);
      }

      const goAllowed = canGoToFocus();
      const goBmp =
        focusHighlightKey === 'goto' && goAllowed
          ? '06_B_Green_GoToFocus.bmp'
          : goAllowed
            ? '06_B_Orange_GoToFocus.bmp'
            : '06_B_Grey_GoToFocus.bmp';
      drawBmp(ctx, goBmp, 13, 186, 158, 38);
      drawBmp(
        ctx,
        focusHighlightKey === 'lensSetup' ? '06_B_Green_LensSetup.bmp' : '06_B_Orange_LensSetup.bmp',
        180,
        186,
        140,
        38
      );
      drawBmp(
        ctx,
        focusHighlightKey === 'thickness' ? '06_B_Green_Thickness.bmp' : '06_B_Orange_Thickness.bmp',
        327,
        186,
        141,
        38
      );

      const selProf = focusData.profile[selectedLens];
      drawSegmentTextCentered(
        ctx,
        64,
        139,
        77,
        32,
        selProf.calibrated ? formatCoordCompact(selProf.zeroFocusMm) : '----',
        20,
        SEGMENT_CYAN,
        false,
        true
      );
      drawSegmentTextCentered(
        ctx,
        238,
        139,
        58,
        32,
        focusData.thicknessValid ? formatCoordCompact(focusData.materialThicknessMm) : '----',
        20,
        SEGMENT_CYAN,
        false,
        true
      );
      drawSegmentTextCentered(
        ctx,
        370,
        139,
        65,
        32,
        snapshot.connected ? formatCoordCompact(snapshot.mpos.z) : '----',
        20,
        SEGMENT_CYAN,
        false,
        true
      );

      drawExitBtn(364, 249);
      return;
    }

    if (currentScreen === 'lensSetup') {
      drawBaseChrome();
      drawBmp(ctx, '07_P_StepPanel.bmp', 13, 133, 193, 89);
      drawBmp(ctx, '07_P_ZPosPanel.bmp', 327, 133, 140, 45);
      drawBmp(ctx, '07_T_Title.bmp', 8, 249, 200, 38);

      const lx = [55, 184, 313];
      for (let i = 0; i < 3; i++) {
        const isSel = i === selectedLens || focusHighlightKey === `ls_lens_${i}`;
        drawBmp(ctx, `07_B_${isSel ? 'Green' : 'Orange'}_Lens${i + 1}.bmp`, lx[i], 67, 112, 44);
      }

      const sx = [18, 80, 142];
      const sNames = ['Step001', 'Step01', 'Step1mm'];
      for (let i = 0; i < 3; i++) {
        const isSel = i === lensStepIdx || focusHighlightKey === `ls_step_${i}`;
        drawBmp(ctx, `07_B_${isSel ? 'Green' : 'Orange'}_${sNames[i]}.bmp`, sx[i], 170, 58, 43);
      }

      const allowed = lensActionsAllowed();
      drawBmp(
        ctx,
        !allowed
          ? '07_B_Grey_ZUp.bmp'
          : focusHighlightKey === 'zup'
            ? '07_B_Green_ZUp.bmp'
            : '07_B_Orange_ZUp.bmp',
        233,
        132,
        87,
        43
      );
      drawBmp(
        ctx,
        !allowed
          ? '07_B_Grey_ZDown.bmp'
          : focusHighlightKey === 'zdown'
            ? '07_B_Green_ZDown.bmp'
            : '07_B_Orange_ZDown.bmp',
        233,
        183,
        87,
        41
      );
      const saveNeeded = allowed && zeroSaveNeeded();
      drawBmp(
        ctx,
        focusHighlightKey === 'set0'
          ? '07_B_Green_Set0Focus.bmp'
          : saveNeeded
            ? '07_B_Orange_Set0Focus.bmp'
            : '07_B_Grey_Set0Focus.bmp',
        327,
        186,
        142,
        38
      );

      drawSegmentTextCentered(
        ctx,
        370,
        139,
        65,
        32,
        snapshot.connected ? formatCoordCompact(snapshot.mpos.z) : '----',
        20,
        SEGMENT_CYAN,
        false,
        true
      );

      drawBmp(ctx, '00_B_TestLaser.bmp', 219, 229, 114, 60);
      if (focusHighlightKey === 'testLaser') {
        ctx.save();
        ctx.strokeStyle = '#FFD60A';
        ctx.lineWidth = 2;
        ctx.strokeRect(219, 229, 114, 60);
        ctx.restore();
      }

      drawBmp(ctx, exitYellow ? '09_B_Back_Yellow.bmp' : '09_B_Back.bmp', 344, 249, 130, 38);
      return;
    }

    if (currentScreen === 'thickness') {
      drawBaseChrome();
      drawBmp(ctx, '08_P_MaterialPanel.bmp', 140, 68, 200, 85);
      drawBmp(ctx, '08_T_Title.bmp', 7, 250, 332, 38);

      drawBmp(
        ctx,
        focusHighlightKey === 'tminus' ? '08_B_Green_Minus.bmp' : '08_B_Orange_Minus.bmp',
        54,
        86,
        70,
        48
      );
      drawBmp(
        ctx,
        focusHighlightKey === 'tplus' ? '08_B_Green_Plus.bmp' : '08_B_Orange_Plus.bmp',
        356,
        86,
        70,
        48
      );
      drawBmp(
        ctx,
        thicknessStepIdx === 0 ? '08_B_Green_Step01.bmp' : '08_B_Orange_Step01.bmp',
        123,
        171,
        51,
        43
      );
      drawBmp(
        ctx,
        thicknessStepIdx === 1 ? '08_B_Green_Step1mm.bmp' : '08_B_Orange_Step1mm.bmp',
        179,
        171,
        55,
        43
      );

      const dirty = !focusData.thicknessValid || Math.abs(workingThickness - focusData.materialThicknessMm) > 0.005;
      drawBmp(
        ctx,
        !dirty
          ? '08_B_Grey_Save.bmp'
          : focusHighlightKey === 'tsave'
            ? '08_B_Green_Save.bmp'
            : '08_B_Orange_Save.bmp',
        259,
        172,
        104,
        44
      );

      drawSegmentTextCentered(
        ctx,
        190,
        101,
        97,
        42,
        formatCoordCompact(workingThickness),
        20,
        SEGMENT_CYAN,
        false,
        true
      );
      drawBmp(ctx, exitYellow ? '09_B_Back_Yellow.bmp' : '09_B_Back.bmp', 344, 250, 130, 38);
      return;
    }

    if (currentScreen === 'materialTest') {
      drawBaseChrome();

      if (matModal.kind === 'monitor') {
        drawBmp(ctx, '09_P_MaterialTestMonitor.bmp', 0, 49, 480, 240);
        const est = jobProgress.estimatedTotalSec || estimateMaterialTestDurationSec(materialSettings);
        const elapsed = Math.floor(jobProgress.elapsedSec);
        const remaining = Math.max(0, est - elapsed);
        let percent = est > 0 ? Math.floor((elapsed * 100) / est) : 0;
        if (jobProgress.finished) percent = 100;
        else if (percent >= 100) percent = 99;

        const field = (x: number, y: number, w: number, h: number, txt: string, color = '#FFFFFF') => {
          drawSegmentTextCentered(ctx, x, y + 49, w, h, txt, 14, color, true, true);
        };

        field(29, 39, 65, 19, snapshot.connected ? snapshot.mpos.x.toFixed(2) : '--.--');
        field(165, 39, 65, 19, snapshot.connected ? snapshot.mpos.y.toFixed(2) : '--.--');
        field(53, 89, 52, 19, String(Math.round(snapshot.feedRate)));
        const pwrS = snapshot.laserOn ? Math.round(snapshot.laserPowerS) : 0;
        const pwrPct = Math.round((pwrS * 100) / Math.max(1, snapshot.axisSettings.laserMaxS));
        field(203, 89, 40, 19, String(pwrS));
        field(248, 89, 28, 19, String(pwrPct));

        const fmtClock = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
        field(95, 133, 61, 19, fmtClock(elapsed));
        field(219, 133, 61, 19, fmtClock(remaining));
        field(252, 161, 28, 19, String(percent));

        drawAlphaCentered(ctx, 317, 24 + 49, 147, 26, materialSettings.engraveMode ? 'ENGRAVE' : 'CUT', '#00FFFF', 2);
        field(317, 87, 47, 19, String(Math.round(materialSettings.widthMm)));
        field(384, 87, 47, 19, String(Math.round(materialSettings.heightMm)));
        field(317, 133, 29, 19, String(materialSettings.gridSize));
        field(366, 133, 29, 19, String(materialSettings.gridSize));

        // Progress track
        const fillW = Math.round((216 * percent) / 100);
        if (fillW > 0) {
          ctx.fillStyle = '#00FFFF';
          ctx.fillRect(20, 167 + 49, fillW, 9);
        }

        const isHold = jobProgress.paused || snapshot.state === 'Hold';
        const monitorStatusText = isHold ? 'FEED HOLD - PAUSED' : matModal.eventText;
        const monitorStatusColor = isHold ? '#FFE040' : '#00FFFF';
        drawAlphaCentered(ctx, 15, 193 + 49, 271, 36, monitorStatusText, monitorStatusColor, 2);

        // HOLD / CYCLE START button directly above ABORT JOB (318..463, y=214..241)
        const holdBmp = isHold ? '09_B_MonitorCycleStart.bmp' : '09_B_MonitorHold.bmp';
        if (!drawBmp(ctx, holdBmp, 318, 214, 146, 28)) {
          ctx.save();
          ctx.fillStyle = isHold ? '#0A5E1D' : '#8A5600';
          ctx.strokeStyle = isHold ? '#28EB4E' : '#FFD430';
          ctx.lineWidth = 1.5;
          ctx.fillRect(318, 214, 146, 28);
          ctx.strokeRect(318.5, 214.5, 145, 27);
          drawFirmwareText(ctx, isHold ? 344 : 368, 221, isHold ? 'CYCLE START' : 'HOLD', '#FFFFFF', 12);
          ctx.restore();
        }
        if (matPressedBtn === 'hold') {
          ctx.strokeStyle = isHold ? '#28EB4E' : '#FFE040';
          ctx.lineWidth = 2;
          ctx.strokeRect(318, 214, 146, 28);
        }
        if (matPressedBtn === 'abort') {
          ctx.strokeStyle = '#FF0000';
          ctx.lineWidth = 2;
          ctx.strokeRect(318, 250, 145, 27);
        }
        return;
      }

      // Base Material Test scene
      ctx.fillStyle = '#000000';
      ctx.fillRect(2, 45, 475, 245);

      const n = materialSettings.gridSize;
      const gridX = 69;
      const gridY = 70;
      const gridW = 250;
      const gridH = 142;

      // Bounding box enclosing dynamic top label, matrix, scales, SPEED and POWER %,
      // positioned left enough for SPEED and high enough to keep 09_T_Title untouched at y=263.
      const perimX = 2;
      const perimY = 47;
      const perimW = 325; // x=2..326
      const perimH = 210; // y=47..256 (6px above 09_T_Title at y=263)

      // Dynamic test header centered above the matrix
      const modeLabel = materialSettings.engraveMode ? 'ENGRAVE' : 'CUT';
      const dynamicHeader = `${n}x${n} ${modeLabel} ${Math.round(materialSettings.widthMm)}x${Math.round(materialSettings.heightMm)} mm`;
      ctx.save();
      ctx.fillStyle = '#00FFFF';
      ctx.font = 'bold 12px "JetBrains Mono", "Fira Code", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(dynamicHeader, gridX + Math.floor(gridW / 2), 52);
      ctx.restore();

      drawBmp(ctx, '09_I_Speed.bmp', 7, gridY + Math.floor((gridH - 96) / 2), 11, 96);
      for (let r = 0; r < n; r++) {
        for (let c = 0; c < n; c++) {
          const x0 = gridX + Math.floor((c * gridW) / n) + 1;
          const x1 = gridX + Math.floor(((c + 1) * gridW) / n) - 2;
          const y0 = gridY + Math.floor((r * gridH) / n) + 1;
          const y1 = gridY + Math.floor(((r + 1) * gridH) / n) - 2;
          if (materialSettings.engraveMode) {
            const step = Math.floor(((r * n + c) * 190) / (n * n - 1));
            const shade = 238 - step;
            ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
            ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
          }
          ctx.strokeStyle = '#0099FF';
          ctx.lineWidth = 1;
          ctx.strokeRect(x0 + 0.5, y0 + 0.5, x1 - x0 - 1, y1 - y0 - 1);
        }
      }

      // Speed vertical labels (fixed-height 14px 7-segment matching MT_SPEED_LABEL_X/W)
      for (let r = 0; r < n; r++) {
        const val = Math.round(
          materialSettings.speedMin +
            ((materialSettings.speedMax - materialSettings.speedMin) * r) / Math.max(1, n - 1)
        );
        const y0 = gridY + Math.floor((r * gridH) / n);
        const y1 = gridY + Math.floor(((r + 1) * gridH) / n);
        drawSegmentTextCentered(ctx, 19, y0, 49, y1 - y0, String(val), 14, '#FFFFFF', true, false);
      }

      // Power horizontal labels (fixed-height 14px 7-segment)
      for (let c = 0; c < n; c++) {
        const val = Math.round(
          materialSettings.powerMin +
            ((materialSettings.powerMax - materialSettings.powerMin) * c) / Math.max(1, n - 1)
        );
        const x0 = gridX + Math.floor((c * gridW) / n);
        const x1 = gridX + Math.floor(((c + 1) * gridW) / n);
        drawSegmentTextCentered(ctx, x0, 213, x1 - x0, 19, String(val), 14, '#FFFFFF', true, false);
      }
      drawBmp(ctx, '09_I_Power.bmp', gridX + Math.floor((gridW - 96) / 2), 233, 96, 18);

      // Orange corner delimiters around the complete test area;
      // connect into a full dashed perimeter while FRAMING... is active.
      ctx.save();
      ctx.strokeStyle = '#FF9E1B';
      ctx.lineWidth = 2;
      const px0 = perimX + 1;
      const py0 = perimY + 1;
      const px1 = perimX + perimW - 2;
      const py1 = perimY + perimH - 2;
      const cornerArm = 13;
      if (framePendingInfo) {
        ctx.save();
        ctx.setLineDash([7, 5]);
        ctx.lineDashOffset = -(Math.floor(tickNow / 90) % 12);
        ctx.strokeRect(px0, py0, px1 - px0, py1 - py0);
        ctx.restore();
        // Emphasize the 4 corner brackets anchored to the dashed perimeter
        const smallArm = 9;
        ctx.beginPath();
        ctx.moveTo(px0, py0 + smallArm); ctx.lineTo(px0, py0); ctx.lineTo(px0 + smallArm, py0);
        ctx.moveTo(px1 - smallArm, py0); ctx.lineTo(px1, py0); ctx.lineTo(px1, py0 + smallArm);
        ctx.moveTo(px0, py1 - smallArm); ctx.lineTo(px0, py1); ctx.lineTo(px0 + smallArm, py1);
        ctx.moveTo(px1 - smallArm, py1); ctx.lineTo(px1, py1); ctx.lineTo(px1, py1 - smallArm);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.moveTo(px0, py0 + cornerArm); ctx.lineTo(px0, py0); ctx.lineTo(px0 + cornerArm, py0);
        ctx.moveTo(px1 - cornerArm, py0); ctx.lineTo(px1, py0); ctx.lineTo(px1, py0 + cornerArm);
        ctx.moveTo(px0, py1 - cornerArm); ctx.lineTo(px0, py1); ctx.lineTo(px0 + cornerArm, py1);
        ctx.moveTo(px1 - cornerArm, py1); ctx.lineTo(px1, py1); ctx.lineTo(px1, py1 - cornerArm);
        ctx.stroke();
      }
      ctx.restore();

      drawBmp(ctx, '09_T_Title.bmp', 7, 263, 158, 25);

      // Slim 34px operational buttons aligned with grid top (y=76), centered around START JOB with 18px equidistant gaps
      const drawMatSlimBtn = (
        y: number,
        label: string,
        palette: { top: string; mid: string; bot: string; edge: string },
        kind: 'frame' | 'framing' | 'start' | 'cut' | 'engrave',
        disabled = false
      ) => {
        const x = 359;
        const w = 115;
        const h = 34;
        const r = 6;
        const activePalette = disabled
          ? { top: '#262D38', mid: '#1A212B', bot: '#11161D', edge: '#3B485C' }
          : palette;
        const textColor = disabled ? '#7C93AA' : '#FFFFFF';
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(x + r, y);
        ctx.lineTo(x + w - r, y);
        ctx.quadraticCurveTo(x + w, y, x + w, y + r);
        ctx.lineTo(x + w, y + h - r);
        ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
        ctx.lineTo(x + r, y + h);
        ctx.quadraticCurveTo(x, y + h, x, y + h - r);
        ctx.lineTo(x, y + r);
        ctx.quadraticCurveTo(x, y, x + r, y);
        ctx.closePath();

        const grad = ctx.createLinearGradient(x, y, x, y + h);
        grad.addColorStop(0, activePalette.top);
        grad.addColorStop(0.5, activePalette.mid);
        grad.addColorStop(1, activePalette.bot);
        ctx.fillStyle = grad;
        ctx.fill();

        // Top glass sheen
        ctx.fillStyle = 'rgba(255, 255, 255, 0.13)';
        ctx.fillRect(x + 3, y + 2, w - 6, 12);

        ctx.strokeStyle = activePalette.edge;
        ctx.lineWidth = 1.5;
        ctx.stroke();

        const cy = y + h / 2;
        if (kind === 'frame' || kind === 'framing') {
          const ix = kind === 'framing' ? x + 10 : x + 13;
          const iy = cy - 7.5;
          const s = 15;
          const arm = 4.5;
          ctx.strokeStyle = disabled ? '#7C93AA' : kind === 'framing' ? '#F3E8FF' : '#FFC233';
          ctx.lineWidth = 2.1;
          ctx.beginPath();
          ctx.moveTo(ix, iy + arm); ctx.lineTo(ix, iy); ctx.lineTo(ix + arm, iy);
          ctx.moveTo(ix + s - arm, iy); ctx.lineTo(ix + s, iy); ctx.lineTo(ix + s, iy + arm);
          ctx.moveTo(ix, iy + s - arm); ctx.lineTo(ix, iy + s); ctx.lineTo(ix + arm, iy + s);
          ctx.moveTo(ix + s - arm, iy + s); ctx.lineTo(ix + s, iy + s); ctx.lineTo(ix + s, iy + s - arm);
          ctx.stroke();
          drawFirmwareText(
            ctx,
            kind === 'framing' ? x + 31 : x + 46,
            y + 11,
            label,
            textColor,
            kind === 'framing' ? 11 : 13
          );
        } else if (kind === 'start') {
          ctx.fillStyle = disabled ? '#7C93AA' : '#2CFF5A';
          ctx.beginPath();
          ctx.moveTo(x + 12, cy - 7);
          ctx.lineTo(x + 24, cy);
          ctx.lineTo(x + 12, cy + 7);
          ctx.closePath();
          ctx.fill();
          drawFirmwareText(ctx, x + 31, y + 10, label, textColor, 12);
        } else if (kind === 'cut') {
          // Scissors icon
          ctx.strokeStyle = textColor;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(x + 14, cy - 4.5, 2.8, 0, Math.PI * 2);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(x + 14, cy + 4.5, 2.8, 0, Math.PI * 2);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(x + 16.5, cy - 3.2);
          ctx.lineTo(x + 29, cy + 5.5);
          ctx.moveTo(x + 16.5, cy + 3.2);
          ctx.lineTo(x + 29, cy - 5.5);
          ctx.stroke();
          drawFirmwareText(ctx, x + 52, y + 10, label, textColor, 13);
        } else {
          // Engrave crosshair icon
          const cxIcon = x + 20;
          ctx.strokeStyle = textColor;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(cxIcon, cy, 6, 0, Math.PI * 2);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(cxIcon - 9, cy);
          ctx.lineTo(cxIcon + 9, cy);
          ctx.moveTo(cxIcon, cy - 9);
          ctx.lineTo(cxIcon, cy + 9);
          ctx.stroke();
          drawFirmwareText(ctx, x + 40, y + 10, label, textColor, 12);
        }
        ctx.restore();
      };

      if (framePendingInfo) {
        if (!drawBmp(ctx, '09_B_Framing.bmp', 359, 76, 115, 34)) {
          drawMatSlimBtn(
            76,
            'FRAMING...',
            { top: '#9B4DFF', mid: '#6322B8', bot: '#310E63', edge: '#C68BFF' },
            'framing'
          );
        }
      } else {
        drawMatSlimBtn(
          76,
          'FRAME',
          { top: '#E87400', mid: '#A34800', bot: '#542100', edge: '#FF9E1B' },
          'frame'
        );
      }
      drawMatSlimBtn(
        128,
        'START JOB',
        { top: '#128E30', mid: '#095A1B', bot: '#032B0C', edge: '#18EB44' },
        'start',
        framePendingInfo
      );
      drawMatSlimBtn(
        180,
        materialSettings.engraveMode ? 'ENGRAVE' : 'CUT',
        materialSettings.engraveMode
          ? { top: '#786100', mid: '#403300', bot: '#1B1500', edge: '#D4B414' }
          : { top: '#A3161D', mid: '#5A080C', bot: '#260305', edge: '#E8353E' },
        materialSettings.engraveMode ? 'engrave' : 'cut',
        framePendingInfo
      );
      drawExitBtn(359, 251, framePendingInfo);

      // Modal overlays
      if (matModal.kind === 'confirm') {
        drawBmp(ctx, '09_P_CONFIRM.bmp', 90, 70, 300, 180);
        const est = estimateMaterialTestDurationSec(materialSettings);
        const msg = `${Math.floor(est / 60)} min ${est % 60} sec`;
        const estW = msg.length * 11;
        drawFirmwareText(ctx, Math.floor((480 - estW) / 2), 135, msg, '#FFFFFF', 18);
      } else if (matModal.kind === 'info') {
        drawBmp(ctx, '09_P_INFO.bmp', 90, 70, 300, 180);
        ctx.fillStyle = '#005AC8';
        ctx.fillRect(104, 155, 272, 85);
        const lines = matModal.message
          .replace(' - ', '\n')
          .split('\n')
          .map((l) => l.trim())
          .filter(Boolean)
          .slice(0, 2);
        ctx.save();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        if (lines.length === 1) {
          ctx.fillStyle = '#FFFFFF';
          ctx.font = 'bold 14px "JetBrains Mono", "Fira Code", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
          ctx.fillText(lines[0], 240, 168);
        } else if (lines.length >= 2) {
          ctx.fillStyle = '#FFFFFF';
          ctx.font = 'bold 14px "JetBrains Mono", "Fira Code", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
          ctx.fillText(lines[0], 240, 158);
          ctx.fillStyle = '#E0F2FE';
          ctx.font = 'bold 12px "JetBrains Mono", "Fira Code", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
          ctx.fillText(lines[1], 240, 177);
        }
        // Interactive OK button inside blue INFO modal
        ctx.fillStyle = '#00449E';
        ctx.fillRect(190, 202, 100, 30);
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(190.5, 202.5, 99, 29);
        ctx.fillStyle = '#FFFFFF';
        ctx.textBaseline = 'middle';
        ctx.font = 'bold 13px "JetBrains Mono", "Fira Code", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
        ctx.fillText('OK', 240, 217);
        ctx.restore();
      } else if (matModal.kind === 'warning') {
        drawBmp(ctx, '09_P_WARNING.bmp', 90, 70, 300, 180);
        ctx.fillStyle = '#FF8C00';
        ctx.fillRect(104, 148, 272, 38);
        const lines = matModal.message
          .split('\n')
          .map((l) => l.trim())
          .filter(Boolean)
          .slice(0, 2);
        ctx.save();
        ctx.fillStyle = '#000000';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        if (lines.length === 1) {
          ctx.font = 'bold 14px "JetBrains Mono", "Fira Code", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
          ctx.fillText(lines[0], 240, 160);
        } else if (lines.length >= 2) {
          ctx.font = 'bold 13px "JetBrains Mono", "Fira Code", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
          ctx.fillText(lines[0], 240, 150);
          ctx.font = 'bold 12px "JetBrains Mono", "Fira Code", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
          ctx.fillText(lines[1], 240, 169);
        }
        ctx.restore();
      } else if (matModal.kind === 'error') {
        drawBmp(ctx, '09_P_ERROR.bmp', 90, 70, 300, 180);
        ctx.fillStyle = '#FFCC00';
        ctx.fillRect(104, 146, 272, 49);
        drawPopupWrappedText(ctx, 148, matModal.message, '#000000');
      }
      return;
    }

    if (currentScreen === 'materialParameters') {
      drawBaseChrome();
      drawBmp(ctx, '09_P_TestMatParam.bmp', 0, 50, 480, 240);
      drawBmp(ctx, '00_P_BottomBar.bmp', 3, 293, 474, 27);
      if (snapshot.connected) {
        drawBmp(ctx, STATUS_BMP[snapshot.state] ?? '00_I_StatIdle.bmp', 32, 297, 358, 18);
      }

      drawSegmentTextCentered(ctx, 170, 66, 82, 25, String(materialSettings.speedMin), 18, SEGMENT_CYAN, false, true);
      drawSegmentTextCentered(ctx, 170, 99, 82, 25, String(materialSettings.speedMax), 18, SEGMENT_CYAN, false, true);
      drawSegmentTextCentered(ctx, 170, 148, 82, 25, String(materialSettings.powerMin), 18, SEGMENT_CYAN, false, true);
      drawSegmentTextCentered(ctx, 170, 181, 82, 25, String(materialSettings.powerMax), 18, SEGMENT_CYAN, false, true);
      drawSegmentTextCentered(ctx, 282, 82, 80, 25, String(Number(materialSettings.heightMm.toFixed(2))), 18, SEGMENT_CYAN, false, true);
      drawSegmentTextCentered(ctx, 378, 82, 80, 25, String(Number(materialSettings.widthMm.toFixed(2))), 18, SEGMENT_CYAN, false, true);

      drawBmp(ctx, materialSettings.gridSize === 3 ? '09_B_Matrix_3x3_Sel.bmp' : '09_B_Matrix_3x3.bmp', 28, 226, 41, 52);
      drawBmp(ctx, materialSettings.gridSize === 5 ? '09_B_Matrix_5x5_Sel.bmp' : '09_B_Matrix_5x5.bmp', 114, 226, 41, 52);
      drawBmp(ctx, materialSettings.gridSize === 7 ? '09_B_Matrix_7x7_Sel.bmp' : '09_B_Matrix_7x7.bmp', 198, 226, 41, 52);
      drawBmp(ctx, defaultsBackPressed ? '09_B_Back_Yellow.bmp' : '09_B_Back.bmp', 344, 248, 130, 38);
      return;
    }

    if (currentScreen === 'materialDefaults') {
      drawBaseChrome();
      drawBmp(ctx, '09_P_DefaultTestMatParams.bmp', 0, 50, 480, 240);
      drawBmp(ctx, '00_P_BottomBar.bmp', 3, 293, 474, 27);
      if (snapshot.connected) {
        drawBmp(ctx, STATUS_BMP[snapshot.state] ?? '00_I_StatIdle.bmp', 32, 297, 358, 18);
      }

      const d = materialDefaults;
      drawSegmentTextCentered(ctx, 13, 94, 58, 25, String(d.cutSpeedMin), 18, SEGMENT_CYAN, false, true);
      drawSegmentTextCentered(ctx, 77, 94, 58, 25, String(d.cutSpeedMax), 18, SEGMENT_CYAN, false, true);
      drawSegmentTextCentered(ctx, 145, 94, 58, 25, String(d.cutPowerMin), 18, SEGMENT_CYAN, false, true);
      drawSegmentTextCentered(ctx, 209, 94, 58, 25, String(d.cutPowerMax), 18, SEGMENT_CYAN, false, true);
      drawSegmentTextCentered(ctx, 13, 172, 58, 25, String(d.engraveSpeedMin), 18, SEGMENT_CYAN, false, true);
      drawSegmentTextCentered(ctx, 77, 172, 58, 25, String(d.engraveSpeedMax), 18, SEGMENT_CYAN, false, true);
      drawSegmentTextCentered(ctx, 145, 172, 58, 25, String(d.engravePowerMin), 18, SEGMENT_CYAN, false, true);
      drawSegmentTextCentered(ctx, 209, 172, 58, 25, String(d.engravePowerMax), 18, SEGMENT_CYAN, false, true);
      drawSegmentTextCentered(ctx, 13, 250, 122, 25, String(d.areaHeightMm), 18, SEGMENT_CYAN, false, true);
      drawSegmentTextCentered(ctx, 145, 250, 122, 25, String(d.areaWidthMm), 18, SEGMENT_CYAN, false, true);
      drawSegmentTextCentered(ctx, 378, 89, 88, 25, String(d.textSpeed), 18, SEGMENT_CYAN, false, true);
      drawSegmentTextCentered(ctx, 378, 118, 88, 25, String(d.textPower), 18, SEGMENT_CYAN, false, true);
      drawSegmentTextCentered(ctx, 378, 184, 88, 25, String(d.perimeterSpeed), 18, SEGMENT_CYAN, false, true);
      drawSegmentTextCentered(ctx, 378, 213, 88, 25, String(d.perimeterPower), 18, SEGMENT_CYAN, false, true);

      drawBmp(ctx, defaultsBackPressed ? '09_B_Back_Yellow.bmp' : '09_B_Back.bmp', 344, 248, 130, 38);
      return;
    }

    if (currentScreen === 'keypad') {
      drawBaseChrome();
      drawBmp(ctx, '09_P_Tastierino.bmp', 0, 58, 480, 219);
      const meta = getMatFieldMeta(keypadField, materialSettings, materialDefaults);
      drawFirmwareText(ctx, 16, 67, meta.title, '#FFFFFF', 15);
      drawSegmentTextCentered(
        ctx,
        236,
        65,
        188,
        34,
        keypadValue || '0',
        24,
        keypadInvalid ? '#FF4444' : SEGMENT_CYAN,
        false,
        true
      );
      return;
    }

    if (currentScreen === 'job') {
      drawBaseChrome();
      const entries = sdStore.listDirectory(jobDir);
      const visibleCount = 6;

      const roundRectPath = (x: number, y: number, w: number, h: number, r: number) => {
        const radius = Math.min(r, w / 2, h / 2);
        ctx.beginPath();
        ctx.moveTo(x + radius, y);
        ctx.lineTo(x + w - radius, y);
        ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
        ctx.lineTo(x + w, y + h - radius);
        ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
        ctx.lineTo(x + radius, y + h);
        ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
        ctx.lineTo(x, y + radius);
        ctx.quadraticCurveTo(x, y, x + radius, y);
        ctx.closePath();
      };

      const drawPanelCard = (
        x: number,
        y: number,
        w: number,
        h: number,
        border = '#1A75B8',
        topColor = '#061A30',
        botColor = '#020B16',
        r = 7
      ) => {
        ctx.save();
        const grad = ctx.createLinearGradient(x, y, x, y + h);
        grad.addColorStop(0, topColor);
        grad.addColorStop(1, botColor);
        roundRectPath(x, y, w, h, r);
        ctx.fillStyle = grad;
        ctx.fill();

        ctx.strokeStyle = border;
        ctx.lineWidth = 1.5;
        roundRectPath(x + 0.75, y + 0.75, w - 1.5, h - 1.5, Math.max(2, r - 0.5));
        ctx.stroke();

        // Top subtle inner sheen matching BIQU TFT panels
        ctx.strokeStyle = 'rgba(160, 230, 255, 0.16)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x + r, y + 2);
        ctx.lineTo(x + w - r, y + 2);
        ctx.stroke();
        ctx.restore();
      };

      const drawDigitalWell = (x: number, y: number, w: number, h: number, border = '#1C4163') => {
        ctx.save();
        roundRectPath(x, y, w, h, 4);
        ctx.fillStyle = '#03080F';
        ctx.fill();
        ctx.strokeStyle = border;
        ctx.lineWidth = 1;
        roundRectPath(x + 0.5, y + 0.5, w - 1, h - 1, 3.5);
        ctx.stroke();
        ctx.restore();
      };

      const drawWorkspaceBanner = (title: string, rightTag?: string, tagColor = SEGMENT_CYAN) => {
        drawPanelCard(6, 48, 468, 24, '#186CAE', '#08233E', '#031120', 5);
        drawFirmwareText(ctx, 15, 53, title, '#00E5FF', 13);
        if (rightTag) {
          const approxW = rightTag.length * 7.5;
          drawFirmwareText(ctx, Math.max(185, Math.floor(464 - approxW)), 54, rightTag, tagColor, 12);
        }
      };

      type BevelTheme = 'blue' | 'green' | 'red' | 'orange' | 'purple' | 'disabled';
      type BtnIcon = 'back' | 'up' | 'prev' | 'next' | 'play' | 'pause' | 'stop' | 'folder' | 'none';

      const drawBevelBtn = (
        x0: number,
        y0: number,
        x1: number,
        y1: number,
        label: string,
        theme: BevelTheme,
        icon: BtnIcon = 'none'
      ) => {
        const w = x1 - x0;
        const h = y1 - y0;
        const r = Math.min(7, Math.floor(h / 3));
        const palettes: Record<
          BevelTheme,
          { top: string; mid: string; bot: string; edge: string; text: string; iconCol: string }
        > = {
          blue: {
            top: '#0D5A8A',
            mid: '#063759',
            bot: '#021E33',
            edge: '#56C8FF',
            text: '#FFFFFF',
            iconCol: '#FFFFFF',
          },
          green: {
            top: '#128E30',
            mid: '#095A1B',
            bot: '#032B0C',
            edge: '#18EB44',
            text: '#FFFFFF',
            iconCol: '#2CFF5A',
          },
          red: {
            top: '#B51F26',
            mid: '#6E0E13',
            bot: '#2D0406',
            edge: '#F0444D',
            text: '#FFFFFF',
            iconCol: '#FFFFFF',
          },
          orange: {
            top: '#D26C0C',
            mid: '#A54C04',
            bot: '#4C1E00',
            edge: '#FFB246',
            text: '#FFFFFF',
            iconCol: '#FFFFFF',
          },
          purple: {
            top: '#9A3EE0',
            mid: '#762AB8',
            bot: '#380E60',
            edge: '#CD94FF',
            text: '#FFFFFF',
            iconCol: '#FFFFFF',
          },
          disabled: {
            top: '#14202E',
            mid: '#0C1520',
            bot: '#060B12',
            edge: '#2F4357',
            text: '#5D748B',
            iconCol: '#5D748B',
          },
        };
        const pal = palettes[theme];

        ctx.save();
        const grad = ctx.createLinearGradient(x0, y0, x0, y1);
        grad.addColorStop(0, pal.top);
        grad.addColorStop(0.5, pal.mid);
        grad.addColorStop(1, pal.bot);
        roundRectPath(x0, y0, w, h, r);
        ctx.fillStyle = grad;
        ctx.fill();

        // Top gloss highlight
        ctx.fillStyle = theme === 'disabled' ? 'rgba(255,255,255,0.03)' : 'rgba(255,255,255,0.12)';
        roundRectPath(x0 + 2, y0 + 2, w - 4, Math.max(4, Math.floor(h * 0.42)), Math.max(2, r - 2));
        ctx.fill();

        // Outer neon bevel border
        ctx.strokeStyle = pal.edge;
        ctx.lineWidth = 1.5;
        roundRectPath(x0 + 0.75, y0 + 0.75, w - 1.5, h - 1.5, Math.max(2, r - 0.5));
        ctx.stroke();

        const fontSize = h >= 44 ? 14 : 13;
        const charW = fontSize * 0.62;
        const iconSize = icon === 'none' ? 0 : h >= 44 ? 15 : 12;
        const gap = icon === 'none' ? 0 : 6;
        const totalContentW = iconSize + gap + label.length * charW;
        const startX = Math.floor(x0 + Math.max(6, (w - totalContentW) / 2));
        const cy = Math.floor(y0 + h / 2);

        if (icon !== 'none') {
          ctx.strokeStyle = pal.iconCol;
          ctx.fillStyle = pal.iconCol;
          ctx.lineWidth = 2;
          const ix = startX + Math.floor(iconSize / 2);
          if (icon === 'play') {
            ctx.beginPath();
            ctx.moveTo(startX + 2, cy - Math.floor(iconSize * 0.46));
            ctx.lineTo(startX + iconSize, cy);
            ctx.lineTo(startX + 2, cy + Math.floor(iconSize * 0.46));
            ctx.closePath();
            ctx.fill();
          } else if (icon === 'pause') {
            const bw = 4;
            const bh = Math.floor(iconSize * 0.78);
            ctx.fillRect(startX + 2, cy - Math.floor(bh / 2), bw, bh);
            ctx.fillRect(startX + 8, cy - Math.floor(bh / 2), bw, bh);
          } else if (icon === 'stop') {
            const d = Math.floor(iconSize * 0.36);
            ctx.lineWidth = 2.4;
            ctx.beginPath();
            ctx.moveTo(ix - d, cy - d);
            ctx.lineTo(ix + d, cy + d);
            ctx.moveTo(ix + d, cy - d);
            ctx.lineTo(ix - d, cy + d);
            ctx.stroke();
          } else if (icon === 'back') {
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(ix + 1, cy + 1, 5, -Math.PI * 0.5, Math.PI * 0.65, false);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(ix - 5, cy - 4);
            ctx.lineTo(ix + 1, cy - 7);
            ctx.lineTo(ix + 1, cy - 1);
            ctx.closePath();
            ctx.fill();
          } else if (icon === 'up') {
            ctx.beginPath();
            ctx.moveTo(ix, cy - 5);
            ctx.lineTo(ix - 5, cy + 1);
            ctx.lineTo(ix - 2, cy + 1);
            ctx.lineTo(ix - 2, cy + 5);
            ctx.lineTo(ix + 2, cy + 5);
            ctx.lineTo(ix + 2, cy + 1);
            ctx.lineTo(ix + 5, cy + 1);
            ctx.closePath();
            ctx.fill();
          } else if (icon === 'prev') {
            ctx.beginPath();
            ctx.moveTo(ix + 3, cy - 5);
            ctx.lineTo(ix - 4, cy);
            ctx.lineTo(ix + 3, cy + 5);
            ctx.closePath();
            ctx.fill();
          } else if (icon === 'next') {
            ctx.beginPath();
            ctx.moveTo(ix - 3, cy - 5);
            ctx.lineTo(ix + 4, cy);
            ctx.lineTo(ix - 3, cy + 5);
            ctx.closePath();
            ctx.fill();
          } else if (icon === 'folder') {
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.moveTo(startX + 1, cy - 5);
            ctx.lineTo(startX + 6, cy - 5);
            ctx.lineTo(startX + 8, cy - 3);
            ctx.lineTo(startX + 13, cy - 3);
            ctx.lineTo(startX + 13, cy + 5);
            ctx.lineTo(startX + 1, cy + 5);
            ctx.closePath();
            ctx.stroke();
          }
        }

        const labelX = icon === 'none' ? startX : startX + iconSize + gap;
        drawFirmwareText(ctx, labelX, Math.floor(cy - fontSize / 2) - 1, label, pal.text, fontSize);
        ctx.restore();
      };

      const drawEntryIcon = (x: number, y: number, isDir: boolean) => {
        ctx.save();
        if (isDir) {
          ctx.fillStyle = '#FFC82C';
          ctx.fillRect(x, y + 2, 6, 3);
          roundRectPath(x, y + 4, 15, 10, 2);
          ctx.fill();
          ctx.fillStyle = '#FFE484';
          ctx.fillRect(x + 1, y + 5, 13, 2);
        } else {
          roundRectPath(x + 1, y + 1, 12, 14, 2);
          ctx.fillStyle = '#093452';
          ctx.fill();
          ctx.strokeStyle = '#38D8FF';
          ctx.lineWidth = 1.2;
          ctx.stroke();
          ctx.fillStyle = '#38D8FF';
          ctx.fillRect(x + 4, y + 5, 6, 1.5);
          ctx.fillRect(x + 4, y + 8, 6, 1.5);
          ctx.fillRect(x + 4, y + 11, 4, 1.5);
        }
        ctx.restore();
      };

      const drawPreviewScene = () => {
        const fname = jobSelectedPath?.split('/').pop() ?? 'FILE';
        drawWorkspaceBanner('G-CODE PREVIEW', fname.slice(0, 26), SEGMENT_CYAN);

        // Left toolpath viewport card
        const px0 = 8;
        const py0 = 76;
        const plotW = 304;
        const plotH = 212;
        drawPanelCard(px0, py0, plotW, plotH, '#1A75B8', '#05182C', '#020B16', 7);

        const vx0 = px0 + 8;
        const vy0 = py0 + 8;
        const vw = plotW - 16;
        const vh = plotH - 16;
        drawDigitalWell(vx0, vy0, vw, vh, '#184468');

        // Subtle bed grid lines
        ctx.save();
        ctx.strokeStyle = '#0A2236';
        ctx.lineWidth = 1;
        for (let gx = vx0 + 24; gx < vx0 + vw; gx += 24) {
          ctx.beginPath();
          ctx.moveTo(gx + 0.5, vy0 + 1);
          ctx.lineTo(gx + 0.5, vy0 + vh - 1);
          ctx.stroke();
        }
        for (let gy = vy0 + 24; gy < vy0 + vh; gy += 24) {
          ctx.beginPath();
          ctx.moveTo(vx0 + 1, gy + 0.5);
          ctx.lineTo(vx0 + vw - 1, gy + 0.5);
          ctx.stroke();
        }

        // Center crosshairs
        ctx.strokeStyle = '#1D4260';
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        ctx.moveTo(vx0 + vw / 2, vy0 + 2);
        ctx.lineTo(vx0 + vw / 2, vy0 + vh - 2);
        ctx.moveTo(vx0 + 2, vy0 + vh / 2);
        ctx.lineTo(vx0 + vw - 2, vy0 + vh / 2);
        ctx.stroke();
        ctx.setLineDash([]);

        if (jobAnalyzed && jobAnalyzed.previewSegments.length > 0) {
          const spanX = jobAnalyzed.maxX - jobAnalyzed.minX;
          const spanY = jobAnalyzed.maxY - jobAnalyzed.minY;
          const fitSpanX = spanX < 0.01 ? 1 : spanX;
          const fitSpanY = spanY < 0.01 ? 1 : spanY;
          const scale = Math.min((vw - 24) / fitSpanX, (vh - 24) / fitSpanY);
          const drawW = spanX * scale;
          const drawH = spanY * scale;
          const originX = vx0 + (vw - drawW) / 2;
          const originY = vy0 + (vh - drawH) / 2;

          const toScreenX = (mx: number) => originX + (mx - jobAnalyzed.minX) * scale;
          const toScreenY = (my: number) => originY + (drawH - (my - jobAnalyzed.minY) * scale);

          const traceSegments = (cutOnly: boolean) => {
            ctx.beginPath();
            for (const seg of jobAnalyzed.previewSegments) {
              if (seg.isCut !== cutOnly) continue;
              ctx.moveTo(toScreenX(seg.x0), toScreenY(seg.y0));
              ctx.lineTo(toScreenX(seg.x1), toScreenY(seg.y1));
            }
          };

          // Pass 1: Rapid / laser-off travel moves (G0 / M5 / S0) - thin dashed dark grey
          ctx.strokeStyle = '#55606E';
          ctx.lineWidth = 1;
          ctx.setLineDash([4, 3]);
          traceSegments(false);
          ctx.stroke();
          ctx.setLineDash([]);

          // Pass 2: Cutting / engraving moves (G1 / laser on) - continuous bright cyan (#00E5FF)
          ctx.strokeStyle = 'rgba(0, 229, 255, 0.25)';
          ctx.lineWidth = 3.6;
          traceSegments(true);
          ctx.stroke();

          ctx.strokeStyle = '#00E5FF';
          ctx.lineWidth = 1.6;
          traceSegments(true);
          ctx.stroke();

          const firstSeg = jobAnalyzed.previewSegments[0];
          const lastSeg = jobAnalyzed.previewSegments[jobAnalyzed.previewSegments.length - 1];
          const fx = toScreenX(firstSeg.x0);
          const fy = toScreenY(firstSeg.y0);
          const lx = toScreenX(lastSeg.x1);
          const ly = toScreenY(lastSeg.y1);

          ctx.fillStyle = '#FFFFFF';
          ctx.beginPath();
          ctx.arc(fx, fy, 3.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#18EB44';
          ctx.beginPath();
          ctx.arc(lx, ly, 3.5, 0, Math.PI * 2);
          ctx.fill();

          // Orange bounding-box corners (solid) or animated dashed perimeter tightly framing the cut figure
          const pad = 3;
          const figX0 = toScreenX(jobAnalyzed.cutMinX);
          const figX1 = toScreenX(jobAnalyzed.cutMaxX);
          const figY0 = toScreenY(jobAnalyzed.cutMaxY);
          const figY1 = toScreenY(jobAnalyzed.cutMinY);
          const bx0 = Math.max(vx0 + 2, Math.round(figX0 - pad));
          const by0 = Math.max(vy0 + 2, Math.round(figY0 - pad));
          const bx1 = Math.min(vx0 + vw - 3, Math.round(figX1 + pad));
          const by1 = Math.min(vy0 + vh - 3, Math.round(figY1 + pad));
          const bw = bx1 - bx0;
          const bh = by1 - by0;
          const arm = Math.max(4, Math.min(12, Math.floor(bw / 3), Math.floor(bh / 3)));

          ctx.strokeStyle = '#FF9500';
          ctx.lineWidth = 2;
          if (jobPreviewFraming) {
            const smallArm = Math.min(8, arm);
            ctx.save();
            ctx.setLineDash([8, 6]);
            ctx.lineDashOffset = -((tickNow / 45) % 14);
            ctx.strokeRect(bx0 + 1, by0 + 1, bw - 2, bh - 2);
            ctx.restore();

            ctx.beginPath();
            ctx.moveTo(bx0 + 1, by0 + smallArm); ctx.lineTo(bx0 + 1, by0 + 1); ctx.lineTo(bx0 + smallArm, by0 + 1);
            ctx.moveTo(bx1 - smallArm, by0 + 1); ctx.lineTo(bx1 - 1, by0 + 1); ctx.lineTo(bx1 - 1, by0 + smallArm);
            ctx.moveTo(bx0 + 1, by1 - smallArm); ctx.lineTo(bx0 + 1, by1 - 1); ctx.lineTo(bx0 + smallArm, by1 - 1);
            ctx.moveTo(bx1 - smallArm, by1 - 1); ctx.lineTo(bx1 - 1, by1 - 1); ctx.lineTo(bx1 - 1, by1 - smallArm);
            ctx.stroke();
          } else {
            ctx.beginPath();
            ctx.moveTo(bx0 + 1, by0 + arm); ctx.lineTo(bx0 + 1, by0 + 1); ctx.lineTo(bx0 + arm, by0 + 1);
            ctx.moveTo(bx1 - arm, by0 + 1); ctx.lineTo(bx1 - 1, by0 + 1); ctx.lineTo(bx1 - 1, by0 + arm);
            ctx.moveTo(bx0 + 1, by1 - arm); ctx.lineTo(bx0 + 1, by1 - 1); ctx.lineTo(bx0 + arm, by1 - 1);
            ctx.moveTo(bx1 - arm, by1 - 1); ctx.lineTo(bx1 - 1, by1 - 1); ctx.lineTo(bx1 - 1, by1 - arm);
            ctx.stroke();
          }
        } else {
          drawFirmwareText(ctx, vx0 + 52, vy0 + 88, 'NO XY MOVEMENT FOUND', '#7C93AA', 13);
        }
        ctx.restore();

        // Right telemetry card
        drawPanelCard(318, 76, 156, 142, '#1A75B8', '#061A30', '#020B16', 7);
        drawFirmwareText(ctx, 326, 82, 'JOB TELEMETRY', '#00E5FF', 11);

        const drawMetricRow = (ry: number, label: string, val: string) => {
          drawFirmwareText(ctx, 326, ry + 5, label, '#9CC5E8', 11);
          drawDigitalWell(382, ry, 84, 21);
          drawSegmentTextCentered(ctx, 384, ry + 2, 80, 17, val, 12, SEGMENT_CYAN, true, true);
        };
        drawMetricRow(101, 'LINES', String(jobAnalyzed?.totalLines ?? 0));
        drawMetricRow(127, 'MOVES', String(jobAnalyzed?.motionCount ?? 0));
        drawMetricRow(
          153,
          'X MM',
          `${Math.round(jobAnalyzed?.minX ?? 0)}-${Math.round(jobAnalyzed?.maxX ?? 0)}`
        );
        drawMetricRow(
          179,
          'Y MM',
          `${Math.round(jobAnalyzed?.minY ?? 0)}-${Math.round(jobAnalyzed?.maxY ?? 0)}`
        );

        const canFrame = Boolean(
          jobAnalyzed && jobAnalyzed.previewSegments.length > 0 && snapshot.connected && snapshot.state === 'Idle'
        );
        const canStart = Boolean(
          jobAnalyzed && snapshot.connected && snapshot.state === 'Idle' && !jobPreviewFraming
        );
        const frameBmp = jobPreviewFraming ? '10_B_PreviewFraming.bmp' : '10_B_PreviewFrame.bmp';
        if (!drawBmp(ctx, frameBmp, 321, 221, 154, 30)) {
          drawBevelBtn(
            321,
            221,
            474,
            250,
            jobPreviewFraming ? 'FRAMING...' : 'FRAME',
            jobPreviewFraming ? 'purple' : (canFrame ? 'orange' : 'disabled'),
            'none'
          );
        }
        const backBmp = jobPreviewFraming ? '10_B_PreviewBackDis.bmp' : '10_B_PreviewBack.bmp';
        if (!drawBmp(ctx, backBmp, 321, 256, 70, 31)) {
          drawBevelBtn(321, 256, 390, 286, 'BACK', jobPreviewFraming ? 'disabled' : 'blue', 'back');
        }
        const startBmp = canStart ? '10_B_PreviewStart.bmp' : '10_B_PreviewStartDis.bmp';
        if (!drawBmp(ctx, startBmp, 397, 256, 78, 31)) {
          drawBevelBtn(397, 256, 474, 286, 'START', canStart ? 'green' : 'disabled', 'play');
        }
      };

      const drawConfirmModal = (
        title: string,
        body: string,
        subNote: string,
        isDanger: boolean,
        leftLabel: string,
        leftTheme: BevelTheme,
        leftIcon: BtnIcon,
        rightLabel: string,
        rightTheme: BevelTheme,
        rightIcon: BtnIcon
      ) => {
        // Dim background layer
        ctx.save();
        ctx.fillStyle = 'rgba(0, 6, 14, 0.68)';
        ctx.fillRect(3, 45, 474, 245);

        // Modal matching 09_P_CONFIRM.bmp geometry and palette
        const mx = 75;
        const my = 74;
        const mw = 329;
        const mh = 188;
        drawPanelCard(
          mx,
          my,
          mw,
          mh,
          isDanger ? '#FF5252' : '#00A8F3',
          '#031328',
          '#010712',
          9
        );

        // Top icon matching 09_P_CONFIRM.bmp circle-i or warning triangle
        const icx = mx + 44;
        const icy = my + 27;
        if (isDanger) {
          ctx.strokeStyle = '#FFC82C';
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.moveTo(icx, icy - 13);
          ctx.lineTo(icx + 14, icy + 11);
          ctx.lineTo(icx - 14, icy + 11);
          ctx.closePath();
          ctx.stroke();
          drawFirmwareText(ctx, icx - 3, icy - 5, '!', '#FFC82C', 14);
        } else {
          ctx.strokeStyle = '#25B6FF';
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.arc(icx, icy, 13, 0, Math.PI * 2);
          ctx.stroke();
          drawFirmwareText(ctx, icx - 3, icy - 8, 'i', '#25B6FF', 16);
        }

        drawFirmwareText(ctx, mx + 72, my + 18, title, isDanger ? '#FFC82C' : '#FFFFFF', 17);

        // Thin horizontal divider matching 09_P_CONFIRM.bmp
        ctx.strokeStyle = '#3E526A';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(mx + 14, my + 51);
        ctx.lineTo(mx + mw - 14, my + 51);
        ctx.stroke();

        const bodyW = body.length * 8.4;
        drawFirmwareText(ctx, Math.floor(mx + (mw - bodyW) / 2), my + 63, body, '#FFFFFF', 14);
        if (subNote) {
          const noteW = subNote.length * 7;
          drawFirmwareText(
            ctx,
            Math.floor(mx + (mw - noteW) / 2),
            my + 86,
            subNote,
            SEGMENT_CYAN,
            12
          );
        }

        drawBevelBtn(110, 190, 235, 244, leftLabel, leftTheme, leftIcon);
        drawBevelBtn(245, 190, 370, 244, rightLabel, rightTheme, rightIcon);
        ctx.restore();
      };

      if (jobStage === 'browser') {
        drawWorkspaceBanner('SD JOB BROWSER', `${jobDir}/`, SEGMENT_CYAN);

        const visible = entries.slice(jobPageOffset, jobPageOffset + visibleCount);
        for (let i = 0; i < visibleCount; i++) {
          const y = 76 + i * 31;
          const entry = visible[i];
          if (entry) {
            drawPanelCard(
              8,
              y,
              463,
              28,
              entry.isDirectory ? '#2382C8' : '#1868A8',
              '#072038',
              '#03101D',
              5
            );
            drawEntryIcon(16, y + 6, entry.isDirectory);
            drawFirmwareText(
              ctx,
              39,
              y + 7,
              entry.name.slice(0, 30),
              entry.isDirectory ? '#FFE478' : '#FFFFFF',
              14
            );
            if (entry.isDirectory) {
              drawDigitalWell(406, y + 4, 57, 20, '#2B5B84');
              drawFirmwareText(ctx, 421, y + 8, 'DIR', '#FFC82C', 11);
            } else {
              const szLabel =
                entry.size < 1024 ? `${entry.size}B` : `${Math.floor(entry.size / 1024)}K`;
              drawDigitalWell(406, y + 4, 57, 20, '#1D496E');
              const szW = szLabel.length * 7;
              drawFirmwareText(ctx, Math.floor(406 + (57 - szW) / 2), y + 8, szLabel, SEGMENT_CYAN, 11);
            }
          } else {
            ctx.save();
            roundRectPath(8, y, 463, 28, 5);
            ctx.fillStyle = '#030911';
            ctx.fill();
            ctx.strokeStyle = '#132638';
            ctx.lineWidth = 1;
            ctx.stroke();
            ctx.restore();
          }
        }

        const hasPrev = jobPageOffset > 0;
        const hasNext = jobPageOffset + visibleCount < entries.length;
        drawBevelBtn(8, 263, 118, 289, 'UP', jobDir !== 'SD:' ? 'blue' : 'disabled', 'up');
        drawBevelBtn(126, 263, 236, 289, 'PREV', hasPrev ? 'blue' : 'disabled', 'prev');
        drawBevelBtn(244, 263, 354, 289, 'NEXT', hasNext ? 'blue' : 'disabled', 'next');
        drawBevelBtn(362, 263, 472, 289, 'BACK', 'blue', 'back');
      } else if (jobStage === 'preview') {
        drawPreviewScene();
      } else if (jobStage === 'confirm') {
        drawPreviewScene();
        const fname = (jobSelectedPath?.split('/').pop() ?? 'JOB').slice(0, 26);
        drawConfirmModal(
          'START LASER JOB?',
          'SEND G-CODE TO CONTROLLER?',
          fname,
          false,
          'CANCEL',
          'red',
          'stop',
          'EXECUTE',
          'green',
          'play'
        );
      } else if (jobStage === 'running' || jobStage === 'abortConfirm') {
        const fname = (jobSelectedPath?.split('/').pop() ?? jobProgress.label).slice(0, 28);
        drawWorkspaceBanner(
          'JOB MONITOR',
          jobProgress.paused ? 'HOLD / PAUSED' : 'STREAMING',
          jobProgress.paused ? '#FFC82C' : '#18EB44'
        );

        // Main monitor card matching 09_P_MaterialTestMonitor.bmp
        drawPanelCard(8, 76, 464, 140, '#1A75B8', '#051A30', '#020B16', 7);
        drawFirmwareText(ctx, 18, 84, 'FILE:', '#7CC2F5', 12);
        drawFirmwareText(ctx, 58, 83, fname, '#FFFFFF', 13);

        // Line progress counter in top-right well
        drawDigitalWell(330, 81, 132, 22);
        drawSegmentTextCentered(
          ctx,
          332,
          83,
          128,
          18,
          `${jobProgress.executedLines}-${jobProgress.totalLines}`,
          13,
          SEGMENT_CYAN,
          true,
          true
        );

        const pct =
          jobProgress.totalLines > 0
            ? Math.min(100, Math.floor((jobProgress.executedLines * 100) / jobProgress.totalLines))
            : 0;

        // Progress bar track + glowing cyan fill + inline value with %
        drawDigitalWell(18, 111, 372, 22, '#1E527C');
        if (pct > 0) {
          const fillW = Math.max(4, Math.round((366 * pct) / 100));
          const barGrad = ctx.createLinearGradient(21, 114, 21, 130);
          barGrad.addColorStop(0, '#5CFFFF');
          barGrad.addColorStop(1, '#00A8E8');
          ctx.fillStyle = barGrad;
          ctx.fillRect(21, 114, fillW, 16);
        }
        drawDigitalWell(396, 111, 66, 22, '#1E527C');
        {
          const pctDigits = String(pct);
          const segH = 14;
          const segW = Math.floor((segH * 9) / 17);
          const digitsW = pctDigits.length * segW + Math.max(0, pctDigits.length - 1) * 2;
          const symW = 10;
          const totalW = digitsW + 2 + symW;
          const startX = Math.floor(396 + (66 - totalW) / 2);
          drawSegmentTextCentered(ctx, startX, 113, digitsW, 18, pctDigits, segH, '#FFFFFF', true, false);
          drawFirmwareText(ctx, startX + digitsW + 2, 115, '%', '#7CC2F5', 13);
        }

        // Horizontal divider inside card
        ctx.strokeStyle = '#16456C';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(18, 141);
        ctx.lineTo(462, 141);
        ctx.stroke();

        // 4 equidistant telemetry columns: X POS (MM), Y POS (MM), FEED MM/M, LASER PWR %
        const drawTeleWell = (wx: number, ww: number, label: string, val: string, col = SEGMENT_CYAN) => {
          drawFirmwareText(ctx, wx + 2, 148, label, '#7CC2F5', 11);
          drawDigitalWell(wx, 164, ww, 36);
          drawSegmentTextCentered(ctx, wx + 2, 168, ww - 4, 28, val, 18, col, true, true);
        };

        const sec = Math.floor(jobProgress.elapsedSec);
        const clk = `${String(Math.floor(sec / 60)).padStart(2, '0')}.${String(sec % 60).padStart(2, '0')}`;
        const pwrPct = Math.round(
          ((snapshot.laserOn ? snapshot.laserPowerS : 0) * 100) /
            Math.max(1, snapshot.axisSettings.laserMaxS)
        );
        drawTeleWell(18, 105, 'X POS (MM)', snapshot.connected ? snapshot.mpos.x.toFixed(1) : '--.-');
        drawTeleWell(131, 105, 'Y POS (MM)', snapshot.connected ? snapshot.mpos.y.toFixed(1) : '--.-');
        drawTeleWell(244, 105, 'FEED MM/M', String(Math.round(snapshot.feedRate)));
        drawTeleWell(
          357,
          105,
          'LASER PWR %',
          String(pwrPct),
          snapshot.laserOn ? '#FF6B6B' : SEGMENT_CYAN
        );

        // Bottom 3 evenly spaced centered controls (144x58 each, 12px gaps, margins 12px)
        drawPanelCard(12, 224, 144, 58, '#155485', '#05172A', '#020B16', 7);
        drawFirmwareText(ctx, 22, 231, 'ELAPSED M.S', '#7CC2F5', 10);
        drawDigitalWell(20, 246, 128, 28);
        drawSegmentTextCentered(ctx, 22, 249, 124, 22, clk, 16, SEGMENT_CYAN, true, true);

        const holdBmp = jobProgress.paused ? '10_B_Resume.bmp' : '10_B_Pause.bmp';
        if (!drawBmp(ctx, holdBmp, 168, 224, 144, 58)) {
          drawBevelBtn(
            168,
            224,
            312,
            282,
            jobProgress.paused ? 'CYCLE START' : 'HOLD',
            jobProgress.paused ? 'green' : 'orange',
            jobProgress.paused ? 'play' : 'pause'
          );
        }
        if (!drawBmp(ctx, '10_B_Abort.bmp', 324, 224, 144, 58)) {
          drawBevelBtn(324, 224, 468, 282, 'ABORT JOB', 'red', 'stop');
        }

        if (jobStage === 'abortConfirm') {
          drawConfirmModal(
            'ABORT LASER JOB?',
            'STOP CONTROLLER AND LASER?',
            `${pct}% COMPLETE`,
            true,
            'NO',
            'blue',
            'back',
            'ABORT',
            'red',
            'stop'
          );
        }
      } else {
        drawWorkspaceBanner('JOB SUMMARY', jobProgress.aborted ? 'STOPPED' : 'DONE', jobProgress.aborted ? '#FF5252' : '#18EB44');

        const isAborted = jobProgress.aborted;
        drawPanelCard(
          24,
          80,
          432,
          138,
          isAborted ? '#FF5252' : '#18EB44',
          '#051A30',
          '#020B16',
          8
        );

        // Status icon circle on left of header
        ctx.save();
        ctx.strokeStyle = isAborted ? '#FF5252' : '#18EB44';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(62, 107, 14, 0, Math.PI * 2);
        ctx.stroke();
        if (isAborted) {
          ctx.beginPath();
          ctx.moveTo(56, 101);
          ctx.lineTo(68, 113);
          ctx.moveTo(68, 101);
          ctx.lineTo(56, 113);
          ctx.stroke();
        } else {
          ctx.beginPath();
          ctx.moveTo(55, 107);
          ctx.lineTo(60, 113);
          ctx.lineTo(70, 101);
          ctx.stroke();
        }
        ctx.restore();

        drawFirmwareText(
          ctx,
          88,
          98,
          isAborted ? 'JOB ABORTED BY USER' : 'JOB COMPLETED',
          isAborted ? '#FF6B6B' : '#2CFF5A',
          17
        );

        ctx.strokeStyle = '#1E4A70';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(38, 130);
        ctx.lineTo(442, 130);
        ctx.stroke();

        // Two recessed summary wells
        drawFirmwareText(ctx, 44, 142, 'EXECUTED LINES', '#7CC2F5', 11);
        drawDigitalWell(44, 158, 186, 44);
        drawSegmentTextCentered(
          ctx,
          48,
          163,
          178,
          34,
          `${jobProgress.executedLines}-${jobProgress.totalLines}`,
          18,
          SEGMENT_CYAN,
          true,
          true
        );

        drawFirmwareText(ctx, 250, 142, 'DURATION (SEC)', '#7CC2F5', 11);
        drawDigitalWell(250, 158, 186, 44);
        drawSegmentTextCentered(
          ctx,
          254,
          163,
          178,
          34,
          jobProgress.elapsedSec.toFixed(1),
          18,
          SEGMENT_CYAN,
          true,
          true
        );

        drawBevelBtn(20, 230, 220, 284, 'FILE LIST', 'blue', 'folder');
        drawBevelBtn(260, 230, 460, 284, 'MAIN MENU', 'blue', 'back');
      }
      return;
    }

    // SETTINGS & SUB-SCREENS
    drawBaseChrome(true);
    const drawSettingsBackBtn = () => {
      drawBmp(ctx, exitYellow ? '09_B_Back_Yellow.bmp' : '09_B_Back.bmp', 344, 248, 130, 38);
    };
    const drawMenuTile = (idx: number, title: string, value?: string, active = false) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const x = 14 + col * 230;
      const y = 84 + row * 46;
      ctx.fillStyle = active ? '#114B5F' : '#0B1D2C';
      ctx.strokeStyle = active ? '#00E5FF' : '#1F4B6E';
      ctx.fillRect(x, y, 220, 38);
      ctx.strokeRect(x, y, 220, 38);
      const raw = value ? `${title}: ${value}` : title;
      drawFirmwareText(ctx, x + 8, y + 11, raw.slice(0, 17), '#FFFFFF', 14);
    };
    const getReportLines = (raw: string, maxChars = 31, maxRows = 4): string[] => {
      const cleaned = raw.trim();
      if (!cleaned) return ['NO SERIAL REPORT'];
      const out: string[] = [];
      for (const line of cleaned.split(/\r?\n/)) {
        if (!line) continue;
        for (let i = 0; i < line.length && out.length < maxRows; i += maxChars) {
          out.push(line.slice(i, i + maxChars));
        }
        if (out.length >= maxRows) break;
      }
      return out.length > 0 ? out : ['NO SERIAL REPORT'];
    };

    if (currentScreen === 'settings') {
      drawFirmwareText(ctx, 16, 52, 'SETTINGS', '#00E5FF', 18);
      drawMenuTile(0, 'COMMUNICATION');
      drawMenuTile(1, 'SCREEN INFO');
      drawMenuTile(2, 'TOUCH CALIBRATION');
      drawMenuTile(3, 'MEMORY/FLASH INFO');
      drawMenuTile(4, 'ADVANCED SETUP');
      drawExitBtn(359, 247);
    } else if (currentScreen === 'communication') {
      drawFirmwareText(ctx, 16, 52, `COMMUNICATION (UART / ${snapshot.controllerFlavor.toUpperCase()})`, '#00E5FF', 16);
      drawFirmwareText(ctx, 16, 86, 'Baud Rate: 115200 bps (8N1)', '#FFFFFF', 15);
      drawFirmwareText(ctx, 16, 114, `Link State: ${snapshot.connected ? 'CONNECTED' : 'DISCONNECTED'}`, snapshot.connected ? '#4ADE80' : '#F87171', 15);
      const lines = getReportLines(snapshot.lastStatusReport, 31, 4);
      lines.forEach((ln, idx) => {
        drawFirmwareText(ctx, 16, 142 + idx * 22, ln, '#94A3B8', 13);
      });
      drawSettingsBackBtn();
    } else if (currentScreen === 'info') {
      const c22 = snapshot.bootCache.param22 ?? snapshot.axisSettings.homingMask22;
      const c44 = snapshot.bootCache.param44 ?? snapshot.axisSettings.homeCycle44;
      drawFirmwareText(ctx, 16, 52, 'FIRMWARE & MACHINE INFO', '#00E5FF', 17);
      drawFirmwareText(ctx, 16, 80, 'Board: BTT TFT35 V1.2 (STM32F103)', '#FFFFFF', 14);
      drawFirmwareText(ctx, 16, 102, 'FW: K40 Simulator (Web Canvas)', '#CBD5E1', 14);
      drawFirmwareText(ctx, 16, 124, `Bed: X=${Math.round(snapshot.axisSettings.maxTravelX)} Y=${Math.round(snapshot.axisSettings.maxTravelY)} Z=${Math.round(snapshot.axisSettings.maxTravelZ)} mm`, '#CBD5E1', 14);
      drawFirmwareText(ctx, 16, 146, `Feed: X=${Math.round(snapshot.axisSettings.maxFeedX)} Y=${Math.round(snapshot.axisSettings.maxFeedY)} Z=${Math.round(snapshot.axisSettings.maxFeedZ)} mm/min`, '#CBD5E1', 14);
      drawFirmwareText(ctx, 16, 168, `Laser Max S:${Math.round(snapshot.axisSettings.laserMaxS)} ($32=${snapshot.axisSettings.laserMode ? 1 : 0})`, '#CBD5E1', 14);
      drawFirmwareText(
        ctx,
        16,
        190,
        snapshot.controllerFlavor === 'grblHAL'
          ? `Controller FW: grblHAL 1.1f.20250101 ($22=${c22} $44=${c44})`
          : 'Controller FW: FluidNC v4.1.1',
        '#CBD5E1',
        14
      );
      drawFirmwareText(ctx, 16, 212, 'Compat: grblHAL / FluidNC ONLY', '#FBBF24', 13);
      drawFirmwareText(ctx, 16, 232, 'Classic Grbl: NOT guaranteed', '#F87171', 13);
      drawFirmwareText(ctx, 16, 258, 'Credits: ENNIO SESANA 2026', '#00E5FF', 14);
      drawSettingsBackBtn();
    } else if (currentScreen === 'memoryInfo') {
      drawFirmwareText(ctx, 16, 52, 'W25Q FLASH & STORAGE INFO', '#00E5FF', 17);
      drawFirmwareText(ctx, 16, 82, 'STM32: 148/232 KB (Free 84)', '#FFFFFF', 14);
      ctx.strokeStyle = '#1F4B6E';
      ctx.strokeRect(16, 108, 324, 14);
      ctx.fillStyle = '#EF4444';
      ctx.fillRect(17, 109, Math.round(322 * 0.64), 12);
      drawFirmwareText(ctx, 350, 107, '64%', '#FFFFFF', 14);

      drawFirmwareText(ctx, 16, 132, 'SPI EF4017: 6420/8192 KB Free 1772', '#4ADE80', 14);
      ctx.strokeStyle = '#1F4B6E';
      ctx.strokeRect(16, 158, 324, 14);
      ctx.fillStyle = '#3B82F6';
      ctx.fillRect(17, 159, Math.round(322 * 0.78), 12);
      drawFirmwareText(ctx, 350, 157, '78%', '#FFFFFF', 14);
      drawSettingsBackBtn();
    } else if (currentScreen === 'advancedSetup') {
      if (focusResetConfirm === 'confirm') {
        ctx.fillStyle = LCD_BG_HEX;
        ctx.fillRect(0, 0, LCD_WIDTH, LCD_HEIGHT);
        drawFirmwareText(ctx, 52, 75, 'RESET FOCUS DATA?', '#00E5FF', 18);
        drawFirmwareText(ctx, 52, 112, 'Clears all lens calibration', '#FFFFFF', 15);
        drawFirmwareText(ctx, 52, 136, 'and saved material thickness.', '#FFFFFF', 15);
        ctx.fillStyle = '#0B1D2C';
        ctx.strokeStyle = '#1F4B6E';
        ctx.fillRect(45, 190, 175, 60);
        ctx.strokeRect(45, 190, 175, 60);
        drawFirmwareText(ctx, 90, 212, 'CONFIRM', '#F87171', 16);
        ctx.fillStyle = '#0B1D2C';
        ctx.fillRect(260, 190, 175, 60);
        ctx.strokeRect(260, 190, 175, 60);
        drawFirmwareText(ctx, 312, 212, 'CANCEL', '#FFFFFF', 16);
      } else if (focusResetConfirm === 'done') {
        ctx.fillStyle = LCD_BG_HEX;
        ctx.fillRect(0, 0, LCD_WIDTH, LCD_HEIGHT);
        drawFirmwareText(ctx, 75, 115, 'FOCUS DATA RESET', '#4ADE80', 18);
        drawFirmwareText(ctx, 75, 155, 'Tap to return', '#FFFFFF', 15);
      } else {
        drawFirmwareText(ctx, 16, 52, 'ADVANCED SETUP', '#00E5FF', 18);
        drawMenuTile(0, 'JOG DIRECTIONS');
        drawMenuTile(1, 'XYZ DIAGNOSTICS');
        drawMenuTile(2, 'FORCE HOMING', firmwareSettings.forceHomingDebugEnabled ? 'ON' : 'OFF', firmwareSettings.forceHomingDebugEnabled);
        drawMenuTile(3, 'RESET FOCUS DATA');
        drawMenuTile(4, 'SAVE GCODE', firmwareSettings.sdTestMatJobEnabled ? 'ON' : 'OFF', firmwareSettings.sdTestMatJobEnabled);
        drawMenuTile(5, 'SAVE LOG', firmwareSettings.sdSerialLogEnabled ? 'ON' : 'OFF', firmwareSettings.sdSerialLogEnabled);
        drawSettingsBackBtn();
      }
    } else if (currentScreen === 'jogDirections') {
      drawFirmwareText(ctx, 16, 52, 'JOG DIRECTIONS', '#00E5FF', 18);
      drawMenuTile(0, 'X+ DIR', firmwareSettings.jogXPositive ? 'NORMAL' : 'INVERT', firmwareSettings.jogXPositive);
      drawMenuTile(1, 'Y+ DIR', firmwareSettings.jogYPositive ? 'NORMAL' : 'INVERT', firmwareSettings.jogYPositive);
      drawMenuTile(2, 'Z+ DIR', firmwareSettings.jogZPositive ? 'NORMAL' : 'INVERT', firmwareSettings.jogZPositive);
      drawFirmwareText(ctx, 16, 184, `X: 0 TO ${firmwareSettings.jogXPositive ? '+' : '-'}${snapshot.axisSettings.maxTravelX.toFixed(2)}`, '#CBD5E1', 14);
      drawFirmwareText(ctx, 16, 210, `Y: 0 TO ${firmwareSettings.jogYPositive ? '+' : '-'}${snapshot.axisSettings.maxTravelY.toFixed(2)}`, '#CBD5E1', 14);
      drawFirmwareText(ctx, 16, 236, `Z: 0 TO ${firmwareSettings.jogZPositive ? '+' : '-'}${snapshot.axisSettings.maxTravelZ.toFixed(2)}`, '#CBD5E1', 14);
      drawSettingsBackBtn();
    } else if (currentScreen === 'xyzDiagnostics') {
      drawFirmwareText(ctx, 16, 50, 'XYZ TELEMETRY DIAGNOSTICS', '#00E5FF', 17);
      const lines = getReportLines(snapshot.lastStatusReport, 31, 3);
      lines.forEach((ln, idx) => {
        drawFirmwareText(ctx, 16, 76 + idx * 24, ln, '#94A3B8', 13);
      });
      drawFirmwareText(ctx, 16, 150, 'State:', '#FFFFFF', 14);
      drawFirmwareText(ctx, 90, 150, snapshot.connected ? snapshot.state : 'N/A', '#FFFFFF', 14);
      drawFirmwareText(ctx, 250, 150, snapshot.connected ? 'OK:YES' : 'OK:NO', snapshot.connected ? '#4ADE80' : '#F87171', 14);
      drawFirmwareText(ctx, 16, 176, 'X:', '#FFFFFF', 14);
      drawFirmwareText(ctx, 40, 176, snapshot.connected ? snapshot.mpos.x.toFixed(3) : 'N/A', snapshot.connected ? '#FFFFFF' : '#F87171', 14);
      drawFirmwareText(ctx, 166, 176, 'Y:', '#FFFFFF', 14);
      drawFirmwareText(ctx, 190, 176, snapshot.connected ? snapshot.mpos.y.toFixed(3) : 'N/A', snapshot.connected ? '#FFFFFF' : '#F87171', 14);
      drawFirmwareText(ctx, 316, 176, 'Z:', '#FFFFFF', 14);
      drawFirmwareText(ctx, 340, 176, snapshot.connected ? snapshot.mpos.z.toFixed(3) : 'N/A', snapshot.connected ? '#FFFFFF' : '#F87171', 14);
      const yn = snapshot.connected ? 'Y' : 'N';
      drawFirmwareText(ctx, 16, 202, `Valid:${yn} Fresh:${yn} Cmp:${yn}`, '#CBD5E1', 14);
      drawFirmwareText(ctx, 16, 228, `Homed: X=${snapshot.homed.x ? 'YES' : 'NO'} Y=${snapshot.homed.y ? 'YES' : 'NO'} Z=${snapshot.homed.z ? 'YES' : 'NO'}`, '#A3F7BF', 14);
      drawFirmwareText(ctx, 16, 254, `Age: ${snapshot.snapshotAgeMs} ms`, '#94A3B8', 14);
      drawSettingsBackBtn();
    } else if (currentScreen === 'touchCalibration') {
      drawFirmwareText(ctx, 16, 52, 'TOUCH CALIBRATION (SIMULATED)', '#00E5FF', 17);
      const pts = [
        { x: 40, y: 80 },
        { x: 440, y: 80 },
        { x: 440, y: 260 },
        { x: 40, y: 260 },
      ];
      if (calibStep < pts.length) {
        const pt = pts[calibStep];
        ctx.strokeStyle = '#FF3B30';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(pt.x - 14, pt.y);
        ctx.lineTo(pt.x + 14, pt.y);
        ctx.moveTo(pt.x, pt.y - 14);
        ctx.lineTo(pt.x, pt.y + 14);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 8, 0, Math.PI * 2);
        ctx.stroke();
        drawFirmwareText(ctx, 130, 155, `TAP TARGET ${calibStep + 1} / 4`, '#FFFFFF', 17);
      } else {
        drawFirmwareText(ctx, 110, 145, 'CALIBRATION COMPLETE', '#4ADE80', 18);
        drawExitBtn(359, 247);
      }
    }
  }, [
    logoReady,
    assetsReady,
    bootStage,
    currentScreen,
    snapshot,
    jobProgress,
    main2Active,
    mainShowWPos,
    jogShowWPos,
    jogStepIndex,
    jogContinuous,
    jogPressedArrow,
    laserPowerIdx,
    laserTimeIdx,
    laserFireHoldStart,
    laserFireState,
    laserCooldownUntil,
    selectedLens,
    lensStepIdx,
    thicknessStepIdx,
    workingThickness,
    focusData,
    focusHighlightKey,
    matModal,
    matPressedBtn,
    materialSettings,
    materialDefaults,
    keypadField,
    keypadValue,
    keypadInvalid,
    defaultsBackPressed,
    jobDir,
    jobSelectedPath,
    jobAnalyzed,
    jobStage,
    jobPageOffset,
    jobPreviewFraming,
    firmwareSettings,
    exitYellow,
    calibStep,
    focusResetConfirm,
    mainWarningPopup,
    framePendingInfo,
    tickNow,
    sdStore,
  ]);

  const toCanvasCoords = (e: React.PointerEvent<HTMLCanvasElement>): { x: number; y: number } => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const x = Math.round(((e.clientX - rect.left) / rect.width) * LCD_WIDTH);
    const y = Math.round(((e.clientY - rect.top) / rect.height) * LCD_HEIGHT);
    return { x: Math.max(0, Math.min(479, x)), y: Math.max(0, Math.min(319, y)) };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!assetsReady) return;
    if (bootStage === 'warning') {
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }
    if (bootStage !== 'done') return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const { x, y } = toCanvasCoords(e);

    if (currentScreen === 'move') {
      const arrowRects: TouchRect[] = [
        { x0: 149, y0: 166, x1: 212, y1: 218, id: 0 }, // X-
        { x0: 255, y0: 166, x1: 320, y1: 219, id: 1 }, // X+
        { x0: 205, y0: 216, x1: 264, y1: 283, id: 2 }, // Y-
        { x0: 205, y0: 110, x1: 264, y1: 176, id: 3 }, // Y+
        { x0: 288, y0: 218, x1: 347, y1: 284, id: 4 }, // Z-
        { x0: 288, y0: 96, x1: 345, y1: 157, id: 5 }, // Z+
      ];
      const hit = hitTest(arrowRects, x, y);
      if (hit >= 0) {
        setJogPressedArrow(hit);
        const axisMap: Array<{ axis: 'X' | 'Y' | 'Z'; sign: number }> = [
          { axis: 'X', sign: firmwareSettings.jogXPositive ? -1 : 1 },
          { axis: 'X', sign: firmwareSettings.jogXPositive ? 1 : -1 },
          { axis: 'Y', sign: firmwareSettings.jogYPositive ? -1 : 1 },
          { axis: 'Y', sign: firmwareSettings.jogYPositive ? 1 : -1 },
          { axis: 'Z', sign: firmwareSettings.jogZPositive ? -1 : 1 },
          { axis: 'Z', sign: firmwareSettings.jogZPositive ? 1 : -1 },
        ];
        const moveSpec = axisMap[hit];
        if (jogContinuous) {
          jogContinuousActiveRef.current = true;
          const limit =
            moveSpec.axis === 'X'
              ? snapshot.axisSettings.maxTravelX
              : moveSpec.axis === 'Y'
                ? snapshot.axisSettings.maxTravelY
                : snapshot.axisSettings.maxTravelZ;
          const current =
            moveSpec.axis === 'X'
              ? snapshot.mpos.x
              : moveSpec.axis === 'Y'
                ? snapshot.mpos.y
                : snapshot.mpos.z;
          const target =
            moveSpec.axis === 'Z'
              ? moveSpec.sign > 0
                ? 0
                : -limit
              : moveSpec.sign > 0
                ? Math.max(current, limit - 1)
                : Math.min(current, 1);
          const dist = target - current;
          if (Math.abs(dist) > 0.05) {
            const feed = moveSpec.axis === 'Z' ? 300 : 1800;
            grblEngine.sendCommand(`$J=G21 G91 ${moveSpec.axis}${dist.toFixed(2)} F${feed}`);
          }
        } else {
          const step = [0.01, 0.1, 1.0][jogStepIndex] * moveSpec.sign;
          const feed = moveSpec.axis === 'Z' ? 300 : 1200;
          grblEngine.sendCommand(`$J=G21 G91 ${moveSpec.axis}${step.toFixed(2)} F${feed}`);
        }
      }
      return;
    }

    if (currentScreen === 'laser') {
      if (x >= 128 && x <= 352 && y >= 147 && y <= 239) {
        if (laserPowerIdx >= 0 && laserTimeIdx >= 0 && Date.now() >= laserCooldownUntil) {
          setLaserFireHoldStart(Date.now());
        }
      }
      return;
    }

    if (currentScreen === 'materialTest' && matModal.kind === 'monitor') {
      if (x >= 318 && x <= 463 && y >= 214 && y <= 241) {
        setMatPressedBtn('hold');
      } else if (x >= 318 && x <= 463 && y >= 250 && y <= 277) {
        setMatPressedBtn('abort');
      }
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!assetsReady) return;
    if (bootStage === 'warning') {
      setBootStage('done');
      return;
    }
    if (bootStage !== 'done') return;
    const { x, y } = toCanvasCoords(e);

    if (jogPressedArrow >= 0) {
      setJogPressedArrow(-1);
    }
    if (jogContinuousActiveRef.current) {
      jogContinuousActiveRef.current = false;
      grblEngine.sendRealtimeByte(0x85);
      return;
    }
    if (laserFireHoldStart !== null) {
      setLaserFireHoldStart(null);
    }
    if (matPressedBtn) {
      setMatPressedBtn(null);
    }

    // MAIN SCREEN
    if (currentScreen === 'main') {
      if (mainWarningPopup !== 'none') {
        if (x >= 190 && x <= 290 && y >= 195 && y <= 235) {
          setMainWarningPopup('none');
        }
        return;
      }
      const rects: TouchRect[] = [
        { x0: 6, y0: 160, x1: 119, y1: 219, id: 0 },
        { x0: 124, y0: 160, x1: 237, y1: 219, id: 1 },
        { x0: 242, y0: 160, x1: 355, y1: 219, id: 2 },
        { x0: 360, y0: 160, x1: 473, y1: 219, id: 3 },
        { x0: 6, y0: 225, x1: 119, y1: 284, id: 4 },
        { x0: 124, y0: 225, x1: 237, y1: 284, id: 5 },
        { x0: 242, y0: 225, x1: 473, y1: 284, id: 6 }, // STOP
        { x0: 379, y0: 3, x1: 476, y1: 44, id: 7 }, // SETTINGS
        { x0: 4, y0: 48, x1: 198, y1: 154, id: 8 }, // MPos/WPos
        { x0: 202, y0: 49, x1: 476, y1: 154, id: 9 }, // LOGO SWAP
      ];
      const key = hitTest(rects, x, y);
      if (key === 9) setMain2Active((v) => !v);
      else if (key === 8) setMainShowWPos((v) => !v);
      else if (key === 7) onPushScreen('settings');
      else if (key === 6) {
        grblEngine.sendRealtimeByte(0x18);
        grblEngine.sendCommand('$X');
      } else if (!main2Active) {
        if (key === 0) {
          const homingAllowed =
            snapshot.controllerFlavor === 'FluidNC' || snapshot.bootCache.param22 === 3;
          if (!homingAllowed) {
            setMainWarningPopup('home');
          } else {
            onPushScreen('home');
          }
        }
        else if (key === 1) onPushScreen('move');
        else if (key === 2) onPushScreen('origin');
        else if (key === 3) grblEngine.sendCommand(snapshot.cabinLight ? 'M65 P0' : 'M64 P0');
        else if (key === 4) onPushScreen('focus');
        else if (key === 5) onPushScreen('laser');
      } else {
        if (key === 0) grblEngine.sendCommand(snapshot.cabinLight ? 'M65 P0' : 'M64 P0');
        else if (key === 1) onPushScreen('air');
        else if (key === 2) {
          if (!snapshot.axisSettings.laserMode) {
            setMainWarningPopup('laserMode');
            return;
          }
          setJobStage('browser');
          onPushScreen('job');
        } else if (key === 3) {
          if (!snapshot.axisSettings.laserMode) {
            setMainWarningPopup('laserMode');
            return;
          }
          setMatModal({ kind: 'none' });
          onPushScreen('materialTest');
        } else if (key === 4) {
          if (snapshot.state === 'Hold') grblEngine.sendRealtimeByte(0x7e);
          else grblEngine.sendRealtimeByte(0x21);
        } else if (key === 5 && snapshot.state === 'Alarm') {
          grblEngine.sendCommand('$X');
        }
      }
      return;
    }

    // Header Setup click (shared across sub-screens except settings tree)
    const headerSetupHit = x >= 390 && x <= 478 && y >= 0 && y <= 44;

    if (currentScreen === 'home') {
      if (headerSetupHit) return onPushScreen('settings');
      const showHomeXY =
        snapshot.controllerFlavor === 'FluidNC' || snapshot.bootCache.param44 === 3;
      const key = hitTest(
        [
          { x0: 214, y0: 49, x1: 342, y1: 124, id: 0 },
          { x0: 347, y0: 49, x1: 475, y1: 124, id: 1 },
          ...(showHomeXY ? [{ x0: 214, y0: 136, x1: 342, y1: 212, id: 2 }] : []),
          { x0: 347, y0: 136, x1: 475, y1: 212, id: 3 },
          { x0: 359, y0: 247, x1: 474, y1: 285, id: 4 },
        ],
        x,
        y
      );
      if (key === 0) grblEngine.sendCommand('$HX');
      else if (key === 1) grblEngine.sendCommand('$HY');
      else if (key === 2 && showHomeXY) {
        grblEngine.sendCommand(snapshot.controllerFlavor === 'grblHAL' ? '$H' : '$HXY');
      } else if (key === 3) grblEngine.sendCommand('$HZ');
      else if (key === 4) triggerExitPop();
      return;
    }

    if (currentScreen === 'move') {
      if (headerSetupHit) return onPushScreen('settings');
      const key = hitTest(
        [
          { x0: 382, y0: 53, x1: 470, y1: 91, id: 0 },
          { x0: 382, y0: 95, x1: 470, y1: 132, id: 1 },
          { x0: 382, y0: 137, x1: 470, y1: 175, id: 2 },
          { x0: 354, y0: 184, x1: 471, y1: 221, id: 3 },
          { x0: 361, y0: 246, x1: 476, y1: 284, id: 4 },
          { x0: 4, y0: 48, x1: 198, y1: 154, id: 5 },
        ],
        x,
        y
      );
      if (key === 0) {
        setJogContinuous(false);
        setJogStepIndex(0);
      } else if (key === 1) {
        setJogContinuous(false);
        setJogStepIndex(1);
      } else if (key === 2) {
        setJogContinuous(false);
        setJogStepIndex(2);
      } else if (key === 3) {
        setJogContinuous((v) => !v);
      } else if (key === 4) {
        triggerExitPop();
      } else if (key === 5) {
        setJogShowWPos((v) => !v);
      }
      return;
    }

    if (currentScreen === 'origin') {
      if (headerSetupHit) return onPushScreen('settings');
      const key = hitTest(
        [
          { x0: 214, y0: 49, x1: 342, y1: 124, id: 0 },
          { x0: 347, y0: 49, x1: 475, y1: 124, id: 1 },
          { x0: 214, y0: 136, x1: 342, y1: 212, id: 2 },
          { x0: 347, y0: 136, x1: 475, y1: 212, id: 3 },
          { x0: 359, y0: 247, x1: 474, y1: 285, id: 4 },
        ],
        x,
        y
      );
      if (key === 0) grblEngine.sendCommand('G92 X0');
      else if (key === 1) grblEngine.sendCommand('G92 Y0');
      else if (key === 2) grblEngine.sendCommand('G92 X0 Y0');
      else if (key === 3) grblEngine.sendCommand('G92 Z0');
      else if (key === 4) triggerExitPop();
      return;
    }

    if (currentScreen === 'air') {
      if (headerSetupHit) return onPushScreen('settings');
      const key = hitTest(
        [
          { x0: 10, y0: 109, x1: 154, y1: 212, id: 0 },
          { x0: 161, y0: 107, x1: 320, y1: 214, id: 1 },
          { x0: 325, y0: 109, x1: 470, y1: 212, id: 2 },
          { x0: 359, y0: 247, x1: 474, y1: 285, id: 3 },
        ],
        x,
        y
      );
      if (key === 0) {
        if (!snapshot.coolant.air) grblEngine.sendCommand('M7');
        else {
          grblEngine.sendCommand('M9');
          if (snapshot.coolant.exhaust) grblEngine.sendCommand('M8');
        }
        grblEngine.sendCommand('$G');
      } else if (key === 1) {
        grblEngine.sendCommand('M9');
        grblEngine.sendCommand('$G');
      } else if (key === 2) {
        if (!snapshot.coolant.exhaust) grblEngine.sendCommand('M8');
        else {
          grblEngine.sendCommand('M9');
          if (snapshot.coolant.air) grblEngine.sendCommand('M7');
        }
        grblEngine.sendCommand('$G');
      } else if (key === 3) {
        triggerExitPop();
      }
      return;
    }

    if (currentScreen === 'laser') {
      if (headerSetupHit) return onPushScreen('settings');
      const key = hitTest(
        [
          { x0: 12, y0: 88, x1: 86, y1: 134, id: 0 },
          { x0: 85, y0: 88, x1: 159, y1: 134, id: 1 },
          { x0: 158, y0: 88, x1: 232, y1: 134, id: 2 },
          { x0: 248, y0: 88, x1: 322, y1: 134, id: 3 },
          { x0: 321, y0: 88, x1: 395, y1: 134, id: 4 },
          { x0: 394, y0: 88, x1: 468, y1: 134, id: 5 },
          { x0: 360, y0: 248, x1: 475, y1: 286, id: 6 },
        ],
        x,
        y
      );
      if (key >= 0 && key <= 2) setLaserPowerIdx(key);
      else if (key >= 3 && key <= 5) setLaserTimeIdx(key - 3);
      else if (key === 6) triggerExitPop();
      return;
    }

    if (currentScreen === 'focus') {
      if (headerSetupHit) return onPushScreen('settings');
      const key = hitTest(
        [
          { x0: 56, y0: 67, x1: 167, y1: 111, id: 0 },
          { x0: 184, y0: 67, x1: 296, y1: 111, id: 1 },
          { x0: 313, y0: 67, x1: 424, y1: 111, id: 2 },
          { x0: 12, y0: 186, x1: 172, y1: 224, id: 3 },
          { x0: 180, y0: 186, x1: 320, y1: 224, id: 4 },
          { x0: 327, y0: 186, x1: 468, y1: 224, id: 5 },
          { x0: 364, y0: 249, x1: 478, y1: 287, id: 6 },
        ],
        x,
        y
      );
      if (key >= 0 && key <= 2) {
        if (focusData.profile[key].calibrated) {
          setSelectedLens(key as 0 | 1 | 2);
          triggerFocusHighlight(`lens_${key}`);
        }
      } else if (key === 3) {
        const prof = focusData.profile[selectedLens];
        if (prof.calibrated && focusData.thicknessValid && (snapshot.homed.z || firmwareSettings.forceHomingDebugEnabled)) {
          const targetZ = Math.max(
            -snapshot.axisSettings.maxTravelZ,
            Math.min(0, prof.zeroFocusMm - focusData.materialThicknessMm)
          );
          triggerFocusHighlight('goto', () => {
            grblEngine.sendCommand(`G21 G53 G1 Z${targetZ.toFixed(3)} F300`);
          });
        }
      } else if (key === 4) {
        triggerFocusHighlight('lensSetup', () => onPushScreen('lensSetup'));
      } else if (key === 5) {
        triggerFocusHighlight('thickness', () => onPushScreen('thickness'));
      } else if (key === 6) {
        triggerExitPop();
      }
      return;
    }

    if (currentScreen === 'lensSetup') {
      if (headerSetupHit) return onPushScreen('settings');
      const key = hitTest(
        [
          { x0: 55, y0: 67, x1: 167, y1: 111, id: 0 },
          { x0: 184, y0: 67, x1: 296, y1: 111, id: 1 },
          { x0: 313, y0: 67, x1: 425, y1: 111, id: 2 },
          { x0: 18, y0: 170, x1: 76, y1: 213, id: 3 },
          { x0: 80, y0: 170, x1: 138, y1: 213, id: 4 },
          { x0: 142, y0: 170, x1: 200, y1: 213, id: 5 },
          { x0: 233, y0: 132, x1: 320, y1: 175, id: 6 },
          { x0: 233, y0: 183, x1: 320, y1: 224, id: 7 },
          { x0: 327, y0: 186, x1: 469, y1: 224, id: 8 },
          { x0: 344, y0: 248, x1: 476, y1: 288, id: 9 },
          { x0: 219, y0: 229, x1: 333, y1: 289, id: 10 },
        ],
        x,
        y
      );
      if (key >= 0 && key <= 2) {
        setSelectedLens(key as 0 | 1 | 2);
        triggerFocusHighlight(`ls_lens_${key}`);
      } else if (key >= 3 && key <= 5) {
        setLensStepIdx((key - 3) as 0 | 1 | 2);
        triggerFocusHighlight(`ls_step_${key - 3}`);
      } else if (key === 6 || key === 7) {
        if (snapshot.connected && snapshot.state === 'Idle' && (snapshot.homed.z || firmwareSettings.forceHomingDebugEnabled)) {
          const step = [0.01, 0.1, 1.0][lensStepIdx] * (key === 6 ? 1 : -1);
          const nextZ = Math.max(-snapshot.axisSettings.maxTravelZ, Math.min(0, snapshot.mpos.z + step));
          triggerFocusHighlight(key === 6 ? 'zup' : 'zdown');
          grblEngine.sendCommand(`G21 G53 G1 Z${nextZ.toFixed(3)} F300`);
        }
      } else if (key === 8) {
        if (snapshot.connected && snapshot.state === 'Idle' && (snapshot.homed.z || firmwareSettings.forceHomingDebugEnabled)) {
          const nextProfiles: [FocusData['profile'][0], FocusData['profile'][1], FocusData['profile'][2]] = [
            { ...focusData.profile[0] },
            { ...focusData.profile[1] },
            { ...focusData.profile[2] },
          ];
          nextProfiles[selectedLens] = { calibrated: true, zeroFocusMm: Number(snapshot.mpos.z.toFixed(3)) };
          onUpdateFocusData({ ...focusData, profile: nextProfiles });
          triggerFocusHighlight('set0');
        }
      } else if (key === 9) {
        triggerExitPop();
      } else if (key === 10) {
        triggerFocusHighlight('testLaser', () => onPushScreen('laser'));
      }
      return;
    }

    if (currentScreen === 'thickness') {
      if (headerSetupHit) return onPushScreen('settings');
      const key = hitTest(
        [
          { x0: 54, y0: 86, x1: 124, y1: 134, id: 0 },
          { x0: 356, y0: 86, x1: 426, y1: 134, id: 1 },
          { x0: 123, y0: 171, x1: 174, y1: 214, id: 2 },
          { x0: 179, y0: 171, x1: 234, y1: 214, id: 3 },
          { x0: 259, y0: 172, x1: 363, y1: 216, id: 4 },
          { x0: 344, y0: 248, x1: 476, y1: 288, id: 5 },
        ],
        x,
        y
      );
      const step = [0.1, 1.0][thicknessStepIdx];
      if (key === 0) {
        setWorkingThickness((v) => Math.max(0, Number((v - step).toFixed(2))));
        triggerFocusHighlight('tminus');
      } else if (key === 1) {
        setWorkingThickness((v) => Math.min(99.9, Number((v + step).toFixed(2))));
        triggerFocusHighlight('tplus');
      } else if (key === 2) {
        setThicknessStepIdx(0);
      } else if (key === 3) {
        setThicknessStepIdx(1);
      } else if (key === 4) {
        onUpdateFocusData({
          ...focusData,
          materialThicknessMm: Number(workingThickness.toFixed(2)),
          thicknessValid: true,
        });
        triggerFocusHighlight('tsave');
      } else if (key === 5) {
        triggerExitPop();
      }
      return;
    }

    if (currentScreen === 'materialTest') {
      if (matModal.kind === 'monitor') {
        if (x >= 318 && x <= 463 && y >= 214 && y <= 241) {
          grblEngine.toggleJobPause();
        } else if (x >= 318 && x <= 463 && y >= 250 && y <= 277) {
          grblEngine.abortJob();
        }
        return;
      }

      if (matModal.kind === 'confirm') {
        if (x >= 114 && x <= 233 && y >= 200 && y <= 237) {
          setMatModal({ kind: 'none' });
        } else if (x >= 249 && x <= 369 && y >= 200 && y <= 237) {
          if (!snapshot.axisSettings.laserMode) {
            setMatModal({
              kind: 'warning',
              message: 'LASER MODE REQUIRED\nSet controller parameter $32=1',
            });
            return;
          }
          const err = validateMaterialTestSettings(
            materialSettings,
            snapshot.wpos.x,
            snapshot.wpos.y,
            snapshot.axisSettings.maxTravelX,
            snapshot.axisSettings.maxTravelY
          );
          if (err) {
            setMatModal({ kind: 'error', message: err });
            return;
          }
          const lines = generateMaterialTestGcodeLines(
            materialSettings,
            snapshot.axisSettings.laserMaxS
          );
          if (firmwareSettings.sdTestMatJobEnabled) {
            const stamp = new Date().toTimeString().slice(0, 8).replace(/:/g, '');
            sdStore.saveFile(`SD:/TESTMAT/MT_${stamp}.nc`, lines.join('\n'));
          }
          const est = estimateMaterialTestDurationSec(materialSettings);
          grblEngine.startJob(
            `Material Test ${materialSettings.gridSize}x${materialSettings.gridSize}`,
            lines,
            est
          );
          setMatModal({
            kind: 'monitor',
            eventText: `${materialSettings.engraveMode ? 'ENGRAVE' : 'CUT'} ${materialSettings.gridSize}X${materialSettings.gridSize} RUNNING`,
          });
        }
        return;
      }

      if (matModal.kind === 'info') {
        if (x >= 90 && x <= 390 && y >= 70 && y <= 250) {
          setMatModal({ kind: 'none' });
          grblEngine.resetJobState();
        }
        return;
      }

      if (matModal.kind === 'warning' || matModal.kind === 'error') {
        if (x >= 190 && x <= 290 && y >= 195 && y <= 235) {
          setMatModal({ kind: 'none' });
          grblEngine.resetJobState();
        }
        return;
      }

      if (headerSetupHit) return onPushScreen('settings');

      const key = hitTest(
        [
          { x0: 2, y0: 47, x1: 347, y1: 260, id: 0 }, // Matrix & bounded area -> Parameters
          { x0: 359, y0: 180, x1: 474, y1: 214, id: 1 }, // CUT/ENGRAVE
          { x0: 359, y0: 76, x1: 474, y1: 110, id: 2 }, // FRAME / FRAMING...
          { x0: 359, y0: 128, x1: 474, y1: 162, id: 3 }, // START JOB
          { x0: 359, y0: 251, x1: 474, y1: 289, id: 4 }, // EXIT
        ],
        x,
        y
      );
      if (key === 0) {
        if (!framePendingInfo) {
          onPushScreen('materialParameters');
        }
      } else if (key === 1) {
        if (framePendingInfo) return;
        const nextEngrave = !materialSettings.engraveMode;
        onUpdateMaterialSettings({
          ...materialSettings,
          engraveMode: nextEngrave,
          speedMin: nextEngrave ? materialDefaults.engraveSpeedMin : materialDefaults.cutSpeedMin,
          speedMax: nextEngrave ? materialDefaults.engraveSpeedMax : materialDefaults.cutSpeedMax,
          powerMin: nextEngrave ? materialDefaults.engravePowerMin : materialDefaults.cutPowerMin,
          powerMax: nextEngrave ? materialDefaults.engravePowerMax : materialDefaults.cutPowerMax,
        });
      } else if (key === 2) {
        if (framePendingInfo) {
          grblEngine.abortJob();
          grblEngine.resetJobState();
          setFramePendingInfo(false);
          return;
        }
        if (!snapshot.connected || snapshot.state !== 'Idle') {
          setMatModal({ kind: 'warning', message: 'CONTROLLER NOT READY' });
          return;
        }
        const frameLines = generateFrameGcodeLines(materialSettings);
        frameLines.forEach((line) => {
          if (!line.startsWith(';')) grblEngine.sendCommand(line);
        });
        if (grblEngine.isBusy()) {
          setFramePendingInfo(true);
        } else {
          setMatModal({
            kind: 'info',
            message: 'FRAME COMPLETE\nBoundary trace finished',
          });
        }
      } else if (key === 3) {
        if (framePendingInfo) return;
        if (!snapshot.connected) {
          setMatModal({ kind: 'warning', message: 'CONTROLLER OFFLINE' });
          return;
        }
        if (snapshot.state === 'Alarm') {
          setMatModal({ kind: 'warning', message: 'ALARM LOCK ACTIVE' });
          return;
        }
        if (snapshot.state !== 'Idle') {
          setMatModal({ kind: 'warning', message: 'MACHINE IS BUSY' });
          return;
        }
        if (!snapshot.axisSettings.laserMode) {
          setMatModal({
            kind: 'warning',
            message: 'LASER MODE REQUIRED\nSet controller parameter $32=1',
          });
          return;
        }
        setMatModal({ kind: 'confirm' });
      } else if (key === 4) {
        if (framePendingInfo) return;
        setFramePendingInfo(false);
        triggerExitPop();
      }
      return;
    }

    if (currentScreen === 'materialParameters') {
      if (headerSetupHit) return onPushScreen('settings');
      const rects: Array<TouchRect & { field?: MaterialFieldId }> = [
        { x0: 170, y0: 65, x1: 252, y1: 90, id: 0, field: 'speedMin' },
        { x0: 170, y0: 98, x1: 252, y1: 123, id: 1, field: 'speedMax' },
        { x0: 170, y0: 147, x1: 252, y1: 172, id: 2, field: 'powerMin' },
        { x0: 170, y0: 180, x1: 252, y1: 205, id: 3, field: 'powerMax' },
        { x0: 282, y0: 81, x1: 362, y1: 106, id: 4, field: 'heightMm' },
        { x0: 378, y0: 81, x1: 458, y1: 106, id: 5, field: 'widthMm' },
        { x0: 6, y0: 220, x1: 92, y1: 284, id: 6 },
        { x0: 92, y0: 220, x1: 176, y1: 284, id: 7 },
        { x0: 176, y0: 220, x1: 261, y1: 284, id: 8 },
        { x0: 267, y0: 248, x1: 337, y1: 285, id: 9 },
        { x0: 344, y0: 246, x1: 479, y1: 284, id: 10 },
      ];
      const key = hitTest(rects, x, y);
      if (key >= 0 && key <= 5 && rects[key].field) {
        const fid = rects[key].field!;
        const meta = getMatFieldMeta(fid, materialSettings, materialDefaults);
        setKeypadField(fid);
        setKeypadValue(meta.initial);
        setKeypadFirstDigit(true);
        setKeypadInvalid(false);
        onPushScreen('keypad');
      } else if (key === 6) {
        onUpdateMaterialSettings({ ...materialSettings, gridSize: 3 });
      } else if (key === 7) {
        onUpdateMaterialSettings({ ...materialSettings, gridSize: 5 });
      } else if (key === 8) {
        onUpdateMaterialSettings({ ...materialSettings, gridSize: 7 });
      } else if (key === 9) {
        onPushScreen('materialDefaults');
      } else if (key === 10) {
        setDefaultsBackPressed(true);
        window.setTimeout(() => {
          setDefaultsBackPressed(false);
          onPopScreen();
        }, 160);
      }
      return;
    }

    if (currentScreen === 'materialDefaults') {
      if (headerSetupHit) return onPushScreen('settings');
      const rects: Array<TouchRect & { field?: MaterialFieldId }> = [
        { x0: 13, y0: 93, x1: 71, y1: 118, id: 0, field: 'cutSpeedMin' },
        { x0: 77, y0: 93, x1: 135, y1: 118, id: 1, field: 'cutSpeedMax' },
        { x0: 145, y0: 93, x1: 203, y1: 118, id: 2, field: 'cutPowerMin' },
        { x0: 209, y0: 93, x1: 267, y1: 118, id: 3, field: 'cutPowerMax' },
        { x0: 13, y0: 171, x1: 71, y1: 196, id: 4, field: 'engraveSpeedMin' },
        { x0: 77, y0: 171, x1: 135, y1: 196, id: 5, field: 'engraveSpeedMax' },
        { x0: 145, y0: 171, x1: 203, y1: 196, id: 6, field: 'engravePowerMin' },
        { x0: 209, y0: 171, x1: 267, y1: 196, id: 7, field: 'engravePowerMax' },
        { x0: 13, y0: 249, x1: 135, y1: 274, id: 8, field: 'areaHeightMm' },
        { x0: 145, y0: 249, x1: 267, y1: 274, id: 9, field: 'areaWidthMm' },
        { x0: 378, y0: 88, x1: 466, y1: 113, id: 10, field: 'textSpeed' },
        { x0: 378, y0: 117, x1: 466, y1: 142, id: 11, field: 'textPower' },
        { x0: 378, y0: 183, x1: 466, y1: 208, id: 12, field: 'perimeterSpeed' },
        { x0: 378, y0: 212, x1: 466, y1: 237, id: 13, field: 'perimeterPower' },
        { x0: 344, y0: 246, x1: 474, y1: 284, id: 14 },
      ];
      const key = hitTest(rects, x, y);
      if (key >= 0 && key <= 13 && rects[key].field) {
        const fid = rects[key].field!;
        const meta = getMatFieldMeta(fid, materialSettings, materialDefaults);
        setKeypadField(fid);
        setKeypadValue(meta.initial);
        setKeypadFirstDigit(true);
        setKeypadInvalid(false);
        onPushScreen('keypad');
      } else if (key === 14) {
        setDefaultsBackPressed(true);
        window.setTimeout(() => {
          setDefaultsBackPressed(false);
          onPopScreen();
        }, 160);
      }
      return;
    }

    if (currentScreen === 'keypad') {
      if (headerSetupHit) return onPushScreen('settings');
      const ky = 58;
      const key = hitTest(
        [
          { x0: 30, y0: ky + 46, x1: 169, y1: ky + 86, id: 1 },
          { x0: 171, y0: ky + 46, x1: 309, y1: ky + 86, id: 2 },
          { x0: 310, y0: ky + 46, x1: 450, y1: ky + 86, id: 3 },
          { x0: 30, y0: ky + 87, x1: 169, y1: ky + 126, id: 4 },
          { x0: 171, y0: ky + 87, x1: 309, y1: ky + 126, id: 5 },
          { x0: 310, y0: ky + 87, x1: 450, y1: ky + 126, id: 6 },
          { x0: 30, y0: ky + 126, x1: 169, y1: ky + 165, id: 7 },
          { x0: 171, y0: ky + 126, x1: 309, y1: ky + 165, id: 8 },
          { x0: 310, y0: ky + 126, x1: 450, y1: ky + 165, id: 9 },
          { x0: 30, y0: ky + 166, x1: 110, y1: ky + 212, id: 10 }, // CLR
          { x0: 115, y0: ky + 166, x1: 195, y1: ky + 212, id: 0 }, // 0
          { x0: 200, y0: ky + 166, x1: 280, y1: ky + 212, id: 11 }, // .
          { x0: 285, y0: ky + 166, x1: 365, y1: ky + 212, id: 12 }, // BACKSPACE
          { x0: 370, y0: ky + 166, x1: 451, y1: ky + 212, id: 13 }, // ENTER
        ],
        x,
        y
      );
      const meta = getMatFieldMeta(keypadField, materialSettings, materialDefaults);
      if (key >= 0 && key <= 9) {
        const ch = String(key);
        setKeypadInvalid(false);
        if (keypadFirstDigit) {
          setKeypadValue(ch);
          setKeypadFirstDigit(false);
        } else if (keypadValue.length < 6) {
          setKeypadValue((v) => (v === '0' ? ch : v + ch));
        }
      } else if (key === 10) {
        setKeypadValue('0');
        setKeypadFirstDigit(true);
        setKeypadInvalid(false);
      } else if (key === 11 && meta.allowDecimal) {
        setKeypadInvalid(false);
        if (keypadFirstDigit) {
          setKeypadValue('0.');
          setKeypadFirstDigit(false);
        } else if (!keypadValue.includes('.') && keypadValue.length < 5) {
          setKeypadValue((v) => v + '.');
        }
      } else if (key === 12) {
        setKeypadInvalid(false);
        setKeypadFirstDigit(false);
        setKeypadValue((v) => (v.length > 1 ? v.slice(0, -1) : '0'));
      } else if (key === 13) {
        const parsed = parseFloat(keypadValue);
        if (!Number.isFinite(parsed) || parsed < meta.min || parsed > meta.max) {
          setKeypadInvalid(true);
          return;
        }
        const finalVal = meta.allowDecimal ? Number(parsed.toFixed(2)) : Math.round(parsed);
        if (
          keypadField === 'speedMin' ||
          keypadField === 'speedMax' ||
          keypadField === 'powerMin' ||
          keypadField === 'powerMax' ||
          keypadField === 'widthMm' ||
          keypadField === 'heightMm'
        ) {
          onUpdateMaterialSettings({ ...materialSettings, [keypadField]: finalVal });
        } else {
          const nextDefs = { ...materialDefaults, [keypadField]: finalVal };
          onUpdateMaterialDefaults(nextDefs);
          onUpdateMaterialSettings({
            ...materialSettings,
            widthMm: nextDefs.areaWidthMm,
            heightMm: nextDefs.areaHeightMm,
            textSpeed: nextDefs.textSpeed,
            powerText: nextDefs.textPower,
            perimeterSpeed: nextDefs.perimeterSpeed,
            perimeterPower: nextDefs.perimeterPower,
            speedMin: materialSettings.engraveMode ? nextDefs.engraveSpeedMin : nextDefs.cutSpeedMin,
            speedMax: materialSettings.engraveMode ? nextDefs.engraveSpeedMax : nextDefs.cutSpeedMax,
            powerMin: materialSettings.engraveMode ? nextDefs.engravePowerMin : nextDefs.cutPowerMin,
            powerMax: materialSettings.engraveMode ? nextDefs.engravePowerMax : nextDefs.cutPowerMax,
          });
        }
        onPopScreen();
      }
      return;
    }

    if (currentScreen === 'job') {
      const entries = sdStore.listDirectory(jobDir);
      const visibleCount = 6;
      if (jobStage === 'browser') {
        if (headerSetupHit) return onPushScreen('settings');
        // Row clicks (0..5)
        for (let i = 0; i < visibleCount; i++) {
          const ry = 76 + i * 31;
          if (x >= 8 && x <= 471 && y >= ry && y <= ry + 28) {
            const entry = entries[jobPageOffset + i];
            if (!entry) return;
            if (entry.isDirectory) {
              setJobDir(entry.path);
              setJobPageOffset(0);
              setJobSelectedPath(null);
              setJobAnalyzed(null);
            } else {
              setJobSelectedPath(entry.path);
              setJobAnalyzed(entry.content ? analyzeGcodeFile(entry.content) : null);
              setJobStage('preview');
            }
            return;
          }
        }
        // Bottom row: UP | PREV | NEXT | BACK
        if (x >= 8 && x <= 118 && y >= 263 && y <= 289) {
          if (jobDir !== 'SD:') {
            const parts = jobDir.split('/');
            parts.pop();
            setJobDir(parts.join('/') || 'SD:');
            setJobPageOffset(0);
          }
        } else if (x >= 126 && x <= 236 && y >= 263 && y <= 289) {
          if (jobPageOffset >= visibleCount) setJobPageOffset((p) => p - visibleCount);
        } else if (x >= 244 && x <= 354 && y >= 263 && y <= 289) {
          if (jobPageOffset + visibleCount < entries.length) setJobPageOffset((p) => p + visibleCount);
        } else if (x >= 362 && x <= 472 && y >= 263 && y <= 289) {
          onPopScreen();
        }
      } else if (jobStage === 'preview') {
        if (headerSetupHit) {
          if (jobPreviewFraming) {
            grblEngine.abortJob();
            grblEngine.resetJobState();
            setJobPreviewFraming(false);
          }
          return onPushScreen('settings');
        }
        if (x >= 321 && x <= 474 && y >= 221 && y <= 250) {
          if (jobPreviewFraming) {
            grblEngine.abortJob();
            grblEngine.resetJobState();
            setJobPreviewFraming(false);
            return;
          }
          if (
            jobAnalyzed &&
            jobAnalyzed.previewSegments.length > 0 &&
            snapshot.connected &&
            snapshot.state === 'Idle'
          ) {
            const minX = jobAnalyzed.cutMinX;
            const maxX = jobAnalyzed.cutMaxX;
            const minY = jobAnalyzed.cutMinY;
            const maxY = jobAnalyzed.cutMaxY;
            const spanX = maxX - minX;
            const spanY = maxY - minY;
            const fmtMove = (dx: number, dy: number): string | null => {
              const parts: string[] = [];
              if (Math.abs(dx) >= 0.001) parts.push(`X${dx.toFixed(3)}`);
              if (Math.abs(dy) >= 0.001) parts.push(`Y${dy.toFixed(3)}`);
              return parts.length > 0 ? `G0 ${parts.join(' ')}` : null;
            };
            const cmds = ['M5', 'G21', 'G91'];
            const moves = [
              fmtMove(minX, minY),
              fmtMove(spanX, 0),
              fmtMove(0, spanY),
              fmtMove(-spanX, 0),
              fmtMove(0, -spanY),
              fmtMove(-minX, -minY),
            ];
            moves.forEach((m) => {
              if (m) cmds.push(m);
            });
            cmds.push('G90', 'M5');
            cmds.forEach((c) => grblEngine.sendCommand(c));
            if (grblEngine.isBusy()) {
              setJobPreviewFraming(true);
            }
          }
        } else if (x >= 321 && x <= 390 && y >= 256 && y <= 286) {
          if (!jobPreviewFraming) {
            setJobStage('browser');
          }
        } else if (x >= 397 && x <= 474 && y >= 256 && y <= 286) {
          if (jobAnalyzed && snapshot.connected && snapshot.state === 'Idle' && !jobPreviewFraming) {
            setJobStage('confirm');
          }
        }
      } else if (jobStage === 'confirm') {
        if (x >= 110 && x <= 235 && y >= 190 && y <= 244) {
          setJobStage('preview');
        } else if (x >= 245 && x <= 370 && y >= 190 && y <= 244) {
          if (jobAnalyzed && jobSelectedPath) {
            const fname = jobSelectedPath.split('/').pop() ?? 'Job';
            grblEngine.startJob(
              fname,
              jobAnalyzed.lines,
              Math.max(5, Math.round(jobAnalyzed.totalLines * 0.4))
            );
            setJobStage('running');
          }
        }
      } else if (jobStage === 'running') {
        if (x >= 168 && x <= 312 && y >= 224 && y <= 282) {
          grblEngine.toggleJobPause();
        } else if (x >= 324 && x <= 468 && y >= 224 && y <= 282) {
          setJobStage('abortConfirm');
        }
      } else if (jobStage === 'abortConfirm') {
        if (x >= 110 && x <= 235 && y >= 190 && y <= 244) {
          setJobStage('running');
        } else if (x >= 245 && x <= 370 && y >= 190 && y <= 244) {
          grblEngine.abortJob();
          setJobStage('result');
        }
      } else if (jobStage === 'result') {
        if (headerSetupHit) return onPushScreen('settings');
        if (x >= 20 && x <= 220 && y >= 230 && y <= 284) {
          grblEngine.resetJobState();
          setJobStage('browser');
        } else if (x >= 260 && x <= 460 && y >= 230 && y <= 284) {
          grblEngine.resetJobState();
          setJobStage('browser');
          onResetToMain();
        }
      }
      return;
    }

    // SETTINGS SCREENS
    const tileHit = () => {
      for (let idx = 0; idx < 6; idx++) {
        const col = idx % 2;
        const row = Math.floor(idx / 2);
        const tx = 14 + col * 230;
        const ty = 84 + row * 46;
        if (x >= tx && x <= tx + 220 && y >= ty && y <= ty + 38) return idx;
      }
      return -1;
    };

    if (currentScreen === 'advancedSetup' && focusResetConfirm !== 'none') {
      if (focusResetConfirm === 'confirm') {
        if (x >= 45 && x <= 220 && y >= 190 && y <= 250) {
          onUpdateFocusData({
            profile: [
              { calibrated: false, zeroFocusMm: 0 },
              { calibrated: false, zeroFocusMm: 0 },
              { calibrated: false, zeroFocusMm: 0 },
            ],
            materialThicknessMm: 0,
            thicknessValid: false,
          });
          setFocusResetConfirm('done');
        } else if (x >= 260 && x <= 435 && y >= 190 && y <= 250) {
          setFocusResetConfirm('none');
        }
      } else {
        setFocusResetConfirm('none');
      }
      return;
    }

    const isSettingsBackScreen =
      currentScreen === 'communication' ||
      currentScreen === 'info' ||
      currentScreen === 'memoryInfo' ||
      currentScreen === 'advancedSetup' ||
      currentScreen === 'jogDirections' ||
      currentScreen === 'xyzDiagnostics';

    if (isSettingsBackScreen) {
      if (x >= 344 && x <= 474 && y >= 248 && y <= 286) {
        triggerExitPop();
        return;
      }
    } else if (x >= 359 && x <= 474 && y >= 247 && y <= 285 && currentScreen !== 'touchCalibration') {
      triggerExitPop();
      return;
    }

    if (currentScreen === 'settings') {
      const idx = tileHit();
      if (idx === 0) onPushScreen('communication');
      else if (idx === 1) onPushScreen('info');
      else if (idx === 2) {
        setCalibStep(0);
        onPushScreen('touchCalibration');
      } else if (idx === 3) onPushScreen('memoryInfo');
      else if (idx === 4) onPushScreen('advancedSetup');
    } else if (currentScreen === 'advancedSetup') {
      const idx = tileHit();
      if (idx === 0) onPushScreen('jogDirections');
      else if (idx === 1) onPushScreen('xyzDiagnostics');
      else if (idx === 2) {
        onUpdateFirmwareSettings({
          ...firmwareSettings,
          forceHomingDebugEnabled: !firmwareSettings.forceHomingDebugEnabled,
        });
      } else if (idx === 3) {
        setFocusResetConfirm('confirm');
      } else if (idx === 4) {
        onUpdateFirmwareSettings({
          ...firmwareSettings,
          sdTestMatJobEnabled: !firmwareSettings.sdTestMatJobEnabled,
        });
      } else if (idx === 5) {
        onUpdateFirmwareSettings({
          ...firmwareSettings,
          sdSerialLogEnabled: !firmwareSettings.sdSerialLogEnabled,
        });
      }
    } else if (currentScreen === 'jogDirections') {
      const idx = tileHit();
      if (idx === 0) onUpdateFirmwareSettings({ ...firmwareSettings, jogXPositive: !firmwareSettings.jogXPositive });
      else if (idx === 1) onUpdateFirmwareSettings({ ...firmwareSettings, jogYPositive: !firmwareSettings.jogYPositive });
      else if (idx === 2) onUpdateFirmwareSettings({ ...firmwareSettings, jogZPositive: !firmwareSettings.jogZPositive });
    } else if (currentScreen === 'touchCalibration') {
      if (calibStep < 4) {
        setCalibStep((s) => s + 1);
      } else if (x >= 359 && x <= 474 && y >= 247 && y <= 285) {
        triggerExitPop();
      }
    }
  };

  return (
    <div className="relative flex flex-col items-center">
      {/* Authentic BTT TFT35 V1.2 Hardware Bezel */}
      <div className="relative rounded-2xl bg-gradient-to-b from-slate-800 via-slate-900 to-slate-950 p-4 sm:p-5 shadow-[0_24px_60px_rgba(0,0,0,0.75)] border border-slate-700/80">
        {/* Corner PCB mounting holes */}
        <div className="pointer-events-none absolute top-2.5 left-2.5 h-3 w-3 rounded-full bg-amber-500/80 ring-2 ring-slate-950" />
        <div className="pointer-events-none absolute top-2.5 right-2.5 h-3 w-3 rounded-full bg-amber-500/80 ring-2 ring-slate-950" />
        <div className="pointer-events-none absolute bottom-2.5 left-2.5 h-3 w-3 rounded-full bg-amber-500/80 ring-2 ring-slate-950" />
        <div className="pointer-events-none absolute bottom-2.5 right-2.5 h-3 w-3 rounded-full bg-amber-500/80 ring-2 ring-slate-950" />

        <div className="mb-2 flex items-center justify-between px-2 text-[11px] font-mono tracking-wider text-slate-400">
          <span className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-cyan-400 shadow-[0_0_8px_#22d3ee]" />
            BIGTREETECH TFT35 V1.2 · K40 LASER HMI (480×320)
          </span>
          <button
            type="button"
            onClick={onResetToMain}
            className="rounded border border-slate-700 bg-slate-800/90 px-2 py-0.5 text-[10px] text-slate-300 hover:border-cyan-500 hover:text-cyan-300 transition-colors cursor-pointer"
          >
            HOME SCREEN
          </button>
        </div>

        {/* Recessed LCD Frame */}
        <div className="overflow-hidden rounded-lg border-4 border-black bg-black shadow-inner">
          {!logoReady && !assetsReady ? (
            <div className="flex h-[320px] w-[480px] max-w-full items-center justify-center bg-[#000808] font-mono text-xs text-cyan-300">
              Loading K40 Laser HMI...
            </div>
          ) : (
            <canvas
              ref={canvasRef}
              width={LCD_WIDTH}
              height={LCD_HEIGHT}
              onPointerDown={handlePointerDown}
              onPointerUp={handlePointerUp}
              className="block w-full max-w-[640px] aspect-[480/320] touch-none select-none cursor-pointer"
              style={{ imageRendering: 'pixelated' }}
            />
          )}
        </div>

        {/* Hardware Reset button + SD slot caption matching TFT35 front bezel */}
        <div className="mt-2.5 flex items-center justify-between px-2 text-[11px] font-mono text-slate-400">
          <span>
            SCREEN: <strong className="text-cyan-300 uppercase">{currentScreen}</strong>
          </span>
          <div className="flex items-center gap-3">
            <span>SD: {sdStore.listDirectory('SD:').length} entries</span>
            <button
              type="button"
              onClick={() => {
                setMainWarningPopup('none');
                setFramePendingInfo(false);
                grblEngine.sendRealtimeByte(0x18);
                grblEngine.sendCommand('$X');
                grblEngine.startBootSequence('Hardware Reset (HW RST)');
                onResetToMain();
              }}
              className="rounded border border-rose-500/40 bg-rose-950/50 px-2.5 py-0.5 text-[10px] font-semibold text-rose-300 hover:bg-rose-900/70 transition-colors cursor-pointer"
              title="Hardware Reset Button (RST)"
            >
              HW RST
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
