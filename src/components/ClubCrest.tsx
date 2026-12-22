import React from 'react';
import { TeamCrest } from './TeamCrest';
import type { Club } from '../types/portal';

interface ClubCrestProps {
  club: Pick<Club, 'name' | 'shortName' | 'primaryColor' | 'secondaryColor'> & {
    id?: string;
  };
  logoUrl?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

/**
 * Backwards-compatible wrapper delegating to `<TeamCrest />` so every existing club badge
 * automatically renders official high-resolution ESPN transparent PNG crests.
 */
export const ClubCrest: React.FC<ClubCrestProps> = ({
  club,
  logoUrl,
  size = 'md',
  className = '',
}) => (
  <TeamCrest
    club={club}
    clubId={club.id}
    logoUrl={logoUrl}
    size={size}
    className={className}
  />
);
