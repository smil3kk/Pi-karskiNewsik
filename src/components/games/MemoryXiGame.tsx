import { FAMOUS_SQUADS } from '../../data/gamesExtendedData';
import type { LazyGameComponentProps } from './Top10Game';
import { UpcomingGameStub } from './UpcomingGameStub';

export default function MemoryXiGame({ lang, onBack }: LazyGameComponentProps) {
  return (
    <UpcomingGameStub
      lang={lang}
      titlePl="Memory XI — Fotograficzna Pamięć"
      titleEn="Memory XI — Flash Recall"
      subtitlePl="Masz kilka sekund na zapamiętanie legendarnej jedenastki na murawie, potem odtwórz skład z pamięci."
      subtitleEn="Memorize a legendary Starting XI in seconds, then reconstruct the pitch positions from memory."
      datasetReadyLabelPl={`Gotowa baza: ${FAMOUS_SQUADS.length} historycznych meczów XI`}
      datasetReadyLabelEn={`Verified dataset ready: ${FAMOUS_SQUADS.length} historic Starting XIs`}
      accentHex="#5AC8FA"
      isExclusive
      onBack={onBack}
    />
  );
}
