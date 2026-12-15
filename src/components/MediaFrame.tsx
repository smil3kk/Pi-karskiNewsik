import { useState } from 'react';
import { TacticalVisual } from './TacticalVisual';

interface MediaFrameProps {
  src?: string;
  alt: string;
  useTacticalVisual?: boolean;
  tacticalLabel?: string;
  tacticalMetric?: string;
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
  fill = false,
  className = '',
  imgClassName = '',
}: MediaFrameProps) {
  const [failed, setFailed] = useState(false);
  const positionClass = fill ? 'absolute inset-0 w-full h-full' : 'relative';

  if (useTacticalVisual || !src || failed) {
    return (
      <div className={`${positionClass} overflow-hidden ${className}`}>
        <TacticalVisual label={tacticalLabel} metric={tacticalMetric} />
      </div>
    );
  }

  return (
    <div className={`${positionClass} overflow-hidden bg-[#0B0F1A] ${className}`}>
      <img
        src={src}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`w-full h-full object-cover ${imgClassName}`}
      />
    </div>
  );
}
