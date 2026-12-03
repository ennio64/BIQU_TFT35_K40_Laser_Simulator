import { SdEntry } from './types';

function makeSdFile(path: string, content: string): SdEntry {
  const parts = path.split('/');
  return {
    name: parts[parts.length - 1] || 'job.nc',
    path,
    isDirectory: false,
    size: content.length,
    content,
  };
}

function appendCircle(
  lines: string[],
  cx: number,
  cy: number,
  r: number,
  segments: number,
  powerS: number,
  feed: number
): void {
  lines.push('M5');
  lines.push(`G0 X${(cx + r).toFixed(2)} Y${cy.toFixed(2)}`);
  lines.push(`M3 S${powerS}`);
  for (let i = 1; i <= segments; i++) {
    const a = (i * Math.PI * 2) / segments;
    const x = cx + r * Math.cos(a);
    const y = cy + r * Math.sin(a);
    lines.push(`G1 X${x.toFixed(2)} Y${y.toFixed(2)} F${feed}`);
  }
}

function appendRect(
  lines: string[],
  x0: number,
  y0: number,
  w: number,
  h: number,
  powerS: number,
  feed: number
): void {
  lines.push('M5');
  lines.push(`G0 X${x0.toFixed(2)} Y${y0.toFixed(2)}`);
  lines.push(`M3 S${powerS}`);
  lines.push(`G1 X${(x0 + w).toFixed(2)} Y${y0.toFixed(2)} F${feed}`);
  lines.push(`G1 X${(x0 + w).toFixed(2)} Y${(y0 + h).toFixed(2)} F${feed}`);
  lines.push(`G1 X${x0.toFixed(2)} Y${(y0 + h).toFixed(2)} F${feed}`);
  lines.push(`G1 X${x0.toFixed(2)} Y${y0.toFixed(2)} F${feed}`);
}

function buildFlangeGcode(): string {
  const lines = ['; 60mm Mounting Flange with 4 Bolt Holes', 'G21', 'G90'];
  appendCircle(lines, 40, 40, 10, 24, 520, 350);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    appendCircle(lines, 40 + 21 * Math.cos(a), 40 + 21 * Math.sin(a), 3.2, 16, 520, 350);
  }
  appendCircle(lines, 40, 40, 30, 40, 620, 300);
  lines.push('M5', 'G0 X0 Y0', 'M30');
  return lines.join('\n');
}

function buildHoneycombGcode(): string {
  const lines = ['; Hex Honeycomb 3x2 Lattice Panel', 'G21', 'G90'];
  const r = 11;
  const dx = r * 1.732;
  const dy = r * 1.5;
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 3; col++) {
      const cx = 18 + col * dx + (row % 2 === 1 ? dx / 2 : 0);
      const cy = 18 + row * dy;
      appendCircle(lines, cx, cy, r - 1.2, 6, 480, 420);
    }
  }
  appendRect(lines, 4, 4, 82, 52, 650, 280);
  lines.push('M5', 'G0 X0 Y0', 'M30');
  return lines.join('\n');
}

function buildLogoBadgeGcode(): string {
  const lines = [
    '; K40 Laser Emblem Badge (90x44mm, M4 Engrave + M3 Cut)',
    'G21',
    'G90',
    'M5',
    // K letter (M4 engrave)
    'M4',
    'G0 X16 Y12',
    'G1 X16 Y36 S260 F750',
    'M5',
    'G0 X30 Y12',
    'M4',
    'G1 X16 Y24 S260 F750',
    'G1 X30 Y36 S260 F750',
    // 4 digit (M4 engrave)
    'M5',
    'G0 X46 Y12',
    'M4',
    'G1 X46 Y36 S260 F750',
    'M5',
    'G0 X46 Y22',
    'M4',
    'G1 X34 Y22 S260 F750',
    'G1 X44 Y36 S260 F750',
    // 0 digit (M4 engrave)
    'M5',
    'G0 X56 Y12',
    'M4',
    'G1 X72 Y12 S260 F750',
    'G1 X72 Y36 S260 F750',
    'G1 X56 Y36 S260 F750',
    'G1 X56 Y12 S260 F750',
    // Outer badge perimeter (M3 cut)
    'M5',
    'G0 X8 Y4',
    'M3 S580',
    'G1 X82 Y4 F320',
    'G1 X86 Y8 F320',
    'G1 X86 Y40 F320',
    'G1 X82 Y44 F320',
    'G1 X8 Y44 F320',
    'G1 X4 Y40 F320',
    'G1 X4 Y8 F320',
    'G1 X8 Y4 F320',
    'M5',
    'G0 X0 Y0',
    'M30',
  ];
  return lines.join('\n');
}

