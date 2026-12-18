import type { Club, LeagueId } from '../types/portal';
import { SmartCardMedia } from './ui/SmartCardMedia';

interface MediaFrameProps {
  src?: string;
  alt: string;
  useTacticalVisual?: boolean;
  tacticalLabel?: string;
  tacticalMetric?: string;
  leagueId?: LeagueId | string;
  leagueLabel?: string;
  club?: Club | null;
  surfaceTone?: 'auto' | 'dark';
  priority?: boolean;
  fill?: boolean;
  className?: string;
  imgClassName?: string;
}

export function MediaFrame({
  src,
  alt,
  useTacticalVisual = false,
  tacticalLabel,
  tacticalMetric,
  leagueId,
  leagueLabel,
  club,
  surfaceTone = 'auto',
  priority = false,
  fill = false,
  className = '',
  imgClassName = '',
}: MediaFrameProps) {
  return (
    <SmartCardMedia
      src={src}
      alt={alt}
      leagueId={leagueId}
      leagueLabel={leagueLabel}
      club={club}
      fallbackLabel={tacticalLabel}
      fallbackMetric={tacticalMetric}
      forceFallback={useTacticalVisual}
      surfaceTone={surfaceTone}
      priority={priority}
      fill={fill}
      className={className}
      imgClassName={imgClassName}
    />
  );
}
