import { GeoMetadata } from '../types/fiReport';

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

export function estimateDataUrlBytes(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(',');
  const b64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
  return Math.floor((b64.length * 3) / 4);
}

export function stripDataUrlPrefix(dataUrl: string): string {
  const commaIdx = dataUrl.indexOf(',');
  return commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to decode image'));
    img.src = src;
  });
}

/**
 * Compresses any HTMLCanvasElement into a JPEG data URL targeting <= ~150KB
 * so DOCX & PDF photo annexures remain crisp yet lightweight for field uploads.
 */
export function compressCanvasToTargetKb(
  canvas: HTMLCanvasElement,
  targetKb = 150,
): { dataUrl: string; sizeBytes: number } {
  const maxBytes = targetKb * 1024;
  let quality = 0.84;
  let dataUrl = canvas.toDataURL('image/jpeg', quality);
  let sizeBytes = estimateDataUrlBytes(dataUrl);

  while (sizeBytes > maxBytes && quality > 0.36) {
    quality = Math.max(0.35, Number((quality - 0.1).toFixed(2)));
    dataUrl = canvas.toDataURL('image/jpeg', quality);
    sizeBytes = estimateDataUrlBytes(dataUrl);
  }

  // If still over budget, downscale dimensions smoothly once
  if (sizeBytes > maxBytes) {
    const scale = Math.sqrt(maxBytes / sizeBytes) * 0.92;
    const resized = document.createElement('canvas');
    resized.width = Math.max(480, Math.round(canvas.width * scale));
    resized.height = Math.max(360, Math.round(canvas.height * scale));
    const rCtx = resized.getContext('2d');
    if (rCtx) {
      rCtx.drawImage(canvas, 0, 0, resized.width, resized.height);
      dataUrl = resized.toDataURL('image/jpeg', 0.72);
      sizeBytes = estimateDataUrlBytes(dataUrl);
    }
  }

  return { dataUrl, sizeBytes };
}

/**
 * Compresses an uploaded image data URL to <= maxWidth & ~150KB JPEG.
 */
