import type { Language } from '../../types/portal';
import { TOP10_LISTS } from '../../data/gamesExtendedData';
import { UpcomingGameStub } from './UpcomingGameStub';

export interface LazyGameComponentProps {
  lang: Language;
  todayKey: string;
  onNotify?: (text: string, tone?: 'sapphire' | 'gold') => void;
  onStatsUpdated?: () => void;
  onBack?: () => void;
}

export default function Top10Game({ lang, onBack }: LazyGameComponentProps) {
  return (
    <UpcomingGameStub
      lang={lang}
      titlePl="Top 10 — Rankingi Futbolu"
      titleEn="Top 10 — Football Rankings"
      subtitlePl="Odgadnij wszystkie 10 nazwisk z historycznych list strzelców, występów i Złotej Piłki przed wyczerpaniem szans."
      subtitleEn="Name all 10 footballers from verified all-time scoring, caps, and Ballon d'Or rankings."
      datasetReadyLabelPl={`Gotowa baza: ${TOP10_LISTS.length} zweryfikowanych list Top 10`}
      datasetReadyLabelEn={`Verified dataset ready: ${TOP10_LISTS.length} curated Top 10 lists`}
      accentHex="#0A84FF"
      onBack={onBack}
    />
  );
}