function buildOrnateFrameGcode(): string {
  const lines = ['; Ornate Picture Frame 120x90mm', 'G21', 'G90'];
  appendRect(lines, 18, 16, 84, 58, 520, 340);
  appendRect(lines, 4, 4, 112, 82, 640, 280);
  // Corner accent diamonds
  const corners: Array<[number, number]> = [
    [11, 10],
    [109, 10],
    [109, 80],
    [11, 80],
  ];
  for (const [cx, cy] of corners) {
    lines.push('M5', `G0 X${cx} Y${cy - 4}`, 'M3 S240');
    lines.push(`G1 X${cx + 4} Y${cy} F700`);
    lines.push(`G1 X${cx} Y${cy + 4} F700`);
    lines.push(`G1 X${cx - 4} Y${cy} F700`);
    lines.push(`G1 X${cx} Y${cy - 4} F700`);
  }
  lines.push('M5', 'G0 X0 Y0', 'M30');
  return lines.join('\n');
}

function buildBullseyeGcode(): string {
  const lines = ['; Concentric Target Bullseye 80mm', 'G21', 'G90'];
  for (const r of [8, 16, 24, 34]) {
    appendCircle(lines, 45, 45, r, 32, 220, 750);
  }
  lines.push('M5', 'G0 X5 Y45', 'M3 S220', 'G1 X85 Y45 F750');
  lines.push('M5', 'G0 X45 Y5', 'M3 S220', 'G1 X45 Y85 F750');
  lines.push('M5', 'G0 X0 Y0', 'M30');
  return lines.join('\n');
}

function buildGearGcode(): string {
  const lines = ['; 20-Tooth Spur Gear (Plywood 3mm)', 'G21', 'G90'];
  appendCircle(lines, 40, 40, 7.5, 24, 580, 320);
  const teeth = 20;
  const rIn = 26;
  const rOut = 32;
  const steps = teeth * 4;
  lines.push('M5', `G0 X${(40 + rIn).toFixed(2)} Y40.00`, 'M3 S620');
  for (let i = 1; i <= steps; i++) {
    const a = (i * Math.PI * 2) / steps;
    const phase = i % 4;
    const r = phase === 1 || phase === 2 ? rOut : rIn;
    lines.push(`G1 X${(40 + r * Math.cos(a)).toFixed(2)} Y${(40 + r * Math.sin(a)).toFixed(2)} F300`);
  }
  lines.push('M5', 'G0 X0 Y0', 'M30');
  return lines.join('\n');
}

function buildRulerScaleGcode(): string {
  const lines = ['; Precision Calibration Ruler 100x24mm', 'G21', 'G90'];
  for (let mm = 5; mm <= 95; mm += 5) {
    const h = mm % 10 === 0 ? 9 : 5;
    lines.push('M5', `G0 X${mm} Y24`, 'M3 S200', `G1 X${mm} Y${24 - h} F800`);
  }
  appendRect(lines, 0, 0, 100, 24, 620, 300);
  lines.push('M5', 'G0 X0 Y0', 'M30');
  return lines.join('\n');
}

function buildStarMedallionGcode(): string {
  const lines = ['; 5-Pointed Star Medallion 55mm', 'G21', 'G90'];
  const cx = 35;
  const cy = 35;
  lines.push('M5');
  for (let i = 0; i <= 10; i++) {
    const a = (i * Math.PI) / 5 - Math.PI / 2;
    const r = i % 2 === 0 ? 18 : 7.5;
    const x = (cx + r * Math.cos(a)).toFixed(2);
    const y = (cy + r * Math.sin(a)).toFixed(2);
    if (i === 0) {
      lines.push(`G0 X${x} Y${y}`, 'M3 S280');
    } else {
      lines.push(`G1 X${x} Y${y} F650`);
    }
  }
  appendCircle(lines, cx, cy, 27.5, 36, 620, 300);
  lines.push('M5', 'G0 X0 Y0', 'M30');
  return lines.join('\n');
}

function buildTestGridGcode(
  cols: number,
  rows: number,
  cell: number,
  gap: number,
  hatch: boolean,
  cutPerimeter = true
): string {
  const modeLabel = hatch ? 'ENGRAVE (M4)' : 'CUT (M3)';
  const lines = [`; ${cols}x${rows} Material Test Matrix - ${modeLabel}`, 'G21', 'G90'];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x0 = 6 + c * (cell + gap);
      const y0 = 6 + r * (cell + gap);
      const pwr = Math.min(950, 140 + (r * cols + c) * 35);
      const feed = 250 + c * 150;
      if (hatch) {
        // Pure M4 raster hatch fill for engrave cells
        lines.push('M5', `G0 X${(x0 + 0.5).toFixed(1)} Y${(y0 + 1).toFixed(1)}`, `M4 S${pwr}`);
        let forward = true;
        for (let hy = 1.0; hy <= cell - 1.0; hy += 1.6) {
          const yLine = (y0 + hy).toFixed(1);
          const xStart = (forward ? x0 + 0.5 : x0 + cell - 0.5).toFixed(1);
          const xEnd = (forward ? x0 + cell - 0.5 : x0 + 0.5).toFixed(1);
          lines.push(`G0 X${xStart} Y${yLine}`);
          lines.push(`G1 X${xEnd} Y${yLine} S${pwr} F${feed + 650}`);
          forward = !forward;
        }
      } else {
        appendRect(lines, x0, y0, cell, cell, pwr, feed);
      }
    }
  }
  if (cutPerimeter) {
    const totalW = cols * cell + (cols - 1) * gap + 12;
    const totalH = rows * cell + (rows - 1) * gap + 12;
    appendRect(lines, 0, 0, totalW, totalH, 600, 320);
  }
  lines.push('M5', 'G0 X0 Y0', 'M30');
  return lines.join('\n');
}

