import { MaterialTestDefaults, MaterialTestSettings } from './types';

export const DEFAULT_MATERIAL_PARAMS: MaterialTestDefaults = {
  cutSpeedMin: 100,
  cutSpeedMax: 600,
  cutPowerMin: 15,
  cutPowerMax: 85,
  engraveSpeedMin: 400,
  engraveSpeedMax: 2400,
  engravePowerMin: 10,
  engravePowerMax: 55,
  areaHeightMm: 70,
  areaWidthMm: 90,
  textSpeed: 900,
  textPower: 18,
  perimeterSpeed: 300,
  perimeterPower: 60,
};

export function createMaterialTestSettingsFromDefaults(
  d: MaterialTestDefaults,
  engraveMode = false,
  gridSize: 3 | 5 | 7 = 5
): MaterialTestSettings {
  return {
    speedMin: engraveMode ? d.engraveSpeedMin : d.cutSpeedMin,
    speedMax: engraveMode ? d.engraveSpeedMax : d.cutSpeedMax,
    powerMin: engraveMode ? d.engravePowerMin : d.cutPowerMin,
    powerMax: engraveMode ? d.engravePowerMax : d.cutPowerMax,
    powerText: d.textPower,
    gridSize,
    engraveMode,
    widthMm: d.areaWidthMm,
    heightMm: d.areaHeightMm,
    textSpeed: d.textSpeed,
    perimeterSpeed: d.perimeterSpeed,
    perimeterPower: d.perimeterPower,
  };
}

export function validateMaterialTestSettings(
  cfg: MaterialTestSettings,
  wposX: number,
  wposY: number,
  maxTravelX: number,
  maxTravelY: number
): string | null {
  if (cfg.speedMin <= 0 || cfg.speedMax <= 0) return 'Speed must be > 0';
  if (cfg.speedMin > cfg.speedMax) return 'Speed Min > Speed Max';
  if (cfg.powerMin < 1 || cfg.powerMax > 100) return 'Power range 1..100%';
  if (cfg.powerMin > cfg.powerMax) return 'Power Min > Power Max';
  if (cfg.widthMm < 20 || cfg.heightMm < 20) return 'Area min 20x20 mm';
  if (wposX + cfg.widthMm > maxTravelX + 0.01 || wposY + cfg.heightMm > maxTravelY + 0.01) {
    return 'Exceeds bed limits!';
  }
  return null;
}

export function estimateMaterialTestDurationSec(cfg: MaterialTestSettings): number {
  const n = cfg.gridSize;
  const labelMarginX = 16;
  const labelMarginY = 12;
  const gridW = Math.max(10, cfg.widthMm - labelMarginX - 4);
  const gridH = Math.max(10, cfg.heightMm - labelMarginY - 4);
  const cellW = (gridW / n) * 0.72;
  const cellH = (gridH / n) * 0.72;
  const avgSpeedMmMin = Math.max(50, (cfg.speedMin + cfg.speedMax) / 2);
  const avgSpeedMmSec = avgSpeedMmMin / 60;

  let pathLengthMm = 0;
  for (let i = 0; i < n * n; i++) {
    if (cfg.engraveMode) {
      const lines = Math.max(3, Math.floor(cellH / 0.6));
      pathLengthMm += lines * cellW;
    } else {
      pathLengthMm += 2 * (cellW + cellH);
    }
  }
  const perimeterMm = 2 * (cfg.widthMm + cfg.heightMm);
  const textMm = n * 28 + 30;
  const rawSec =
    pathLengthMm / avgSpeedMmSec +
    perimeterMm / Math.max(1, cfg.perimeterSpeed / 60) +
    textMm / Math.max(1, cfg.textSpeed / 60);

  return Math.max(5, Math.round(rawSec * 1.33));
}

export function generateFrameGcodeLines(cfg: MaterialTestSettings): string[] {
  const w = cfg.widthMm.toFixed(2);
  const h = cfg.heightMm.toFixed(2);
  return [
    '; Material Test Boundary Frame',
    'G21',
    'G90',
    'M5',
    'G0 X0.00 Y0.00',
    `G1 X${w} Y0.00 F1800`,
    `G1 X${w} Y${h} F1800`,
    `G1 X0.00 Y${h} F1800`,
    'G1 X0.00 Y0.00 F1800',
    'M5',
  ];
}

