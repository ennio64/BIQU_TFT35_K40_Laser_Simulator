// Preloader and registry for all original /public/bmp/*.bmp assets

const ASSET_NAMES = [
  '00_B_AirExhaust.bmp',
  '00_B_CABIN_LIGHT_OFF.bmp',
  '00_B_CABIN_LIGHT_ON.bmp',
  '00_B_CYCLE_START_GREEN.bmp',
  '00_B_Focus.bmp',
  '00_B_HOLD_YELLOW.bmp',
  '00_B_Home.bmp',
  '00_B_JOB.bmp',
  '00_B_Jog.bmp',
  '00_B_LASER_MONITOR.bmp',
  '00_B_LOCK_RED.bmp',
  '00_B_LOCK_YELLOW.bmp',
  '00_B_Origin.bmp',
  '00_B_Stop.bmp',
  '00_B_TestLaser.bmp',
  '00_B_TestMat.bmp',
  '00_B_UNLOCK_GREEN.bmp',
  '00_I_LogoFluidNC.bmp',
  '00_I_LogoGrblHAL.bmp',
  '00_I_MPos.bmp',
  '00_I_StatAlarm.bmp',
  '00_I_StatCheck.bmp',
  '00_I_StatConnOFF.bmp',
  '00_I_StatConnON.bmp',
  '00_I_StatDoor.bmp',
  '00_I_StatHold.bmp',
  '00_I_StatHoming.bmp',
  '00_I_StatIdle.bmp',
  '00_I_StatJog.bmp',
  '00_I_StatRun.bmp',
  '00_I_StatSleep.bmp',
  '00_I_WPos.bmp',
  '00_P_BottomBar.bmp',
  '00_P_CoordinatesBox.bmp',
  '00_P_MainLogoBox.bmp',
  '00_P_TopBar.bmp',
  '01_B_ZeroX.bmp',
  '01_B_ZeroXY.bmp',
  '01_B_ZeroY.bmp',
  '01_B_ZeroZ.bmp',
  '01_T_Title.bmp',
  '02_B_Continuous_OFF.bmp',
  '02_B_Continuous_ON.bmp',
  '02_B_Exit.bmp',
  '02_B_ExitBlue.bmp',
  '02_B_ExitDis.bmp',
  '02_B_ExitYellow.bmp',
  '02_B_Step001_OFF.bmp',
  '02_B_Step001_ON.bmp',
  '02_B_Step01_OFF.bmp',
  '02_B_Step01_ON.bmp',
  '02_B_Step1_OFF.bmp',
  '02_B_Step1_ON.bmp',
  '02_B_Xminus_OFF.bmp',
  '02_B_Xminus_ON.bmp',
  '02_B_Xplus_OFF.bmp',
  '02_B_Xplus_ON.bmp',
  '02_B_Yminus_OFF.bmp',
  '02_B_Yminus_ON.bmp',
  '02_B_Yplus_OFF.bmp',
  '02_B_Yplus_ON.bmp',
  '02_B_Zminus_OFF.bmp',
  '02_B_Zminus_ON.bmp',
  '02_B_Zplus_OFF.bmp',
  '02_B_Zplus_ON.bmp',
  '02_I_XminusLabel.bmp',
  '02_I_XplusLabel.bmp',
  '02_I_YminusLabel.bmp',
  '02_I_YplusLabel.bmp',
  '02_I_ZminusLabel.bmp',
  '02_I_ZplusLabel.bmp',
  '02_P_StepPanel.bmp',
  '02_T_Title.bmp',
  '03_B_ZeroX.bmp',
  '03_B_ZeroXY.bmp',
  '03_B_ZeroY.bmp',
  '03_B_ZeroZ.bmp',
  '03_T_Title.bmp',
  '04_B_AirAssist_OFF.bmp',
  '04_B_AirAssist_ON.bmp',
  '04_B_Exhaust_OFF.bmp',
  '04_B_Exhaust_ON.bmp',
  '04_B_Stop_OFF.bmp',
  '04_B_Stop_ON.bmp',
  '04_T_Title.bmp',
  '05_B_Fire_OFF.bmp',
  '05_B_Fire_ON.bmp',
  '05_B_Fire_RED.bmp',
  '05_B_Power05_OFF.bmp',
  '05_B_Power05_ON.bmp',
  '05_B_Power10_OFF.bmp',
  '05_B_Power10_ON.bmp',
  '05_B_Power15_OFF.bmp',
  '05_B_Power15_ON.bmp',
  '05_B_Time01s_OFF.bmp',
  '05_B_Time01s_ON.bmp',
  '05_B_Time05s_OFF.bmp',
  '05_B_Time05s_ON.bmp',
  '05_B_Time10s_OFF.bmp',
  '05_B_Time10s_ON.bmp',
  '05_I_Duration.bmp',
  '05_I_Power.bmp',
  '05_T_Title.bmp',
  '06_B_Green_GoToFocus.bmp',
  '06_B_Green_Lens1.bmp',
  '06_B_Green_Lens2.bmp',
  '06_B_Green_Lens3.bmp',
  '06_B_Green_LensSetup.bmp',
  '06_B_Green_Thickness.bmp',
  '06_B_Grey_GoToFocus.bmp',
  '06_B_Grey_Lens1.bmp',
  '06_B_Grey_Lens2.bmp',
  '06_B_Grey_Lens3.bmp',
  '06_B_Grey_LensSetup.bmp',
  '06_B_Grey_Thickness.bmp',
  '06_B_Orange_GoToFocus.bmp',
  '06_B_Orange_Lens1.bmp',
  '06_B_Orange_Lens2.bmp',
  '06_B_Orange_Lens3.bmp',
  '06_B_Orange_LensSetup.bmp',
  '06_B_Orange_Thickness.bmp',
  '06_P_MaterialPanel.bmp',
  '06_P_ZPosPanel.bmp',
  '06_P_ZeroPanel.bmp',
  '06_T_Title.bmp',
  '07_B_Green_Lens1.bmp',
  '07_B_Green_Lens2.bmp',
  '07_B_Green_Lens3.bmp',
  '07_B_Green_Set0Focus.bmp',
  '07_B_Green_Step001.bmp',
  '07_B_Green_Step01.bmp',
  '07_B_Green_Step1mm.bmp',
  '07_B_Green_ZDown.bmp',
  '07_B_Green_ZUp.bmp',
  '07_B_Grey_Set0Focus.bmp',
  '07_B_Grey_ZDown.bmp',
  '07_B_Grey_ZUp.bmp',
  '07_B_Orange_Lens1.bmp',
  '07_B_Orange_Lens2.bmp',
  '07_B_Orange_Lens3.bmp',
  '07_B_Orange_Set0Focus.bmp',
  '07_B_Orange_Step001.bmp',
  '07_B_Orange_Step01.bmp',
  '07_B_Orange_Step1mm.bmp',
  '07_B_Orange_ZDown.bmp',
  '07_B_Orange_ZUp.bmp',
  '07_P_StepPanel.bmp',
  '07_P_ZPosPanel.bmp',
  '07_T_Title.bmp',
  '08_B_Green_Minus.bmp',
  '08_B_Green_Plus.bmp',
  '08_B_Green_Save.bmp',
  '08_B_Green_Step01.bmp',
  '08_B_Green_Step1mm.bmp',
  '08_B_Grey_Save.bmp',
  '08_B_Orange_Minus.bmp',
  '08_B_Orange_Plus.bmp',
  '08_B_Orange_Save.bmp',
  '08_B_Orange_Step01.bmp',
  '08_B_Orange_Step1mm.bmp',
  '08_P_MaterialPanel.bmp',
  '08_T_Title.bmp',
  '09_B_Back.bmp',
  '09_B_Back_Yellow.bmp',
  '09_B_Cut.bmp',
  '09_B_Engrave.bmp',
  '09_B_Frame.bmp',
  '09_B_Framing.bmp',
  '09_B_Matrix_3x3.bmp',
  '09_B_Matrix_3x3_Sel.bmp',
  '09_B_Matrix_5x5.bmp',
  '09_B_Matrix_5x5_Sel.bmp',
  '09_B_Matrix_7x7.bmp',
  '09_B_Matrix_7x7_Sel.bmp',
  '09_B_MonitorCycleStart.bmp',
  '09_B_MonitorHold.bmp',
  '09_B_StartJob.bmp',
  '09_I_Power.bmp',
  '09_I_Speed.bmp',
  '09_P_CONFIRM.bmp',
  '09_P_DefaultTestMatParams.bmp',
  '09_P_ERROR.bmp',
  '09_P_INFO.bmp',
  '09_P_MaterialTestMonitor.bmp',
  '09_P_Tastierino.bmp',
  '09_P_TestMatParam.bmp',
  '09_P_WARNING.bmp',
  '09_T_Title.bmp',
  '10_B_Abort.bmp',
  '10_B_Pause.bmp',
  '10_B_PreviewBack.bmp',
  '10_B_PreviewBackDis.bmp',
  '10_B_PreviewFrame.bmp',
  '10_B_PreviewFraming.bmp',
  '10_B_PreviewStart.bmp',
  '10_B_PreviewStartDis.bmp',
  '10_B_Resume.bmp',
  'K40Logo.bmp',
] as const;

