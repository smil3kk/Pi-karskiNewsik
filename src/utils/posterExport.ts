import type { Club, Language, StudioFormat, StudioItem } from '../types/portal';
import { TRANSLATIONS } from '../data/translations';
import {
  getBrandName,
  getBrandSlug,
  getBrandWatermark,
} from '../../config/brand';
import { resolveClubDisplay } from './clubResolver';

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

export function buildStudioFilename(
  item: StudioItem,
  format: StudioFormat,
  lang: Language,
  clubsById: Record<string, Club>
): string {
  let subject = '';
  if (item.type === 'transfer') {
    const to = resolveClubDisplay(item.data.toClubId, item.data.toClub, clubsById, lang).name;
    subject = `${item.data.playerName} ${to}`;
  } else if (item.type === 'pick') {
    const home = resolveClubDisplay(item.data.homeClubId, item.data.homeTeamName, clubsById, lang).name;
    const away = resolveClubDisplay(item.data.awayClubId, item.data.awayTeamName, clubsById, lang).name;
    subject = `${home} ${away}`;
  } else {
    subject = item.data.title[lang];
  }
  const slug =
    slugifyForFilename(subject) ||
    slugifyForFilename(item.data.id) ||
    getBrandSlug(lang);
  return `${slug}-${item.type}-${format === '9:16' ? 'tiktok' : 'ig'}-${lang}.png`;
}