function buildGrayscaleEngraveGcode(): string {
  const lines = [
    '; Grayscale 5-Step Raster Engrave (Pure M4, Bidirectional)',
    'G21',
    'G90',
    'M4',
    'G0 X6 Y6',
  ];
  const powers = [160, 300, 460, 620, 780];
  const bandW = 14;
  const bandGap = 3;
  const yStart = 8;
  const yEnd = 28;
  const feed = 1800;

  let forward = true;
  for (let y = yStart; y <= yEnd; y += 1.2) {
    const yy = y.toFixed(1);
    const idxs = forward ? [0, 1, 2, 3, 4] : [4, 3, 2, 1, 0];
    const startX = forward ? 4 : 4 + 5 * bandW + 4 * bandGap + 4;
    lines.push(`G1 X${startX.toFixed(1)} Y${yy} S0 F${feed}`);
    for (const bi of idxs) {
      const bx0 = 8 + bi * (bandW + bandGap);
      const bx1 = bx0 + bandW;
      const enterX = forward ? bx0 : bx1;
      const exitX = forward ? bx1 : bx0;
      lines.push(`G1 X${enterX.toFixed(1)} Y${yy} S0 F${feed}`);
      lines.push(`G1 X${exitX.toFixed(1)} Y${yy} S${powers[bi]} F${feed}`);
    }
    const endX = forward ? 4 + 5 * bandW + 4 * bandGap + 4 : 4;
    lines.push(`G1 X${endX.toFixed(1)} Y${yy} S0 F${feed}`);
    forward = !forward;
  }

  lines.push('M5', 'G0 X0 Y0', 'M30');
  return lines.join('\n');
}

function buildPlaqueEngraveGcode(): string {
  const lines = [
    '; K40 Raster Plaque Engrave (M4 Scanlines, Pure Engrave)',
    'G21',
    'G90',
    'M4',
  ];
  const feed = 1600;
  // Simple bitmap font spans (row from bottom y=10..34, 3 columns of thick strokes for "K40")
  // Each row has [x0, x1, powerS] segments
  const getSpans = (yNorm: number): Array<[number, number, number]> => {
    const segs: Array<[number, number, number]> = [[8, 12, 320]];
    // Letter K: x=18..36
    segs.push([18, 22, 540]);
    const dy = Math.abs(yNorm - 0.5) * 2; // 1 at top/bottom, 0 at middle
    const kx = 22 + dy * 11;
    segs.push([Math.round(kx), Math.round(kx + 4.5), 540]);
    // Digit 4: x=42..60
    if (yNorm < 0.42 || yNorm > 0.56) {
      segs.push([54, 58, 540]);
      if (yNorm >= 0.42) segs.push([42, 46, 540]);
    } else {
      segs.push([42, 58, 540]);
    }
    // Digit 0: x=66..84
    if (yNorm < 0.18 || yNorm > 0.82) {
      segs.push([66, 84, 540]);
    } else {
      segs.push([66, 70, 540], [80, 84, 540]);
    }
    segs.push([90, 94, 320]);
    return segs;
  };

  // Bottom engraved border bar
  for (const yBar of [6.0, 7.2]) {
    lines.push(`G0 X8 Y${yBar.toFixed(1)}`);
    lines.push(`G1 X94 Y${yBar.toFixed(1)} S360 F${feed}`);
  }

  let forward = true;
  for (let y = 10; y <= 34; y += 1.2) {
    const yNorm = (y - 10) / 24;
    const yy = y.toFixed(1);
    const spans = getSpans(yNorm);
    const ordered = forward ? spans : [...spans].reverse();
    const leadX = forward ? 5 : 97;
    lines.push(`G0 X${leadX} Y${yy}`);
    for (const [xA, xB, pwr] of ordered) {
      const enterX = forward ? xA : xB;
      const exitX = forward ? xB : xA;
      lines.push(`G1 X${enterX} Y${yy} S0 F${feed}`);
      lines.push(`G1 X${exitX} Y${yy} S${pwr} F${feed}`);
    }
    const trailX = forward ? 97 : 5;
    lines.push(`G1 X${trailX} Y${yy} S0 F${feed}`);
    forward = !forward;
  }

  // Top engraved border bar
  for (const yBar of [36.8, 38.0]) {
    lines.push(`G0 X8 Y${yBar.toFixed(1)}`);
    lines.push(`G1 X94 Y${yBar.toFixed(1)} S360 F${feed}`);
  }

  lines.push('M5', 'G0 X0 Y0', 'M30');
  return lines.join('\n');
}