// Minimal 5x7 stroke segments for axis labels and title on Material Test card
const GLYPH_STROKES: Record<string, Array<[number, number, number, number]>> = {
  '0': [[0,0,1,0],[1,0,1,1],[1,1,0,1],[0,1,0,0]],
  '1': [[0.5,0,0.5,1]],
  '2': [[0,1,1,1],[1,1,1,0.5],[1,0.5,0,0.5],[0,0.5,0,0],[0,0,1,0]],
  '3': [[0,1,1,1],[1,1,1,0],[0,0.5,1,0.5],[0,0,1,0]],
  '4': [[0,1,0,0.5],[0,0.5,1,0.5],[1,1,1,0]],
  '5': [[1,1,0,1],[0,1,0,0.5],[0,0.5,1,0.5],[1,0.5,1,0],[1,0,0,0]],
  '6': [[1,1,0,1],[0,1,0,0],[0,0,1,0],[1,0,1,0.5],[1,0.5,0,0.5]],
  '7': [[0,1,1,1],[1,1,0.4,0]],
  '8': [[0,0,1,0],[1,0,1,1],[1,1,0,1],[0,1,0,0],[0,0.5,1,0.5]],
  '9': [[0,0,1,0],[1,0,1,1],[1,1,0,1],[0,1,0,0.5],[0,0.5,1,0.5]],
  '%': [[0,0,1,1],[0,1,0.2,1],[0.8,0,1,0]],
  'A': [[0,0,0.5,1],[0.5,1,1,0],[0.2,0.4,0.8,0.4]],
  'C': [[1,1,0,1],[0,1,0,0],[0,0,1,0]],
  'E': [[1,1,0,1],[0,1,0,0],[0,0,1,0],[0,0.5,0.8,0.5]],
  'G': [[1,1,0,1],[0,1,0,0],[0,0,1,0],[1,0,1,0.5],[0.5,0.5,1,0.5]],
  'I': [[0.5,0,0.5,1],[0.2,1,0.8,1],[0.2,0,0.8,0]],
  'L': [[0,1,0,0],[0,0,1,0]],
  'M': [[0,0,0,1],[0,1,0.5,0.4],[0.5,0.4,1,1],[1,1,1,0]],
  'N': [[0,0,0,1],[0,1,1,0],[1,0,1,1]],
  'R': [[0,0,0,1],[0,1,1,1],[1,1,1,0.5],[1,0.5,0,0.5],[0.3,0.5,1,0]],
  'S': [[1,1,0,1],[0,1,0,0.5],[0,0.5,1,0.5],[1,0.5,1,0],[1,0,0,0]],
  'T': [[0,1,1,1],[0.5,1,0.5,0]],
  'U': [[0,1,0,0],[0,0,1,0],[1,0,1,1]],
  'V': [[0,1,0.5,0],[0.5,0,1,1]],
  'X': [[0,0,1,1],[0,1,1,0]],
};

function appendVectorTextLines(
  out: string[],
  text: string,
  startX: number,
  startY: number,
  charW: number,
  charH: number,
  feed: number,
  powerS: number
): void {
  let cursorX = startX;
  for (const ch of text.toUpperCase()) {
    const strokes = GLYPH_STROKES[ch];
    if (strokes) {
      for (const [x0, y0, x1, y1] of strokes) {
        const px0 = (cursorX + x0 * charW).toFixed(2);
        const py0 = (startY + y0 * charH).toFixed(2);
        const px1 = (cursorX + x1 * charW).toFixed(2);
        const py1 = (startY + y1 * charH).toFixed(2);
        out.push(`M5`);
        out.push(`G0 X${px0} Y${py0}`);
        out.push(`M4 S${powerS}`);
        out.push(`G1 X${px1} Y${py1} F${feed}`);
      }
    }
    cursorX += ch === ' ' ? charW * 0.9 : charW * 1.4;
  }
}

