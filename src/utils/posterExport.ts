import type { Club, Language, StudioFormat, StudioItem } from '../types/portal';
import { TRANSLATIONS } from '../data/translations';
import { resolveTransferClubDisplay } from './transferMapper';

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const testLine = current ? `${current} ${word}` : word;
    if (ctx.measureText(testLine).width <= maxWidth) {
      current = testLine;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  return lines;
}

export function buildOgPosterUrl(
  item: StudioItem,
  format: StudioFormat,
  lang: Language
): string {
  const ogFormat = format === '9:16' ? 'tiktok' : 'ig';
  const slug = encodeURIComponent(item.data.id);
  return `/api/og/${item.type}/${slug}?format=${ogFormat}&lang=${lang}`;
}

export function slugifyForFilename(value: string, maxLength = 48): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ł/gi, 'l')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, maxLength)
    .replace(/-+$/g, '');
}

/** SEO-friendly filename, e.g. `bayern-transfer-tiktok-pl.png`, `real-barcelona-pick-ig-pl.png`. */
export function buildStudioFilename(
  item: StudioItem,
  format: StudioFormat,
  lang: Language,
  clubsById: Record<string, Club>
): string {
  let subject = '';
  if (item.type === 'transfer') {
    const to = resolveTransferClubDisplay(item.data.toClubId, item.data.toClub, clubsById, lang).name;
    subject = `${item.data.playerName} ${to}`;
  } else if (item.type === 'pick') {
    const home = resolveTransferClubDisplay(item.data.homeClubId, item.data.homeTeamName, clubsById, lang).name;
    const away = resolveTransferClubDisplay(item.data.awayClubId, item.data.awayTeamName, clubsById, lang).name;
    subject = `${home} ${away}`;
  } else {
    subject = item.data.title[lang];
  }
  const slug = slugifyForFilename(subject) || slugifyForFilename(item.data.id) || 'pitchpulse';
  return `${slug}-${item.type}-${format === '9:16' ? 'tiktok' : 'ig'}-${lang}.png`;
}

/** Fetches the live OG PNG and saves it locally. Throws when the endpoint is unavailable. */
export async function downloadOgPoster(
  item: StudioItem,
  format: StudioFormat,
  lang: Language,
  clubsById: Record<string, Club>
): Promise<void> {
  const res = await fetch(buildOgPosterUrl(item, format, lang));
  if (!res.ok || !(res.headers.get('content-type') || '').includes('image/png')) {
    throw new Error(`OG endpoint responded with ${res.status}`);
  }
  const objectUrl = URL.createObjectURL(await res.blob());
  const link = document.createElement('a');
  link.download = buildStudioFilename(item, format, lang, clubsById);
  link.href = objectUrl;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
}