export async function exportStudioPosterPng(
  item: StudioItem,
  format: StudioFormat,
  lang: Language,
  clubsById: Record<string, Club>
): Promise<boolean> {
  try {
    const width = 1080;
    const height = format === '4:5' ? 1350 : 1920;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return false;

    const t = TRANSLATIONS[lang];

    // Deep Space Obsidian canvas
    ctx.fillStyle = '#050507';
    ctx.fillRect(0, 0, width, height);

    // Subtle Apple Sapphire & Champagne Gold ambient radial mesh glow
    const grad = ctx.createRadialGradient(
      width * 0.84,
      height * 0.12,
      40,
      width * 0.84,
      height * 0.12,
      740
    );
    grad.addColorStop(0, 'rgba(10, 132, 255, 0.28)');
    grad.addColorStop(0.55, 'rgba(255, 179, 64, 0.12)');
    grad.addColorStop(1, 'rgba(5, 5, 7, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    // Optional editorial photo background for news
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
        scrim.addColorStop(0, 'rgba(5,5,7,0.42)');
        scrim.addColorStop(0.45, 'rgba(5,5,7,0.68)');
        scrim.addColorStop(1, 'rgba(5,5,7,0.97)');
        ctx.fillStyle = scrim;
        ctx.fillRect(0, 0, width, height);
      } catch {
        // Fallback obsidian gradient already painted
      }
    }

    // Outer glass frame highlight
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 3;
    ctx.strokeRect(42, 42, width - 84, height - 84);

    // Header brand strip
    ctx.fillStyle = '#F5F5F7';
    ctx.font = '800 42px "Plus Jakarta Sans", -apple-system, sans-serif';
    ctx.fillText(getBrandName(lang), 84, 126);

    const tagText =
      item.type === 'news'
        ? t.studioModal.posterNewsTag
        : item.type === 'transfer'
        ? t.studioModal.posterTransferTag
        : t.studioModal.posterPickTag;

    ctx.fillStyle = '#FFB340';
    ctx.font = '700 26px "JetBrains Mono", monospace';
    ctx.textAlign = 'right';
    ctx.fillText(tagText, width - 84, 122);
    ctx.textAlign = 'left';

    const bottomAnchor = height - 130;

    if (item.type === 'news') {
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '800 70px "Plus Jakarta Sans", -apple-system, sans-serif';
      const titleLines = wrapCanvasText(
        ctx,
        item.data.graphicHeadline?.[lang] || item.data.title[lang],
        width - 168,
        4
      );
      const startY = bottomAnchor - titleLines.length * 86 - 200;
      titleLines.forEach((line, i) => {
        ctx.fillText(line, 84, startY + i * 86);
      });

      ctx.fillStyle = '#D4D4D8';
      ctx.font = '500 32px "Plus Jakarta Sans", -apple-system, sans-serif';
      const teaserLines = wrapCanvasText(
        ctx,
        item.data.teaser[lang],
        width - 168,
        3
      );
      teaserLines.forEach((line, i) => {
        ctx.fillText(line, 84, startY + titleLines.length * 86 + 44 + i * 44);
      });
    } else if (item.type === 'transfer') {
      const tr = item.data;
      const fromClub = resolveClubDisplay(tr.fromClubId, tr.fromClub, clubsById, lang).name;
      const toClub = resolveClubDisplay(tr.toClubId, tr.toClub, clubsById, lang).name;

      ctx.fillStyle = tr.status === 'confirmed' ? '#FFB340' : '#FF375F';
      ctx.fillRect(84, 280, 360, 62);
      ctx.fillStyle = tr.status === 'confirmed' ? '#050507' : '#FFFFFF';
      ctx.font = '800 30px "Plus Jakarta Sans", -apple-system, sans-serif';
      ctx.fillText(
        tr.status === 'confirmed'
          ? t.transfers.statusConfirmed
          : t.transfers.statusRumor,
        112,
        322
      );

      ctx.fillStyle = '#FFFFFF';
      ctx.font = '800 84px "Plus Jakarta Sans", -apple-system, sans-serif';
      const playerLines = wrapCanvasText(ctx, tr.playerName, width - 168, 2);
      playerLines.forEach((line, i) => {
        ctx.fillText(line, 84, 460 + i * 96);
      });

      const afterPlayerY = 460 + playerLines.length * 96 + 28;
      ctx.fillStyle = '#0A84FF';
      ctx.font = '700 38px "JetBrains Mono", monospace';
      const routeLines = wrapCanvasText(ctx, `${fromClub}  →  ${toClub}`, width - 168, 2);
      routeLines.forEach((line, i) => {
        ctx.fillText(line, 84, afterPlayerY + i * 52);
      });

      const feeY = afterPlayerY + routeLines.length * 52 + 46;
      ctx.fillStyle = '#FFB340';
      ctx.font = '700 40px "JetBrains Mono", monospace';
      ctx.fillText(`${tr.fee[lang]}   |   ${tr.reliability}/10`, 84, feeY);

      ctx.fillStyle = '#D4D4D8';
      ctx.font = '500 32px "Plus Jakarta Sans", -apple-system, sans-serif';
      const noteLines = wrapCanvasText(ctx, tr.sourceNote[lang], width - 168, 4);
      noteLines.forEach((line, i) => {
        ctx.fillText(line, 84, feeY + 86 + i * 48);
      });
    } else {
      const pick = item.data;
      const home = resolveClubDisplay(pick.homeClubId, pick.homeTeamName, clubsById, lang).name;
      const away = resolveClubDisplay(pick.awayClubId, pick.awayTeamName, clubsById, lang).name;

      ctx.fillStyle = '#A1A1AA';
      ctx.font = '600 28px "JetBrains Mono", monospace';
      ctx.fillText(pick.kickoff[lang], 84, 300);

      ctx.fillStyle = '#FFFFFF';
      ctx.font = '800 66px "Plus Jakarta Sans", -apple-system, sans-serif';
      const matchLines = wrapCanvasText(
        ctx,
        `${home} vs ${away}`,
        width - 168,
        2
      );
      matchLines.forEach((line, i) => {
        ctx.fillText(line, 84, 396 + i * 82);
      });

      const probY = 396 + matchLines.length * 82 + 30;
      ctx.fillStyle = '#0A84FF';
      ctx.font = '700 36px "JetBrains Mono", monospace';
      ctx.fillText(
        `${pick.probabilities.home}%  /  ${pick.probabilities.draw}%  /  ${pick.probabilities.away}%`,
        84,
        probY
      );

      const boxY = probY + 62;
      ctx.fillStyle = 'rgba(255,179,64,0.12)';
      ctx.fillRect(84, boxY, width - 168, 210);
      ctx.strokeStyle = 'rgba(255,179,64,0.55)';
      ctx.lineWidth = 3;
      ctx.strokeRect(84, boxY, width - 168, 210);

      ctx.fillStyle = '#FFB340';
      ctx.font = '800 28px "Plus Jakarta Sans", -apple-system, sans-serif';
      ctx.fillText(t.stats.recommendedPick.toUpperCase(), 118, boxY + 62);

      ctx.fillStyle = '#FFFFFF';
      ctx.font = '700 40px "Plus Jakarta Sans", -apple-system, sans-serif';
      const pickLines = wrapCanvasText(
        ctx,
        pick.recommendedPick[lang],
        width - 236,
        2
      );
      pickLines.forEach((line, i) => {
        ctx.fillText(line, 118, boxY + 126 + i * 50);
      });

      ctx.fillStyle = '#D4D4D8';
      ctx.font = '500 32px "Plus Jakarta Sans", -apple-system, sans-serif';
      const ratLines = wrapCanvasText(ctx, pick.rationale[lang], width - 168, 4);
      ratLines.forEach((line, i) => {
        ctx.fillText(line, 84, boxY + 286 + i * 46);
      });
    }

    // Footer bar
    ctx.fillStyle = '#71717A';
    ctx.font = '600 22px "JetBrains Mono", monospace';
    ctx.fillText(
      item.type === 'pick'
        ? t.studioModal.posterDisclaimer
        : getBrandWatermark(lang),
      84,
      height - 76
    );
    const socialHandle = format === '9:16' ? 'velogoal6' : '@velogoal3k';
    ctx.fillStyle = '#E4E4E7';
    ctx.font = '700 24px "Plus Jakarta Sans", -apple-system, sans-serif';
    const handleWidth = ctx.measureText(socialHandle).width;
    ctx.fillText(socialHandle, width - 84 - handleWidth, height - 76);

    const dataUrl = canvas.toDataURL('image/png');
    const link = document.createElement('a');
    link.download = buildStudioFilename(item, format, lang, clubsById);
    link.href = dataUrl;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    return true;
  } catch {
    return false;
  }
}