export function generateMaterialTestGcodeLines(
  cfg: MaterialTestSettings,
  laserMaxS = 1000
): string[] {
  const n = cfg.gridSize;
  const out: string[] = [
    `; Material Test ${n}x${n} (${cfg.engraveMode ? 'ENGRAVE' : 'CUT'})`,
    'G21',
    'G90',
    'M5',
  ];

  const marginLeft = 16;
  const marginBottom = 12;
  const marginTop = Math.min(8, Math.max(5, cfg.heightMm * 0.12));
  const marginRight = 4;

  const gridW = Math.max(10, cfg.widthMm - marginLeft - marginRight);
  const gridH = Math.max(10, cfg.heightMm - marginBottom - marginTop);
  const slotW = gridW / n;
  const slotH = gridH / n;
  const boxW = slotW * 0.72;
  const boxH = slotH * 0.72;
  const padX = (slotW - boxW) / 2;
  const padY = (slotH - boxH) / 2;

  const textS = Math.round((cfg.powerText / 100) * laserMaxS);

  // Top title centered above grid inside perimeter (M4)
  const titleText = `${cfg.engraveMode ? 'ENGRAVE' : 'CUT'} ${n}X${n} ${Math.round(cfg.widthMm)}X${Math.round(cfg.heightMm)}`;
  const titleCharW = Math.min(1.6, Math.max(0.9, (gridW * 0.7) / (titleText.length * 1.4)));
  const titleCharH = Math.min(3.0, marginTop * 0.45);
  const titleTotalW = titleText.length * titleCharW * 1.35;
  const titleX = marginLeft + Math.max(0, (gridW - titleTotalW) / 2);
  const titleY = cfg.heightMm - marginTop * 0.65;
  appendVectorTextLines(out, titleText, titleX, titleY, titleCharW, titleCharH, cfg.textSpeed, textS);

  // Column speed labels along bottom
  for (let col = 0; col < n; col++) {
    const speed = Math.round(
      cfg.speedMin + ((cfg.speedMax - cfg.speedMin) * col) / Math.max(1, n - 1)
    );
    const lx = marginLeft + col * slotW + padX * 0.5;
    appendVectorTextLines(out, String(speed), lx, 3.0, 1.8, 3.2, cfg.textSpeed, textS);
  }

  // Row power labels along left + grid squares
  for (let row = 0; row < n; row++) {
    const powerPct = Math.round(
      cfg.powerMin + ((cfg.powerMax - cfg.powerMin) * row) / Math.max(1, n - 1)
    );
    const powerS = Math.round((powerPct / 100) * laserMaxS);
    const rowY = marginBottom + row * slotH + padY;

    appendVectorTextLines(
      out,
      `${powerPct}%`,
      2.5,
      rowY + boxH * 0.25,
      1.8,
      3.2,
      cfg.textSpeed,
      textS
    );

    for (let col = 0; col < n; col++) {
      const speed = Math.round(
        cfg.speedMin + ((cfg.speedMax - cfg.speedMin) * col) / Math.max(1, n - 1)
      );
      const x0 = marginLeft + col * slotW + padX;
      const y0 = rowY;
      const x1 = x0 + boxW;
      const y1 = y0 + boxH;

      if (cfg.engraveMode) {
        const hatchCount = Math.max(4, Math.min(14, Math.floor(boxH / 0.7)));
        const dy = boxH / hatchCount;
        out.push('M5');
        out.push(`G0 X${x0.toFixed(2)} Y${y0.toFixed(2)}`);
        out.push(`M4 S${powerS}`);
        for (let h = 0; h <= hatchCount; h++) {
          const hy = (y0 + h * dy).toFixed(2);
          if (h % 2 === 0) {
            out.push(`G1 X${x1.toFixed(2)} Y${hy} F${speed}`);
          } else {
            out.push(`G1 X${x0.toFixed(2)} Y${hy} F${speed}`);
          }
        }
      } else {
        out.push('M5');
        out.push(`G0 X${x0.toFixed(2)} Y${y0.toFixed(2)}`);
        out.push(`M3 S${powerS}`);
        out.push(`G1 X${x1.toFixed(2)} Y${y0.toFixed(2)} F${speed}`);
        out.push(`G1 X${x1.toFixed(2)} Y${y1.toFixed(2)} F${speed}`);
        out.push(`G1 X${x0.toFixed(2)} Y${y1.toFixed(2)} F${speed}`);
        out.push(`G1 X${x0.toFixed(2)} Y${y0.toFixed(2)} F${speed}`);
      }
      out.push('M5');
    }
  }

  // Outer perimeter cut
  const perimS = Math.round((cfg.perimeterPower / 100) * laserMaxS);
  out.push('M5');
  out.push('G0 X0.00 Y0.00');
  out.push(`M3 S${perimS}`);
  out.push(`G1 X${cfg.widthMm.toFixed(2)} Y0.00 F${cfg.perimeterSpeed}`);
  out.push(`G1 X${cfg.widthMm.toFixed(2)} Y${cfg.heightMm.toFixed(2)} F${cfg.perimeterSpeed}`);
  out.push(`G1 X0.00 Y${cfg.heightMm.toFixed(2)} F${cfg.perimeterSpeed}`);
  out.push('G1 X0.00 Y0.00 F' + cfg.perimeterSpeed);
  out.push('M5');
  out.push('G0 X0.00 Y0.00');
  out.push('M30');

  return out;
}
