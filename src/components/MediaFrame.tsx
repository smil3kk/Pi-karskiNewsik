import type { Club } from '../types/portal';
import { SmartImage } from './ui/SmartImage';

interface MediaFrameProps {
  src?: string;
  alt: string;
  useTacticalVisual?: boolean;
  tacticalLabel?: string;
  tacticalMetric?: string;
  leagueLabel?: string;
  club?: Club | null;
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
  leagueLabel,
  club,
  priority = false,
  fill = false,
  className = '',
  imgClassName = '',
}: MediaFrameProps) {
  return (
    <SmartImage
      src={src}
      alt={alt}
      leagueLabel={leagueLabel}
      club={club}
      fallbackLabel={tacticalLabel}
      fallbackMetric={tacticalMetric}
      forceFallback={useTacticalVisual}
      priority={priority}
      fill={fill}
      className={className}
      imgClassName={imgClassName}
    />
  );
}
