import { drawBmp } from './assets';
import { ControllerSnapshot } from './types';

export type StartupStage = 'logo' | 'connect' | 'failed' | 'warning' | 'done';

export interface StartupMismatch {
  label: string;
  badgeText: string;
}

const BG = '#151B25';
const SANS = 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

function fillRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fill: string,
  stroke?: string,
  lineWidth = 1
): void {
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
  ctx.restore();
}

function drawPill(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  fill: string,
  stroke: string,
  text: string,
  textColor: string,
  fontSize = 10
): void {
  fillRoundRect(ctx, x, y, w, h, h / 2, fill, stroke, 1);
  ctx.save();
  ctx.fillStyle = textColor;
  ctx.font = `700 ${fontSize}px ${SANS}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x + w / 2, y + h / 2 + 0.5);
  ctx.restore();
}

function drawText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  color: string,
  fontSize: number,
  weight: 400 | 600 | 700 = 400,
  align: CanvasTextAlign = 'left'
): void {
  ctx.save();
  ctx.fillStyle = color;
  ctx.font = `${weight} ${fontSize}px ${SANS}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y);
  ctx.restore();
}

function drawWarningTriangle(ctx: CanvasRenderingContext2D, cx: number, cy: number): void {
  ctx.save();
  ctx.strokeStyle = '#F59E0B';
  ctx.lineWidth = 1.6;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(cx, cy - 7);
  ctx.lineTo(cx - 7, cy + 6);
  ctx.lineTo(cx + 7, cy + 6);
  ctx.closePath();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx, cy - 2);
  ctx.lineTo(cx, cy + 2);
  ctx.stroke();
  ctx.fillStyle = '#F59E0B';
  ctx.fillRect(cx - 0.8, cy + 3.5, 1.6, 1.6);
  ctx.restore();
}

function drawChipIcon(ctx: CanvasRenderingContext2D, cx: number, cy: number, color: string, innerDotColor?: string): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.roundRect(cx - 9, cy - 9, 18, 18, 3);
  ctx.stroke();
  if (innerDotColor) {
    ctx.strokeStyle = innerDotColor;
    ctx.beginPath();
    ctx.arc(cx, cy, 3.5, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.5;
  for (const d of [-5, 0, 5]) {
    ctx.beginPath();
    ctx.moveTo(cx + d, cy - 13);
    ctx.lineTo(cx + d, cy - 9);
    ctx.moveTo(cx + d, cy + 9);
    ctx.lineTo(cx + d, cy + 13);
    ctx.moveTo(cx - 13, cy + d);
    ctx.lineTo(cx - 9, cy + d);
    ctx.moveTo(cx + 9, cy + d);
    ctx.lineTo(cx + 13, cy + d);
    ctx.stroke();
  }
  ctx.restore();
}

function drawSmallChipIcon(ctx: CanvasRenderingContext2D, cx: number, cy: number, color: string): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.roundRect(cx - 6, cy - 6, 12, 12, 2);
  ctx.stroke();
  for (const d of [-2.5, 2.5]) {
    ctx.beginPath();
    ctx.moveTo(cx + d, cy - 9);
    ctx.lineTo(cx + d, cy - 6);
    ctx.moveTo(cx + d, cy + 6);
    ctx.lineTo(cx + d, cy + 9);
    ctx.moveTo(cx - 9, cy + d);
    ctx.lineTo(cx - 6, cy + d);
    ctx.moveTo(cx + 6, cy + d);
    ctx.lineTo(cx + 9, cy + d);
    ctx.stroke();
  }
  ctx.restore();
}

function drawPulseIcon(ctx: CanvasRenderingContext2D, cx: number, cy: number, color: string): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(cx - 7, cy - 7, 14, 14, 3);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx - 5, cy);
  ctx.lineTo(cx - 2.5, cy);
  ctx.lineTo(cx - 1, cy - 4);
  ctx.lineTo(cx + 1, cy + 4);
  ctx.lineTo(cx + 2.5, cy);
  ctx.lineTo(cx + 5, cy);
  ctx.stroke();
  ctx.restore();
}

function drawSpinnerArc(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, color: string, nowMs: number): void {
  const angle = ((nowMs % 1000) / 1000) * Math.PI * 2;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(cx, cy, r, angle, angle + Math.PI * 1.45);
  ctx.stroke();
  ctx.restore();
}

function drawCheckCircle(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, color: string): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx - 3, cy);
  ctx.lineTo(cx - 0.5, cy + 2.5);
  ctx.lineTo(cx + 3.5, cy - 2);
  ctx.stroke();
  ctx.restore();
}

