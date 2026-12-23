import { memo, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { TransferClubTag, TransferRumor } from '../types/portal';
import {
  extractPlayerNameFromTransfer,
  fetchWikipediaPlayerPhoto,
  type TransferClubRelation,
} from '../../services/transferFilter';
import { TeamCrest } from './TeamCrest';

interface TransferCardPhotoProps {
  transfer: TransferRumor;
  clubRelation: TransferClubRelation;
  alt: string;
  aspectClass?: string;
  eager?: boolean;
  hoverZoom?: boolean;
  children?: ReactNode;
}

function pickBackdropClub(relation: TransferClubRelation): TransferClubTag | null {
  if (relation.kind === 'move') return relation.toClub;
  if (relation.kind === 'departure') return relation.fromClub;
  if (relation.kind === 'single') return relation.club;
  return null;
}

/**
 * Reusable 3-step free Player Photo header for Transfery cards & TransferDetailModal:
 * 1. Real RSS article photo (`imageUrl`) with lazy smooth fade-in over shimmer.
 * 2. Free Wikipedia REST API portrait (PL Wikipedia -> EN Wikipedia, cached in localStorage).
 * 3. Sleek dark club-tinted backdrop with official `<TeamCrest />` fallback.
 */
export const TransferCardPhoto = memo(function TransferCardPhoto({
  transfer,
  clubRelation,
  alt,
  aspectClass = 'aspect-[16/10]',
  eager = false,
  hoverZoom = true,
  children,
}: TransferCardPhotoProps) {
  const rssImageUrl = useMemo(() => {
    const raw = transfer.imageUrl?.trim();
    return raw && /^https?:\/\//i.test(raw) ? raw : null;
  }, [transfer.imageUrl]);

  const detectedPlayer = useMemo(
    () =>
      transfer.detectedPlayerName ||
      extractPlayerNameFromTransfer(transfer) ||
      null,
    [transfer]
  );

  const [rssFailed, setRssFailed] = useState(false);
  const [wikiPhotoUrl, setWikiPhotoUrl] = useState<string | null>(null);
  const [wikiFailed, setWikiFailed] = useState(false);
  const [photoLoaded, setPhotoLoaded] = useState(false);

  useEffect(() => {
    setRssFailed(false);
    setWikiPhotoUrl(null);
    setWikiFailed(false);
    setPhotoLoaded(false);
  }, [transfer.id, rssImageUrl]);

  useEffect(() => {
    const needsWikiFallback = !rssImageUrl || rssFailed;
    if (!needsWikiFallback || !detectedPlayer) return;

    let cancelled = false;
    void fetchWikipediaPlayerPhoto(detectedPlayer).then((url) => {
      if (!cancelled && url) {
        setWikiPhotoUrl(url);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [rssImageUrl, rssFailed, detectedPlayer]);

  const activePhoto: { url: string; source: 'rss' | 'wiki' } | null =
    rssImageUrl && !rssFailed
      ? { url: rssImageUrl, source: 'rss' }
      : wikiPhotoUrl && !wikiFailed
        ? { url: wikiPhotoUrl, source: 'wiki' }
        : null;

  const featuredClub = useMemo(() => pickBackdropClub(clubRelation), [clubRelation]);
  const backdropPrimary = featuredClub?.primaryColor ?? '#0A84FF';
  const backdropSecondary = featuredClub?.secondaryColor ?? '#FFB340';

  return (
    <div
      data-testid="transfer-card-photo"
      data-photo-source={activePhoto?.source ?? 'crest-fallback'}
      className={`relative ${aspectClass} w-full overflow-hidden bg-[#0B0D14] shrink-0`}
    >
      {activePhoto ? (
        <>
          <div
            aria-hidden="true"
            className={`absolute inset-0 overflow-hidden bg-[#121520] pointer-events-none transition-opacity duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
              photoLoaded ? 'opacity-0' : 'opacity-100'
            }`}
          >
            {!photoLoaded && (
              <div className="absolute inset-0 -translate-x-full animate-[shimmer_1.5s_infinite] bg-gradient-to-r from-transparent via-white/[0.10] to-transparent" />
            )}
          </div>
          <img
            src={activePhoto.url}
            alt={alt}
            loading={eager ? 'eager' : 'lazy'}
            decoding="async"
            referrerPolicy="no-referrer"
            onLoad={(e) => {
              if (e.currentTarget.naturalWidth > 0) {
                setPhotoLoaded(true);
              } else if (activePhoto.source === 'rss') {
                setRssFailed(true);
              } else {
                setWikiFailed(true);
              }
            }}
            onError={() => {
              setPhotoLoaded(false);
              if (activePhoto.source === 'rss') {
                setRssFailed(true);
              } else {
                setWikiFailed(true);
              }
            }}
            className={`w-full h-full object-cover object-[50%_18%] transition-[opacity,transform] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
              hoverZoom ? 'group-hover:scale-[1.03]' : ''
            } ${photoLoaded ? 'opacity-100' : 'opacity-0'}`}
          />
        </>
      ) : (
        <div
          role="img"
          aria-label={alt}
          className="relative w-full h-full flex items-center justify-center overflow-hidden bg-[#0A0C12]"
        >
          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              background: `radial-gradient(circle at 24% 24%, ${backdropPrimary}58 0%, transparent 62%), radial-gradient(circle at 78% 76%, ${backdropSecondary}36 0%, transparent 58%)`,
            }}
            aria-hidden="true"
          />
          <svg
            viewBox="0 0 640 360"
            preserveAspectRatio="xMidYMid slice"
            className="absolute inset-0 w-full h-full opacity-30"
            aria-hidden="true"
          >
            <rect
              x="28"
              y="22"
              width="584"
              height="316"
              rx="18"
              fill="none"
              stroke="rgba(255,255,255,0.22)"
              strokeWidth="1.2"
            />
            <line
              x1="320"
              y1="22"
              x2="320"
              y2="338"
              stroke="rgba(255,255,255,0.16)"
              strokeWidth="1.2"
            />
            <circle
              cx="320"
              cy="180"
              r="54"
              fill="none"
              stroke={backdropPrimary}
              strokeOpacity="0.45"
              strokeWidth="1.5"
            />
          </svg>

          <div className="relative z-10 flex items-center gap-3 px-4 py-2.5 rounded-2xl bg-[#10131C]/86 border border-white/[0.14] shadow-[0_14px_30px_-14px_rgba(0,0,0,0.75)] max-w-[84%]">
            {featuredClub ? (
              <>
                <TeamCrest
                  clubId={featuredClub.id}
                  name={featuredClub.name}
                  shortName={featuredClub.shortName}
                  primaryColor={featuredClub.primaryColor}
                  secondaryColor={featuredClub.secondaryColor}
                  size="md"
                />
                <div className="min-w-0">
                  <div className="font-display font-bold text-sm text-white truncate">
                    {detectedPlayer || featuredClub.name}
                  </div>
                  <div className="text-[11px] font-medium text-white/70 truncate">
                    {detectedPlayer ? featuredClub.name : transfer.sourceName}
                  </div>
                </div>
              </>
            ) : (
              <div className="text-center px-1.5 min-w-0">
                <div className="font-display font-bold text-sm text-white truncate">
                  {detectedPlayer || transfer.sourceName}
                </div>
                {detectedPlayer && (
                  <div className="text-[11px] font-medium text-white/65 truncate">
                    {transfer.sourceName}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Subtle cinema gradient scrims for legible overlay badges */}
      <div
        className="absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-black/68 via-black/26 to-transparent pointer-events-none"
        aria-hidden="true"
      />
      <div
        className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#0B0D14]/92 via-[#0B0D14]/45 to-transparent pointer-events-none"
        aria-hidden="true"
      />

      {children}
    </div>
  );
});