function buildCrosshatchEngraveGcode(): string {
  const lines = [
    '; Crosshatch Diamond & Circle Engrave (Pure M4)',
    'G21',
    'G90',
    'M4',
  ];
  const cx = 40;
  const cy = 40;
  const radius = 26;
  const feed = 1500;

  // Horizontal raster fill inside diamond |x-cx| + |y-cy| <= radius
  let forward = true;
  for (let dy = -radius + 2; dy <= radius - 2; dy += 2.2) {
    const halfSpan = radius - Math.abs(dy);
    if (halfSpan < 1.5) continue;
    const y = (cy + dy).toFixed(1);
    const x0 = (cx - halfSpan).toFixed(1);
    const x1 = (cx + halfSpan).toFixed(1);
    lines.push(`G0 X${forward ? x0 : x1} Y${y}`);
    lines.push(`G1 X${forward ? x1 : x0} Y${y} S340 F${feed}`);
    forward = !forward;
  }

  // Diagonal hatch overlay
  for (let d = -20; d <= 20; d += 5) {
    lines.push('M5', `G0 X${(cx - 18 + Math.max(0, d)).toFixed(1)} Y${(cy - 18 + Math.max(0, -d)).toFixed(1)}`);
    lines.push('M4 S480');
    lines.push(`G1 X${(cx + 18 - Math.max(0, -d)).toFixed(1)} Y${(cy + 18 - Math.max(0, d)).toFixed(1)} F${feed}`);
  }

  // Crisp engraved circle outline (M4, not M3 cut)
  lines.push('M5', `G0 X${(cx + radius).toFixed(2)} Y${cy.toFixed(2)}`, 'M4 S520');
  for (let i = 1; i <= 36; i++) {
    const a = (i * Math.PI * 2) / 36;
    lines.push(
      `G1 X${(cx + radius * Math.cos(a)).toFixed(2)} Y${(cy + radius * Math.sin(a)).toFixed(2)} F900`
    );
  }

  lines.push('M5', 'G0 X0 Y0', 'M30');
  return lines.join('\n');
}

function buildFocusRampGcode(): string {
  const lines = ['; Leather Focus Step Calibration Bars', 'G21', 'G90'];
  for (let i = 0; i < 9; i++) {
    const x = 10 + i * 10;
    const h = i % 2 === 0 ? 26 : 18;
    lines.push('M5', `G0 X${x} Y4`, `M3 S${180 + i * 35}`, `G1 X${x} Y${4 + h} F600`);
  }
  appendRect(lines, 2, 0, 96, 34, 480, 360);
  lines.push('M5', 'G0 X0 Y0', 'M30');
  return lines.join('\n');
}

function buildKerfGaugeGcode(): string {
  const lines = ['; MDF Kerf Slot Gauge (60x34mm)', 'G21', 'G90'];
  for (let i = 0; i < 6; i++) {
    const x = 8 + i * 9;
    appendRect(lines, x, 14, 3.0 + i * 0.15, 20, 620, 280);
  }
  appendRect(lines, 0, 0, 66, 34, 640, 260);
  lines.push('M5', 'G0 X0 Y0', 'M30');
  return lines.join('\n');
}

function buildPowerRampGcode(): string {
  const lines = ['; 10-Step Progressive Power Bar Test', 'G21', 'G90'];
  for (let i = 0; i < 10; i++) {
    const x = 6 + i * 9;
    appendRect(lines, x, 6, 6, 28, 100 + i * 90, 500);
  }
  appendRect(lines, 0, 0, 99, 40, 580, 320);
  lines.push('M5', 'G0 X0 Y0', 'M30');
  return lines.join('\n');
}

function buildZigZagSpeedGcode(): string {
  const lines = ['; Serpentine Speed & Acceleration Check', 'G21', 'G90'];
  lines.push('M5', 'G0 X8 Y8', 'M3 S260');
  for (let i = 0; i < 6; i++) {
    const x0 = 8 + i * 14;
    const x1 = x0 + 7;
    lines.push(`G1 X${x0} Y52 F${400 + i * 180}`);
    lines.push(`G1 X${x1} Y52 F${400 + i * 180}`);
    lines.push(`G1 X${x1} Y8 F${400 + i * 180}`);
    lines.push(`G1 X${x1 + 7} Y8 F${400 + i * 180}`);
  }
  appendRect(lines, 0, 0, 100, 60, 600, 320);
  lines.push('M5', 'G0 X0 Y0', 'M30');
  return lines.join('\n');
}

