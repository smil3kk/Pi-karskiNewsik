import { FAMOUS_SQUADS } from '../../data/gamesExtendedData';
import type { LazyGameComponentProps } from './Top10Game';
import { UpcomingGameStub } from './UpcomingGameStub';

export default function SquadSliceGame({ lang, onBack }: LazyGameComponentProps) {
  return (
    <UpcomingGameStub
      lang={lang}
      titlePl="SquadSlice — Zgadnij Jedenastkę"
      titleEn="SquadSlice — Name the Starting XI"
      subtitlePl="Odsłoń wszystkie 11 nazwisk z legendarnych finałów Ligi Mistrzów, Mistrzostw Świata i Euro."
      subtitleEn="Complete all 11 starters from iconic Champions League, World Cup, and Euro finals."
      datasetReadyLabelPl={`Gotowa baza: ${FAMOUS_SQUADS.length} historycznych składów XI`}
      datasetReadyLabelEn={`Verified dataset ready: ${FAMOUS_SQUADS.length} iconic Starting XIs`}
      accentHex="#FFB340"
      onBack={onBack}
    />
  );
}
