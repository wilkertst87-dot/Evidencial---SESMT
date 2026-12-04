import type { CaptureMetadata } from '../types';

export interface WatermarkInput {
  logoUrl: string;
  companyName: string;
  metadata: CaptureMetadata;
  capturedAt: Date;
  latitude: number | null;
  longitude: number | null;
  accuracyMeters: number | null;
  locationAddress: string;
  showCoordinates?: boolean;
}

const transparentLogoCache = new Map<string, string>();

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Falha ao carregar imagem.'));
    img.src = src;
  });
}

/**
 * Removes solid white / near-white background from a logo image and trims
 * transparent outer padding so the logo sits directly over the photo without any box.
 */
export async function getTransparentLogoDataUrl(logoUrl: string): Promise<string> {
  const cached = transparentLogoCache.get(logoUrl);
  if (cached) return cached;

  const img = await loadImage(logoUrl);
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  if (!w || !h) return logoUrl;

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return logoUrl;

  ctx.drawImage(img, 0, 0, w, h);
  const imageData = ctx.getImageData(0, 0, w, h);
  const data = imageData.data;

  let minX = w;
  let minY = h;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const a = data[idx + 3];
      if (a === 0) continue;

      // Detect neutral near-white pixels (background) while preserving colored/dark elements
      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      const sat = maxC - minC;
      const lum = (r + g + b) / 3;

      if (lum > 235 && sat < 28) {
        data[idx + 3] = 0;
      } else if (lum > 205 && sat < 32) {
        const factor = (235 - lum) / 30;
        data[idx + 3] = Math.round(a * Math.max(0, Math.min(1, factor)));
      }

      if (data[idx + 3] > 16) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  ctx.putImageData(imageData, 0, 0);

  // Crop tightly around visible logo content
  if (maxX >= minX && maxY >= minY) {
    const pad = 4;
    const cx = Math.max(0, minX - pad);
    const cy = Math.max(0, minY - pad);
    const cw = Math.min(w - cx, maxX - minX + 1 + pad * 2);
    const ch = Math.min(h - cy, maxY - minY + 1 + pad * 2);

    const cropped = document.createElement('canvas');
    cropped.width = cw;
    cropped.height = ch;
    const cctx = cropped.getContext('2d');
    if (cctx) {
      cctx.drawImage(canvas, cx, cy, cw, ch, 0, 0, cw, ch);
      const result = cropped.toDataURL('image/png');
      transparentLogoCache.set(logoUrl, result);
      return result;
    }
  }

  const fallback = canvas.toDataURL('image/png');
  transparentLogoCache.set(logoUrl, fallback);
  return fallback;
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 2
): string[] {
  if (!text.trim()) return [];
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length >= maxLines) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  if (lines.length === maxLines && words.join(' ').length > lines.join(' ').length) {
    const last = lines[maxLines - 1];
    lines[maxLines - 1] = last.length > 3 ? `${last.slice(0, -1)}…` : last;
  }
  return lines;
}

/**
 * Draws crisp, 100% transparent-background text with a clean dark outline + shadow
 * so the underlying photo remains unobstructed and sharp.
 */
function drawOutlinedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  fontSize: number,
  fillColor: string
): void {
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.miterLimit = 2;
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.82)';
  ctx.lineWidth = Math.max(2.4, fontSize * 0.16);
  ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
  ctx.shadowBlur = Math.max(3, fontSize * 0.24);
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 1;
  ctx.strokeText(text, x, y);

  ctx.shadowBlur = 0;
  ctx.fillStyle = fillColor;
  ctx.fillText(text, x, y);
  ctx.restore();
}

export function formatPtBrDateTime(date: Date): { dateStr: string; timeStr: string } {
  const dateStr = date.toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
  const timeStr = date.toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  return { dateStr, timeStr };
}