const INITIAL_SD_FILES: SdEntry[] = [
  {
    name: 'TESTMAT',
    path: 'SD:/TESTMAT',
    isDirectory: true,
    size: 0,
  },
  makeSdFile(
    'SD:/K40_Test_Square.nc',
    [
      '; K40 40x40mm Alignment Square',
      'G21',
      'G90',
      'M5',
      'G0 X10 Y10',
      'M3 S150',
      'G1 X50 Y10 F600',
      'G1 X50 Y50 F600',
      'G1 X10 Y50 F600',
      'G1 X10 Y10 F600',
      'M5',
      'G0 X0 Y0',
      'M30',
    ].join('\n')
  ),
  makeSdFile(
    'SD:/Acrylic_Coaster_50mm.gcode',
    [
      '; 50mm Coaster (M4 Inner Engrave + M3 Outer Cut)',
      'G21',
      'G90',
      'M5',
      'G0 X15 Y15',
      'M4 S180',
      'G1 X55 Y55 F900',
      'M5',
      'G0 X55 Y15',
      'M4 S180',
      'G1 X15 Y55 F900',
      'M5',
      'G0 X10 Y10',
      'M3 S650',
      'G1 X60 Y10 F300',
      'G1 X60 Y60 F300',
      'G1 X10 Y60 F300',
      'G1 X10 Y10 F300',
      'M5',
      'G0 X0 Y0',
      'M30',
    ].join('\n')
  ),
  makeSdFile(
    'SD:/Calibration_Crosshair.nc',
    [
      '; Optical Mirror Calibration Crosshair',
      'G21',
      'G90',
      'M5',
      'G0 X20 Y10',
      'M3 S120',
      'G1 X20 Y30 F800',
      'M5',
      'G0 X10 Y20',
      'M3 S120',
      'G1 X30 Y20 F800',
      'M5',
      'G0 X0 Y0',
      'M30',
    ].join('\n')
  ),
  makeSdFile(
    'SD:/Box_Side_Panel.nc',
    [
      '; Finger-joint Box Panel 80x45mm',
      'G21',
      'G90',
      'M5',
      'G0 X5 Y5',
      'M3 S550',
      'G1 X25 Y5 F350',
      'G1 X25 Y8 F350',
      'G1 X45 Y8 F350',
      'G1 X45 Y5 F350',
      'G1 X85 Y5 F350',
      'G1 X85 Y50 F350',
      'G1 X5 Y50 F350',
      'G1 X5 Y5 F350',
      'M5',
      'G0 X0 Y0',
      'M30',
    ].join('\n')
  ),
  makeSdFile('SD:/Circle_Flange_60mm.nc', buildFlangeGcode()),
  makeSdFile('SD:/Engrave_Crosshatch_Sampler.nc', buildCrosshatchEngraveGcode()),
  makeSdFile('SD:/Engrave_Grayscale_Gradient.nc', buildGrayscaleEngraveGcode()),
  makeSdFile('SD:/Engrave_K40_Plaque.gcode', buildPlaqueEngraveGcode()),
  makeSdFile('SD:/Gear_20T_Plywood.nc', buildGearGcode()),
  makeSdFile('SD:/Hex_Honeycomb_Grid.gcode', buildHoneycombGcode()),
  makeSdFile('SD:/K40_Logo_Badge.nc', buildLogoBadgeGcode()),
  makeSdFile('SD:/Ornate_Photo_Frame.gcode', buildOrnateFrameGcode()),
  makeSdFile('SD:/Ruler_Scale_100mm.nc', buildRulerScaleGcode()),
  makeSdFile('SD:/Star_Medallion_55mm.nc', buildStarMedallionGcode()),
  makeSdFile('SD:/Target_Bullseye_80mm.nc', buildBullseyeGcode()),
  makeSdFile(
    'SD:/TESTMAT/Sample_CUT_5x5.nc',
    [
      '; Saved Material Test Preview (5x5 CUT)',
      'G21',
      'G90',
      'M5',
      'G0 X0 Y0',
      'M3 S300',
      'G1 X80 Y0 F200',
      'G1 X80 Y60 F200',
      'G1 X0 Y60 F200',
      'G1 X0 Y0 F200',
      'M5',
      'M30',
    ].join('\n')
  ),
  makeSdFile('SD:/TESTMAT/Birch_3mm_CUT_4x4.nc', buildTestGridGcode(4, 4, 11, 4, false, true)),
  makeSdFile('SD:/TESTMAT/Acrylic_5mm_ENGRAVE_5x5.nc', buildTestGridGcode(5, 5, 10, 4, true, true)),
  makeSdFile('SD:/TESTMAT/Wood_3mm_ENGRAVE_3x3.nc', buildTestGridGcode(3, 3, 14, 5, true, false)),
  makeSdFile('SD:/TESTMAT/Leather_Focus_Ramp.nc', buildFocusRampGcode()),
  makeSdFile('SD:/TESTMAT/MDF_Kerf_Gauge_60mm.gcode', buildKerfGaugeGcode()),
  makeSdFile('SD:/TESTMAT/Power_Ramp_Bar_10_100.nc', buildPowerRampGcode()),
  makeSdFile('SD:/TESTMAT/Speed_Check_ZigZag.gcode', buildZigZagSpeedGcode()),
];

const SD_STORAGE_KEY = 'biqu_tft35_sd_files_v2';
const LEGACY_SD_STORAGE_KEY = 'biqu_tft35_sd_files_v1';

export class VirtualSdStore {
  private entries: SdEntry[];

  constructor() {
    this.entries = this.load();
  }