function formatShortFirmwareVersion(raw: string | null): string {
  if (!raw) return 'READING...';
  if (raw.startsWith('1.1f')) return '1.1f';
  const fluidMatch = raw.match(/v\d+\.\d+\.\d+/i);
  if (fluidMatch) return fluidMatch[0];
  return raw.length > 18 ? `${raw.slice(0, 18)}…` : raw;
}

export function getStartupMismatches(snapshot: ControllerSnapshot): StartupMismatch[] {
  const bc = snapshot.bootCache;
  const mismatches: StartupMismatch[] = [];
  const flavor = bc.detectedFlavor ?? snapshot.controllerFlavor;

  if (flavor === 'grblHAL') {
    if (bc.param22 !== null && bc.param22 !== 3) {
      mismatches.push({ label: '$22 · Homing Mask', badgeText: `${bc.param22} (EXP 3)` });
    }
    if (bc.param44 !== null && bc.param44 !== 3) {
      mismatches.push({ label: '$44 · Homing Pass 1', badgeText: `${bc.param44} (EXP 3)` });
    }
    if (bc.param46 !== null && bc.param46 !== 0) {
      mismatches.push({ label: '$46 · Homing Pass 3', badgeText: `${bc.param46} (EXP 0)` });
    }
  }
  if (bc.param32 === false) {
    mismatches.push({ label: '$32 · Laser Mode', badgeText: '0 (EXP 1)' });
  }
  return mismatches;
}

export function drawStartupConnectScreen(
  ctx: CanvasRenderingContext2D,
  snapshot: ControllerSnapshot,
  nowMs: number
): void {
  const bc = snapshot.bootCache;
  const flavor = snapshot.connected ? bc.detectedFlavor : null;
  const isGrbl = flavor === 'grblHAL';
  const isFluid = flavor === 'FluidNC';
  const identified = isGrbl || isFluid;
  const commOk = snapshot.connected && snapshot.snapshotAgeMs < 1500;

  ctx.fillStyle = BG;
  ctx.fillRect(0, 0, 480, 320);

  // Top bar
  drawText(ctx, 'BIQU TFT35', 18, 20, '#F8FAFC', 13, 700, 'left');
  if (!identified) {
    drawPill(ctx, 390, 10, 72, 19, '#36260E', '#92400E', 'PROBING', '#FBBF24', 10);
  } else if (isGrbl) {
    drawPill(ctx, 382, 10, 80, 19, '#102E22', '#15803D', 'CONNECTED', '#4ADE80', 10);
  } else {
    drawPill(ctx, 382, 10, 80, 19, '#0E2942', '#0284C7', 'CONNECTED', '#38BDF8', 10);
  }

  // Hero section
  if (!identified) {
    fillRoundRect(ctx, 214, 48, 52, 52, 10, '#1B2432', '#334155', 1);
    drawChipIcon(ctx, 240, 74, '#38BDF8', '#FBBF24');
    drawText(ctx, 'Detecting Controller...', 240, 120, '#F8FAFC', 17, 700, 'center');
    drawText(ctx, 'QUERYING $I & AXES', 240, 141, '#94A3B8', 11, 400, 'center');
    drawPill(ctx, 194, 156, 92, 18, '#1E293B', '#334155', 'AUTO DETECT', '#94A3B8', 10);
  } else if (isGrbl) {
    if (!drawBmp(ctx, '00_I_LogoGrblHAL.bmp', 166, 44, 148, 82)) {
      fillRoundRect(ctx, 166, 44, 148, 82, 12, '#1A222F', '#2D3A4F', 1);
      drawText(ctx, 'grblHAL', 240, 85, '#F8FAFC', 22, 700, 'center');
    }
    drawText(ctx, 'CONTROLLER IDENTIFIED', 240, 140, '#CBD5E1', 11, 400, 'center');
    drawPill(ctx, 194, 154, 92, 18, '#102E22', '#15803D', '3 AXIS - XYZ', '#4ADE80', 10);
  } else {
    if (!drawBmp(ctx, '00_I_LogoFluidNC.bmp', 144, 44, 192, 82)) {
      fillRoundRect(ctx, 144, 44, 192, 82, 12, '#1A222F', '#2D3A4F', 1);
      drawText(ctx, 'FluidNC', 240, 85, '#F8FAFC', 22, 700, 'center');
    }
    drawText(ctx, 'CONTROLLER IDENTIFIED', 240, 140, '#CBD5E1', 11, 400, 'center');
    drawPill(ctx, 194, 154, 92, 18, '#0E2942', '#0284C7', '3 AXIS - XYZ', '#38BDF8', 10);
  }

  // Divider
  ctx.strokeStyle = '#273446';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(18, 186);
  ctx.lineTo(462, 186);
  ctx.stroke();

  // Key-value rows
  drawText(ctx, 'Firmware version', 18, 207, '#94A3B8', 12, 400, 'left');
  const fwText = identified ? formatShortFirmwareVersion(bc.firmwareVersion) : 'READING...';
  drawText(ctx, fwText, 462, 207, identified ? '#F8FAFC' : '#64748B', 12, 700, 'right');

  drawText(ctx, 'Communication', 18, 234, '#94A3B8', 12, 400, 'left');
  if (commOk) {
    drawPill(ctx, 384, 225, 78, 18, '#102E22', '#15803D', 'CONNECTED', '#4ADE80', 10);
  } else {
    drawPill(ctx, 396, 225, 66, 18, '#36260E', '#92400E', 'WAITING', '#FBBF24', 10);
  }

  drawText(ctx, 'Controller type', 18, 261, '#94A3B8', 12, 400, 'left');
  drawText(
    ctx,
    identified ? flavor! : 'PENDING',
    462,
    261,
    identified ? '#F8FAFC' : '#64748B',
    12,
    700,
    'right'
  );

  // Bottom status
  if (!identified) {
    drawSpinnerArc(ctx, 121, 296, 5, '#FBBF24', nowMs);
    drawText(ctx, 'QUERYING CONTROLLER PARAMETERS', 248, 296, '#FBBF24', 11, 700, 'center');
  } else if (!bc.ready) {
    const syncColor = isGrbl ? '#4ADE80' : '#38BDF8';
    drawSpinnerArc(ctx, 134, 296, 5, syncColor, nowMs);
    drawText(
      ctx,
      `SYNCHRONIZING PARAMETERS (${bc.readCount}/${bc.totalSteps})`,
      250,
      296,
      syncColor,
      11,
      700,
      'center'
    );
  } else if (snapshot.state !== 'Idle') {
    drawSpinnerArc(ctx, 146, 296, 5, '#FBBF24', nowMs);
    drawText(
      ctx,
      `WAITING FOR IDLE (${snapshot.state.toUpperCase()})`,
      252,
      296,
      '#FBBF24',
      11,
      700,
      'center'
    );
  } else {
    const accent = isGrbl ? '#4ADE80' : '#38BDF8';
    drawCheckCircle(ctx, 165, 296, 5.5, accent);
    drawText(ctx, 'INITIALIZATION COMPLETE', 249, 296, accent, 11, 700, 'center');
  }
}

