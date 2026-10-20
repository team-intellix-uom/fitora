/**
 * Draws the digital member card as a PNG (CR80 card, 85.6 × 54 mm at 300 dpi)
 * for download and printing. Browser only: needs canvas 2D.
 */
import logoUrl from '@/assets/logo.svg';
import { colors, fonts } from '@/styles/tokens';

export const CARD_WIDTH = 1012;
export const CARD_HEIGHT = 638;

export interface CardImageInput {
  gymName: string;
  fullName: string;
  memberNumber: string;
  branchName: string;
  memberSince: string;
  initials: string;
  photoUrl: string | null;
  /** The card's rendered QR code; drawn as an image so it stays sharp. */
  qrSvg: SVGSVGElement;
}

const SANS = fonts.sans.join(', ');
const DISPLAY = fonts.display.join(', ');

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    // Pre-signed photo URLs are cross-origin; without CORS the canvas would be
    // tainted, so the image fails to load here and initials are drawn instead.
    if (!src.startsWith('data:') && !src.startsWith('blob:')) img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function svgToDataUrl(svg: SVGSVGElement): string {
  const markup = new XMLSerializer().serializeToString(svg);
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(markup)}`;
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Text cut with "…" so it fits `maxWidth` in the current font. */
function fit(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let cut = text;
  while (cut.length > 1 && ctx.measureText(`${cut}…`).width > maxWidth) cut = cut.slice(0, -1);
  return `${cut}…`;
}

export async function drawMemberCard(input: CardImageInput): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = CARD_WIDTH;
  canvas.height = CARD_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas is not available');

  const [photo, qr, logo] = await Promise.all([
    input.photoUrl ? loadImage(input.photoUrl) : Promise.resolve(null),
    loadImage(svgToDataUrl(input.qrSvg)),
    loadImage(logoUrl),
  ]);

  // Card
  roundRect(ctx, 0, 0, CARD_WIDTH, CARD_HEIGHT, 36);
  ctx.save();
  ctx.clip();
  ctx.fillStyle = colors.surface;
  ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);

  // Header band
  ctx.fillStyle = colors.brand.primary;
  ctx.fillRect(0, 0, CARD_WIDTH, 120);
  ctx.fillStyle = colors.surface;
  ctx.textBaseline = 'middle';
  ctx.font = `600 44px ${DISPLAY}`;
  ctx.fillText(fit(ctx, input.gymName, 700), 48, 60);
  ctx.font = `600 24px ${SANS}`;
  ctx.textAlign = 'right';
  ctx.fillText('MEMBER', CARD_WIDTH - 48, 60);
  ctx.textAlign = 'left';

  // Photo or initials
  const px = 48;
  const py = 170;
  const ps = 230;
  ctx.save();
  roundRect(ctx, px, py, ps, ps, 28);
  ctx.clip();
  if (photo) {
    const side = Math.min(photo.naturalWidth, photo.naturalHeight);
    ctx.drawImage(
      photo,
      (photo.naturalWidth - side) / 2,
      (photo.naturalHeight - side) / 2,
      side,
      side,
      px,
      py,
      ps,
      ps,
    );
  } else {
    ctx.fillStyle = colors.brand.subtle;
    ctx.fillRect(px, py, ps, ps);
    ctx.fillStyle = colors.brand.primary;
    ctx.font = `600 88px ${SANS}`;
    ctx.textAlign = 'center';
    ctx.fillText(input.initials, px + ps / 2, py + ps / 2);
    ctx.textAlign = 'left';
  }
  ctx.restore();

  // Name, number, branch
  const tx = px + ps + 40;
  const textWidth = 690 - tx;
  ctx.fillStyle = colors.carbon[900];
  ctx.font = `600 44px ${SANS}`;
  ctx.fillText(fit(ctx, input.fullName, textWidth), tx, 205);
  ctx.font = `500 36px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.fillText(input.memberNumber, tx, 270);
  ctx.fillStyle = colors.muted;
  ctx.font = `400 28px ${SANS}`;
  ctx.fillText(fit(ctx, input.branchName, textWidth), tx, 330);
  ctx.fillText(fit(ctx, `Member since ${input.memberSince}`, textWidth), tx, 375);

  // QR
  const qs = 250;
  const qx = CARD_WIDTH - 48 - qs;
  const qy = 160;
  if (qr) ctx.drawImage(qr, qx, qy, qs, qs);
  ctx.fillStyle = colors.muted;
  ctx.font = `400 22px ${SANS}`;
  ctx.textAlign = 'center';
  ctx.fillText('Scan at check-in', qx + qs / 2, qy + qs + 30);
  ctx.textAlign = 'left';

  // Footer
  ctx.fillStyle = colors.border;
  ctx.fillRect(0, CARD_HEIGHT - 110, CARD_WIDTH, 2);
  if (logo) {
    const lh = 44;
    const lw = (logo.naturalWidth / logo.naturalHeight || 4) * lh;
    ctx.drawImage(logo, 48, CARD_HEIGHT - 55 - lh / 2, lw, lh);
  }
  ctx.restore();

  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('PNG export failed'))),
      'image/png',
    ),
  );
}

/** Save the PNG through a temporary download link. */
export function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/**
 * Print only the card, at real card size, from a hidden iframe (no pop-up to
 * block, and the app's own print styles don't apply).
 */
export function printCardImage(blob: Blob, title: string): void {
  const url = URL.createObjectURL(blob);
  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;';
  document.body.append(frame);

  const cleanUp = () => {
    frame.remove();
    URL.revokeObjectURL(url);
  };
  const win = frame.contentWindow;
  const doc = frame.contentDocument;
  if (!win || !doc) {
    cleanUp();
    throw new Error('Printing is not available');
  }

  doc.title = title;
  const style = doc.createElement('style');
  style.textContent =
    '@page { size: 85.6mm 54mm; margin: 0 } html, body { margin: 0 } img { display: block; width: 85.6mm; height: 54mm }';
  const img = doc.createElement('img');
  img.alt = title;
  img.onload = () => {
    win.addEventListener('afterprint', cleanUp, { once: true });
    win.focus();
    win.print();
    // Some browsers never fire afterprint; don't leave the frame behind.
    window.setTimeout(cleanUp, 60_000);
  };
  img.src = url;
  doc.head.append(style);
  doc.body.append(img);
}

/**
 * What the card component calls. An object (not the bare functions) so tests can
 * replace the canvas work with vi.spyOn: jsdom has no canvas, and vi.mock can't
 * reach this module because the mock registry has already loaded it.
 */
export const cardImage = {
  draw: drawMemberCard,
  download: downloadBlob,
  print: printCardImage,
};