export type BmpAssetName = (typeof ASSET_NAMES)[number];

const imageCache = new Map<string, HTMLImageElement>();
const inflightLoads = new Map<string, Promise<void>>();
let preloadPromise: Promise<void> | null = null;

export function preloadBmpAsset(name: string): Promise<void> {
  const cached = imageCache.get(name);
  if (cached && cached.complete && cached.naturalWidth > 0) {
    return Promise.resolve();
  }
  const inflight = inflightLoads.get(name);
  if (inflight) return inflight;
  const p = new Promise<void>((resolve) => {
    const img = new Image();
    img.onload = () => {
      imageCache.set(name, img);
      resolve();
    };
    img.onerror = () => {
      resolve();
    };
    img.src = `/bmp/${name}`;
  });
  inflightLoads.set(name, p);
  return p;
}

export function preloadAllBmpAssets(): Promise<void> {
  if (preloadPromise) return preloadPromise;
  preloadPromise = Promise.all(ASSET_NAMES.map((name) => preloadBmpAsset(name))).then(
    () => undefined
  );
  return preloadPromise;
}

export function getBmp(name: string): HTMLImageElement | undefined {
  return imageCache.get(name);
}

export function drawBmp(
  ctx: CanvasRenderingContext2D,
  name: string,
  x: number,
  y: number,
  w?: number,
  h?: number
): boolean {
  const img = imageCache.get(name);
  if (!img || !img.complete || img.naturalWidth === 0) return false;
  if (w !== undefined && h !== undefined) {
    ctx.drawImage(img, x, y, w, h);
  } else {
    ctx.drawImage(img, x, y);
  }
  return true;
}