export async function exportStudioPosterPng(
  item: StudioItem,
  format: StudioFormat,
  lang: Language,
  clubsById: Record<string, Club>
): Promise<boolean> {
  // Prefer high-resolution @vercel/og (Satori) PNG from backend API when available
  try {
    const ogUrl = buildOgPosterUrl(item, format, lang);
    const res = await fetch(ogUrl);
    if (res.ok && (res.headers.get('content-type') || '').includes('image/png')) {
      const blob = await res.blob();
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.download = buildStudioFilename(item, format, lang, clubsById);
      link.href = objectUrl;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
      return true;
    }
  } catch {
    // Fall back to client-side Canvas export when standalone frontend is used
  }

  try {
    const width = 1080;
    const height = format === '4:5' ? 1350 : 1920;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return false;

    const t = TRANSLATIONS[lang];

    // Obsidian base background
    ctx.fillStyle = '#07090E';
    ctx.fillRect(0, 0, width, height);

    // Subtle radial ambient glow
    const grad = ctx.createRadialGradient(
      width * 0.85,
      height * 0.12,
      40,
      width * 0.85,
      height * 0.12,
      700
    );
    grad.addColorStop(0, 'rgba(198, 255, 0, 0.22)');
    grad.addColorStop(0.55, 'rgba(0, 229, 255, 0.08)');
    grad.addColorStop(1, 'rgba(7, 9, 14, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    // Optional photo background for news
    if (item.type === 'news' && item.data.imageUrl) {
      try {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        await new Promise<void>((resolve, reject) => {
          img.onload = () => resolve();
          img.onerror = () => reject(new Error('Image load failed'));
          img.src = item.data.imageUrl!;
        });
        const imgRatio = img.width / img.height;
        const canvasRatio = width / height;
        let drawW = width;
        let drawH = height;
        let offsetX = 0;
        let offsetY = 0;
        if (imgRatio > canvasRatio) {
          drawW = height * imgRatio;
          offsetX = (width - drawW) / 2;
        } else {
          drawH = width / imgRatio;
          offsetY = (height - drawH) / 2;
        }
        ctx.drawImage(img, offsetX, offsetY, drawW, drawH);

        const scrim = ctx.createLinearGradient(0, 0, 0, height);
        scrim.addColorStop(0, 'rgba(7,9,14,0.45)');
        scrim.addColorStop(0.45, 'rgba(7,9,14,0.62)');
        scrim.addColorStop(1, 'rgba(7,9,14,0.97)');
        ctx.fillStyle = scrim;
        ctx.fillRect(0, 0, width, height);
      } catch {
        // Fallback already painted
      }
    }

    // Outer frame accent
    ctx.strokeStyle = 'rgba(255,255,255,0.14)';
    ctx.lineWidth = 4;
    ctx.strokeRect(40, 40, width - 80, height - 80);

    // Header brand strip
    ctx.fillStyle = '#C6FF00';
    ctx.font = '800 44px "Barlow Condensed", sans-serif';
    ctx.fillText('PITCHPULSE', 84, 128);

    const tagText =
      item.type === 'news'
        ? t.studioModal.posterNewsTag
        : item.type === 'transfer'
        ? t.studioModal.posterTransferTag
        : t.studioModal.posterPickTag;

    ctx.fillStyle = '#00E5FF';
    ctx.font = '700 28px "JetBrains Mono", monospace';
    ctx.textAlign = 'right';
    ctx.fillText(tagText, width - 84, 124);
    ctx.textAlign = 'left';

    // Content block depending on type
    const bottomAnchor = height - 120;

    if (item.type === 'news') {
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '800 84px "Barlow Condensed", sans-serif';
      const titleLines = wrapCanvasText(
        ctx,
        item.data.title[lang].toUpperCase(),
        width - 168,
        4
      );
      const startY = bottomAnchor - titleLines.length * 92 - 190;
      titleLines.forEach((line, i) => {
        ctx.fillText(line, 84, startY + i * 92);
      });

      ctx.fillStyle = '#CBD5E1';
      ctx.font = '500 32px Inter, sans-serif';
      const teaserLines = wrapCanvasText(
        ctx,
        item.data.teaser[lang],
        width - 168,
        3
      );
      teaserLines.forEach((line, i) => {
        ctx.fillText(line, 84, startY + titleLines.length * 92 + 44 + i * 44);
      });
    } else if (item.type === 'transfer') {
      const tr = item.data;
      const fromClub = clubsById[tr.fromClubId]?.name ?? tr.fromClub ?? tr.fromClubId;
      const toClub = clubsById[tr.toClubId]?.name ?? tr.toClub ?? tr.toClubId;

      ctx.fillStyle = tr.status === 'confirmed' ? '#C6FF00' : '#FF3B30';
      ctx.fillRect(84, 280, 320, 62);
      ctx.fillStyle = tr.status === 'confirmed' ? '#07090E' : '#FFFFFF';
      ctx.font = '800 34px "Barlow Condensed", sans-serif';
      ctx.fillText(
        tr.status === 'confirmed'
          ? t.transfers.statusConfirmed
          : t.transfers.statusRumor,
        112,
        323
      );

      ctx.fillStyle = '#FFFFFF';
      ctx.font = '800 104px "Barlow Condensed", sans-serif';
      ctx.fillText(tr.playerName.toUpperCase(), 84, 468);

      ctx.fillStyle = '#00E5FF';
      ctx.font = '700 44px "JetBrains Mono", monospace';
      ctx.fillText(`${fromClub}  →  ${toClub}`, 84, 560);

      ctx.fillStyle = '#C6FF00';
      ctx.font = '700 42px "JetBrains Mono", monospace';
      ctx.fillText(
        `${tr.fee[lang]}   |   ${tr.reliability}/10`,
        84,
        648
      );

      ctx.fillStyle = '#CBD5E1';
      ctx.font = '500 34px Inter, sans-serif';
      const noteLines = wrapCanvasText(ctx, tr.sourceNote[lang], width - 168, 4);
      noteLines.forEach((line, i) => {
        ctx.fillText(line, 84, 748 + i * 48);
      });
    } else {
      const pick = item.data;
      const home = clubsById[pick.homeClubId]?.name ?? pick.homeTeamName ?? pick.homeClubId;
      const away = clubsById[pick.awayClubId]?.name ?? pick.awayTeamName ?? pick.awayClubId;

      ctx.fillStyle = '#94A3B8';
      ctx.font = '600 30px "JetBrains Mono", monospace';
      ctx.fillText(pick.kickoff[lang], 84, 300);

      ctx.fillStyle = '#FFFFFF';
      ctx.font = '800 84px "Barlow Condensed", sans-serif';
      ctx.fillText(`${home.toUpperCase()} VS ${away.toUpperCase()}`, 84, 405);

      ctx.fillStyle = '#00E5FF';
      ctx.font = '700 36px "JetBrains Mono", monospace';
      ctx.fillText(
        `${pick.probabilities.home}%  /  ${pick.probabilities.draw}%  /  ${pick.probabilities.away}%`,
        84,
        490
      );

      // Recommended box
      ctx.fillStyle = 'rgba(198,255,0,0.12)';
      ctx.fillRect(84, 560, width - 168, 210);
      ctx.strokeStyle = '#C6FF00';
      ctx.lineWidth = 3;
      ctx.strokeRect(84, 560, width - 168, 210);

      ctx.fillStyle = '#C6FF00';
      ctx.font = '800 32px "Barlow Condensed", sans-serif';
      ctx.fillText(t.stats.recommendedPick.toUpperCase(), 118, 622);

      ctx.fillStyle = '#FFFFFF';
      ctx.font = '700 44px Inter, sans-serif';
      const pickLines = wrapCanvasText(
        ctx,
        pick.recommendedPick[lang],
        width - 236,
        2
      );
      pickLines.forEach((line, i) => {
        ctx.fillText(line, 118, 686 + i * 52);
      });

      ctx.fillStyle = '#CBD5E1';
      ctx.font = '500 32px Inter, sans-serif';
      const ratLines = wrapCanvasText(ctx, pick.rationale[lang], width - 168, 4);
      ratLines.forEach((line, i) => {
        ctx.fillText(line, 84, 850 + i * 46);
      });
    }

    // Footer bar
    ctx.fillStyle = '#64748B';
    ctx.font = '600 22px "JetBrains Mono", monospace';
    ctx.fillText(
      item.type === 'pick'
        ? t.studioModal.posterDisclaimer
        : 'PITCHPULSE.MEDIA  ·  BROADCAST EDITION',
      84,
      height - 76
    );

    const dataUrl = canvas.toDataURL('image/png');
    const link = document.createElement('a');
    const slug =
      item.type === 'news'
        ? item.data.id
        : item.type === 'transfer'
        ? item.data.id
        : item.data.id;
    link.download = `pitchpulse-${slug}-${format.replace(':', 'x')}-${lang}.png`;
    link.href = dataUrl;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    return true;
  } catch {
    return false;
  }
}
