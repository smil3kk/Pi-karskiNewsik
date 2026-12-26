import { findShortestPlayerPath } from '../../data/gamesExtendedData';
import type { LazyGameComponentProps } from './Top10Game';
import { UpcomingGameStub } from './UpcomingGameStub';

export default function PlayerLinkGame({ lang, onBack }: LazyGameComponentProps) {
  const samplePath = findShortestPlayerPath('robert_lewandowski', 'cristiano_ronaldo');
  return (
    <UpcomingGameStub
      lang={lang}
      titlePl="Link — Łańcuch Piłkarzy"
      titleEn="Link — Player Chain"
      subtitlePl="Połącz dwóch gwiazdorów najkrótszą ścieżką wspólnych klubów i kolegów z szatni."
      subtitleEn="Connect two football stars through the shortest chain of shared clubs and teammates."
      datasetReadyLabelPl={`Graf połączeń gotowy · najkrótsze ścieżki BFS (np. ${Math.max(1, samplePath.distance)} kroki)`}
      datasetReadyLabelEn={`BFS link graph ready (e.g. ${Math.max(1, samplePath.distance)}-hop verified paths)`}
      accentHex="#BF5AF2"
      onBack={onBack}
    />
  );
}