  private load(): SdEntry[] {
    try {
      const raw = localStorage.getItem(SD_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as SdEntry[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          const existingPaths = new Set(parsed.map((e) => e.path));
          const merged = [...parsed];
          for (const def of INITIAL_SD_FILES) {
            if (!existingPaths.has(def.path)) {
              merged.push(def);
            }
          }
          return merged;
        }
      }
      // Migrate user-uploaded / generated files from v1 while refreshing built-in samples
      const legacyRaw = localStorage.getItem(LEGACY_SD_STORAGE_KEY);
      if (legacyRaw) {
        const parsed = JSON.parse(legacyRaw) as SdEntry[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          const defaultPaths = new Set(INITIAL_SD_FILES.map((d) => d.path));
          const customEntries = parsed.filter((e) => !defaultPaths.has(e.path));
          const next = [...INITIAL_SD_FILES, ...customEntries];
          localStorage.setItem(SD_STORAGE_KEY, JSON.stringify(next));
          return next;
        }
      }
    } catch {
      // ignore storage errors
    }
    return [...INITIAL_SD_FILES];
  }

  private persist(): void {
    try {
      localStorage.setItem(SD_STORAGE_KEY, JSON.stringify(this.entries));
    } catch {
      // ignore storage quota errors
    }
  }

  listDirectory(dirPath: string): SdEntry[] {
    const normalized = dirPath.endsWith('/') ? dirPath : `${dirPath}/`;
    const results: SdEntry[] = [];
    for (const entry of this.entries) {
      if (!entry.path.startsWith(normalized)) continue;
      const rest = entry.path.slice(normalized.length);
      if (!rest || rest.includes('/')) continue;
      results.push(entry);
    }
    return results.sort((a, b) => {
      if (a.isDirectory !== b.isDirectory) return a.isDirectory ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
  }

  getFile(path: string): SdEntry | undefined {
    return this.entries.find((e) => !e.isDirectory && e.path === path);
  }

  saveFile(path: string, content: string): void {
    const idx = this.entries.findIndex((e) => e.path === path);
    const parts = path.split('/');
    const name = parts[parts.length - 1] || 'file.nc';
    const entry: SdEntry = {
      name,
      path,
      isDirectory: false,
      size: content.length,
      content,
    };
    if (idx >= 0) {
      this.entries[idx] = entry;
    } else {
      this.entries.push(entry);
    }
    this.persist();
  }

  resetDefaults(): void {
    this.entries = [...INITIAL_SD_FILES];
    this.persist();
  }
}

export interface PreviewSegment {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  isCut: boolean;
}

export interface AnalyzedGcode {
  totalLines: number;
  motionCount: number;
  hasLaserCommands: boolean;
  /** Active laser/cut bounding box used for FRAME and job dimensions */
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  /** Full toolpath bounding box including G0 rapid travel for viewport fitting */
  viewMinX: number;
  viewMaxX: number;
  viewMinY: number;
  viewMaxY: number;
  previewPoints: Array<{ x: number; y: number }>;
  previewSegments: PreviewSegment[];
  lines: string[];
}

export function stripGcodeComments(line: string): string {
  let out = '';
  let inParen = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === ';' && !inParen) break;
    if (ch === '(' && !inParen) {
      inParen = true;
      continue;
    }
    if (ch === ')' && inParen) {
      inParen = false;
      continue;
    }
    if (!inParen) out += ch;
  }
  return out.trim();
}

