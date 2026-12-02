// Exact port of Focus.c seven-segment renderer and MaterialTest.c 5x7 pixel alphabet

export const SEGMENT_CYAN = '#D8FFFF'; // RGB565 0xDFFF
export const LCD_BG_HEX = '#000808';   // RGB565 0x0021

const DIGIT_MASKS: Record<string, number> = {
  '0': 0x3f,
  '1': 0x06,
  '2': 0x5b,
  '3': 0x4f,
  '4': 0x66,
  '5': 0x6d,
  '6': 0x7d,
  '7': 0x07,
  '8': 0x7f,
  '9': 0x6f,
  A: 0x77,
  B: 0x7c,
  C: 0x39,
  D: 0x5e,
  E: 0x79,
  F: 0x71,
  G: 0x3d,
  H: 0x76,
  I: 0x06,
  J: 0x1e,
  L: 0x38,
  N: 0x54,
  O: 0x3f,
  P: 0x73,
  Q: 0x67,
  R: 0x50,
  S: 0x6d,
  T: 0x78,
  U: 0x3e,
  V: 0x1c,
  Y: 0x6e,
  Z: 0x5b,
  _: 0x08,
  '=': 0x48,
};

export function drawSegmentChar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  height: number,
  ch: string,
  color: string = SEGMENT_CYAN
): void {
  const width = Math.floor((height * 9) / 17);
  const thickness = Math.max(1, Math.floor(height / 8));
  const half = Math.floor(height / 2);
  const verticalHeight = half - thickness;

  ctx.fillStyle = color;

  if (ch === '.') {
    ctx.fillRect(x, y + height - thickness, thickness + 1, thickness + 1);
    return;
  }

  if (ch === '-') {
    ctx.fillRect(
      x + thickness,
      y + half - Math.floor(thickness / 2),
      Math.max(1, width - thickness * 2 + 1),
      Math.floor((thickness + 1) / 2) + Math.floor(thickness / 2) + 1
    );
    return;
  }

  const upper = ch.toUpperCase();
  const mask = DIGIT_MASKS[upper] ?? 0;
  if (mask === 0) return;

  const fillSeg = (x0: number, y0: number, x1: number, y1: number) => {
    ctx.fillRect(x0, y0, Math.max(1, x1 - x0 + 1), Math.max(1, y1 - y0 + 1));
  };

  if (mask & 0x01) fillSeg(x + thickness, y, x + width - thickness, y + thickness);
  if (mask & 0x02) fillSeg(x + width - thickness, y + thickness, x + width, y + thickness + verticalHeight);
  if (mask & 0x04) fillSeg(x + width - thickness, y + half + Math.floor(thickness / 2), x + width, y + half + Math.floor(thickness / 2) + verticalHeight);
  if (mask & 0x08) fillSeg(x + thickness, y + height - thickness, x + width - thickness, y + height);
  if (mask & 0x10) fillSeg(x, y + half + Math.floor(thickness / 2), x + thickness, y + half + Math.floor(thickness / 2) + verticalHeight);
  if (mask & 0x20) fillSeg(x, y + thickness, x + thickness, y + thickness + verticalHeight);
  if (mask & 0x40) {
    fillSeg(
      x + thickness,
      y + half - Math.floor(thickness / 2),
      x + width - thickness,
      y + half + Math.floor((thickness + 1) / 2)
    );
  }
}

export function segmentCharWidth(height: number, ch: string, compact = true): number {
  const digitWidth = Math.floor((height * 9) / 17);
  if (ch === ' ') return 4;
  if (ch === '.') return compact ? 2 : Math.floor(height / 6);
  if (ch === '-') return compact ? 4 : digitWidth - 2;
  return digitWidth;
}