export async function compressImageDataUrl(
  dataUrl: string,
  targetKb = 150,
  maxWidth = 1200,
): Promise<{ dataUrl: string; sizeBytes: number }> {
  const img = await loadImage(dataUrl);
  const scale = img.width > maxWidth ? maxWidth / img.width : 1;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(img.width * scale);
  canvas.height = Math.round(img.height * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return compressCanvasToTargetKb(canvas, targetKb);
}

/**
 * Burns a clean solid black geo-tag watermark bar onto the bottom of an image
 * (video frame or uploaded photo) containing Latitude, Longitude, Address, and Date/Time,
 * then compresses to ~150KB JPEG.
 */
export function burnGeoWatermarkOnCanvas(
  source: HTMLVideoElement | HTMLImageElement | HTMLCanvasElement,
  sourceWidth: number,
  sourceHeight: number,
  geo: GeoMetadata,
  photoLabel = 'SITE PHOTOGRAPH',
): { dataUrl: string; sizeBytes: number } {
  const maxWidth = 1080;
  const scale = sourceWidth > maxWidth ? maxWidth / sourceWidth : 1;
  const w = Math.max(640, Math.round(sourceWidth * scale));
  const h = Math.max(420, Math.round(sourceHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');

  ctx.drawImage(source, 0, 0, w, h);

  // Clean solid black watermark bar at bottom (~18% height, min 92px)
  const barHeight = Math.max(96, Math.round(h * 0.19));
  const barY = h - barHeight;

  ctx.fillStyle = 'rgba(8, 12, 20, 0.94)';
  ctx.fillRect(0, barY, w, barHeight);

  // Thin crisp hairline divider at top of watermark bar
  ctx.fillStyle = '#38BDF8';
  ctx.fillRect(0, barY, w, 3);

  const padX = Math.round(w * 0.028);
  const fontSizeLg = Math.max(15, Math.round(w * 0.019));
  const fontSizeSm = Math.max(13, Math.round(w * 0.0155));

  ctx.textBaseline = 'top';

  // Row 1: Coordinates + Date/Time
  const coordText = `LAT: ${geo.latitude.toFixed(6)}°   LNG: ${geo.longitude.toFixed(6)}°`;
  const timeText = geo.capturedAt;

  ctx.fillStyle = '#38BDF8';
  ctx.font = `600 ${fontSizeSm}px "IBM Plex Mono", monospace`;
  ctx.fillText(coordText, padX, barY + 14);

  ctx.fillStyle = '#E2E8F0';
  ctx.textAlign = 'right';
  ctx.fillText(timeText, w - padX, barY + 14);

  // Row 2: Address (truncated gracefully to fit bar)
  ctx.textAlign = 'left';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `600 ${fontSizeLg}px "Public Sans", system-ui, sans-serif`;
  const addressLine = geo.address.trim() || 'Address captured via GPS coordinates';
  const maxTextWidth = w - padX * 2;
  let clippedAddr = addressLine;
  while (ctx.measureText(clippedAddr).width > maxTextWidth && clippedAddr.length > 12) {
    clippedAddr = `${clippedAddr.slice(0, -4)}...`;
  }
  ctx.fillText(clippedAddr, padX, barY + 14 + fontSizeSm + 10);

  // Row 3: Verification stamp
  ctx.fillStyle = '#94A3B8';
  ctx.font = `500 ${Math.max(11, fontSizeSm - 2)}px "IBM Plex Mono", monospace`;
  ctx.fillText(`FASTVERIFY PRO · GEO-TAGGED ${photoLabel.toUpperCase()}`, padX, h - Math.max(20, fontSizeSm + 6));

  return compressCanvasToTargetKb(canvas, 150);
}

/**
 * Creates a clean architectural site-photo preview canvas when running in an environment
 * without a physical camera (e.g. desktop without webcam), so geo-watermark capture
 * remains 100% testable end-to-end.
 */
export function renderSimulatedSiteCanvas(label: 'RESIDENCE' | 'BUSINESS'): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 960;
  canvas.height = 720;
  const ctx = canvas.getContext('2d')!;

  // Daylight sky gradient
  const sky = ctx.createLinearGradient(0, 0, 0, 380);
  sky.addColorStop(0, '#CBD5E1');
  sky.addColorStop(1, '#E2E8F0');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 960, 720);

  // Road & pavement
  ctx.fillStyle = '#64748B';
  ctx.fillRect(0, 490, 960, 230);
  ctx.fillStyle = '#94A3B8';
  ctx.fillRect(0, 470, 960, 28);

  // Main building facade
  ctx.fillStyle = label === 'RESIDENCE' ? '#F1F5F9' : '#E2E8F0';
  ctx.fillRect(150, 120, 660, 355);
  ctx.strokeStyle = '#94A3B8';
  ctx.lineWidth = 3;
  ctx.strokeRect(150, 120, 660, 355);

  if (label === 'RESIDENCE') {
    // Apartment balconies & windows
    for (let row = 0; row < 2; row++) {
      for (let col = 0; col < 3; col++) {
        const wx = 195 + col * 200;
        const wy = 165 + row * 115;
        ctx.fillStyle = '#334155';
        ctx.fillRect(wx, wy, 120, 74);
        ctx.fillStyle = '#64748B';
        ctx.fillRect(wx + 6, wy + 6, 50, 62);
        ctx.fillRect(wx + 64, wy + 6, 50, 62);
      }
    }
    // Entrance gate & nameplate
    ctx.fillStyle = '#1E293B';
    ctx.fillRect(405, 392, 150, 83);
    ctx.fillStyle = '#F8FAFC';
    ctx.fillRect(265, 396, 118, 42);
    ctx.strokeStyle = '#475569';
    ctx.strokeRect(265, 396, 118, 42);
    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 14px sans-serif';
    ctx.fillText('FLAT 402 · SHARMA', 274, 421);
  } else {
    // Commercial shop signboard
    ctx.fillStyle = '#1D4ED8';
    ctx.fillRect(175, 148, 610, 86);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 28px sans-serif';
    ctx.fillText('SHARMA ELECTRICALS & HARDWARE', 218, 200);
    // Glass storefront & entrance
    ctx.fillStyle = '#1E293B';
    ctx.fillRect(195, 255, 570, 220);
    ctx.fillStyle = '#334155';
    ctx.fillRect(212, 272, 240, 185);
    ctx.fillRect(508, 272, 240, 185);
    ctx.fillStyle = '#475569';
    ctx.fillRect(465, 295, 32, 162);
  }

  return canvas;
}
