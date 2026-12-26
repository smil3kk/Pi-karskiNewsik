import { GAMES_PLAYERS_COUNT } from '../../data/gamesPlayers';
import type { LazyGameComponentProps } from './Top10Game';
import { UpcomingGameStub } from './UpcomingGameStub';

export default function LegacyGame({ lang, onBack }: LazyGameComponentProps) {
  return (
    <UpcomingGameStub
      lang={lang}
      titlePl="Legacy — Zgadnij Piłkarza"
      titleEn="Legacy — Mystery Footballer"
      subtitlePl="Odgadnij tajemniczego piłkarza w maksymalnie 8 próbach po kolorowych podpowiedziach: liga, klub, kraj, pozycja i wiek."
      subtitleEn="Guess the mystery footballer in 8 tries using color-coded clues for league, club, nation, position, and age."
      datasetReadyLabelPl={`Gotowa baza: ${GAMES_PLAYERS_COUNT} zweryfikowanych piłkarzy`}
      datasetReadyLabelEn={`Verified dataset ready: ${GAMES_PLAYERS_COUNT} footballers`}
      accentHex="#30D158"
      onBack={onBack}
    />
  );
}