export function drawSegmentTextCentered(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  text: string,
  preferredHeight: number,
  color: string = SEGMENT_CYAN,
  compact = true,
  autoResize = true
): void {
  if (!text) return;
  let height = preferredHeight;

  const measure = (ht: number) => {
    let total = 0;
    for (let i = 0; i < text.length; i++) {
      total += segmentCharWidth(ht, text[i], compact);
      if (i + 1 < text.length) total += 2;
    }
    return total;
  };

  let totalWidth = measure(height);
  if (autoResize) {
    while (totalWidth > w && height > 10) {
      height = Math.max(8, height - 2);
      totalWidth = measure(height);
    }
  }

  let drawX = x + (w > totalWidth ? Math.floor((w - totalWidth) / 2) : 0);
  const drawY = y + (h > height ? Math.floor((h - height + 1) / 2) : 0);

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch !== ' ') {
      drawSegmentChar(ctx, drawX, drawY, height, ch, color);
    }
    drawX += segmentCharWidth(height, ch, compact) + 2;
  }
}

export function formatCoord10(value: number): string {
  const neg = value < 0;
  const hundredths = Math.round(Math.abs(value) * 100);
  const whole = Math.floor(hundredths / 100);
  const frac = hundredths % 100;
  const sign = neg && hundredths !== 0 ? '-' : '';
  const str = `${sign}${whole}.${frac.toString().padStart(2, '0')}`;
  return str.padStart(10, ' ');
}

export function formatCoordCompact(value: number): string {
  const neg = value < 0;
  const hundredths = Math.round(Math.abs(value) * 100);
  const whole = Math.floor(hundredths / 100);
  const frac = hundredths % 100;
  const sign = neg && hundredths !== 0 ? '-' : '';
  return `${sign}${whole}.${frac.toString().padStart(2, '0')}`;
}

// Exact 5x7 pixel alphabet from MaterialTest.c
const ALPHA_GLYPHS: Record<string, number[]> = {
  A: [14, 17, 17, 31, 17, 17, 17],
  B: [30, 17, 17, 30, 17, 17, 30],
  C: [14, 17, 16, 16, 16, 17, 14],
  D: [30, 17, 17, 17, 17, 17, 30],
  E: [31, 16, 16, 30, 16, 16, 31],
  F: [31, 16, 16, 30, 16, 16, 16],
  G: [14, 17, 16, 23, 17, 17, 15],
  H: [17, 17, 17, 31, 17, 17, 17],
  I: [14, 4, 4, 4, 4, 4, 14],
  J: [7, 2, 2, 2, 18, 18, 12],
  K: [17, 18, 20, 24, 20, 18, 17],
  L: [16, 16, 16, 16, 16, 16, 31],
  M: [17, 27, 21, 21, 17, 17, 17],
  N: [17, 25, 21, 19, 17, 17, 17],
  O: [14, 17, 17, 17, 17, 17, 14],
  P: [30, 17, 17, 30, 16, 16, 16],
  Q: [14, 17, 17, 17, 21, 18, 13],
  R: [30, 17, 17, 30, 20, 18, 17],
  S: [15, 16, 16, 14, 1, 1, 30],
  T: [31, 4, 4, 4, 4, 4, 4],
  U: [17, 17, 17, 17, 17, 17, 14],
  V: [17, 17, 17, 17, 17, 10, 4],
  W: [17, 17, 17, 21, 21, 21, 10],
  X: [17, 17, 10, 4, 10, 17, 17],
  Y: [17, 17, 10, 4, 4, 4, 4],
  Z: [31, 1, 2, 4, 8, 16, 31],
  '0': [14, 17, 19, 21, 25, 17, 14],
  '1': [4, 12, 4, 4, 4, 4, 14],
  '2': [14, 17, 1, 2, 4, 8, 31],
  '3': [30, 1, 1, 14, 1, 1, 30],
  '4': [2, 6, 10, 18, 31, 2, 2],
  '5': [31, 16, 16, 30, 1, 1, 30],
  '6': [14, 16, 16, 30, 17, 17, 14],
  '7': [31, 1, 2, 4, 8, 8, 8],
  '8': [14, 17, 17, 14, 17, 17, 14],
  '9': [14, 17, 17, 15, 1, 1, 14],
  '-': [0, 0, 0, 31, 0, 0, 0],
  _: [0, 0, 0, 0, 0, 0, 31],
  '.': [0, 0, 0, 0, 0, 12, 12],
  ':': [0, 12, 12, 0, 12, 12, 0],
  '/': [1, 2, 2, 4, 8, 8, 16],
  '!': [4, 4, 4, 4, 4, 0, 4],
  '?': [14, 17, 1, 2, 4, 0, 4],
  '%': [17, 2, 4, 8, 17, 0, 0],
  ',': [0, 0, 0, 0, 0, 4, 8],
  ';': [0, 4, 4, 0, 4, 4, 8],
  '=': [0, 31, 0, 31, 0, 0, 0],
  '+': [0, 4, 4, 31, 4, 4, 0],
  '(': [2, 4, 8, 8, 8, 4, 2],
  ')': [8, 4, 2, 2, 2, 4, 8],
  "'": [4, 4, 8, 0, 0, 0, 0],
  ' ': [0, 0, 0, 0, 0, 0, 0],
};

