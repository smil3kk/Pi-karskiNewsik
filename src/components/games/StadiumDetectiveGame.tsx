import { STADIUMS_DATA } from '../../data/gamesExtendedData';
import type { LazyGameComponentProps } from './Top10Game';
import { UpcomingGameStub } from './UpcomingGameStub';

export default function StadiumDetectiveGame({
  lang,
  onBack,
}: LazyGameComponentProps) {
  return (
    <UpcomingGameStub
      lang={lang}
      titlePl="Stadium Detective — Zagadka Stadionu"
      titleEn="Stadium Detective — Arena Mystery"
      subtitlePl="Odkrywaj kolejne wskazówki — pojemność, rok otwarcia, przydomek i historyczny moment — by rozpoznać arenę."
      subtitleEn="Uncover progressive clues—capacity, opening year, nickname, and iconic moment—to identify the stadium."
      datasetReadyLabelPl={`Gotowa baza: ${STADIUMS_DATA.length} legendarnych stadionów`}
      datasetReadyLabelEn={`Verified dataset ready: ${STADIUMS_DATA.length} iconic stadiums`}
      accentHex="#34D399"
      isExclusive
      onBack={onBack}
    />
  );
}