export function drawStartupFailedScreen(
  ctx: CanvasRenderingContext2D,
  snapshot: ControllerSnapshot,
  nowMs: number
): void {
  const bc = snapshot.bootCache;
  ctx.fillStyle = BG;
  ctx.fillRect(0, 0, 480, 320);

  drawWarningTriangle(ctx, 25, 19);
  drawText(ctx, 'CONTROLLER STARTUP', 40, 20, '#F8FAFC', 13, 700, 'left');
  drawPill(ctx, 404, 10, 58, 19, '#3B171D', '#991B1B', 'FAILED', '#F87171', 10);

  ctx.strokeStyle = '#273446';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(18, 40);
  ctx.lineTo(462, 40);
  ctx.stroke();

  drawPulseIcon(ctx, 25, 62, '#F59E0B');
  const statusLabel = snapshot.connected ? snapshot.state.toUpperCase() : 'DISCONNECTED';
  drawText(ctx, `Controller status: ${statusLabel}`, 40, 62, '#F8FAFC', 12, 700, 'left');

  fillRoundRect(ctx, 18, 84, 444, 152, 10, '#1E2736', '#2E3A4D', 1);
  const missingFeed = !snapshot.connected || bc.readCount < 3;
  const missingTravel = !snapshot.connected || bc.readCount < 6;
  const missingHoming =
    (!snapshot.connected || bc.detectedFlavor === 'grblHAL') &&
    (bc.param22 === null || bc.param44 === null || bc.param45 === null || bc.param46 === null);

  const cardTitle =
    missingFeed || missingTravel || missingHoming
      ? 'MISSING CONFIGURATION'
      : 'STARTUP BLOCKED';
  drawText(ctx, cardTitle, 32, 102, '#F8FAFC', 13, 700, 'left');

  const rows: Array<{ label: string; badge: string; ok: boolean }> = [
    {
      label: 'FEED RATE',
      badge: missingFeed ? 'X Y Z' : 'OK',
      ok: !missingFeed,
    },
    {
      label: 'TRAVEL',
      badge: missingTravel ? 'X Y Z' : 'OK',
      ok: !missingTravel,
    },
    missingHoming
      ? {
          label: 'HOMING',
          badge: '$22-$46',
          ok: false,
        }
      : {
          label: 'CONTROLLER STATE',
          badge: !snapshot.connected ? 'OFFLINE' : snapshot.state.toUpperCase(),
          ok: snapshot.connected && snapshot.state === 'Idle',
        },
  ];

  rows.forEach((row, idx) => {
    const ry = 120 + idx * 36;
    const rowBg = row.ok ? '#182A24' : idx % 2 === 0 ? '#341C23' : '#2F1A21';
    ctx.fillStyle = rowBg;
    ctx.fillRect(19, ry, 442, 34);
    if (idx < 2) {
      ctx.strokeStyle = '#4B2630';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(19, ry + 35);
      ctx.lineTo(461, ry + 35);
      ctx.stroke();
    }
    drawText(ctx, row.label, 32, ry + 17, row.ok ? '#86EFAC' : '#F87171', 12, 400, 'left');
    const pillW = Math.max(54, row.badge.length * 8 + 18);
    drawPill(
      ctx,
      450 - pillW,
      ry + 8,
      pillW,
      18,
      row.ok ? '#102E22' : '#52222B',
      row.ok ? '#15803D' : '#991B1B',
      row.badge,
      row.ok ? '#4ADE80' : '#FCA5A5',
      10
    );
  });

  drawSpinnerArc(ctx, 25, 257, 5, '#38BDF8', nowMs);
  drawText(ctx, 'Automatic retry in progress...', 38, 257, '#7DD3FC', 12, 400, 'left');
  drawText(ctx, 'CHECK CONTROLLER CONFIGURATION', 240, 296, '#94A3B8', 11, 400, 'center');
}

