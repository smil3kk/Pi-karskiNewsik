import { TACTICAL_SCENARIOS } from '../../data/gamesExtendedData';
import type { LazyGameComponentProps } from './Top10Game';
import { UpcomingGameStub } from './UpcomingGameStub';

export default function TacticalIqGame({ lang, onBack }: LazyGameComponentProps) {
  return (
    <UpcomingGameStub
      lang={lang}
      titlePl="Tactical IQ — Tablica Trenera"
      titleEn="Tactical IQ — Coach’s Board"
      subtitlePl="Przeczytaj ustawienie i ruch na interaktywnej tablicy taktycznej, a potem wskaż właściwy wariant gry."
      subtitleEn="Read real formations, pressing traps, and tactical shifts on an interactive pitch board."
      datasetReadyLabelPl={`Gotowa baza: ${TACTICAL_SCENARIOS.length} scenariuszy taktycznych`}
      datasetReadyLabelEn={`Verified dataset ready: ${TACTICAL_SCENARIOS.length} tactical scenarios`}
      accentHex="#FF375F"
      isExclusive
      onBack={onBack}
    />
  );
}