export async function renderWatermarkedPhoto(
  source: HTMLVideoElement | HTMLImageElement | string,
  info: WatermarkInput
): Promise<{ watermarkedDataUrl: string; rawDataUrl: string }> {
  let drawable: HTMLVideoElement | HTMLImageElement;
  let srcWidth: number;
  let srcHeight: number;

  if (typeof source === 'string') {
    const img = await loadImage(source);
    drawable = img;
    srcWidth = img.naturalWidth || img.width;
    srcHeight = img.naturalHeight || img.height;
  } else if (source instanceof HTMLVideoElement) {
    drawable = source;
    srcWidth = source.videoWidth || 1280;
    srcHeight = source.videoHeight || 720;
  } else {
    drawable = source;
    srcWidth = source.naturalWidth || source.width;
    srcHeight = source.naturalHeight || source.height;
  }

  // Keep photo ultra crisp (up to 2048px)
  const maxDim = 2048;
  const scale = Math.min(1, maxDim / Math.max(srcWidth, srcHeight));
  const width = Math.max(640, Math.round(srcWidth * scale));
  const height = Math.max(480, Math.round(srcHeight * scale));

  // 1. Raw clean frame
  const rawCanvas = document.createElement('canvas');
  rawCanvas.width = width;
  rawCanvas.height = height;
  const rawCtx = rawCanvas.getContext('2d');
  if (!rawCtx) {
    throw new Error('Contexto gráfico indisponível.');
  }
  rawCtx.drawImage(drawable, 0, 0, width, height);
  const rawDataUrl = rawCanvas.toDataURL('image/jpeg', 0.9);

  // 2. Watermarked frame (100% transparent legends + transparent logo)
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Contexto gráfico indisponível.');
  }
  ctx.drawImage(drawable, 0, 0, width, height);

  const unit = Math.max(12, Math.round(Math.min(width, height) * 0.022));
  const margin = Math.round(unit * 1.15);

  // Load and strip background from company logo
  let logoImg: HTMLImageElement | null = null;
  try {
    const transparentUrl = await getTransparentLogoDataUrl(info.logoUrl);
    logoImg = await loadImage(transparentUrl);
  } catch {
    try {
      logoImg = await loadImage(info.logoUrl);
    } catch {
      logoImg = null;
    }
  }

  // ===== TOP CORNER WATERMARK (Smaller Transparent Logo + Exact Date, Time & Address, NO background box) =====
  const { dateStr, timeStr } = formatPtBrDateTime(info.capturedAt);
  const coordText =
    info.showCoordinates && info.latitude !== null && info.longitude !== null
      ? `GPS: ${info.latitude.toFixed(6)}, ${info.longitude.toFixed(6)}`
      : '';
  const addrText = info.locationAddress.trim();

  const logoH = Math.round(unit * 1.65);
  const logoAspect = logoImg && logoImg.naturalHeight > 0 ? logoImg.naturalWidth / logoImg.naturalHeight : 2.6;
  const logoW = logoImg
    ? Math.min(Math.round(logoH * Math.max(1, Math.min(3.5, logoAspect))), Math.round(width * 0.22))
    : 0;

  const textGap = logoImg ? Math.round(unit * 0.75) : 0;
  const textStartX = margin + logoW + textGap;
  const rightTextMaxW = width - textStartX - margin;

  const titleFontSize = Math.round(unit * 0.96);
  const subFontSize = Math.round(unit * 0.8);

  ctx.font = `600 ${subFontSize}px "Plus Jakarta Sans", system-ui, sans-serif`;
  const addrLines = addrText ? wrapTextLines(ctx, addrText, rightTextMaxW, 2) : [];

  if (logoImg) {
    ctx.save();
    // Subtle white halo so dark navy logo details remain legible over dark areas without any background box
    ctx.shadowColor = 'rgba(255, 255, 255, 0.92)';
    ctx.shadowBlur = Math.max(4, Math.round(unit * 0.28));
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 0;
    ctx.drawImage(logoImg, margin, margin, logoW, logoH);
    ctx.restore();
  }

  let ty = margin + titleFontSize * 0.92;
  ctx.font = `700 ${titleFontSize}px "JetBrains Mono", monospace`;
  drawOutlinedText(ctx, `${dateStr}  •  ${timeStr}`, textStartX, ty, titleFontSize, '#ffffff');

  if (coordText) {
    ty += subFontSize * 1.4;
    ctx.font = `700 ${subFontSize}px "JetBrains Mono", monospace`;
    drawOutlinedText(ctx, coordText, textStartX, ty, subFontSize, '#86efac');
  }

  if (addrLines.length > 0) {
    ctx.font = `600 ${subFontSize}px "Plus Jakarta Sans", system-ui, sans-serif`;
    for (const line of addrLines) {
      ty += subFontSize * 1.34;
      drawOutlinedText(ctx, line, textStartX, ty, subFontSize, '#f8fafc');
    }
  }

  // ===== BOTTOM CORNER WATERMARK (Transparent text only: Project, Activity, Responsibles, Tower) =====
  const innerW = width - margin * 2;
  const labelFontSize = Math.round(unit * 0.86);
  const projectFontSize = Math.round(unit * 1.06);
  const lineH = Math.round(labelFontSize * 1.42);

  const typeLabel = info.metadata.activityType === 'treinamento' ? 'TREINAMENTO' : 'INSPEÇÃO';
  const projectLine = `Projeto: ${info.metadata.projectName || 'Não informado'}`;
  const activityLine = `${typeLabel}: ${info.metadata.activityName || 'Não informada'}`;
  const respActLine = `Resp. Atividade: ${info.metadata.activityResponsible || 'Não informado'}`;
  const respInspLine = `Resp. Inspeção: ${info.metadata.inspectionResponsible || 'Não informado'}`;
  const towerLine = `Local / Torre: ${info.metadata.towerLocation || 'Não informado'}`;
  const notesLine = info.metadata.notes.trim() ? `Obs.: ${info.metadata.notes.trim()}` : '';

  ctx.font = `700 ${projectFontSize}px "Plus Jakarta Sans", system-ui, sans-serif`;
  const projLines = wrapTextLines(ctx, projectLine, innerW, 2);

  ctx.font = `600 ${labelFontSize}px "Plus Jakarta Sans", system-ui, sans-serif`;
  const actLines = wrapTextLines(ctx, activityLine, innerW, 2);
  const respLines = wrapTextLines(ctx, `${respActLine}   |   ${respInspLine}`, innerW, 2);
  const towerLines = wrapTextLines(ctx, towerLine, innerW, 1);
  const noteLines = notesLine ? wrapTextLines(ctx, notesLine, innerW, 2) : [];

  const totalExtraLines = actLines.length + respLines.length + towerLines.length + noteLines.length;
  const totalBlockH = projLines.length * (projectFontSize * 1.35) + totalExtraLines * lineH;

  let by = height - margin - totalBlockH + projectFontSize * 0.9;
  ctx.font = `700 ${projectFontSize}px "Plus Jakarta Sans", system-ui, sans-serif`;
  for (const line of projLines) {
    drawOutlinedText(ctx, line, margin, by, projectFontSize, '#ffffff');
    by += projectFontSize * 1.32;
  }

  ctx.font = `600 ${labelFontSize}px "Plus Jakarta Sans", system-ui, sans-serif`;
  for (const line of actLines) {
    drawOutlinedText(ctx, line, margin, by, labelFontSize, '#f8fafc');
    by += lineH;
  }

  ctx.font = `600 ${labelFontSize}px "Plus Jakarta Sans", system-ui, sans-serif`;
  for (const line of respLines) {
    drawOutlinedText(ctx, line, margin, by, labelFontSize, '#e2e8f0');
    by += lineH;
  }

  ctx.font = `700 ${labelFontSize}px "JetBrains Mono", monospace`;
  for (const line of towerLines) {
    drawOutlinedText(ctx, line, margin, by, labelFontSize, '#86efac');
    by += lineH;
  }

  if (noteLines.length > 0) {
    ctx.font = `500 ${labelFontSize}px "Plus Jakarta Sans", system-ui, sans-serif`;
    for (const line of noteLines) {
      drawOutlinedText(ctx, line, margin, by, labelFontSize, '#f1f5f9');
      by += lineH;
    }
  }

  const watermarkedDataUrl = canvas.toDataURL('image/jpeg', 0.92);
  return { watermarkedDataUrl, rawDataUrl };
}