export function drawStartupWarningScreen(
  ctx: CanvasRenderingContext2D,
  controllerName: string,
  mismatches: StartupMismatch[]
): void {
  ctx.fillStyle = BG;
  ctx.fillRect(0, 0, 480, 320);

  drawWarningTriangle(ctx, 25, 19);
  drawText(ctx, 'CONTROLLER SETTINGS', 40, 20, '#F8FAFC', 13, 700, 'left');
  drawPill(ctx, 392, 10, 70, 19, '#3B280D', '#B45309', 'WARNING', '#FBBF24', 10);

  ctx.strokeStyle = '#273446';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(18, 40);
  ctx.lineTo(462, 40);
  ctx.stroke();

  drawSmallChipIcon(ctx, 25, 62, '#FBBF24');
  drawText(ctx, `Controller: ${controllerName} · Check recommended`, 40, 62, '#E2E8F0', 12, 700, 'left');

  const visible = mismatches.slice(0, 4);
  const rowH = visible.length <= 2 ? 42 : visible.length === 3 ? 34 : 28;
  const cardH = 40 + visible.length * (rowH + 2) + 8;
  fillRoundRect(ctx, 18, 86, 444, cardH, 10, '#1E2736', '#2E3A4D', 1);
  drawText(ctx, 'PARAMETER MISMATCH', 32, 106, '#F8FAFC', 13, 700, 'left');

  visible.forEach((m, idx) => {
    const ry = 124 + idx * (rowH + 2);
    ctx.fillStyle = idx % 2 === 0 ? '#2E2516' : '#292114';
    ctx.fillRect(19, ry, 442, rowH);
    if (idx < visible.length - 1) {
      ctx.strokeStyle = '#47371B';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(19, ry + rowH + 1);
      ctx.lineTo(461, ry + rowH + 1);
      ctx.stroke();
    }
    drawText(ctx, m.label, 32, ry + rowH / 2, '#FDE68A', 12, 400, 'left');
    const pillW = Math.max(76, m.badgeText.length * 7 + 16);
    drawPill(
      ctx,
      450 - pillW,
      ry + Math.floor((rowH - 18) / 2),
      pillW,
      18,
      '#4A3310',
      '#B45309',
      m.badgeText,
      '#FBBF24',
      10
    );
  });

  fillRoundRect(ctx, 145, 260, 190, 34, 17, '#282012', '#D97706', 1.2);
  drawText(ctx, 'TAP TO CONTINUE', 240, 277, '#FBBF24', 12, 700, 'center');
}