export function analyzeGcodeFile(content: string): AnalyzedGcode | null {
  const rawLines = content.split(/\r?\n/);
  const lines: string[] = [];
  let hasExplicitS = false;
  for (const raw of rawLines) {
    const line = stripGcodeComments(raw);
    if (!line || line.startsWith('%')) continue;
    lines.push(line);
    if (/\bS\d/i.test(line)) hasExplicitS = true;
  }
  if (lines.length === 0) return null;

  let absolute = true;
  let unitScale = 1.0;
  let motionMode = -1;
  let spindleEnabled = false;
  let spindleS: number | null = hasExplicitS ? 0 : null;
  let x = 0;
  let y = 0;

  let viewBoundsSet = false;
  let viewMinX = 0;
  let viewMaxX = 0;
  let viewMinY = 0;
  let viewMaxY = 0;

  let frameBoundsSet = false;
  let frameMinX = 0;
  let frameMaxX = 0;
  let frameMinY = 0;
  let frameMaxY = 0;

  let motionCount = 0;
  let hasLaserCommands = false;
  const allSegments: Array<{
    px: number;
    py: number;
    x: number;
    y: number;
    motionMode: number;
    laserOn: boolean;
  }> = [];

  const recordSegment = (
    px: number,
    py: number,
    nx: number,
    ny: number,
    mode: number,
    laserOn: boolean,
    countAsMotion: boolean
  ) => {
    if (Math.abs(nx - px) <= 0.0001 && Math.abs(ny - py) <= 0.0001) return;
    if (!viewBoundsSet) {
      viewMinX = viewMaxX = px;
      viewMinY = viewMaxY = py;
      viewBoundsSet = true;
    }
    viewMinX = Math.min(viewMinX, px, nx);
    viewMaxX = Math.max(viewMaxX, px, nx);
    viewMinY = Math.min(viewMinY, py, ny);
    viewMaxY = Math.max(viewMaxY, py, ny);

    const isWorkMove = mode >= 1 && (hasLaserCommands ? laserOn : true);
    if (isWorkMove) {
      if (!frameBoundsSet) {
        frameMinX = frameMaxX = px;
        frameMinY = frameMaxY = py;
        frameBoundsSet = true;
      }
      frameMinX = Math.min(frameMinX, px, nx);
      frameMaxX = Math.max(frameMaxX, px, nx);
      frameMinY = Math.min(frameMinY, py, ny);
      frameMaxY = Math.max(frameMaxY, py, ny);
    }

    allSegments.push({ px, py, x: nx, y: ny, motionMode: mode, laserOn });
    if (countAsMotion) motionCount++;
  };

  for (const line of lines) {
    if (/\bM0?[34]\b/i.test(line)) {
      hasLaserCommands = true;
    }

    const tokens = line.match(/[A-Za-z][-+]?\d*\.?\d+/g) ?? [];
    let hasX = false;
    let hasY = false;
    let hasI = false;
    let hasJ = false;
    let hasR = false;
    let g92 = false;
    let newX = x;
    let newY = y;
    let arcI = 0;
    let arcJ = 0;
    let arcR = 0;

    for (const tok of tokens) {
      const letter = tok[0].toUpperCase();
      const val = parseFloat(tok.slice(1));
      if (!Number.isFinite(val)) continue;
      if (letter === 'G') {
        if (Math.abs(val - 90) < 0.001) absolute = true;
        else if (Math.abs(val - 91) < 0.001) absolute = false;
        else if (Math.abs(val - 20) < 0.001) unitScale = 25.4;
        else if (Math.abs(val - 21) < 0.001) unitScale = 1.0;
        else if (Math.abs(val - 0) < 0.001) motionMode = 0;
        else if (Math.abs(val - 1) < 0.001) motionMode = 1;
        else if (Math.abs(val - 2) < 0.001) motionMode = 2;
        else if (Math.abs(val - 3) < 0.001) motionMode = 3;
        else if (Math.abs(val - 92) < 0.001) g92 = true;
      } else if (letter === 'M') {
        if (Math.abs(val - 3) < 0.001 || Math.abs(val - 4) < 0.001) {
          spindleEnabled = true;
          hasLaserCommands = true;
        } else if (Math.abs(val - 5) < 0.001) {
          spindleEnabled = false;
        }
      } else if (letter === 'S') {
        spindleS = val;
        if (val > 0) hasLaserCommands = true;
      } else if (letter === 'X') {
        newX = val * unitScale;
        hasX = true;
      } else if (letter === 'Y') {
        newY = val * unitScale;
        hasY = true;
      } else if (letter === 'I') {
        arcI = val * unitScale;
        hasI = true;
      } else if (letter === 'J') {
        arcJ = val * unitScale;
        hasJ = true;
      } else if (letter === 'R') {
        arcR = val * unitScale;
        hasR = true;
      }
    }

    if (hasX || hasY || ((motionMode === 2 || motionMode === 3) && (hasI || hasJ))) {
      let targetX = hasX ? newX : x;
      let targetY = hasY ? newY : y;
      if (!g92 && !absolute) {
        targetX = x + (hasX ? newX : 0);
        targetY = y + (hasY ? newY : 0);
      }

      if (!g92 && motionMode >= 0) {
        const laserOn = spindleEnabled && (spindleS === null || spindleS > 0);
        if ((motionMode === 2 || motionMode === 3) && (hasI || hasJ || hasR)) {
          const cw = motionMode === 2;
          let cx = x + arcI;
          let cy = y + arcJ;
          let radius = Math.hypot(arcI, arcJ);

          if (!hasI && !hasJ && hasR && Math.abs(arcR) > 0.0001) {
            const dx = targetX - x;
            const dy = targetY - y;
            const d = Math.hypot(dx, dy);
            const rAbs = Math.abs(arcR);
            if (d > 0.0001 && d <= rAbs * 2 + 0.001) {
              const h = Math.sqrt(Math.max(0, rAbs * rAbs - (d * d) / 4));
              const mx = (x + targetX) / 2;
              const my = (y + targetY) / 2;
              const ux = -dy / d;
              const uy = dx / d;
              const sign = (cw ? -1 : 1) * (arcR < 0 ? -1 : 1);
              cx = mx + sign * h * ux;
              cy = my + sign * h * uy;
              radius = rAbs;
            }
          }

          if (radius > 0.0001) {
            const a0 = Math.atan2(y - cy, x - cx);
            const a1 = Math.atan2(targetY - cy, targetX - cx);
            let sweep = a1 - a0;
            if (cw) {
              while (sweep >= 0) sweep -= Math.PI * 2;
              if (Math.abs(targetX - x) < 0.0001 && Math.abs(targetY - y) < 0.0001) {
                sweep = -Math.PI * 2;
              }
            } else {
              while (sweep <= 0) sweep += Math.PI * 2;
              if (Math.abs(targetX - x) < 0.0001 && Math.abs(targetY - y) < 0.0001) {
                sweep = Math.PI * 2;
              }
            }
            const steps = Math.max(8, Math.min(48, Math.ceil((Math.abs(sweep) * 24) / Math.PI)));
            let px = x;
            let py = y;
            for (let s = 1; s <= steps; s++) {
              const a = a0 + (sweep * s) / steps;
              const nx = s === steps ? targetX : cx + radius * Math.cos(a);
              const ny = s === steps ? targetY : cy + radius * Math.sin(a);
              recordSegment(px, py, nx, ny, motionMode, laserOn, s === 1);
              px = nx;
              py = ny;
            }
          } else {
            recordSegment(x, y, targetX, targetY, motionMode, laserOn, true);
          }
        } else {
          recordSegment(x, y, targetX, targetY, motionMode, laserOn, true);
        }
      }

      x = targetX;
      y = targetY;
    }
  }

  // Re-evaluate frame bounds cleanly after complete hasLaserCommands knowledge
  frameBoundsSet = false;
  frameMinX = frameMaxX = viewMinX;
  frameMinY = frameMaxY = viewMinY;

  const previewPoints: Array<{ x: number; y: number }> = [];
  const previewSegments: PreviewSegment[] = [];
  if (allSegments.length > 0) {
    for (const seg of allSegments) {
      const isCut = seg.motionMode >= 1 && (hasLaserCommands ? seg.laserOn : true);
      if (isCut) {
        if (!frameBoundsSet) {
          frameMinX = frameMaxX = seg.px;
          frameMinY = frameMaxY = seg.py;
          frameBoundsSet = true;
        }
        frameMinX = Math.min(frameMinX, seg.px, seg.x);
        frameMaxX = Math.max(frameMaxX, seg.px, seg.x);
        frameMinY = Math.min(frameMinY, seg.py, seg.y);
        frameMaxY = Math.max(frameMaxY, seg.py, seg.y);
      }
    }

    const maxPts = 96;
    const stride = Math.max(1, Math.ceil(allSegments.length / (maxPts - 1)));
    previewPoints.push({ x: allSegments[0].px, y: allSegments[0].py });
    for (let i = 0; i < allSegments.length; i++) {
      if ((i + 1) % stride === 0 || i === allSegments.length - 1) {
        if (previewPoints.length < maxPts) {
          previewPoints.push({ x: allSegments[i].x, y: allSegments[i].y });
        }
      }
    }

    const maxSegs = 12000;
    if (allSegments.length <= maxSegs) {
      for (const seg of allSegments) {
        const isCut = seg.motionMode >= 1 && (hasLaserCommands ? seg.laserOn : true);
        previewSegments.push({
          x0: seg.px,
          y0: seg.py,
          x1: seg.x,
          y1: seg.y,
          isCut,
        });
      }
    } else {
      let curStartX = allSegments[0].px;
      let curStartY = allSegments[0].py;
      let curEndX = allSegments[0].x;
      let curEndY = allSegments[0].y;
      let curIsCut = allSegments[0].motionMode >= 1 && (hasLaserCommands ? allSegments[0].laserOn : true);

      for (let i = 1; i < allSegments.length; i++) {
        const seg = allSegments[i];
        const isCut = seg.motionMode >= 1 && (hasLaserCommands ? seg.laserOn : true);
        const continuous = Math.abs(seg.px - curEndX) < 0.001 && Math.abs(seg.py - curEndY) < 0.001;
        const dx1 = curEndX - curStartX;
        const dy1 = curEndY - curStartY;
        const dx2 = seg.x - curEndX;
        const dy2 = seg.y - curEndY;
        const len1 = Math.hypot(dx1, dy1);
        const len2 = Math.hypot(dx2, dy2);
        const collinear =
          len1 > 0.0001 &&
          len2 > 0.0001 &&
          (dx1 * dx2 + dy1 * dy2) / (len1 * len2) > 0.999;

        if (isCut === curIsCut && continuous && collinear) {
          curEndX = seg.x;
          curEndY = seg.y;
        } else {
          previewSegments.push({
            x0: curStartX,
            y0: curStartY,
            x1: curEndX,
            y1: curEndY,
            isCut: curIsCut,
          });
          curStartX = seg.px;
          curStartY = seg.py;
          curEndX = seg.x;
          curEndY = seg.y;
          curIsCut = isCut;
        }
      }
      previewSegments.push({
        x0: curStartX,
        y0: curStartY,
        x1: curEndX,
        y1: curEndY,
        isCut: curIsCut,
      });

      if (previewSegments.length > maxSegs) {
        const step = Math.ceil(previewSegments.length / maxSegs);
        const filtered: PreviewSegment[] = [];
        for (let i = 0; i < previewSegments.length; i += step) {
          filtered.push(previewSegments[i]);
        }
        previewSegments.splice(0, previewSegments.length, ...filtered);
      }
    }
  }

  if (!frameBoundsSet) {
    frameMinX = viewMinX;
    frameMaxX = viewMaxX;
    frameMinY = viewMinY;
    frameMaxY = viewMaxY;
  }

  return {
    totalLines: lines.length,
    motionCount,
    hasLaserCommands,
    minX: frameMinX,
    maxX: frameMaxX,
    minY: frameMinY,
    maxY: frameMaxY,
    viewMinX,
    viewMaxX,
    viewMinY,
    viewMaxY,
    previewPoints,
    previewSegments,
    lines,
  };
}