export function getAlphaGlyph(ch: string): number[] {
  const upper = ch.toUpperCase();
  return ALPHA_GLYPHS[upper] ?? [31, 17, 5, 4, 4, 0, 4];
}

export function drawAlphaText(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  text: string,
  color: string,
  scale = 2
): void {
  ctx.fillStyle = color;
  let cursorX = x;
  const advance = 5 * scale + 2;
  for (let i = 0; i < text.length; i++) {
    const rows = getAlphaGlyph(text[i]);
    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < 5; c++) {
        if ((rows[r] & (1 << (4 - c))) !== 0) {
          ctx.fillRect(cursorX + c * scale, y + r * scale, scale, scale);
        }
      }
    }
    cursorX += advance;
  }
}

export function drawAlphaCentered(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  text: string,
  color: string,
  scale = 2
): void {
  if (!text) return;
  const textW = text.length * (5 * scale) + Math.max(0, text.length - 1) * 2;
  const glyphH = 7 * scale;
  const drawX = x + (w > textW ? Math.floor((w - textW) / 2) : 0);
  const drawY = y + (h > glyphH ? Math.floor((h - glyphH) / 2) : 0);
  drawAlphaText(ctx, drawX, drawY, text, color, scale);
}

export function drawPopupWrappedText(
  ctx: CanvasRenderingContext2D,
  y: number,
  message: string,
  color: string
): void {
  const maxChars = 22;
  const lines: string[] = [];
  const rawLines = message.split('\n');
  for (const raw of rawLines) {
    if (lines.length >= 2) break;
    const words = raw.trim().split(/\s+/).filter(Boolean);
    let current = '';
    for (const word of words) {
      if (!current) {
        current = word.slice(0, maxChars);
      } else if (current.length + 1 + word.length <= maxChars) {
        current += ' ' + word;
      } else {
        lines.push(current);
        if (lines.length >= 2) break;
        current = word.slice(0, maxChars);
      }
    }
    if (current && lines.length < 2) {
      lines.push(current);
    }
  }
  lines.slice(0, 2).forEach((line, idx) => {
    const lineW = line.length * 12 - (line.length > 0 ? 2 : 0);
    const drawX = Math.floor((480 - lineW) / 2);
    drawAlphaText(ctx, drawX, y + idx * 16, line, color, 2);
  });
}

// Firmware 12x24 style monospace text helper
export function drawFirmwareText(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  text: string,
  color = '#FFFFFF',
  fontSize = 18
): void {
  ctx.save();
  ctx.fillStyle = color;
  ctx.font = `bold ${fontSize}px "JetBrains Mono", "Fira Code", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace`;
  ctx.textBaseline = 'top';
  ctx.fillText(text, x, y);
  ctx.restore();
}
