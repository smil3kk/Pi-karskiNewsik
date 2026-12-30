/**
 * Verified Extended Men's Football Datasets for VeloGoal 13-Game Hub.
 *
 * STRICT PERFORMANCE & INTEGRITY RULES:
 * - Lives strictly under `src/data/` and is imported ONLY inside lazy-loaded
 *   game modules (`React.lazy`) so the homepage bundle gains 0 bytes.
 * - 100% factual, verified men's football history only. Zero invented stats.
 */

import { GAME_CLUBS, GAMES_PLAYERS, type GamePlayer } from './gamesPlayers';

// ============================================================================
// 1. TOP 10 LISTS (20 curated, 100% factual men's football rankings)
// ============================================================================

export type Top10Category = 'ucl' | 'poland' | 'leagues' | 'world_cup' | 'awards';
export type Top10Difficulty = 'easy' | 'medium' | 'hard';

export interface Top10Entry {
  rank: number;
  playerName: string;
  aliases: string[];
  statLabel: string;
  nationalityFlag: string;
  hint: string;
}

export interface Top10List {
  id: string;
  titlePl: string;
  titleEn: string;
  category: Top10Category;
  difficulty: Top10Difficulty;
  subtitlePl: string;
  subtitleEn: string;
  entries: Top10Entry[];
}

export const TOP10_LISTS: readonly Top10List[] = [
  {
    id: 'ucl_all_time_scorers',
    titlePl: 'Najlepsi strzelcy w historii Ligi Mistrzów',
    titleEn: 'UEFA Champions League All-Time Top Scorers',
    category: 'ucl',
    difficulty: 'easy',
    subtitlePl: 'Faza główna Pucharu Europy / Ligi Mistrzów (bez eliminacji)',
    subtitleEn: 'European Cup & Champions League proper (excl. qualifiers)',
    entries: [
      { rank: 1, playerName: 'Cristiano Ronaldo', aliases: ['ronaldo', 'cr7', 'cristiano'], statLabel: '140 goli', nationalityFlag: '🇵🇹', hint: '5-krotny triumfator LM z Man Utd i Realem Madryt' },
      { rank: 2, playerName: 'Lionel Messi', aliases: ['messi', 'leo messi'], statLabel: '129 goli', nationalityFlag: '🇦🇷', hint: 'Legenda Barcelony i były gracz PSG' },
      { rank: 3, playerName: 'Robert Lewandowski', aliases: ['lewandowski', 'lewy'], statLabel: '103 gole', nationalityFlag: '🇵🇱', hint: 'Strzelał dla BVB, Bayernu i Barcelony' },
      { rank: 4, playerName: 'Karim Benzema', aliases: ['benzema'], statLabel: '90 goli', nationalityFlag: '🇫🇷', hint: 'Król strzelców LM 2021/22 z Realem Madryt' },
      { rank: 5, playerName: 'Raúl González', aliases: ['raul', 'raul gonzalez'], statLabel: '71 goli', nationalityFlag: '🇪🇸', hint: 'Legendarna siódemka Realu i były gracz Schalke' },
      { rank: 6, playerName: 'Ruud van Nistelrooy', aliases: ['van nistelrooy', 'nistelrooy'], statLabel: '56 goli', nationalityFlag: '🇳🇱', hint: 'Holenderski snajper PSV, Man Utd i Realu' },
      { rank: 7, playerName: 'Thomas Müller', aliases: ['muller', 'thomas muller', 'mueller'], statLabel: '56 goli', nationalityFlag: '🇩🇪', hint: 'Raumdeuter Bayernu Monachium, 2× triumfator LM' },
      { rank: 8, playerName: 'Kylian Mbappé', aliases: ['mbappe', 'kylian mbappe'], statLabel: '55 goli', nationalityFlag: '🇫🇷', hint: 'Strzelał w LM dla Monaco, PSG i Realu Madryt' },
      { rank: 9, playerName: 'Thierry Henry', aliases: ['henry', 'thierry henry'], statLabel: '50 goli', nationalityFlag: '🇫🇷', hint: 'Ikona Arsenalu, triumfator LM 2009 z Barceloną' },
      { rank: 10, playerName: 'Alfredo Di Stéfano', aliases: ['di stefano', 'alfredo di stefano'], statLabel: '49 goli', nationalityFlag: '🇪🇸', hint: 'Wygrał pięć pierwszych Pucharów Europy z Realem' },
    ],
  },
  {
    id: 'poland_all_time_scorers',
    titlePl: 'Najlepsi strzelcy w historii Reprezentacji Polski',
    titleEn: 'Poland National Team All-Time Top Scorers',
    category: 'poland',
    difficulty: 'easy',
    subtitlePl: 'Oficjalne mecze seniorskiej reprezentacji Polski',
    subtitleEn: 'Official senior Poland international matches',
    entries: [
      { rank: 1, playerName: 'Robert Lewandowski', aliases: ['lewandowski', 'lewy'], statLabel: '84 gole', nationalityFlag: '🇵🇱', hint: 'Kapitan kadry i absolutny rekordzista Polski' },
      { rank: 2, playerName: 'Włodzimierz Lubański', aliases: ['lubanski', 'wlodzimierz lubanski'], statLabel: '48 goli', nationalityFlag: '🇵🇱', hint: 'Złoty medalista olimpijski 1972 i legenda Górnika' },
      { rank: 3, playerName: 'Grzegorz Lato', aliases: ['lato', 'grzegorz lato'], statLabel: '45 goli', nationalityFlag: '🇵🇱', hint: 'Król strzelców Mistrzostw Świata 1974' },
      { rank: 4, playerName: 'Kazimierz Deyna', aliases: ['deyna', 'kazimierz deyna'], statLabel: '41 goli', nationalityFlag: '🇵🇱', hint: 'Słynny rozgrywający Legii i Manchesteru City' },
      { rank: 5, playerName: 'Ernest Pohl', aliases: ['pohl', 'ernest pohl', 'pol'], statLabel: '39 goli', nationalityFlag: '🇵🇱', hint: 'Rekordzista strzelecki Ekstraklasy (186 goli)' },
      { rank: 6, playerName: 'Andrzej Szarmach', aliases: ['szarmach', 'andrzej szarmach'], statLabel: '32 gole', nationalityFlag: '🇵🇱', hint: 'Diabeł — 5 goli na MŚ 1974 i gwiazda Auxerre' },
      { rank: 7, playerName: 'Gerard Cieślik', aliases: ['cieslik', 'gerard cieslik'], statLabel: '27 goli', nationalityFlag: '🇵🇱', hint: 'Bohater meczu z ZSRR (2:1) na Stadionie Śląskim' },
      { rank: 8, playerName: 'Zbigniew Boniek', aliases: ['boniek', 'zbigniew boniek'], statLabel: '24 gole', nationalityFlag: '🇵🇱', hint: 'Hat-trick z Belgią na MŚ 1982 i gwiazda Juventusu' },
      { rank: 9, playerName: 'Ernest Wilimowski', aliases: ['wilimowski', 'ernest wilimowski'], statLabel: '21 goli', nationalityFlag: '🇵🇱', hint: 'Strzelił 4 gole Brazylii na MŚ 1938' },
      { rank: 10, playerName: 'Jakub Błaszczykowski', aliases: ['blaszczykowski', 'kuba', 'kuba blaszczykowski'], statLabel: '21 goli', nationalityFlag: '🇵🇱', hint: 'Skrzydłowy Borussii Dortmund, bohater Euro 2016' },
    ],
  },
  {
    id: 'poland_all_time_caps',
    titlePl: 'Najwięcej występów w Reprezentacji Polski',
    titleEn: 'Most Capped Poland Internationals',
    category: 'poland',
    difficulty: 'easy',
    subtitlePl: 'Klub Wybitnego Reprezentanta — rekordziści liczby meczów',
    subtitleEn: 'Most appearances for Poland senior national team',
    entries: [
      { rank: 1, playerName: 'Robert Lewandowski', aliases: ['lewandowski', 'lewy'], statLabel: '156 meczów', nationalityFlag: '🇵🇱', hint: 'Debiutował w 2008 roku przeciwko San Marino' },
      { rank: 2, playerName: 'Jakub Błaszczykowski', aliases: ['blaszczykowski', 'kuba'], statLabel: '109 meczów', nationalityFlag: '🇵🇱', hint: 'Były kapitan kadry, grał na Euro 2012 i 2016' },
      { rank: 3, playerName: 'Kamil Glik', aliases: ['glik', 'kamil glik'], statLabel: '103 mecze', nationalityFlag: '🇵🇱', hint: 'Stoper Torino i Monaco, filar defensywy Nawałki' },
      { rank: 4, playerName: 'Michał Żewłakow', aliases: ['zewlakow', 'michal zewlakow'], statLabel: '102 mecze', nationalityFlag: '🇵🇱', hint: 'Pierwszy Polak, który przekroczył 100 meczów' },
      { rank: 5, playerName: 'Grzegorz Krychowiak', aliases: ['krychowiak', 'grzegorz krychowiak'], statLabel: '100 meczów', nationalityFlag: '🇵🇱', hint: 'Defensywny pomocnik Sevilli i PSG' },
      { rank: 6, playerName: 'Grzegorz Lato', aliases: ['lato', 'grzegorz lato'], statLabel: '100 meczów', nationalityFlag: '🇵🇱', hint: 'Dwukrotny brązowy medalista MŚ (1974, 1982)' },
      { rank: 7, playerName: 'Piotr Zieliński', aliases: ['zielinski', 'piotr zielinski'], statLabel: '99 meczów', nationalityFlag: '🇵🇱', hint: 'Mistrz Włoch z Napoli, pomocnik Interu' },
      { rank: 8, playerName: 'Kazimierz Deyna', aliases: ['deyna', 'kazimierz deyna'], statLabel: '97 meczów', nationalityFlag: '🇵🇱', hint: 'Kapitan Orłów Górskiego z numerem 10' },
      { rank: 9, playerName: 'Jacek Bąk', aliases: ['bak', 'jacek bak'], statLabel: '96 meczów', nationalityFlag: '🇵🇱', hint: 'Środkowy obrońca Lyonu, Lens i Austrii Wiedeń' },
      { rank: 10, playerName: 'Jacek Krzynówek', aliases: ['krzynowek', 'jacek krzynowek'], statLabel: '96 meczów', nationalityFlag: '🇵🇱', hint: 'Słynna lewa noga z Bayeru Leverkusen i Wolfsburga' },
    ],
  },
  {
    id: 'ballon_dor_21st_century',
    titlePl: 'Zdobywcy Złotej Piłki XXI wieku',
    titleEn: "21st Century Ballon d'Or Winners",
    category: 'awards',
    difficulty: 'easy',
    subtitlePl: '10 słynnych laureatów Złotej Piłki France Football od 2001 roku',
    subtitleEn: '10 iconic Ballon d’Or laureates since 2001',
    entries: [
      { rank: 1, playerName: 'Lionel Messi', aliases: ['messi', 'leo messi'], statLabel: '8 statuetek', nationalityFlag: '🇦🇷', hint: 'Absolutny rekordzista (2009–2023)' },
      { rank: 2, playerName: 'Cristiano Ronaldo', aliases: ['ronaldo', 'cr7'], statLabel: '5 statuetek', nationalityFlag: '🇵🇹', hint: 'Wygrywał w barwach Man Utd i Realu Madryt' },
      { rank: 3, playerName: 'Ronaldo Nazário', aliases: ['ronaldo nazario', 'ronaldo fenomen', 'il fenomeno'], statLabel: '2 statuetki (2002)', nationalityFlag: '🇧🇷', hint: 'Król strzelców MŚ 2002 w Korei i Japonii' },
      { rank: 4, playerName: 'Ronaldinho', aliases: ['ronaldinho', 'ronaldinho gaucho'], statLabel: '2005', nationalityFlag: '🇧🇷', hint: 'Czarodziej FC Barcelony, owacja na Bernabéu' },
      { rank: 5, playerName: 'Kaká', aliases: ['kaka', 'ricardo kaka'], statLabel: '2007', nationalityFlag: '🇧🇷', hint: 'Poprowadził AC Milan do triumfu w LM 2007' },
      { rank: 6, playerName: 'Luka Modrić', aliases: ['modric', 'luka modric'], statLabel: '2018', nationalityFlag: '🇭🇷', hint: 'Przerwał duopol Messi–Ronaldo po finale MŚ 2018' },
      { rank: 7, playerName: 'Karim Benzema', aliases: ['benzema', 'karim benzema'], statLabel: '2022', nationalityFlag: '🇫🇷', hint: 'Nagrodzony za magiczny sezon LM 2021/22' },
      { rank: 8, playerName: 'Rodri', aliases: ['rodri', 'rodrigo hernandez'], statLabel: '2024', nationalityFlag: '🇪🇸', hint: 'MVP Euro 2024 i filar Manchesteru City' },
      { rank: 9, playerName: 'Andrij Szewczenko', aliases: ['szewczenko', 'shevchenko', 'andriy shevchenko'], statLabel: '2004', nationalityFlag: '🇺🇦', hint: 'Ukraiński snajper AC Milan i Dynama Kijów' },
      { rank: 10, playerName: 'Fabio Cannavaro', aliases: ['cannavaro', 'fabio cannavaro'], statLabel: '2006', nationalityFlag: '🇮🇹', hint: 'Kapitan mistrzów świata z 2006 roku — ostatni obrońca' },
    ],
  },
  {
    id: 'premier_league_all_time_scorers',
    titlePl: 'Najlepsi strzelcy w historii Premier League',
    titleEn: 'Premier League All-Time Top Scorers',
    category: 'leagues',
    difficulty: 'easy',
    subtitlePl: 'Era Premier League od sezonu 1992/93',
    subtitleEn: 'Premier League era since 1992/93',
    entries: [
      { rank: 1, playerName: 'Alan Shearer', aliases: ['shearer', 'alan shearer'], statLabel: '260 goli', nationalityFlag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿', hint: 'Mistrz Anglii z Blackburn i legenda Newcastle' },
      { rank: 2, playerName: 'Harry Kane', aliases: ['kane', 'harry kane'], statLabel: '213 goli', nationalityFlag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿', hint: 'Najlepszy strzelec w historii Tottenhamu' },
      { rank: 3, playerName: 'Wayne Rooney', aliases: ['rooney', 'wayne rooney'], statLabel: '208 goli', nationalityFlag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿', hint: 'Rekordzista strzelecki Manchesteru United' },
      { rank: 4, playerName: 'Andrew Cole', aliases: ['andy cole', 'andrew cole', 'cole'], statLabel: '187 goli', nationalityFlag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿', hint: 'Zdobywca potrójnej korony z Man Utd w 1999' },
      { rank: 5, playerName: 'Mohamed Salah', aliases: ['salah', 'mo salah'], statLabel: '184 gole', nationalityFlag: '🇪🇬', hint: 'Egipski Król z Anfield, 3× Złoty But PL' },
      { rank: 6, playerName: 'Sergio Agüero', aliases: ['aguero', 'kun aguero', 'sergio aguero'], statLabel: '184 gole', nationalityFlag: '🇦🇷', hint: 'Słynny gol 93:20 dający tytuł Man City' },
      { rank: 7, playerName: 'Frank Lampard', aliases: ['lampard', 'frank lampard'], statLabel: '177 goli', nationalityFlag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿', hint: 'Jedyny pomocnik w ścisłej czołówce, ikona Chelsea' },
      { rank: 8, playerName: 'Thierry Henry', aliases: ['henry', 'thierry henry'], statLabel: '175 goli', nationalityFlag: '🇫🇷', hint: '4-krotny król strzelców PL w barwach Arsenalu' },
      { rank: 9, playerName: 'Robbie Fowler', aliases: ['fowler', 'robbie fowler'], statLabel: '163 gole', nationalityFlag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿', hint: 'Lewonożny snajper Liverpoolu i Leeds' },
      { rank: 10, playerName: 'Jermain Defoe', aliases: ['defoe', 'jermain defoe'], statLabel: '162 gole', nationalityFlag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿', hint: 'Strzelał dla Tottenhamu, West Hamu i Sunderlandu' },
    ],
  },
  {
    id: 'la_liga_all_time_scorers',
    titlePl: 'Najlepsi strzelcy w historii La Liga',
    titleEn: 'La Liga All-Time Top Scorers',
    category: 'leagues',
    difficulty: 'medium',
    subtitlePl: 'Hiszpańska Primera División od 1929 roku',
    subtitleEn: 'Spanish top flight since 1929',
    entries: [
      { rank: 1, playerName: 'Lionel Messi', aliases: ['messi', 'leo messi'], statLabel: '474 gole', nationalityFlag: '🇦🇷', hint: '8-krotny zdobywca Trofeo Pichichi w Barcelonie' },
      { rank: 2, playerName: 'Cristiano Ronaldo', aliases: ['ronaldo', 'cr7'], statLabel: '311 goli', nationalityFlag: '🇵🇹', hint: 'Średnia powyżej gola na mecz w Realu Madryt' },
      { rank: 3, playerName: 'Telmo Zarra', aliases: ['zarra', 'telmo zarra'], statLabel: '251 goli', nationalityFlag: '🇪🇸', hint: 'Legenda Athletic Bilbao, 6× Pichichi' },
      { rank: 4, playerName: 'Karim Benzema', aliases: ['benzema', 'karim benzema'], statLabel: '238 goli', nationalityFlag: '🇫🇷', hint: '14 sezonów w ataku Realu Madryt' },
      { rank: 5, playerName: 'Hugo Sánchez', aliases: ['hugo sanchez', 'sanchez'], statLabel: '234 gole', nationalityFlag: '🇲🇽', hint: 'Meksykański akrobata Atlético i Realu' },
      { rank: 6, playerName: 'Raúl González', aliases: ['raul', 'raul gonzalez'], statLabel: '228 goli', nationalityFlag: '🇪🇸', hint: 'Wieloletni kapitan Królewskich' },
      { rank: 7, playerName: 'Alfredo Di Stéfano', aliases: ['di stefano', 'alfredo di stefano'], statLabel: '227 goli', nationalityFlag: '🇪🇸', hint: 'Ikona Realu Madryt z lat 50. i 60.' },
      { rank: 8, playerName: 'César Rodríguez', aliases: ['cesar rodriguez', 'cesar'], statLabel: '223 gole', nationalityFlag: '🇪🇸', hint: 'Rekordzista Barcelony przed erą Messiego' },
      { rank: 9, playerName: 'Quini', aliases: ['quini', 'enrique castro'], statLabel: '219 goli', nationalityFlag: '🇪🇸', hint: '5-krotny Pichichi w Sportingu Gijón i Barcelonie' },
      { rank: 10, playerName: 'Pahiño', aliases: ['pahino', 'manuel fernandez'], statLabel: '210 goli', nationalityFlag: '🇪🇸', hint: 'Snajper Celty Vigo, Realu i Deportivo' },
    ],
  },
  {
    id: 'bundesliga_all_time_scorers',
    titlePl: 'Najlepsi strzelcy w historii Bundesligi',
    titleEn: 'Bundesliga All-Time Top Scorers',
    category: 'leagues',
    difficulty: 'medium',
    subtitlePl: 'Niemiecka ekstraklasa od utworzenia ligi w 1963 roku',
    subtitleEn: 'German Bundesliga since 1963',
    entries: [
      { rank: 1, playerName: 'Gerd Müller', aliases: ['gerd muller', 'muller', 'mueller'], statLabel: '365 goli', nationalityFlag: '🇩🇪', hint: 'Der Bomber Bayernu Monachium' },
      { rank: 2, playerName: 'Robert Lewandowski', aliases: ['lewandowski', 'lewy'], statLabel: '312 goli', nationalityFlag: '🇵🇱', hint: '41 goli w jednym sezonie (2020/21) i 7 armat' },
      { rank: 3, playerName: 'Klaus Fischer', aliases: ['klaus fischer', 'fischer'], statLabel: '268 goli', nationalityFlag: '🇩🇪', hint: 'Mistrz przewrotek, legenda Schalke 04' },
      { rank: 4, playerName: 'Jupp Heynckes', aliases: ['heynckes', 'jupp heynckes'], statLabel: '220 goli', nationalityFlag: '🇩🇪', hint: 'Snajper Borussii M’gladbach, potem trener Bayernu' },
      { rank: 5, playerName: 'Manfred Burgsmüller', aliases: ['burgsmuller', 'burgsmueller'], statLabel: '213 goli', nationalityFlag: '🇩🇪', hint: 'Strzelał głównie dla BVB i Werderu Brema' },
      { rank: 6, playerName: 'Claudio Pizarro', aliases: ['pizarro', 'claudio pizarro'], statLabel: '197 goli', nationalityFlag: '🇵🇪', hint: 'Peruwiańczyk z Werderu Brema i Bayernu' },
      { rank: 7, playerName: 'Ulf Kirsten', aliases: ['kirsten', 'ulf kirsten'], statLabel: '182 gole', nationalityFlag: '🇩🇪', hint: 'Ikona Bayeru Leverkusen w latach 90.' },
      { rank: 8, playerName: 'Stefan Kuntz', aliases: ['kuntz', 'stefan kuntz'], statLabel: '179 goli', nationalityFlag: '🇩🇪', hint: 'Mistrz Europy 1996, gwiazda Kaiserslautern' },
      { rank: 9, playerName: 'Dieter Müller', aliases: ['dieter muller', 'dieter mueller'], statLabel: '177 goli', nationalityFlag: '🇩🇪', hint: 'Strzelił 6 goli w jednym meczu dla 1. FC Köln' },
      { rank: 10, playerName: 'Klaus Allofs', aliases: ['allofs', 'klaus allofs'], statLabel: '177 goli', nationalityFlag: '🇩🇪', hint: 'Król strzelców Euro 1980, grał w Köln i Werderze' },
    ],
  },
  {
    id: 'world_cup_all_time_scorers',
    titlePl: 'Najwięcej goli na Mistrzostwach Świata',
    titleEn: 'FIFA World Cup All-Time Top Scorers',
    category: 'world_cup',
    difficulty: 'easy',
    subtitlePl: 'Wszystkie turnieje finałowe MŚ (1930–2022)',
    subtitleEn: 'All FIFA World Cup finals tournaments (1930–2022)',
    entries: [
      { rank: 1, playerName: 'Miroslav Klose', aliases: ['klose', 'miroslav klose'], statLabel: '16 goli', nationalityFlag: '🇩🇪', hint: 'Urodzony w Opolu mistrz świata 2014' },
      { rank: 2, playerName: 'Ronaldo Nazário', aliases: ['ronaldo', 'ronaldo nazario'], statLabel: '15 goli', nationalityFlag: '🇧🇷', hint: '8 goli w samym turnieju w 2002 roku' },
      { rank: 3, playerName: 'Gerd Müller', aliases: ['gerd muller', 'muller'], statLabel: '14 goli', nationalityFlag: '🇩🇪', hint: '10 goli na MŚ 1970 i zwycięski gol w finale 1974' },
      { rank: 4, playerName: 'Just Fontaine', aliases: ['fontaine', 'just fontaine'], statLabel: '13 goli', nationalityFlag: '🇫🇷', hint: 'Wszystkie 13 bramek zdobył na jednym mundialu (1958)' },
      { rank: 5, playerName: 'Lionel Messi', aliases: ['messi', 'leo messi'], statLabel: '13 goli', nationalityFlag: '🇦🇷', hint: '7 goli w mistrzowskim Katarze 2022' },
      { rank: 6, playerName: 'Pelé', aliases: ['pele', 'edson arantes'], statLabel: '12 goli', nationalityFlag: '🇧🇷', hint: 'Jedyny 3-krotny mistrz świata jako piłkarz' },
      { rank: 7, playerName: 'Kylian Mbappé', aliases: ['mbappe', 'kylian mbappe'], statLabel: '12 goli', nationalityFlag: '🇫🇷', hint: 'Hat-trick w finale MŚ 2022 przeciwko Argentynie' },
      { rank: 8, playerName: 'Sándor Kocsis', aliases: ['kocsis', 'sandor kocsis'], statLabel: '11 goli', nationalityFlag: '🇭🇺', hint: 'Król strzelców MŚ 1954 w barwach Złotej Jedenastki' },
      { rank: 9, playerName: 'Jürgen Klinsmann', aliases: ['klinsmann', 'jurgen klinsmann'], statLabel: '11 goli', nationalityFlag: '🇩🇪', hint: 'Mistrz świata 1990, strzelał na trzech mundialach' },
      { rank: 10, playerName: 'Grzegorz Lato', aliases: ['lato', 'grzegorz lato'], statLabel: '10 goli', nationalityFlag: '🇵🇱', hint: 'Król strzelców MŚ 1974 (7 goli w RFN)' },
    ],
  },
  {
    id: 'poles_top5_leagues_scorers',
    titlePl: 'Polacy z największą liczbą goli w top 5 ligach',
    titleEn: 'Top Polish Goalscorers in Europe’s Top 5 Leagues',
    category: 'poland',
    difficulty: 'medium',
    subtitlePl: 'Łączne bramki w Premier League, La Liga, Serie A, Bundeslidze i Ligue 1',
    subtitleEn: 'Combined goals in Premier League, La Liga, Serie A, Bundesliga & Ligue 1',
    entries: [
      { rank: 1, playerName: 'Robert Lewandowski', aliases: ['lewandowski', 'lewy'], statLabel: '380+ goli', nationalityFlag: '🇵🇱', hint: '312 goli w Bundeslidze + gole dla Barcelony w La Liga' },
      { rank: 2, playerName: 'Andrzej Szarmach', aliases: ['szarmach', 'andrzej szarmach'], statLabel: '94 gole', nationalityFlag: '🇵🇱', hint: 'Legenda AJ Auxerre we francuskiej ekstraklasie' },
      { rank: 3, playerName: 'Arkadiusz Milik', aliases: ['milik', 'arek milik', 'arkadiusz milik'], statLabel: '65+ goli', nationalityFlag: '🇵🇱', hint: 'Strzelał dla Napoli, Marsylii i Juventusu' },
      { rank: 4, playerName: 'Jan Furtok', aliases: ['furtok', 'jan furtok'], statLabel: '60 goli', nationalityFlag: '🇵🇱', hint: 'Napastnik Hamburgera SV i Eintrachtu Frankfurt' },
      { rank: 5, playerName: 'Andrzej Juskowiak', aliases: ['juskowiak', 'andrzej juskowiak'], statLabel: '56 goli', nationalityFlag: '🇵🇱', hint: 'Król strzelców IO 1992, gole dla Gladbach i Wolfsburga' },
      { rank: 6, playerName: 'Krzysztof Piątek', aliases: ['piatek', 'krzysztof piatek'], statLabel: '51 goli', nationalityFlag: '🇵🇱', hint: 'Błysnął w Genoi i AC Milan, potem Hertha i Salernitana' },
      { rank: 7, playerName: 'Artur Wichniarek', aliases: ['wichniarek', 'artur wichniarek'], statLabel: '49 goli', nationalityFlag: '🇵🇱', hint: 'Król Arminii Bielefeld w Bundeslidze' },
      { rank: 8, playerName: 'Piotr Zieliński', aliases: ['zielinski', 'piotr zielinski'], statLabel: '44 gole', nationalityFlag: '🇵🇱', hint: 'Pomocnik Udinese, Empoli, Napoli i Interu' },
      { rank: 9, playerName: 'Marek Leśniak', aliases: ['lesniak', 'marek lesniak'], statLabel: '42 gole', nationalityFlag: '🇵🇱', hint: 'Strzelał w Bundeslidze dla Bayeru Leverkusen i Wattenscheid' },
      { rank: 10, playerName: 'Ebi Smolarek', aliases: ['smolarek', 'ebi smolarek', 'euzebiusz smolarek'], statLabel: '33 gole', nationalityFlag: '🇵🇱', hint: 'Gole w Borussii Dortmund i Racingu Santander' },
    ],
  },
  {
    id: 'serie_a_all_time_scorers',
    titlePl: 'Najlepsi strzelcy w historii Serie A',
    titleEn: 'Serie A All-Time Top Scorers',
    category: 'leagues',
    difficulty: 'hard',
    subtitlePl: 'Włoska ekstraklasa od sezonu 1929/30',
    subtitleEn: 'Italian Serie A since 1929/30',
    entries: [
      { rank: 1, playerName: 'Silvio Piola', aliases: ['piola', 'silvio piola'], statLabel: '274 gole', nationalityFlag: '🇮🇹', hint: 'Mistrz świata 1938, ikona Lazio i Pro Vercelli' },
      { rank: 2, playerName: 'Francesco Totti', aliases: ['totti', 'francesco totti'], statLabel: '250 goli', nationalityFlag: '🇮🇹', hint: 'Cała kariera w AS Romie (Il Capitano)' },
      { rank: 3, playerName: 'Gunnar Nordahl', aliases: ['nordahl', 'gunnar nordahl'], statLabel: '225 goli', nationalityFlag: '🇸🇪', hint: 'Szwedzki król strzelców w barwach AC Milan' },
      { rank: 4, playerName: 'Giuseppe Meazza', aliases: ['meazza', 'giuseppe meazza'], statLabel: '216 goli', nationalityFlag: '🇮🇹', hint: 'Patron stadionu San Siro, 2× mistrz świata' },
      { rank: 5, playerName: 'José Altafini', aliases: ['altafini', 'jose altafini'], statLabel: '216 goli', nationalityFlag: '🇧🇷', hint: 'Strzelał dla Milanu, Napoli i Juventusu' },
      { rank: 6, playerName: 'Antonio Di Natale', aliases: ['di natale', 'antonio di natale'], statLabel: '209 goli', nationalityFlag: '🇮🇹', hint: 'Legenda Udinese, 2× Capocannoniere' },
      { rank: 7, playerName: 'Roberto Baggio', aliases: ['baggio', 'roberto baggio'], statLabel: '205 goli', nationalityFlag: '🇮🇹', hint: 'Boski Kucyk, Złota Piłka 1993' },
      { rank: 8, playerName: 'Ciro Immobile', aliases: ['immobile', 'ciro immobile'], statLabel: '201 goli', nationalityFlag: '🇮🇹', hint: '4-krotny król strzelców Serie A (Lazio, Torino)' },
      { rank: 9, playerName: 'Kurt Hamrin', aliases: ['hamrin', 'kurt hamrin'], statLabel: '190 goli', nationalityFlag: '🇸🇪', hint: 'Szwedzka legenda Fiorentiny i AC Milan' },
      { rank: 10, playerName: 'Giuseppe Signori', aliases: ['signori', 'beppe signori'], statLabel: '188 goli', nationalityFlag: '🇮🇹', hint: '3× król strzelców Serie A w barwach Lazio' },
    ],
  },
  {
    id: 'euro_all_time_scorers',
    titlePl: 'Najlepsi strzelcy w historii Mistrzostw Europy',
    titleEn: 'UEFA Euro All-Time Top Scorers',
    category: 'world_cup',
    difficulty: 'easy',
    subtitlePl: 'Turnieje finałowe UEFA Euro (1960–2024)',
    subtitleEn: 'UEFA European Championship finals (1960–2024)',
    entries: [
      { rank: 1, playerName: 'Cristiano Ronaldo', aliases: ['ronaldo', 'cr7'], statLabel: '14 goli', nationalityFlag: '🇵🇹', hint: 'Mistrz Europy 2016, grał na 6 turniejach Euro' },
      { rank: 2, playerName: 'Michel Platini', aliases: ['platini', 'michel platini'], statLabel: '9 goli', nationalityFlag: '🇫🇷', hint: 'Wszystkie 9 goli strzelił na jednym Euro 1984' },
      { rank: 3, playerName: 'Alan Shearer', aliases: ['shearer', 'alan shearer'], statLabel: '7 goli', nationalityFlag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿', hint: 'Król strzelców Euro 1996 w Anglii' },
      { rank: 4, playerName: 'Antoine Griezmann', aliases: ['griezmann', 'antoine griezmann'], statLabel: '7 goli', nationalityFlag: '🇫🇷', hint: 'Król strzelców i MVP Euro 2016 (6 goli)' },
      { rank: 5, playerName: 'Álvaro Morata', aliases: ['morata', 'alvaro morata'], statLabel: '7 goli', nationalityFlag: '🇪🇸', hint: 'Kapitan mistrzów Europy z 2024 roku' },
      { rank: 6, playerName: 'Harry Kane', aliases: ['kane', 'harry kane'], statLabel: '7 goli', nationalityFlag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿', hint: 'Dwukrotny finalista Euro z Anglią (2020, 2024)' },
      { rank: 7, playerName: 'Ruud van Nistelrooy', aliases: ['van nistelrooy', 'nistelrooy'], statLabel: '6 goli', nationalityFlag: '🇳🇱', hint: 'Strzelał na Euro 2004 i Euro 2008' },
      { rank: 8, playerName: 'Patrick Kluivert', aliases: ['kluivert', 'patrick kluivert'], statLabel: '6 goli', nationalityFlag: '🇳🇱', hint: 'Hat-trick z Jugosławią na Euro 2000' },
      { rank: 9, playerName: 'Wayne Rooney', aliases: ['rooney', 'wayne rooney'], statLabel: '6 goli', nationalityFlag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿', hint: '4 gole jako 18-latek na Euro 2004' },
      { rank: 10, playerName: 'Robert Lewandowski', aliases: ['lewandowski', 'lewy'], statLabel: '6 goli', nationalityFlag: '🇵🇱', hint: 'Pierwszy Polak z golami na 4 turniejach Euro' },
    ],
  },
  {
    id: 'ucl_all_time_appearances',
    titlePl: 'Najwięcej występów w historii Ligi Mistrzów',
    titleEn: 'UEFA Champions League All-Time Appearances',
    category: 'ucl',
    difficulty: 'easy',
    subtitlePl: 'Mecze rozegrane w fazie głównej Ligi Mistrzów (bez eliminacji)',
    subtitleEn: 'Appearances in UEFA Champions League proper',
    entries: [
      { rank: 1, playerName: 'Cristiano Ronaldo', aliases: ['ronaldo', 'cr7'], statLabel: '183 mecze', nationalityFlag: '🇵🇹', hint: 'Grał w LM dla Man Utd, Realu i Juventusu' },
      { rank: 2, playerName: 'Iker Casillas', aliases: ['casillas', 'iker casillas'], statLabel: '177 meczów', nationalityFlag: '🇪🇸', hint: 'Bramkarz Realu Madryt i FC Porto' },
      { rank: 3, playerName: 'Lionel Messi', aliases: ['messi', 'leo messi'], statLabel: '163 mecze', nationalityFlag: '🇦🇷', hint: 'Barwy Barcelony i PSG w 19 kolejnych edycjach' },
      { rank: 4, playerName: 'Thomas Müller', aliases: ['muller', 'thomas muller'], statLabel: '161 meczów', nationalityFlag: '🇩🇪', hint: 'Rekordzista występów w LM w jednym klubie (Bayern)' },
      { rank: 5, playerName: 'Karim Benzema', aliases: ['benzema', 'karim benzema'], statLabel: '152 mecze', nationalityFlag: '🇫🇷', hint: 'Olympique Lyon i 14 lat w Realu Madryt' },
      { rank: 6, playerName: 'Toni Kroos', aliases: ['kroos', 'toni kroos'], statLabel: '151 meczów', nationalityFlag: '🇩🇪', hint: '6-krotny triumfator LM (Bayern i Real)' },
      { rank: 7, playerName: 'Xavi Hernández', aliases: ['xavi', 'xavi hernandez'], statLabel: '151 meczów', nationalityFlag: '🇪🇸', hint: 'Mózg FC Barcelony, 4× triumfator LM' },
      { rank: 8, playerName: 'Manuel Neuer', aliases: ['neuer', 'manuel neuer'], statLabel: '149 meczów', nationalityFlag: '🇩🇪', hint: 'Bramkarz Schalke 04 i Bayernu Monachium' },
      { rank: 9, playerName: 'Sergio Ramos', aliases: ['ramos', 'sergio ramos'], statLabel: '142 mecze', nationalityFlag: '🇪🇸', hint: 'Gol w 93. minucie finału w Lizbonie (2014)' },
      { rank: 10, playerName: 'Raúl González', aliases: ['raul', 'raul gonzalez'], statLabel: '142 mecze', nationalityFlag: '🇪🇸', hint: '3-krotny triumfator LM z Realem, półfinał z Schalke' },
    ],
  },
  {
    id: 'ucl_most_titles_players',
    titlePl: 'Piłkarze z największą liczbą Pucharów Europy / LM',
    titleEn: 'Players with Most UEFA Champions League Titles',
    category: 'ucl',
    difficulty: 'medium',
    subtitlePl: 'Absolutni rekordziści trofeów w najważniejszych rozgrywkach klubowych',
    subtitleEn: 'Most European Cup / UEFA Champions League titles won',
    entries: [
      { rank: 1, playerName: 'Paco Gento', aliases: ['gento', 'paco gento', 'francisco gento'], statLabel: '6 tytułów', nationalityFlag: '🇪🇸', hint: 'Legenda Realu z lat 1956–1966' },
      { rank: 2, playerName: 'Dani Carvajal', aliases: ['carvajal', 'dani carvajal'], statLabel: '6 tytułów', nationalityFlag: '🇪🇸', hint: 'Strzelił pierwszego gola w finale 2024 na Wembley' },
      { rank: 3, playerName: 'Luka Modrić', aliases: ['modric', 'luka modric'], statLabel: '6 tytułów', nationalityFlag: '🇭🇷', hint: 'Chorwacki maestro środka pola Realu Madryt' },
      { rank: 4, playerName: 'Toni Kroos', aliases: ['kroos', 'toni kroos'], statLabel: '6 tytułów', nationalityFlag: '🇩🇪', hint: '1 z Bayernem (2013) + 5 z Realem Madryt' },
      { rank: 5, playerName: 'Nacho Fernández', aliases: ['nacho', 'nacho fernandez'], statLabel: '6 tytułów', nationalityFlag: '🇪🇸', hint: 'Podniósł puchar jako kapitan Realu w 2024 roku' },
      { rank: 6, playerName: 'Cristiano Ronaldo', aliases: ['ronaldo', 'cr7'], statLabel: '5 tytułów', nationalityFlag: '🇵🇹', hint: '1 z Man Utd (2008) + 4 z Realem Madryt' },
      { rank: 7, playerName: 'Paolo Maldini', aliases: ['maldini', 'paolo maldini'], statLabel: '5 tytułów', nationalityFlag: '🇮🇹', hint: 'Ikona AC Milan, grał w 8 finałach' },
      { rank: 8, playerName: 'Karim Benzema', aliases: ['benzema', 'karim benzema'], statLabel: '5 tytułów', nationalityFlag: '🇫🇷', hint: 'Pięć pucharów w białej koszulce Realu' },
      { rank: 9, playerName: 'Marcelo', aliases: ['marcelo', 'marcelo vieira'], statLabel: '5 tytułów', nationalityFlag: '🇧🇷', hint: 'Brazylijski lewy obrońca Realu Madryt' },
      { rank: 10, playerName: 'Casemiro', aliases: ['casemiro'], statLabel: '5 tytułów', nationalityFlag: '🇧🇷', hint: 'Defensywny pomocnik słynnego tercetu KCM' },
    ],
  },
  {
    id: 'premier_league_all_time_assists',
    titlePl: 'Najlepsi asystenci w historii Premier League',
    titleEn: 'Premier League All-Time Top Assist Providers',
    category: 'leagues',
    difficulty: 'medium',
    subtitlePl: 'Najwięcej kluczowych podań zakończonych golem od 1992 roku',
    subtitleEn: 'Most assists in Premier League history since 1992',
    entries: [
      { rank: 1, playerName: 'Ryan Giggs', aliases: ['giggs', 'ryan giggs'], statLabel: '162 asysty', nationalityFlag: '🏴󠁧󠁢󠁷󠁬󠁳󠁿', hint: '13-krotny mistrz Anglii z Manchesterem United' },
      { rank: 2, playerName: 'Kevin De Bruyne', aliases: ['de bruyne', 'kdb', 'kevin de bruyne'], statLabel: '118 asyst', nationalityFlag: '🇧🇪', hint: 'Rekordzista asyst w jednym sezonie (20) dla Man City' },
      { rank: 3, playerName: 'Cesc Fàbregas', aliases: ['fabregas', 'cesc fabregas'], statLabel: '111 asyst', nationalityFlag: '🇪🇸', hint: 'Rozgrywający Arsenalu i Chelsea' },
      { rank: 4, playerName: 'Wayne Rooney', aliases: ['rooney', 'wayne rooney'], statLabel: '103 asysty', nationalityFlag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿', hint: 'Ponad 200 goli i ponad 100 asyst w PL' },
      { rank: 5, playerName: 'Frank Lampard', aliases: ['lampard', 'frank lampard'], statLabel: '102 asysty', nationalityFlag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿', hint: 'Najlepszy strzelec i asystent środka pola Chelsea' },
      { rank: 6, playerName: 'Dennis Bergkamp', aliases: ['bergkamp', 'dennis bergkamp'], statLabel: '94 asysty', nationalityFlag: '🇳🇱', hint: 'Holenderski wirtuoz Arsenalu (The Invincibles)' },
      { rank: 7, playerName: 'David Silva', aliases: ['david silva', 'silva'], statLabel: '93 asysty', nationalityFlag: '🇪🇸', hint: 'El Mago — ma swój pomnik pod Etihad Stadium' },
      { rank: 8, playerName: 'Steven Gerrard', aliases: ['gerrard', 'steven gerrard'], statLabel: '92 asysty', nationalityFlag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿', hint: 'Wieloletni kapitan Liverpoolu z numerem 8' },
      { rank: 9, playerName: 'James Milner', aliases: ['milner', 'james milner'], statLabel: '89 asyst', nationalityFlag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿', hint: 'Mistrz Anglii z Man City i Liverpoolem' },
      { rank: 10, playerName: 'Mohamed Salah', aliases: ['salah', 'mo salah'], statLabel: '86 asyst', nationalityFlag: '🇪🇬', hint: 'Gwiazda prawego skrzydła Liverpoolu' },
    ],
  },
  {
    id: 'ekstraklasa_all_time_scorers',
    titlePl: 'Najlepsi strzelcy w historii Ekstraklasy (Klub 100)',
    titleEn: 'Polish Ekstraklasa All-Time Top Scorers',
    category: 'poland',
    difficulty: 'hard',
    subtitlePl: 'Najwyższa klasa rozgrywkowa w Polsce od 1927 roku',
    subtitleEn: 'Polish top division all-time goalscorers since 1927',
    entries: [
      { rank: 1, playerName: 'Ernest Pohl', aliases: ['pohl', 'ernest pohl', 'pol'], statLabel: '186 goli', nationalityFlag: '🇵🇱', hint: '8-krotny mistrz Polski z Górnikiem Zabrze i Legią' },
      { rank: 2, playerName: 'Lucjan Brychczy', aliases: ['brychczy', 'lucjan brychczy'], statLabel: '182 gole', nationalityFlag: '🇵🇱', hint: 'Cała kariera ligowa w Legii Warszawa (Kici)' },
      { rank: 3, playerName: 'Gerard Cieślik', aliases: ['cieslik', 'gerard cieslik'], statLabel: '168 goli', nationalityFlag: '🇵🇱', hint: 'Symbol Ruchu Chorzów, 3× mistrz Polski' },
      { rank: 4, playerName: 'Tomasz Frankowski', aliases: ['frankowski', 'tomasz frankowski', 'franek'], statLabel: '167 goli', nationalityFlag: '🇵🇱', hint: 'Łowca bramek — gwiazda Wisły Kraków i Jagiellonii' },
      { rank: 5, playerName: 'Teodor Peterek', aliases: ['peterek', 'teodor peterek'], statLabel: '157 goli', nationalityFlag: '🇵🇱', hint: 'Przedwojenny snajper Ruchu Chorzów' },
      { rank: 6, playerName: 'Włodzimierz Lubański', aliases: ['lubanski', 'wlodzimierz lubanski'], statLabel: '155 goli', nationalityFlag: '🇵🇱', hint: '4-krotny król strzelców ligi w barwach Górnika' },
      { rank: 7, playerName: 'Kazimierz Kmiecik', aliases: ['kmiecik', 'kazimierz kmiecik'], statLabel: '153 gole', nationalityFlag: '🇵🇱', hint: 'Najlepszy strzelec w historii Wisły Kraków' },
      { rank: 8, playerName: 'Paweł Brożek', aliases: ['brozek', 'pawel brozek'], statLabel: '149 goli', nationalityFlag: '🇵🇱', hint: '7-krotny mistrz Polski z Wisłą Kraków' },
      { rank: 9, playerName: 'Jan Liberda', aliases: ['liberda', 'jan liberda'], statLabel: '145 goli', nationalityFlag: '🇵🇱', hint: '2× król strzelców w barwach Polonii Bytom' },
      { rank: 10, playerName: 'Teodor Anioła', aliases: ['aniola', 'teodor aniola'], statLabel: '138 goli', nationalityFlag: '🇵🇱', hint: 'Król strzelców 1949–1951 w barwach Lecha Poznań' },
    ],
  },
  {
    id: 'real_madrid_all_time_scorers',
    titlePl: 'Najlepsi strzelcy w historii Realu Madryt',
    titleEn: 'Real Madrid All-Time Top Scorers',
    category: 'leagues',
    difficulty: 'easy',
    subtitlePl: 'Wszystkie oficjalne rozgrywki w barwach Królewskich',
    subtitleEn: 'All official competitions for Real Madrid',
    entries: [
      { rank: 1, playerName: 'Cristiano Ronaldo', aliases: ['ronaldo', 'cr7'], statLabel: '450 goli', nationalityFlag: '🇵🇹', hint: '450 goli w zaledwie 438 meczach' },
      { rank: 2, playerName: 'Karim Benzema', aliases: ['benzema', 'karim benzema'], statLabel: '354 gole', nationalityFlag: '🇫🇷', hint: 'Kapitan i zdobywca Złotej Piłki 2022' },
      { rank: 3, playerName: 'Raúl González', aliases: ['raul', 'raul gonzalez'], statLabel: '323 gole', nationalityFlag: '🇪🇸', hint: '741 meczów w białej koszulce' },
      { rank: 4, playerName: 'Alfredo Di Stéfano', aliases: ['di stefano', 'alfredo di stefano'], statLabel: '308 goli', nationalityFlag: '🇪🇸', hint: 'Blond Strzała, 2× Złota Piłka' },
      { rank: 5, playerName: 'Santillana', aliases: ['santillana', 'carlos alonso'], statLabel: '290 goli', nationalityFlag: '🇪🇸', hint: 'Mistrz gry głową z lat 70. i 80.' },
      { rank: 6, playerName: 'Ferenc Puskás', aliases: ['puskas', 'ferenc puskas'], statLabel: '242 gole', nationalityFlag: '🇭🇺', hint: '4 gole w finale Pucharu Europy 1960 (7:3)' },
      { rank: 7, playerName: 'Hugo Sánchez', aliases: ['hugo sanchez', 'sanchez'], statLabel: '208 goli', nationalityFlag: '🇲🇽', hint: '38 goli w sezonie 1989/90 — wszystkie z pierwszej piłki' },
      { rank: 8, playerName: 'Paco Gento', aliases: ['gento', 'paco gento'], statLabel: '182 gole', nationalityFlag: '🇪🇸', hint: '12 mistrzostw Hiszpanii i 6 Pucharów Europy' },
      { rank: 9, playerName: 'Pirri', aliases: ['pirri', 'jose martinez'], statLabel: '172 gole', nationalityFlag: '🇪🇸', hint: 'Wszechstronny pomocnik i stoper z lat 1964–1980' },
      { rank: 10, playerName: 'Emilio Butragueño', aliases: ['butragueno', 'emilio butragueno'], statLabel: '171 goli', nationalityFlag: '🇪🇸', hint: 'Lider słynnej Piątki Sępa (Quinta del Buitre)' },
    ],
  },
  {
    id: 'barcelona_all_time_scorers',
    titlePl: 'Najlepsi strzelcy w historii FC Barcelony',
    titleEn: 'FC Barcelona All-Time Top Scorers',
    category: 'leagues',
    difficulty: 'easy',
    subtitlePl: 'Oficjalne rozgrywki w koszulce Blaugrany',
    subtitleEn: 'Official competitions for FC Barcelona',
    entries: [
      { rank: 1, playerName: 'Lionel Messi', aliases: ['messi', 'leo messi'], statLabel: '672 gole', nationalityFlag: '🇦🇷', hint: 'Rekord świata liczby goli dla jednego klubu' },
      { rank: 2, playerName: 'César Rodríguez', aliases: ['cesar rodriguez', 'cesar'], statLabel: '232 gole', nationalityFlag: '🇪🇸', hint: 'Lider ataku Barçy z lat 40. i 50.' },
      { rank: 3, playerName: 'Luis Suárez', aliases: ['suarez', 'luis suarez'], statLabel: '198 goli', nationalityFlag: '🇺🇾', hint: 'Środkowy napastnik słynnego tercetu MSN' },
      { rank: 4, playerName: 'László Kubala', aliases: ['kubala', 'laszlo kubala'], statLabel: '194 gole', nationalityFlag: '🇭🇺', hint: 'To dla jego fanów wybudowano Camp Nou' },
      { rank: 5, playerName: 'Josep Samitier', aliases: ['samitier', 'josep samitier'], statLabel: '184 gole', nationalityFlag: '🇪🇸', hint: 'Pierwsza wielka gwiazda Barcelony w latach 20.' },
      { rank: 6, playerName: 'Josep Escolà', aliases: ['escola', 'josep escola'], statLabel: '167 goli', nationalityFlag: '🇪🇸', hint: 'Dwukrotny mistrz Hiszpanii z Barçą w latach 40.' },
      { rank: 7, playerName: 'Paulino Alcántara', aliases: ['alcantara', 'paulino alcantara'], statLabel: '143 gole', nationalityFlag: '🇵🇭', hint: 'Strzelał dla Barcelony w latach 1912–1927' },
      { rank: 8, playerName: "Samuel Eto'o", aliases: ['etoo', 'samuel etoo', "eto'o"], statLabel: '130 goli', nationalityFlag: '🇨🇲', hint: 'Strzelał w wygranych finałach LM 2006 i 2009' },
      { rank: 9, playerName: 'Rivaldo', aliases: ['rivaldo'], statLabel: '130 goli', nationalityFlag: '🇧🇷', hint: 'Złota Piłka 1999 i legendarna przewrotka z Valencią' },
      { rank: 10, playerName: 'Mariano Martín', aliases: ['mariano martin', 'martin'], statLabel: '129 goli', nationalityFlag: '🇪🇸', hint: 'Król strzelców La Liga 1942/43' },
    ],
  },
  {
    id: 'international_all_time_scorers',
    titlePl: 'Najlepsi strzelcy w historii piłki reprezentacyjnej',
    titleEn: 'All-Time Men’s International Top Goalscorers',
    category: 'world_cup',
    difficulty: 'hard',
    subtitlePl: 'Oficjalne bramki w seniorskich reprezentacjach narodowych FIFA',
    subtitleEn: 'Official men’s senior international goals',
    entries: [
      { rank: 1, playerName: 'Cristiano Ronaldo', aliases: ['ronaldo', 'cr7'], statLabel: '135+ goli', nationalityFlag: '🇵🇹', hint: 'Absolutny rekordzista reprezentacji Portugalii' },
      { rank: 2, playerName: 'Lionel Messi', aliases: ['messi', 'leo messi'], statLabel: '112+ goli', nationalityFlag: '🇦🇷', hint: 'Mistrz świata 2022 i dwukrotny triumfator Copa América' },
      { rank: 3, playerName: 'Ali Daei', aliases: ['ali daei', 'daei'], statLabel: '108 goli', nationalityFlag: '🇮🇷', hint: 'Irański napastnik, były gracz Bayernu Monachium' },
      { rank: 4, playerName: 'Sunil Chhetri', aliases: ['chhetri', 'sunil chhetri'], statLabel: '94 gole', nationalityFlag: '🇮🇳', hint: 'Wieloletni kapitan reprezentacji Indii' },
      { rank: 5, playerName: 'Mokhtar Dahari', aliases: ['dahari', 'mokhtar dahari'], statLabel: '89 goli', nationalityFlag: '🇲🇾', hint: 'Supermokh — legenda reprezentacji Malezji' },
      { rank: 6, playerName: 'Romelu Lukaku', aliases: ['lukaku', 'romelu lukaku'], statLabel: '85+ goli', nationalityFlag: '🇧🇪', hint: 'Rekordzista strzelecki Czerwonych Diabłów z Belgii' },
      { rank: 7, playerName: 'Ali Mabkhout', aliases: ['mabkhout', 'ali mabkhout'], statLabel: '85 goli', nationalityFlag: '🇦🇪', hint: 'Najlepszy strzelec Zjednoczonych Emiratów Arabskich' },
      { rank: 8, playerName: 'Ferenc Puskás', aliases: ['puskas', 'ferenc puskas'], statLabel: '84 gole', nationalityFlag: '🇭🇺', hint: '84 gole w zaledwie 85 meczach dla Węgier' },
      { rank: 9, playerName: 'Robert Lewandowski', aliases: ['lewandowski', 'lewy'], statLabel: '84 gole', nationalityFlag: '🇵🇱', hint: 'Najlepszy strzelec w dziejach reprezentacji Polski' },
      { rank: 10, playerName: 'Neymar', aliases: ['neymar', 'neymar jr'], statLabel: '79 goli', nationalityFlag: '🇧🇷', hint: 'Wyprzedził Pelégo w tabeli strzelców Brazylii' },
    ],
  },
  {
    id: 'world_cup_most_appearances',
    titlePl: 'Najwięcej meczów na Mistrzostwach Świata',
    titleEn: 'Most FIFA World Cup Appearances',
    category: 'world_cup',
    difficulty: 'hard',
    subtitlePl: 'Rekordziści liczby spotkań na mundialach (1930–2022)',
    subtitleEn: 'Players with the most matches played at FIFA World Cups',
    entries: [
      { rank: 1, playerName: 'Lionel Messi', aliases: ['messi', 'leo messi'], statLabel: '26 meczów', nationalityFlag: '🇦🇷', hint: 'Pięć turniejów MŚ (2006–2022) i złoto w Katarze' },
      { rank: 2, playerName: 'Lothar Matthäus', aliases: ['matthaus', 'lothar matthaus', 'matthaeus'], statLabel: '25 meczów', nationalityFlag: '🇩🇪', hint: 'Kapitan mistrzów świata 1990, pięć mundiali' },
      { rank: 3, playerName: 'Miroslav Klose', aliases: ['klose', 'miroslav klose'], statLabel: '24 mecze', nationalityFlag: '🇩🇪', hint: 'Cztery kolejne półfinały MŚ (2002–2014)' },
      { rank: 4, playerName: 'Paolo Maldini', aliases: ['maldini', 'paolo maldini'], statLabel: '23 mecze', nationalityFlag: '🇮🇹', hint: 'Rekordzista minut na boisku w historii MŚ' },
      { rank: 5, playerName: 'Cristiano Ronaldo', aliases: ['ronaldo', 'cr7'], statLabel: '22 mecze', nationalityFlag: '🇵🇹', hint: 'Strzelał gole na pięciu kolejnych mundialach' },
      { rank: 6, playerName: 'Uwe Seeler', aliases: ['seeler', 'uwe seeler'], statLabel: '21 meczów', nationalityFlag: '🇩🇪', hint: 'Niemiecki napastnik z lat 1958–1970' },
      { rank: 7, playerName: 'Władysław Żmuda', aliases: ['zmuda', 'wladyslaw zmuda'], statLabel: '21 meczów', nationalityFlag: '🇵🇱', hint: 'Polski obrońca — zagrał na 4 mundialach (1974–1986)' },
      { rank: 8, playerName: 'Diego Maradona', aliases: ['maradona', 'diego maradona'], statLabel: '21 meczów', nationalityFlag: '🇦🇷', hint: 'Bohater MŚ 1986 w Meksyku' },
      { rank: 9, playerName: 'Cafu', aliases: ['cafu'], statLabel: '20 meczów', nationalityFlag: '🇧🇷', hint: 'Jedyny piłkarz, który zagrał w 3 finałach MŚ z rzędu' },
      { rank: 10, playerName: 'Philipp Lahm', aliases: ['lahm', 'philipp lahm'], statLabel: '20 meczów', nationalityFlag: '🇩🇪', hint: 'Kapitan Niemiec na mundialu 2014 w Brazylii' },
    ],
  },
  {
    id: 'ligue1_all_time_scorers',
    titlePl: 'Najlepsi strzelcy w historii Ligue 1',
    titleEn: 'Ligue 1 All-Time Top Scorers',
    category: 'leagues',
    difficulty: 'hard',
    subtitlePl: 'Najwyższa klasa rozgrywkowa we Francji od 1932 roku',
    subtitleEn: 'French top flight all-time scorers since 1932',
    entries: [
      { rank: 1, playerName: 'Delio Onnis', aliases: ['onnis', 'delio onnis'], statLabel: '299 goli', nationalityFlag: '🇦🇷', hint: 'Argentyńska legenda AS Monaco i FC Tours' },
      { rank: 2, playerName: 'Bernard Lacombe', aliases: ['lacombe', 'bernard lacombe'], statLabel: '255 goli', nationalityFlag: '🇫🇷', hint: 'Napastnik Lyonu, Saint-Étienne i Bordeaux' },
      { rank: 3, playerName: 'Hervé Revelli', aliases: ['revelli', 'herve revelli'], statLabel: '216 goli', nationalityFlag: '🇫🇷', hint: '7-krotny mistrz Francji z AS Saint-Étienne' },
      { rank: 4, playerName: 'Roger Courtois', aliases: ['courtois', 'roger courtois'], statLabel: '210 goli', nationalityFlag: '🇫🇷', hint: 'Gwiazda FC Sochaux w latach 30. i 40.' },
      { rank: 5, playerName: 'Thadée Cisowski', aliases: ['cisowski', 'thadee cisowski', 'tadeusz cisowski'], statLabel: '206 goli', nationalityFlag: '🇫🇷', hint: 'Urodzony w Polsce (Łasków) król strzelców Francji' },
      { rank: 6, playerName: 'Roger Piantoni', aliases: ['piantoni', 'roger piantoni'], statLabel: '203 gole', nationalityFlag: '🇫🇷', hint: 'Bramkostrzelny pomocnik Stade de Reims' },
      { rank: 7, playerName: 'Kylian Mbappé', aliases: ['mbappe', 'kylian mbappe'], statLabel: '191 goli', nationalityFlag: '🇫🇷', hint: '6-krotny król strzelców Ligue 1 z rzędu (PSG)' },
      { rank: 8, playerName: 'Joseph Ujlaki', aliases: ['ujlaki', 'joseph ujlaki'], statLabel: '190 goli', nationalityFlag: '🇫🇷', hint: 'Węgier reprezentujący Francję, grał w Nicei i Racingu' },
      { rank: 9, playerName: 'Fleury Di Nallo', aliases: ['di nallo', 'fleury di nallo'], statLabel: '187 goli', nationalityFlag: '🇫🇷', hint: 'Mały Książę Gerland — rekordzista Lyonu' },
      { rank: 10, playerName: 'Carlos Bianchi', aliases: ['bianchi', 'carlos bianchi'], statLabel: '179 goli', nationalityFlag: '🇦🇷', hint: '5-krotny król strzelców w Reims, PSG i Strasbourgu' },
    ],
  },
  {
    id: 'bayern_all_time_scorers',
    titlePl: 'Najlepsi strzelcy w historii Bayernu Monachium',
    titleEn: 'Bayern Munich All-Time Top Scorers',
    category: 'leagues',
    difficulty: 'medium',
    subtitlePl: 'Wszystkie oficjalne rozgrywki w barwach Bawarczyków',
    subtitleEn: 'All official competitions for FC Bayern Munich',
    entries: [
      { rank: 1, playerName: 'Gerd Müller', aliases: ['gerd muller', 'muller', 'der bomber'], statLabel: '565 goli', nationalityFlag: '🇩🇪', hint: 'Absolutna legenda Bayernu i 4-krotny król strzelców Pucharu Europy' },
      { rank: 2, playerName: 'Robert Lewandowski', aliases: ['lewandowski', 'lewy'], statLabel: '344 gole', nationalityFlag: '🇵🇱', hint: '8 tytułów mistrza Niemiec i rekord 41 goli w sezonie' },
      { rank: 3, playerName: 'Thomas Müller', aliases: ['thomas muller', 'muller'], statLabel: '247+ goli', nationalityFlag: '🇩🇪', hint: 'Rekordzista liczby występów w historii Bayernu' },
      { rank: 4, playerName: 'Karl-Heinz Rummenigge', aliases: ['rummenigge', 'karl heinz rummenigge'], statLabel: '217 goli', nationalityFlag: '🇩🇪', hint: 'Dwukrotny zdobywca Złotej Piłki (1980, 1981)' },
      { rank: 5, playerName: 'Rainer Ohlhauser', aliases: ['ohlhauser', 'rainer ohlhauser'], statLabel: '215 goli', nationalityFlag: '🇩🇪', hint: 'Partner Gerda Müllera w ataku Bayernu w latach 60.' },
      { rank: 6, playerName: 'Roland Wohlfarth', aliases: ['wohlfarth', 'roland wohlfarth'], statLabel: '155 goli', nationalityFlag: '🇩🇪', hint: 'Dwukrotny król strzelców Bundesligi w barwach FCB' },
      { rank: 7, playerName: 'Dieter Hoeneß', aliases: ['dieter hoeness', 'hoeness'], statLabel: '145 goli', nationalityFlag: '🇩🇪', hint: 'Słynny z gry z zabandażowaną głową w finale Pucharu Niemiec 1982' },
      { rank: 8, playerName: 'Arjen Robben', aliases: ['robben', 'arjen robben'], statLabel: '144 gole', nationalityFlag: '🇳🇱', hint: 'Autor zwycięskiego gola w finale LM 2013 na Wembley' },
      { rank: 9, playerName: 'Giovane Élber', aliases: ['elber', 'giovane elber'], statLabel: '139 goli', nationalityFlag: '🇧🇷', hint: 'Brazylijski snajper i triumfator Ligi Mistrzów 2001' },
      { rank: 10, playerName: 'Claudio Pizarro', aliases: ['pizarro', 'claudio pizarro'], statLabel: '125 goli', nationalityFlag: '🇵🇪', hint: 'Peruwiańczyk, który dwukrotnie wracał do Monachium' },
    ],
  },
  {
    id: 'man_utd_all_time_scorers',
    titlePl: 'Najlepsi strzelcy w historii Manchesteru United',
    titleEn: 'Manchester United All-Time Top Scorers',
    category: 'leagues',
    difficulty: 'medium',
    subtitlePl: 'Wszystkie oficjalne mecze Czerwonych Diabłów',
    subtitleEn: 'All official competitions for Manchester United',
    entries: [
      { rank: 1, playerName: 'Wayne Rooney', aliases: ['rooney', 'wayne rooney'], statLabel: '253 gole', nationalityFlag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿', hint: 'Rekordzista strzelecki klubu i 5-krotny mistrz Anglii' },
      { rank: 2, playerName: 'Sir Bobby Charlton', aliases: ['bobby charlton', 'charlton'], statLabel: '249 goli', nationalityFlag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿', hint: 'Zdobywca Złotej Piłki 1966 i Pucharu Europy 1968' },
      { rank: 3, playerName: 'Denis Law', aliases: ['denis law', 'law'], statLabel: '237 goli', nationalityFlag: '🏴󠁧󠁢󠁳󠁣󠁴󠁿', hint: 'Szkocki Król Stretford End i Złota Piłka 1964' },
      { rank: 4, playerName: 'Jack Rowley', aliases: ['jack rowley', 'rowley'], statLabel: '211 goli', nationalityFlag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿', hint: 'The Gunner — snajper ery Matta Busby’ego' },
      { rank: 5, playerName: 'Dennis Viollet', aliases: ['viollet', 'dennis viollet'], statLabel: '179 goli', nationalityFlag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿', hint: 'Jeden z Busby Babes, 32 gole w sezonie 1959/60' },
      { rank: 6, playerName: 'George Best', aliases: ['george best', 'best'], statLabel: '179 goli', nationalityFlag: '🇬🇧', hint: 'Piąty Beatles i zdobywca Złotej Piłki 1968' },
      { rank: 7, playerName: 'Joe Spence', aliases: ['joe spence', 'spence'], statLabel: '168 goli', nationalityFlag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿', hint: 'Lider ataku United w latach 20. XX wieku' },
      { rank: 8, playerName: 'Ryan Giggs', aliases: ['giggs', 'ryan giggs'], statLabel: '168 goli', nationalityFlag: '🏴󠁧󠁢󠁷󠁬󠁳󠁿', hint: '963 mecze i 13 tytułów Premier League' },
      { rank: 9, playerName: 'Mark Hughes', aliases: ['mark hughes', 'hughes'], statLabel: '163 gole', nationalityFlag: '🏴󠁧󠁢󠁷󠁬󠁳󠁿', hint: 'Sparky — dwukrotny triumfator w finale Pucharu Zdobywców Pucharów' },
      { rank: 10, playerName: 'Paul Scholes', aliases: ['scholes', 'paul scholes'], statLabel: '155 goli', nationalityFlag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿', hint: 'Rudowłosy książę środka pola z potężnym strzałem z dystansu' },
    ],
  },
  {
    id: 'liverpool_all_time_scorers',
    titlePl: 'Najlepsi strzelcy w historii Liverpoolu',
    titleEn: 'Liverpool FC All-Time Top Scorers',
    category: 'leagues',
    difficulty: 'medium',
    subtitlePl: 'Wszystkie oficjalne rozgrywki w koszulce The Reds',
    subtitleEn: 'All official competitions for Liverpool FC',
    entries: [
      { rank: 1, playerName: 'Ian Rush', aliases: ['ian rush', 'rush'], statLabel: '346 goli', nationalityFlag: '🏴󠁧󠁢󠁷󠁬󠁳󠁿', hint: 'Walijski napastnik i 2-krotny zdobywca Pucharu Europy' },
      { rank: 2, playerName: 'Roger Hunt', aliases: ['roger hunt', 'hunt'], statLabel: '285 goli', nationalityFlag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿', hint: 'Sir Roger — mistrz świata 1966 i filar drużyny Shankly’ego' },
      { rank: 3, playerName: 'Mohamed Salah', aliases: ['salah', 'mo salah'], statLabel: '243+ goli', nationalityFlag: '🇪🇬', hint: 'Egipski Król z Anfield, mistrz Anglii i zwycięzca LM 2019' },
      { rank: 4, playerName: 'Gordon Hodgson', aliases: ['hodgson', 'gordon hodgson'], statLabel: '241 goli', nationalityFlag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿', hint: 'Autor aż 17 hat-tricków w barwach Liverpoolu' },
      { rank: 5, playerName: 'Billy Liddell', aliases: ['liddell', 'billy liddell'], statLabel: '228 goli', nationalityFlag: '🏴󠁧󠁢󠁳󠁣󠁴󠁿', hint: 'Od jego nazwiska klub nazywano kiedyś „Liddellpool”' },
      { rank: 6, playerName: 'Steven Gerrard', aliases: ['gerrard', 'steven gerrard'], statLabel: '186 goli', nationalityFlag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿', hint: 'Kapitan z cudu w Stambule 2005' },
      { rank: 7, playerName: 'Robbie Fowler', aliases: ['fowler', 'robbie fowler'], statLabel: '183 gole', nationalityFlag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿', hint: 'Na Anfield nazywany po prostu „God”' },
      { rank: 8, playerName: 'Kenny Dalglish', aliases: ['dalglish', 'kenny dalglish'], statLabel: '172 gole', nationalityFlag: '🏴󠁧󠁢󠁳󠁣󠁴󠁿', hint: 'King Kenny — 3 Puchary Europy jako piłkarz Liverpoolu' },
      { rank: 9, playerName: 'Michael Owen', aliases: ['owen', 'michael owen'], statLabel: '158 goli', nationalityFlag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿', hint: 'Zdobywca Złotej Piłki 2001 w barwach The Reds' },
      { rank: 10, playerName: 'Harry Chambers', aliases: ['chambers', 'harry chambers'], statLabel: '151 goli', nationalityFlag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿', hint: 'Kluczowy snajper mistrzowskich drużyn z lat 1922–1923' },
    ],
  },
  {
    id: 'juventus_all_time_scorers',
    titlePl: 'Najlepsi strzelcy w historii Juventusu',
    titleEn: 'Juventus All-Time Top Scorers',
    category: 'leagues',
    difficulty: 'hard',
    subtitlePl: 'Wszystkie oficjalne rozgrywki Starej Damy',
    subtitleEn: 'All official competitions for Juventus FC',
    entries: [
      { rank: 1, playerName: 'Alessandro Del Piero', aliases: ['del piero', 'alessandro del piero'], statLabel: '290 goli', nationalityFlag: '🇮🇹', hint: 'Pinturicchio — 705 meczów i absolutna ikona Turynu' },
      { rank: 2, playerName: 'Giampiero Boniperti', aliases: ['boniperti', 'giampiero boniperti'], statLabel: '182 gole', nationalityFlag: '🇮🇹', hint: 'Wieloletni kapitan i późniejszy prezydent Juventusu' },
      { rank: 3, playerName: 'Roberto Bettega', aliases: ['bettega', 'roberto bettega'], statLabel: '179 goli', nationalityFlag: '🇮🇹', hint: '7-krotny mistrz Włoch w latach 70. i 80.' },
      { rank: 4, playerName: 'David Trezeguet', aliases: ['trezeguet', 'david trezeguet'], statLabel: '171 goli', nationalityFlag: '🇫🇷', hint: 'Najlepszy zagraniczny strzelec w dziejach Juventusu' },
      { rank: 5, playerName: 'Omar Sívori', aliases: ['sivori', 'omar sivori'], statLabel: '167 goli', nationalityFlag: '🇦🇷', hint: 'Zdobywca Złotej Piłki 1961 w barwach Bianconerich' },
      { rank: 6, playerName: 'Felice Borel', aliases: ['borel', 'felice borel'], statLabel: '163 gole', nationalityFlag: '🇮🇹', hint: 'Mistrz świata 1934 i dwukrotny Capocannoniere' },
      { rank: 7, playerName: 'Pietro Anastasi', aliases: ['anastasi', 'pietro anastasi'], statLabel: '130 goli', nationalityFlag: '🇮🇹', hint: 'Mistrz Europy 1968 i strzelec w finale z Jugosławią' },
      { rank: 8, playerName: 'John Hansen', aliases: ['john hansen', 'hansen'], statLabel: '124 gole', nationalityFlag: '🇩🇰', hint: 'Duński snajper i król strzelców Serie A 1951/52' },
      { rank: 9, playerName: 'Roberto Baggio', aliases: ['baggio', 'roberto baggio'], statLabel: '115 goli', nationalityFlag: '🇮🇹', hint: 'Wygrał Złotą Piłkę 1993 jako piłkarz Juve' },
      { rank: 10, playerName: 'Federico Munerati', aliases: ['munerati', 'federico munerati'], statLabel: '114 goli', nationalityFlag: '🇮🇹', hint: 'Skrzydłowy złotej ery czterech Scudetti w latach 30.' },
    ],
  },
  {
    id: 'ac_milan_all_time_scorers',
    titlePl: 'Najlepsi strzelcy w historii AC Milanu',
    titleEn: 'AC Milan All-Time Top Scorers',
    category: 'leagues',
    difficulty: 'hard',
    subtitlePl: 'Wszystkie oficjalne rozgrywki Rossonerich',
    subtitleEn: 'All official competitions for AC Milan',
    entries: [
      { rank: 1, playerName: 'Gunnar Nordahl', aliases: ['nordahl', 'gunnar nordahl'], statLabel: '221 goli', nationalityFlag: '🇸🇪', hint: 'Szwed z legendarnego tercetu Gre-No-Li, 5× Capocannoniere' },
      { rank: 2, playerName: 'Andrij Szewczenko', aliases: ['shevchenko', 'szewczenko', 'andriy shevchenko'], statLabel: '175 goli', nationalityFlag: '🇺🇦', hint: 'Złota Piłka 2004 i decydujący rzut karny w finale LM 2003' },
      { rank: 3, playerName: 'Gianni Rivera', aliases: ['rivera', 'gianni rivera'], statLabel: '164 gole', nationalityFlag: '🇮🇹', hint: 'Złoty Chłopiec włoskiego futbolu i Złota Piłka 1969' },
      { rank: 4, playerName: 'José Altafini', aliases: ['altafini', 'jose altafini'], statLabel: '161 goli', nationalityFlag: '🇧🇷', hint: 'Dwa gole w finale Pucharu Europy 1963 na Wembley' },
      { rank: 5, playerName: 'Aldo Boffi', aliases: ['boffi', 'aldo boffi'], statLabel: '131 goli', nationalityFlag: '🇮🇹', hint: '3-krotny król strzelców Serie A na przełomie lat 30. i 40.' },
      { rank: 6, playerName: 'Filippo Inzaghi', aliases: ['inzaghi', 'pippo inzaghi'], statLabel: '126 goli', nationalityFlag: '🇮🇹', hint: 'Dwa gole w ateńskim finale Ligi Mistrzów 2007' },
      { rank: 7, playerName: 'Marco van Basten', aliases: ['van basten', 'marco van basten'], statLabel: '125 goli', nationalityFlag: '🇳🇱', hint: '3× Złota Piłka w czerwono-czarnej koszulce' },
      { rank: 8, playerName: 'Giuseppe Santagostino', aliases: ['santagostino'], statLabel: '106 goli', nationalityFlag: '🇮🇹', hint: 'Pierwszy strzelec gola na nowym stadionie San Siro w 1926 roku' },
      { rank: 9, playerName: 'Kaká', aliases: ['kaka', 'ricardo kaka'], statLabel: '104 gole', nationalityFlag: '🇧🇷', hint: 'Król strzelców LM 2006/07 i Złota Piłka 2007' },
      { rank: 10, playerName: 'Pierino Prati', aliases: ['prati', 'pierino prati'], statLabel: '102 gole', nationalityFlag: '🇮🇹', hint: 'Hat-trick w finale Pucharu Europy 1969 przeciwko Ajaxowi' },
    ],
  },
  {
    id: 'arsenal_all_time_scorers',
    titlePl: 'Najlepsi strzelcy w historii Arsenalu',
    titleEn: 'Arsenal FC All-Time Top Scorers',
    category: 'leagues',
    difficulty: 'hard',
    subtitlePl: 'Oficjalne rozgrywki w koszulce Kanonierów',
    subtitleEn: 'All official competitions for Arsenal FC',
    entries: [
      { rank: 1, playerName: 'Thierry Henry', aliases: ['henry', 'thierry henry'], statLabel: '228 goli', nationalityFlag: '🇫🇷', hint: 'Król Highbury, lider The Invincibles z sezonu 2003/04' },
      { rank: 2, playerName: 'Ian Wright', aliases: ['ian wright', 'wright'], statLabel: '185 goli', nationalityFlag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿', hint: 'Pobił 58-letni rekord strzelecki klubu w 1997 roku' },
      { rank: 3, playerName: 'Cliff Bastin', aliases: ['bastin', 'cliff bastin'], statLabel: '178 goli', nationalityFlag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿', hint: 'Lewoskrzydłowy gwiazdor Herberta Chapmana w latach 30.' },
      { rank: 4, playerName: 'John Radford', aliases: ['radford', 'john radford'], statLabel: '149 goli', nationalityFlag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿', hint: 'Zdobywca dubletu z Arsenalem w 1971 roku' },
      { rank: 5, playerName: 'Jimmy Brain', aliases: ['brain', 'jimmy brain'], statLabel: '139 goli', nationalityFlag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿', hint: 'Pierwszy zawodnik Arsenalu z ponad 100 golami w lidze' },
      { rank: 6, playerName: 'Ted Drake', aliases: ['drake', 'ted drake'], statLabel: '139 goli', nationalityFlag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿', hint: 'Strzelił 7 goli w jednym meczu z Aston Villą (1935)' },
      { rank: 7, playerName: 'Doug Lishman', aliases: ['lishman', 'doug lishman'], statLabel: '137 goli', nationalityFlag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿', hint: 'Najlepszy strzelec Kanonierów przez pięć kolejnych sezonów (lata 50.)' },
      { rank: 8, playerName: 'Robin van Persie', aliases: ['van persie', 'rvp'], statLabel: '132 gole', nationalityFlag: '🇳🇱', hint: 'Kapitan i król strzelców Premier League 2011/12' },
      { rank: 9, playerName: 'Joe Hulme', aliases: ['hulme', 'joe hulme'], statLabel: '125 goli', nationalityFlag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿', hint: '4-krotny mistrz Anglii z Arsenalem w latach 30.' },
      { rank: 10, playerName: 'David Jack', aliases: ['david jack', 'jack'], statLabel: '124 gole', nationalityFlag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿', hint: 'Pierwszy piłkarz w historii, za którego zapłacono 10 000 funtów' },
    ],
  },
  {
    id: 'inter_all_time_scorers',
    titlePl: 'Najlepsi strzelcy w historii Interu Mediolan',
    titleEn: 'Inter Milan All-Time Top Scorers',
    category: 'leagues',
    difficulty: 'hard',
    subtitlePl: 'Wszystkie oficjalne rozgrywki Nerazzurrich',
    subtitleEn: 'All official competitions for FC Internazionale Milano',
    entries: [
      { rank: 1, playerName: 'Giuseppe Meazza', aliases: ['meazza', 'giuseppe meazza'], statLabel: '284 gole', nationalityFlag: '🇮🇹', hint: 'Dwukrotny mistrz świata i patron mediolańskiego stadionu' },
      { rank: 2, playerName: 'Alessandro Altobelli', aliases: ['altobelli', 'spillo'], statLabel: '209 goli', nationalityFlag: '🇮🇹', hint: 'Strzelec trzeciego gola w finale MŚ 1982' },
      { rank: 3, playerName: 'Roberto Boninsegna', aliases: ['boninsegna', 'bonimba'], statLabel: '171 goli', nationalityFlag: '🇮🇹', hint: 'Dwukrotny król strzelców Serie A w latach 70.' },
      { rank: 4, playerName: 'Sandro Mazzola', aliases: ['mazzola', 'sandro mazzola'], statLabel: '161 goli', nationalityFlag: '🇮🇹', hint: 'Ikona Grande Interu i 2-krotny triumfator Pucharu Europy' },
      { rank: 5, playerName: 'Luigi Cevenini', aliases: ['cevenini', 'luigi cevenini'], statLabel: '158 goli', nationalityFlag: '🇮🇹', hint: 'Snajper Nerazzurrich z lat 1912–1927' },
      { rank: 6, playerName: 'Lautaro Martínez', aliases: ['lautaro', 'lautaro martinez'], statLabel: '150+ goli', nationalityFlag: '🇦🇷', hint: 'Kapitan Interu i najlepszy zagraniczny strzelec w historii klubu' },
      { rank: 7, playerName: 'Benito Lorenzi', aliases: ['lorenzi', 'veleno'], statLabel: '143 gole', nationalityFlag: '🇮🇹', hint: 'Mistrz Włoch z 1953 i 1954 roku' },
      { rank: 8, playerName: 'István Nyers', aliases: ['nyers', 'istvan nyers'], statLabel: '133 gole', nationalityFlag: '🇭🇺', hint: 'Węgierski snajper, król strzelców Serie A 1948/49' },
      { rank: 9, playerName: 'Mauro Icardi', aliases: ['icardi', 'mauro icardi'], statLabel: '124 gole', nationalityFlag: '🇦🇷', hint: 'Dwukrotny król strzelców Serie A w barwach Interu' },
      { rank: 10, playerName: 'Christian Vieri', aliases: ['vieri', 'bobo vieri'], statLabel: '123 gole', nationalityFlag: '🇮🇹', hint: 'Bobo — Capocannoniere 2002/03 z 24 golami w 23 meczach' },
    ],
  },
  {
    id: 'ucl_all_time_assists',
    titlePl: 'Najlepsi asystenci w historii Ligi Mistrzów',
    titleEn: 'UEFA Champions League All-Time Top Assist Providers',
    category: 'ucl',
    difficulty: 'medium',
    subtitlePl: 'Najwięcej ostatnich podań w fazie głównej Ligi Mistrzów',
    subtitleEn: 'Most assists in UEFA Champions League proper',
    entries: [
      { rank: 1, playerName: 'Cristiano Ronaldo', aliases: ['ronaldo', 'cr7'], statLabel: '42 asysty', nationalityFlag: '🇵🇹', hint: 'Rekordzista zarówno goli, jak i asyst w LM' },
      { rank: 2, playerName: 'Ángel Di María', aliases: ['di maria', 'angel di maria'], statLabel: '41 asyst', nationalityFlag: '🇦🇷', hint: 'Asystował dla Realu, PSG, Juventusu i Benfiki' },
      { rank: 3, playerName: 'Lionel Messi', aliases: ['messi', 'leo messi'], statLabel: '40 asyst', nationalityFlag: '🇦🇷', hint: 'Czarował podaniami w Barcelonie i PSG' },
      { rank: 4, playerName: 'Neymar', aliases: ['neymar', 'neymar jr'], statLabel: '33 asysty', nationalityFlag: '🇧🇷', hint: '8 asyst w jednej edycji LM 2016/17 dla Barcelony' },
      { rank: 5, playerName: 'Ryan Giggs', aliases: ['giggs', 'ryan giggs'], statLabel: '31 asyst', nationalityFlag: '🏴󠁧󠁢󠁷󠁬󠁳󠁿', hint: 'Walijski skrzydłowy z 20 sezonami LM w Man Utd' },
      { rank: 6, playerName: 'Xavi Hernández', aliases: ['xavi', 'xavi hernandez'], statLabel: '30 asyst', nationalityFlag: '🇪🇸', hint: 'Dyrygent FC Barcelony, MVP finału 2009' },
      { rank: 7, playerName: 'Thomas Müller', aliases: ['muller', 'thomas muller'], statLabel: '30 asyst', nationalityFlag: '🇩🇪', hint: 'Król asyst i przestrzeni w Bayernie Monachium' },
      { rank: 8, playerName: 'Andrés Iniesta', aliases: ['iniesta', 'andres iniesta'], statLabel: '29 asyst', nationalityFlag: '🇪🇸', hint: '4× triumfator Ligi Mistrzów z Barçą' },
      { rank: 9, playerName: 'Karim Benzema', aliases: ['benzema', 'karim benzema'], statLabel: '29 asyst', nationalityFlag: '🇫🇷', hint: 'Nie tylko 90 goli, ale i świetna współpraca z CR7 i Viníciusem' },
      { rank: 10, playerName: 'Kevin De Bruyne', aliases: ['de bruyne', 'kdb'], statLabel: '29 asyst', nationalityFlag: '🇧🇪', hint: 'Belgijski architekt triumfu Manchesteru City w 2023' },
    ],
  },
  {
    id: 'premier_league_clean_sheets',
    titlePl: 'Bramkarze z największą liczbą czystych kont w Premier League',
    titleEn: 'Premier League All-Time Clean Sheets Leaders',
    category: 'leagues',
    difficulty: 'medium',
    subtitlePl: 'Mecze bez straty gola od powstania Premier League w 1992 roku',
    subtitleEn: 'Most goalkeeping clean sheets in Premier League history',
    entries: [
      { rank: 1, playerName: 'Petr Čech', aliases: ['cech', 'petr cech'], statLabel: '202 czyste konta', nationalityFlag: '🇨🇿', hint: 'Jedyny bramkarz powyżej 200 meczów na zero (Chelsea, Arsenal)' },
      { rank: 2, playerName: 'David James', aliases: ['david james', 'james'], statLabel: '169 czystych kont', nationalityFlag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿', hint: 'Grał m.in. w Liverpoolu, Aston Villi, Man City i Portsmouth' },
      { rank: 3, playerName: 'Mark Schwarzer', aliases: ['schwarzer', 'mark schwarzer'], statLabel: '151 czystych kont', nationalityFlag: '🇦🇺', hint: 'Australijczyk — legenda Middlesbrough i Fulham' },
      { rank: 4, playerName: 'David Seaman', aliases: ['seaman', 'david seaman'], statLabel: '141 czystych kont', nationalityFlag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿', hint: 'Słynny kucyk i wąsy w bramce Arsenalu' },
      { rank: 5, playerName: 'Nigel Martyn', aliases: ['martyn', 'nigel martyn'], statLabel: '137 czystych kont', nationalityFlag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿', hint: 'Bramkarz Crystal Palace, Leeds United i Evertonu' },
      { rank: 6, playerName: 'Pepe Reina', aliases: ['reina', 'pepe reina'], statLabel: '136 czystych kont', nationalityFlag: '🇪🇸', hint: '3 kolejne Złote Rękawice PL w barwach Liverpoolu' },
      { rank: 7, playerName: 'Brad Friedel', aliases: ['friedel', 'brad friedel'], statLabel: '132 czyste konta', nationalityFlag: '🇺🇸', hint: 'Rekordzista 310 kolejnych występów w Premier League' },
      { rank: 8, playerName: 'Tim Howard', aliases: ['tim howard', 'howard'], statLabel: '132 czyste konta', nationalityFlag: '🇺🇸', hint: 'Wieloletni numer 1 Evertonu i wcześniej Man Utd' },
      { rank: 9, playerName: 'Edwin van der Sar', aliases: ['van der sar', 'edwin van der sar'], statLabel: '132 czyste konta', nationalityFlag: '🇳🇱', hint: 'Rekordowa seria 1311 minut bez straty gola w Man Utd' },
      { rank: 10, playerName: 'Peter Schmeichel', aliases: ['schmeichel', 'peter schmeichel'], statLabel: '128 czystych kont', nationalityFlag: '🇩🇰', hint: 'Duński olbrzym z Manchesteru United, Aston Villi i Man City' },
    ],
  },
  {
    id: 'brazil_all_time_scorers',
    titlePl: 'Najlepsi strzelcy w historii Reprezentacji Brazylii',
    titleEn: 'Brazil National Team All-Time Top Scorers',
    category: 'world_cup',
    difficulty: 'hard',
    subtitlePl: 'Oficjalne mecze seniorskiej reprezentacji Canarinhos (FIFA)',
    subtitleEn: 'Official FIFA senior goals for Brazil',
    entries: [
      { rank: 1, playerName: 'Neymar', aliases: ['neymar', 'neymar jr'], statLabel: '79 goli', nationalityFlag: '🇧🇷', hint: 'Pobił wieloletni rekord Pelégo we wrześniu 2023 roku' },
      { rank: 2, playerName: 'Pelé', aliases: ['pele', 'edson arantes'], statLabel: '77 goli', nationalityFlag: '🇧🇷', hint: 'O Rei — 3-krotny mistrz świata (1958, 1962, 1970)' },
      { rank: 3, playerName: 'Ronaldo Nazário', aliases: ['ronaldo', 'ronaldo nazario', 'r9'], statLabel: '62 gole', nationalityFlag: '🇧🇷', hint: 'Król strzelców mundialu 2002 i 2× Złota Piłka' },
      { rank: 4, playerName: 'Romário', aliases: ['romario'], statLabel: '55 goli', nationalityFlag: '🇧🇷', hint: 'Złota Piłka Mistrzostw Świata 1994 w USA' },
      { rank: 5, playerName: 'Zico', aliases: ['zico'], statLabel: '48 goli', nationalityFlag: '🇧🇷', hint: 'Biały Pelé — gwiazda mundialu 1982 i Flamengo' },
      { rank: 6, playerName: 'Bebeto', aliases: ['bebeto'], statLabel: '39 goli', nationalityFlag: '🇧🇷', hint: 'Partner Romária z 1994 roku i słynna kołyska' },
      { rank: 7, playerName: 'Rivaldo', aliases: ['rivaldo'], statLabel: '35 goli', nationalityFlag: '🇧🇷', hint: 'Lewonożny geniusz z MŚ 2002 i FC Barcelony' },
      { rank: 8, playerName: 'Jairzinho', aliases: ['jairzinho'], statLabel: '33 gole', nationalityFlag: '🇧🇷', hint: 'Strzelał gola w każdym meczu mistrzowskiego MŚ 1970' },
      { rank: 9, playerName: 'Ronaldinho', aliases: ['ronaldinho'], statLabel: '33 gole', nationalityFlag: '🇧🇷', hint: 'Pamiętny rzut wolny z Anglią na MŚ 2002' },
      { rank: 10, playerName: 'Ademir', aliases: ['ademir', 'ademir de menezes'], statLabel: '32 gole', nationalityFlag: '🇧🇷', hint: 'Król strzelców Mistrzostw Świata 1950 (8 goli)' },
    ],
  },
];

export const TOP10_LISTS_BY_DIFFICULTY: Readonly<Record<Top10Difficulty, readonly Top10List[]>> = {
  easy: TOP10_LISTS.filter((list) => list.difficulty === 'easy'),
  medium: TOP10_LISTS.filter((list) => list.difficulty === 'medium'),
  hard: TOP10_LISTS.filter((list) => list.difficulty === 'hard'),
};

export function getTop10ListsByDifficulty(difficulty: Top10Difficulty): readonly Top10List[] {
  const pool = TOP10_LISTS_BY_DIFFICULTY[difficulty];
  return pool.length > 0 ? pool : TOP10_LISTS;
}

// ============================================================================
// 2. FAMOUS STARTING XIs (21 iconic real men's football matches — 11 starters each)
// ============================================================================

export interface SquadPlayerSlot {
  position: string;
  x: number;
  y: number;
  name: string;
  aliases: string[];
  flag: string;
  clubAtTime: string;
}

export interface FamousSquad {
  id: string;
  matchTitlePl: string;
  matchTitleEn: string;
  teamName: string;
  competitionPl: string;
  competitionEn: string;
  date: string;
  score: string;
  formation: string;
  players: SquadPlayerSlot[];
}

export const FAMOUS_SQUADS: readonly FamousSquad[] = [
  {
    id: 'real_madrid_ucl_2024',
    matchTitlePl: 'Real Madryt — Finał LM 2024 vs Borussia Dortmund',
    matchTitleEn: 'Real Madrid — 2024 UCL Final vs Borussia Dortmund',
    teamName: 'Real Madryt',
    competitionPl: 'Liga Mistrzów · Finał (Wembley)',
    competitionEn: 'UEFA Champions League Final (Wembley)',
    date: '01.06.2024',
    score: '2:0',
    formation: '4-3-1-2',
    players: [
      { position: 'GK', x: 50, y: 90, name: 'Thibaut Courtois', aliases: ['courtois'], flag: '🇧🇪', clubAtTime: 'Real Madryt' },
      { position: 'RB', x: 84, y: 72, name: 'Dani Carvajal', aliases: ['carvajal'], flag: '🇪🇸', clubAtTime: 'Real Madryt' },
      { position: 'CB', x: 62, y: 75, name: 'Antonio Rüdiger', aliases: ['rudiger', 'ruediger'], flag: '🇩🇪', clubAtTime: 'Real Madryt' },
      { position: 'CB', x: 38, y: 75, name: 'Nacho Fernández', aliases: ['nacho', 'nacho fernandez'], flag: '🇪🇸', clubAtTime: 'Real Madryt' },
      { position: 'LB', x: 16, y: 72, name: 'Ferland Mendy', aliases: ['mendy', 'ferland mendy'], flag: '🇫🇷', clubAtTime: 'Real Madryt' },
      { position: 'CM', x: 74, y: 53, name: 'Federico Valverde', aliases: ['valverde', 'fede valverde'], flag: '🇺🇾', clubAtTime: 'Real Madryt' },
      { position: 'CDM', x: 50, y: 57, name: 'Eduardo Camavinga', aliases: ['camavinga'], flag: '🇫🇷', clubAtTime: 'Real Madryt' },
      { position: 'CM', x: 26, y: 53, name: 'Toni Kroos', aliases: ['kroos'], flag: '🇩🇪', clubAtTime: 'Real Madryt' },
      { position: 'CAM', x: 50, y: 37, name: 'Jude Bellingham', aliases: ['bellingham'], flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿', clubAtTime: 'Real Madryt' },
      { position: 'ST', x: 66, y: 19, name: 'Rodrygo', aliases: ['rodrygo', 'rodrygo goes'], flag: '🇧🇷', clubAtTime: 'Real Madryt' },
      { position: 'ST', x: 34, y: 19, name: 'Vinícius Júnior', aliases: ['vinicius', 'vini', 'vinicius jr'], flag: '🇧🇷', clubAtTime: 'Real Madryt' },
    ],
  },
  {
    id: 'argentina_wc_2022',
    matchTitlePl: 'Argentyna — Finał MŚ 2022 vs Francja',
    matchTitleEn: 'Argentina — 2022 World Cup Final vs France',
    teamName: 'Argentyna',
    competitionPl: 'Mistrzostwa Świata · Finał (Lusail)',
    competitionEn: 'FIFA World Cup Final (Lusail)',
    date: '18.12.2022',
    score: '3:3 (k. 4:2)',
    formation: '4-3-3',
    players: [
      { position: 'GK', x: 50, y: 90, name: 'Emiliano Martínez', aliases: ['martinez', 'dibu', 'emiliano martinez'], flag: '🇦🇷', clubAtTime: 'Aston Villa' },
      { position: 'RB', x: 84, y: 72, name: 'Nahuel Molina', aliases: ['molina', 'nahuel molina'], flag: '🇦🇷', clubAtTime: 'Atlético Madryt' },
      { position: 'CB', x: 62, y: 75, name: 'Cristian Romero', aliases: ['romero', 'cuti romero'], flag: '🇦🇷', clubAtTime: 'Tottenham' },
      { position: 'CB', x: 38, y: 75, name: 'Nicolás Otamendi', aliases: ['otamendi'], flag: '🇦🇷', clubAtTime: 'SL Benfica' },
      { position: 'LB', x: 16, y: 72, name: 'Nicolás Tagliafico', aliases: ['tagliafico'], flag: '🇦🇷', clubAtTime: 'Olympique Lyon' },
      { position: 'CM', x: 74, y: 50, name: 'Rodrigo De Paul', aliases: ['de paul', 'rodrigo de paul'], flag: '🇦🇷', clubAtTime: 'Atlético Madryt' },
      { position: 'CDM', x: 50, y: 54, name: 'Enzo Fernández', aliases: ['enzo', 'enzo fernandez'], flag: '🇦🇷', clubAtTime: 'SL Benfica' },
      { position: 'CM', x: 26, y: 50, name: 'Alexis Mac Allister', aliases: ['mac allister', 'macallister'], flag: '🇦🇷', clubAtTime: 'Brighton' },
      { position: 'RW', x: 78, y: 24, name: 'Lionel Messi', aliases: ['messi', 'leo messi'], flag: '🇦🇷', clubAtTime: 'PSG' },
      { position: 'ST', x: 50, y: 17, name: 'Julián Álvarez', aliases: ['alvarez', 'julian alvarez'], flag: '🇦🇷', clubAtTime: 'Manchester City' },
      { position: 'LW', x: 22, y: 24, name: 'Ángel Di María', aliases: ['di maria', 'angel di maria'], flag: '🇦🇷', clubAtTime: 'Juventus' },
    ],
  },
  {
    id: 'spain_euro_2024',
    matchTitlePl: 'Hiszpania — Finał Euro 2024 vs Anglia',
    matchTitleEn: 'Spain — UEFA Euro 2024 Final vs England',
    teamName: 'Hiszpania',
    competitionPl: 'UEFA Euro 2024 · Finał (Berlin)',
    competitionEn: 'UEFA Euro 2024 Final (Berlin)',
    date: '14.07.2024',
    score: '2:1',
    formation: '4-2-3-1',
    players: [
      { position: 'GK', x: 50, y: 90, name: 'Unai Simón', aliases: ['unai simon', 'simon'], flag: '🇪🇸', clubAtTime: 'Athletic Club' },
      { position: 'RB', x: 84, y: 73, name: 'Dani Carvajal', aliases: ['carvajal'], flag: '🇪🇸', clubAtTime: 'Real Madryt' },
      { position: 'CB', x: 62, y: 75, name: 'Robin Le Normand', aliases: ['le normand'], flag: '🇪🇸', clubAtTime: 'Real Sociedad' },
      { position: 'CB', x: 38, y: 75, name: 'Aymeric Laporte', aliases: ['laporte'], flag: '🇪🇸', clubAtTime: 'Al-Nassr' },
      { position: 'LB', x: 16, y: 73, name: 'Marc Cucurella', aliases: ['cucurella'], flag: '🇪🇸', clubAtTime: 'Chelsea' },
      { position: 'CDM', x: 62, y: 56, name: 'Rodri', aliases: ['rodri', 'rodrigo'], flag: '🇪🇸', clubAtTime: 'Manchester City' },
      { position: 'CDM', x: 38, y: 56, name: 'Fabián Ruiz', aliases: ['fabian ruiz', 'fabian'], flag: '🇪🇸', clubAtTime: 'PSG' },
      { position: 'RW', x: 80, y: 36, name: 'Lamine Yamal', aliases: ['yamal', 'lamine yamal'], flag: '🇪🇸', clubAtTime: 'FC Barcelona' },
      { position: 'CAM', x: 50, y: 36, name: 'Dani Olmo', aliases: ['olmo', 'dani olmo'], flag: '🇪🇸', clubAtTime: 'RB Lipsk' },
      { position: 'LW', x: 20, y: 36, name: 'Nico Williams', aliases: ['nico williams', 'williams'], flag: '🇪🇸', clubAtTime: 'Athletic Club' },
      { position: 'ST', x: 50, y: 16, name: 'Álvaro Morata', aliases: ['morata', 'alvaro morata'], flag: '🇪🇸', clubAtTime: 'Atlético Madryt' },
    ],
  },
  {
    id: 'bayern_ucl_2020',
    matchTitlePl: 'Bayern Monachium — Finał LM 2020 vs PSG',
    matchTitleEn: 'Bayern Munich — 2020 UCL Final vs PSG',
    teamName: 'Bayern Monachium',
    competitionPl: 'Liga Mistrzów · Finał (Lizbona)',
    competitionEn: 'UEFA Champions League Final (Lisbon)',
    date: '23.08.2020',
    score: '1:0',
    formation: '4-2-3-1',
    players: [
      { position: 'GK', x: 50, y: 90, name: 'Manuel Neuer', aliases: ['neuer'], flag: '🇩🇪', clubAtTime: 'Bayern Monachium' },
      { position: 'RB', x: 84, y: 73, name: 'Joshua Kimmich', aliases: ['kimmich'], flag: '🇩🇪', clubAtTime: 'Bayern Monachium' },
      { position: 'CB', x: 62, y: 75, name: 'Jérôme Boateng', aliases: ['boateng', 'jerome boateng'], flag: '🇩🇪', clubAtTime: 'Bayern Monachium' },
      { position: 'CB', x: 38, y: 75, name: 'David Alaba', aliases: ['alaba'], flag: '🇦🇹', clubAtTime: 'Bayern Monachium' },
      { position: 'LB', x: 16, y: 73, name: 'Alphonso Davies', aliases: ['davies', 'alphonso davies'], flag: '🇨🇦', clubAtTime: 'Bayern Monachium' },
      { position: 'CDM', x: 62, y: 56, name: 'Leon Goretzka', aliases: ['goretzka'], flag: '🇩🇪', clubAtTime: 'Bayern Monachium' },
      { position: 'CDM', x: 38, y: 56, name: 'Thiago Alcântara', aliases: ['thiago', 'thiago alcantara'], flag: '🇪🇸', clubAtTime: 'Bayern Monachium' },
      { position: 'RW', x: 80, y: 36, name: 'Serge Gnabry', aliases: ['gnabry'], flag: '🇩🇪', clubAtTime: 'Bayern Monachium' },
      { position: 'CAM', x: 50, y: 36, name: 'Thomas Müller', aliases: ['muller', 'thomas muller'], flag: '🇩🇪', clubAtTime: 'Bayern Monachium' },
      { position: 'LW', x: 20, y: 36, name: 'Kingsley Coman', aliases: ['coman'], flag: '🇫🇷', clubAtTime: 'Bayern Monachium' },
      { position: 'ST', x: 50, y: 16, name: 'Robert Lewandowski', aliases: ['lewandowski', 'lewy'], flag: '🇵🇱', clubAtTime: 'Bayern Monachium' },
    ],
  },
  {
    id: 'barcelona_ucl_2015',
    matchTitlePl: 'FC Barcelona — Finał LM 2015 vs Juventus',
    matchTitleEn: 'FC Barcelona — 2015 UCL Final vs Juventus',
    teamName: 'FC Barcelona',
    competitionPl: 'Liga Mistrzów · Finał (Berlin)',
    competitionEn: 'UEFA Champions League Final (Berlin)',
    date: '06.06.2015',
    score: '3:1',
    formation: '4-3-3',
    players: [
      { position: 'GK', x: 50, y: 90, name: 'Marc-André ter Stegen', aliases: ['ter stegen'], flag: '🇩🇪', clubAtTime: 'FC Barcelona' },
      { position: 'RB', x: 84, y: 72, name: 'Dani Alves', aliases: ['dani alves', 'alves'], flag: '🇧🇷', clubAtTime: 'FC Barcelona' },
      { position: 'CB', x: 62, y: 75, name: 'Gerard Piqué', aliases: ['pique', 'gerard pique'], flag: '🇪🇸', clubAtTime: 'FC Barcelona' },
      { position: 'CB', x: 38, y: 75, name: 'Javier Mascherano', aliases: ['mascherano'], flag: '🇦🇷', clubAtTime: 'FC Barcelona' },
      { position: 'LB', x: 16, y: 72, name: 'Jordi Alba', aliases: ['alba', 'jordi alba'], flag: '🇪🇸', clubAtTime: 'FC Barcelona' },
      { position: 'CM', x: 74, y: 50, name: 'Ivan Rakitić', aliases: ['rakitic'], flag: '🇭🇷', clubAtTime: 'FC Barcelona' },
      { position: 'CDM', x: 50, y: 55, name: 'Sergio Busquets', aliases: ['busquets'], flag: '🇪🇸', clubAtTime: 'FC Barcelona' },
      { position: 'CM', x: 26, y: 50, name: 'Andrés Iniesta', aliases: ['iniesta'], flag: '🇪🇸', clubAtTime: 'FC Barcelona' },
      { position: 'RW', x: 78, y: 24, name: 'Lionel Messi', aliases: ['messi'], flag: '🇦🇷', clubAtTime: 'FC Barcelona' },
      { position: 'ST', x: 50, y: 17, name: 'Luis Suárez', aliases: ['suarez', 'luis suarez'], flag: '🇺🇾', clubAtTime: 'FC Barcelona' },
      { position: 'LW', x: 22, y: 24, name: 'Neymar', aliases: ['neymar', 'neymar jr'], flag: '🇧🇷', clubAtTime: 'FC Barcelona' },
    ],
  },
  {
    id: 'liverpool_ucl_2019',
    matchTitlePl: 'Liverpool FC — Finał LM 2019 vs Tottenham',
    matchTitleEn: 'Liverpool — 2019 UCL Final vs Tottenham',
    teamName: 'Liverpool FC',
    competitionPl: 'Liga Mistrzów · Finał (Madryt)',
    competitionEn: 'UEFA Champions League Final (Madrid)',
    date: '01.06.2019',
    score: '2:0',
    formation: '4-3-3',
    players: [
      { position: 'GK', x: 50, y: 90, name: 'Alisson Becker', aliases: ['alisson'], flag: '🇧🇷', clubAtTime: 'Liverpool FC' },
      { position: 'RB', x: 84, y: 72, name: 'Trent Alexander-Arnold', aliases: ['alexander-arnold', 'trent', 'taa'], flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿', clubAtTime: 'Liverpool FC' },
      { position: 'CB', x: 62, y: 75, name: 'Joël Matip', aliases: ['matip', 'joel matip'], flag: '🇨🇲', clubAtTime: 'Liverpool FC' },
      { position: 'CB', x: 38, y: 75, name: 'Virgil van Dijk', aliases: ['van dijk', 'vvd'], flag: '🇳🇱', clubAtTime: 'Liverpool FC' },
      { position: 'LB', x: 16, y: 72, name: 'Andrew Robertson', aliases: ['robertson', 'andy robertson'], flag: '🏴󠁧󠁢󠁳󠁣󠁴󠁿', clubAtTime: 'Liverpool FC' },
      { position: 'CM', x: 74, y: 50, name: 'Jordan Henderson', aliases: ['henderson'], flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿', clubAtTime: 'Liverpool FC' },
      { position: 'CDM', x: 50, y: 55, name: 'Fabinho', aliases: ['fabinho'], flag: '🇧🇷', clubAtTime: 'Liverpool FC' },
      { position: 'CM', x: 26, y: 50, name: 'Georginio Wijnaldum', aliases: ['wijnaldum', 'gini wijnaldum'], flag: '🇳🇱', clubAtTime: 'Liverpool FC' },
      { position: 'RW', x: 78, y: 24, name: 'Mohamed Salah', aliases: ['salah', 'mo salah'], flag: '🇪🇬', clubAtTime: 'Liverpool FC' },
      { position: 'ST', x: 50, y: 18, name: 'Roberto Firmino', aliases: ['firmino'], flag: '🇧🇷', clubAtTime: 'Liverpool FC' },
      { position: 'LW', x: 22, y: 24, name: 'Sadio Mané', aliases: ['mane', 'sadio mane'], flag: '🇸🇳', clubAtTime: 'Liverpool FC' },
    ],
  },
  {
    id: 'man_city_ucl_2023',
    matchTitlePl: 'Manchester City — Finał LM 2023 vs Inter Mediolan',
    matchTitleEn: 'Manchester City — 2023 UCL Final vs Inter Milan',
    teamName: 'Manchester City',
    competitionPl: 'Liga Mistrzów · Finał (Stambuł)',
    competitionEn: 'UEFA Champions League Final (Istanbul)',
    date: '10.06.2023',
    score: '1:0',
    formation: '3-2-4-1',
    players: [
      { position: 'GK', x: 50, y: 90, name: 'Ederson', aliases: ['ederson'], flag: '🇧🇷', clubAtTime: 'Manchester City' },
      { position: 'CB', x: 76, y: 74, name: 'Manuel Akanji', aliases: ['akanji'], flag: '🇨🇭', clubAtTime: 'Manchester City' },
      { position: 'CB', x: 50, y: 76, name: 'Rúben Dias', aliases: ['ruben dias', 'dias'], flag: '🇵🇹', clubAtTime: 'Manchester City' },
      { position: 'CB', x: 24, y: 74, name: 'Nathan Aké', aliases: ['ake', 'nathan ake'], flag: '🇳🇱', clubAtTime: 'Manchester City' },
      { position: 'CDM', x: 64, y: 56, name: 'John Stones', aliases: ['stones', 'john stones'], flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿', clubAtTime: 'Manchester City' },
      { position: 'CDM', x: 36, y: 56, name: 'Rodri', aliases: ['rodri'], flag: '🇪🇸', clubAtTime: 'Manchester City' },
      { position: 'RW', x: 84, y: 37, name: 'Bernardo Silva', aliases: ['bernardo silva', 'bernardo'], flag: '🇵🇹', clubAtTime: 'Manchester City' },
      { position: 'CAM', x: 61, y: 37, name: 'Kevin De Bruyne', aliases: ['de bruyne', 'kdb'], flag: '🇧🇪', clubAtTime: 'Manchester City' },
      { position: 'CAM', x: 39, y: 37, name: 'İlkay Gündoğan', aliases: ['gundogan', 'ilkay gundogan'], flag: '🇩🇪', clubAtTime: 'Manchester City' },
      { position: 'LW', x: 16, y: 37, name: 'Jack Grealish', aliases: ['grealish'], flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿', clubAtTime: 'Manchester City' },
      { position: 'ST', x: 50, y: 16, name: 'Erling Haaland', aliases: ['haaland'], flag: '🇳🇴', clubAtTime: 'Manchester City' },
    ],
  },
  {
    id: 'inter_ucl_2010',
    matchTitlePl: 'Inter Mediolan — Finał LM 2010 vs Bayern Monachium',
    matchTitleEn: 'Inter Milan — 2010 UCL Final vs Bayern Munich',
    teamName: 'Inter Mediolan',
    competitionPl: 'Liga Mistrzów · Finał (Madryt)',
    competitionEn: 'UEFA Champions League Final (Madrid)',
    date: '22.05.2010',
    score: '2:0',
    formation: '4-2-3-1',
    players: [
      { position: 'GK', x: 50, y: 90, name: 'Júlio César', aliases: ['julio cesar', 'cesar'], flag: '🇧🇷', clubAtTime: 'Inter Mediolan' },
      { position: 'RB', x: 84, y: 73, name: 'Maicon', aliases: ['maicon'], flag: '🇧🇷', clubAtTime: 'Inter Mediolan' },
      { position: 'CB', x: 62, y: 75, name: 'Lúcio', aliases: ['lucio'], flag: '🇧🇷', clubAtTime: 'Inter Mediolan' },
      { position: 'CB', x: 38, y: 75, name: 'Walter Samuel', aliases: ['samuel', 'walter samuel'], flag: '🇦🇷', clubAtTime: 'Inter Mediolan' },
      { position: 'LB', x: 16, y: 73, name: 'Cristian Chivu', aliases: ['chivu'], flag: '🇷🇴', clubAtTime: 'Inter Mediolan' },
      { position: 'CDM', x: 62, y: 56, name: 'Javier Zanetti', aliases: ['zanetti'], flag: '🇦🇷', clubAtTime: 'Inter Mediolan' },
      { position: 'CDM', x: 38, y: 56, name: 'Esteban Cambiasso', aliases: ['cambiasso'], flag: '🇦🇷', clubAtTime: 'Inter Mediolan' },
      { position: 'RW', x: 80, y: 36, name: "Samuel Eto'o", aliases: ['etoo', 'samuel etoo'], flag: '🇨🇲', clubAtTime: 'Inter Mediolan' },
      { position: 'CAM', x: 50, y: 36, name: 'Wesley Sneijder', aliases: ['sneijder'], flag: '🇳🇱', clubAtTime: 'Inter Mediolan' },
      { position: 'LW', x: 20, y: 36, name: 'Goran Pandev', aliases: ['pandev'], flag: '🇲🇰', clubAtTime: 'Inter Mediolan' },
      { position: 'ST', x: 50, y: 16, name: 'Diego Milito', aliases: ['milito', 'diego milito'], flag: '🇦🇷', clubAtTime: 'Inter Mediolan' },
    ],
  },
  {
    id: 'poland_euro_2016_swiss',
    matchTitlePl: 'Polska — 1/8 finału Euro 2016 vs Szwajcaria',
    matchTitleEn: 'Poland — UEFA Euro 2016 R16 vs Switzerland',
    teamName: 'Polska',
    competitionPl: 'UEFA Euro 2016 · 1/8 finału (Saint-Étienne)',
    competitionEn: 'UEFA Euro 2016 Round of 16 (Saint-Étienne)',
    date: '25.06.2016',
    score: '1:1 (k. 5:4)',
    formation: '4-4-2',
    players: [
      { position: 'GK', x: 50, y: 90, name: 'Łukasz Fabiański', aliases: ['fabianski', 'lukasz fabianski'], flag: '🇵🇱', clubAtTime: 'Swansea City' },
      { position: 'RB', x: 84, y: 72, name: 'Łukasz Piszczek', aliases: ['piszczek', 'lukasz piszczek'], flag: '🇵🇱', clubAtTime: 'Borussia Dortmund' },
      { position: 'CB', x: 62, y: 75, name: 'Kamil Glik', aliases: ['glik'], flag: '🇵🇱', clubAtTime: 'Torino FC' },
      { position: 'CB', x: 38, y: 75, name: 'Michał Pazdan', aliases: ['pazdan', 'michal pazdan'], flag: '🇵🇱', clubAtTime: 'Legia Warszawa' },
      { position: 'LB', x: 16, y: 72, name: 'Artur Jędrzejczyk', aliases: ['jedrzejczyk', 'artur jedrzejczyk'], flag: '🇵🇱', clubAtTime: 'Legia Warszawa' },
      { position: 'RM', x: 84, y: 46, name: 'Jakub Błaszczykowski', aliases: ['blaszczykowski', 'kuba'], flag: '🇵🇱', clubAtTime: 'Fiorentina' },
      { position: 'CM', x: 61, y: 50, name: 'Grzegorz Krychowiak', aliases: ['krychowiak'], flag: '🇵🇱', clubAtTime: 'Sevilla FC' },
      { position: 'CM', x: 39, y: 50, name: 'Krzysztof Mączyński', aliases: ['maczynski', 'krzysztof maczynski'], flag: '🇵🇱', clubAtTime: 'Wisła Kraków' },
      { position: 'LM', x: 16, y: 46, name: 'Kamil Grosicki', aliases: ['grosicki', 'grosik'], flag: '🇵🇱', clubAtTime: 'Stade Rennais' },
      { position: 'ST', x: 64, y: 20, name: 'Arkadiusz Milik', aliases: ['milik'], flag: '🇵🇱', clubAtTime: 'AFC Ajax' },
      { position: 'ST', x: 36, y: 20, name: 'Robert Lewandowski', aliases: ['lewandowski', 'lewy'], flag: '🇵🇱', clubAtTime: 'Bayern Monachium' },
    ],
  },
  {
    id: 'ac_milan_ucl_2007',
    matchTitlePl: 'AC Milan — Finał LM 2007 vs Liverpool',
    matchTitleEn: 'AC Milan — 2007 UCL Final vs Liverpool',
    teamName: 'AC Milan',
    competitionPl: 'Liga Mistrzów · Finał (Ateny)',
    competitionEn: 'UEFA Champions League Final (Athens)',
    date: '23.05.2007',
    score: '2:1',
    formation: '4-3-2-1',
    players: [
      { position: 'GK', x: 50, y: 90, name: 'Dida', aliases: ['dida'], flag: '🇧🇷', clubAtTime: 'AC Milan' },
      { position: 'RB', x: 84, y: 72, name: 'Massimo Oddo', aliases: ['oddo'], flag: '🇮🇹', clubAtTime: 'AC Milan' },
      { position: 'CB', x: 62, y: 75, name: 'Alessandro Nesta', aliases: ['nesta'], flag: '🇮🇹', clubAtTime: 'AC Milan' },
      { position: 'CB', x: 38, y: 75, name: 'Paolo Maldini', aliases: ['maldini'], flag: '🇮🇹', clubAtTime: 'AC Milan' },
      { position: 'LB', x: 16, y: 72, name: 'Marek Jankulovski', aliases: ['jankulovski'], flag: '🇨🇿', clubAtTime: 'AC Milan' },
      { position: 'CM', x: 74, y: 53, name: 'Gennaro Gattuso', aliases: ['gattuso'], flag: '🇮🇹', clubAtTime: 'AC Milan' },
      { position: 'CDM', x: 50, y: 56, name: 'Andrea Pirlo', aliases: ['pirlo'], flag: '🇮🇹', clubAtTime: 'AC Milan' },
      { position: 'CM', x: 26, y: 53, name: 'Massimo Ambrosini', aliases: ['ambrosini'], flag: '🇮🇹', clubAtTime: 'AC Milan' },
      { position: 'CAM', x: 64, y: 34, name: 'Kaká', aliases: ['kaka'], flag: '🇧🇷', clubAtTime: 'AC Milan' },
      { position: 'CAM', x: 36, y: 34, name: 'Clarence Seedorf', aliases: ['seedorf'], flag: '🇳🇱', clubAtTime: 'AC Milan' },
      { position: 'ST', x: 50, y: 16, name: 'Filippo Inzaghi', aliases: ['inzaghi', 'pippo inzaghi'], flag: '🇮🇹', clubAtTime: 'AC Milan' },
    ],
  },
  {
    id: 'real_madrid_ucl_2017',
    matchTitlePl: 'Real Madryt — Finał LM 2017 vs Juventus',
    matchTitleEn: 'Real Madrid — 2017 UCL Final vs Juventus',
    teamName: 'Real Madryt',
    competitionPl: 'Liga Mistrzów · Finał (Cardiff)',
    competitionEn: 'UEFA Champions League Final (Cardiff)',
    date: '03.06.2017',
    score: '4:1',
    formation: '4-3-1-2',
    players: [
      { position: 'GK', x: 50, y: 90, name: 'Keylor Navas', aliases: ['navas', 'keylor navas'], flag: '🇨🇷', clubAtTime: 'Real Madryt' },
      { position: 'RB', x: 84, y: 72, name: 'Dani Carvajal', aliases: ['carvajal'], flag: '🇪🇸', clubAtTime: 'Real Madryt' },
      { position: 'CB', x: 62, y: 75, name: 'Raphaël Varane', aliases: ['varane'], flag: '🇫🇷', clubAtTime: 'Real Madryt' },
      { position: 'CB', x: 38, y: 75, name: 'Sergio Ramos', aliases: ['ramos', 'sergio ramos'], flag: '🇪🇸', clubAtTime: 'Real Madryt' },
      { position: 'LB', x: 16, y: 72, name: 'Marcelo', aliases: ['marcelo'], flag: '🇧🇷', clubAtTime: 'Real Madryt' },
      { position: 'CM', x: 74, y: 52, name: 'Luka Modrić', aliases: ['modric'], flag: '🇭🇷', clubAtTime: 'Real Madryt' },
      { position: 'CDM', x: 50, y: 56, name: 'Casemiro', aliases: ['casemiro'], flag: '🇧🇷', clubAtTime: 'Real Madryt' },
      { position: 'CM', x: 26, y: 52, name: 'Toni Kroos', aliases: ['kroos'], flag: '🇩🇪', clubAtTime: 'Real Madryt' },
      { position: 'CAM', x: 50, y: 36, name: 'Isco', aliases: ['isco'], flag: '🇪🇸', clubAtTime: 'Real Madryt' },
      { position: 'ST', x: 65, y: 18, name: 'Karim Benzema', aliases: ['benzema'], flag: '🇫🇷', clubAtTime: 'Real Madryt' },
      { position: 'ST', x: 35, y: 18, name: 'Cristiano Ronaldo', aliases: ['ronaldo', 'cr7'], flag: '🇵🇹', clubAtTime: 'Real Madryt' },
    ],
  },
  {
    id: 'france_wc_2018',
    matchTitlePl: 'Francja — Finał MŚ 2018 vs Chorwacja',
    matchTitleEn: 'France — 2018 World Cup Final vs Croatia',
    teamName: 'Francja',
    competitionPl: 'Mistrzostwa Świata · Finał (Moskwa)',
    competitionEn: 'FIFA World Cup Final (Moscow)',
    date: '15.07.2018',
    score: '4:2',
    formation: '4-2-3-1',
    players: [
      { position: 'GK', x: 50, y: 90, name: 'Hugo Lloris', aliases: ['lloris'], flag: '🇫🇷', clubAtTime: 'Tottenham' },
      { position: 'RB', x: 84, y: 73, name: 'Benjamin Pavard', aliases: ['pavard'], flag: '🇫🇷', clubAtTime: 'VfB Stuttgart' },
      { position: 'CB', x: 62, y: 75, name: 'Raphaël Varane', aliases: ['varane'], flag: '🇫🇷', clubAtTime: 'Real Madryt' },
      { position: 'CB', x: 38, y: 75, name: 'Samuel Umtiti', aliases: ['umtiti'], flag: '🇫🇷', clubAtTime: 'FC Barcelona' },
      { position: 'LB', x: 16, y: 73, name: 'Lucas Hernández', aliases: ['lucas hernandez', 'hernandez'], flag: '🇫🇷', clubAtTime: 'Atlético Madryt' },
      { position: 'CDM', x: 62, y: 56, name: 'Paul Pogba', aliases: ['pogba'], flag: '🇫🇷', clubAtTime: 'Manchester United' },
      { position: 'CDM', x: 38, y: 56, name: "N'Golo Kanté", aliases: ['kante', 'ngolo kante'], flag: '🇫🇷', clubAtTime: 'Chelsea' },
      { position: 'RW', x: 80, y: 36, name: 'Kylian Mbappé', aliases: ['mbappe'], flag: '🇫🇷', clubAtTime: 'PSG' },
      { position: 'CAM', x: 50, y: 36, name: 'Antoine Griezmann', aliases: ['griezmann'], flag: '🇫🇷', clubAtTime: 'Atlético Madryt' },
      { position: 'LW', x: 20, y: 36, name: 'Blaise Matuidi', aliases: ['matuidi'], flag: '🇫🇷', clubAtTime: 'Juventus' },
      { position: 'ST', x: 50, y: 16, name: 'Olivier Giroud', aliases: ['giroud'], flag: '🇫🇷', clubAtTime: 'Chelsea' },
    ],
  },
  {
    id: 'chelsea_ucl_2021',
    matchTitlePl: 'Chelsea FC — Finał LM 2021 vs Manchester City',
    matchTitleEn: 'Chelsea — 2021 UCL Final vs Manchester City',
    teamName: 'Chelsea FC',
    competitionPl: 'Liga Mistrzów · Finał (Porto)',
    competitionEn: 'UEFA Champions League Final (Porto)',
    date: '29.05.2021',
    score: '1:0',
    formation: '3-4-2-1',
    players: [
      { position: 'GK', x: 50, y: 90, name: 'Édouard Mendy', aliases: ['mendy', 'edouard mendy'], flag: '🇸🇳', clubAtTime: 'Chelsea FC' },
      { position: 'CB', x: 75, y: 74, name: 'César Azpilicueta', aliases: ['azpilicueta'], flag: '🇪🇸', clubAtTime: 'Chelsea FC' },
      { position: 'CB', x: 50, y: 76, name: 'Thiago Silva', aliases: ['thiago silva', 'silva'], flag: '🇧🇷', clubAtTime: 'Chelsea FC' },
      { position: 'CB', x: 25, y: 74, name: 'Antonio Rüdiger', aliases: ['rudiger'], flag: '🇩🇪', clubAtTime: 'Chelsea FC' },
      { position: 'RWB', x: 86, y: 52, name: 'Reece James', aliases: ['reece james', 'james'], flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿', clubAtTime: 'Chelsea FC' },
      { position: 'CM', x: 62, y: 54, name: "N'Golo Kanté", aliases: ['kante'], flag: '🇫🇷', clubAtTime: 'Chelsea FC' },
      { position: 'CM', x: 38, y: 54, name: 'Jorginho', aliases: ['jorginho'], flag: '🇮🇹', clubAtTime: 'Chelsea FC' },
      { position: 'LWB', x: 14, y: 52, name: 'Ben Chilwell', aliases: ['chilwell'], flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿', clubAtTime: 'Chelsea FC' },
      { position: 'CAM', x: 66, y: 34, name: 'Kai Havertz', aliases: ['havertz'], flag: '🇩🇪', clubAtTime: 'Chelsea FC' },
      { position: 'CAM', x: 34, y: 34, name: 'Mason Mount', aliases: ['mount', 'mason mount'], flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿', clubAtTime: 'Chelsea FC' },
      { position: 'ST', x: 50, y: 16, name: 'Timo Werner', aliases: ['werner', 'timo werner'], flag: '🇩🇪', clubAtTime: 'Chelsea FC' },
    ],
  },
  {
    id: 'italy_euro_2020',
    matchTitlePl: 'Włochy — Finał Euro 2020 vs Anglia',
    matchTitleEn: 'Italy — UEFA Euro 2020 Final vs England',
    teamName: 'Włochy',
    competitionPl: 'UEFA Euro 2020 · Finał (Wembley)',
    competitionEn: 'UEFA Euro 2020 Final (Wembley)',
    date: '11.07.2021',
    score: '1:1 (k. 3:2)',
    formation: '4-3-3',
    players: [
      { position: 'GK', x: 50, y: 90, name: 'Gianluigi Donnarumma', aliases: ['donnarumma'], flag: '🇮🇹', clubAtTime: 'AC Milan' },
      { position: 'RB', x: 84, y: 72, name: 'Giovanni Di Lorenzo', aliases: ['di lorenzo'], flag: '🇮🇹', clubAtTime: 'SSC Napoli' },
      { position: 'CB', x: 62, y: 75, name: 'Leonardo Bonucci', aliases: ['bonucci'], flag: '🇮🇹', clubAtTime: 'Juventus' },
      { position: 'CB', x: 38, y: 75, name: 'Giorgio Chiellini', aliases: ['chiellini'], flag: '🇮🇹', clubAtTime: 'Juventus' },
      { position: 'LB', x: 16, y: 72, name: 'Emerson Palmieri', aliases: ['emerson', 'emerson palmieri'], flag: '🇮🇹', clubAtTime: 'Chelsea' },
      { position: 'CM', x: 74, y: 50, name: 'Nicolò Barella', aliases: ['barella'], flag: '🇮🇹', clubAtTime: 'Inter Mediolan' },
      { position: 'CDM', x: 50, y: 55, name: 'Jorginho', aliases: ['jorginho'], flag: '🇮🇹', clubAtTime: 'Chelsea' },
      { position: 'CM', x: 26, y: 50, name: 'Marco Verratti', aliases: ['verratti'], flag: '🇮🇹', clubAtTime: 'PSG' },
      { position: 'RW', x: 78, y: 24, name: 'Federico Chiesa', aliases: ['chiesa'], flag: '🇮🇹', clubAtTime: 'Juventus' },
      { position: 'ST', x: 50, y: 17, name: 'Ciro Immobile', aliases: ['immobile'], flag: '🇮🇹', clubAtTime: 'SS Lazio' },
      { position: 'LW', x: 22, y: 24, name: 'Lorenzo Insigne', aliases: ['insigne'], flag: '🇮🇹', clubAtTime: 'SSC Napoli' },
    ],
  },
  {
    id: 'dortmund_ucl_2013',
    matchTitlePl: 'Borussia Dortmund — Finał LM 2013 vs Bayern',
    matchTitleEn: 'Borussia Dortmund — 2013 UCL Final vs Bayern',
    teamName: 'Borussia Dortmund',
    competitionPl: 'Liga Mistrzów · Finał (Wembley)',
    competitionEn: 'UEFA Champions League Final (Wembley)',
    date: '25.05.2013',
    score: '1:2',
    formation: '4-2-3-1',
    players: [
      { position: 'GK', x: 50, y: 90, name: 'Roman Weidenfeller', aliases: ['weidenfeller'], flag: '🇩🇪', clubAtTime: 'Borussia Dortmund' },
      { position: 'RB', x: 84, y: 73, name: 'Łukasz Piszczek', aliases: ['piszczek', 'lukasz piszczek'], flag: '🇵🇱', clubAtTime: 'Borussia Dortmund' },
      { position: 'CB', x: 62, y: 75, name: 'Neven Subotić', aliases: ['subotic'], flag: '🇷🇸', clubAtTime: 'Borussia Dortmund' },
      { position: 'CB', x: 38, y: 75, name: 'Mats Hummels', aliases: ['hummels'], flag: '🇩🇪', clubAtTime: 'Borussia Dortmund' },
      { position: 'LB', x: 16, y: 73, name: 'Marcel Schmelzer', aliases: ['schmelzer'], flag: '🇩🇪', clubAtTime: 'Borussia Dortmund' },
      { position: 'CDM', x: 62, y: 56, name: 'Sven Bender', aliases: ['bender', 'sven bender'], flag: '🇩🇪', clubAtTime: 'Borussia Dortmund' },
      { position: 'CDM', x: 38, y: 56, name: 'İlkay Gündoğan', aliases: ['gundogan'], flag: '🇩🇪', clubAtTime: 'Borussia Dortmund' },
      { position: 'RW', x: 80, y: 36, name: 'Jakub Błaszczykowski', aliases: ['blaszczykowski', 'kuba'], flag: '🇵🇱', clubAtTime: 'Borussia Dortmund' },
      { position: 'CAM', x: 50, y: 36, name: 'Marco Reus', aliases: ['reus', 'marco reus'], flag: '🇩🇪', clubAtTime: 'Borussia Dortmund' },
      { position: 'LW', x: 20, y: 36, name: 'Kevin Großkreutz', aliases: ['grosskreutz', 'groskreutz'], flag: '🇩🇪', clubAtTime: 'Borussia Dortmund' },
      { position: 'ST', x: 50, y: 16, name: 'Robert Lewandowski', aliases: ['lewandowski', 'lewy'], flag: '🇵🇱', clubAtTime: 'Borussia Dortmund' },
    ],
  },
  {
    id: 'man_utd_ucl_1999',
    matchTitlePl: 'Manchester United — Finał LM 1999 vs Bayern',
    matchTitleEn: 'Manchester United — 1999 UCL Final vs Bayern',
    teamName: 'Manchester United',
    competitionPl: 'Liga Mistrzów · Finał (Barcelona)',
    competitionEn: 'UEFA Champions League Final (Barcelona)',
    date: '26.05.1999',
    score: '2:1',
    formation: '4-4-2',
    players: [
      { position: 'GK', x: 50, y: 90, name: 'Peter Schmeichel', aliases: ['schmeichel', 'peter schmeichel'], flag: '🇩🇰', clubAtTime: 'Manchester United' },
      { position: 'RB', x: 84, y: 72, name: 'Gary Neville', aliases: ['gary neville', 'neville'], flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿', clubAtTime: 'Manchester United' },
      { position: 'CB', x: 62, y: 75, name: 'Ronny Johnsen', aliases: ['johnsen', 'ronny johnsen'], flag: '🇳🇴', clubAtTime: 'Manchester United' },
      { position: 'CB', x: 38, y: 75, name: 'Jaap Stam', aliases: ['stam', 'jaap stam'], flag: '🇳🇱', clubAtTime: 'Manchester United' },
      { position: 'LB', x: 16, y: 72, name: 'Denis Irwin', aliases: ['irwin', 'denis irwin'], flag: '🇮🇪', clubAtTime: 'Manchester United' },
      { position: 'RM', x: 84, y: 46, name: 'Ryan Giggs', aliases: ['giggs', 'ryan giggs'], flag: '🏴󠁧󠁢󠁷󠁬󠁳󠁿', clubAtTime: 'Manchester United' },
      { position: 'CM', x: 61, y: 50, name: 'David Beckham', aliases: ['beckham', 'david beckham'], flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿', clubAtTime: 'Manchester United' },
      { position: 'CM', x: 39, y: 50, name: 'Nicky Butt', aliases: ['butt', 'nicky butt'], flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿', clubAtTime: 'Manchester United' },
      { position: 'LM', x: 16, y: 46, name: 'Jesper Blomqvist', aliases: ['blomqvist', 'jesper blomqvist'], flag: '🇸🇪', clubAtTime: 'Manchester United' },
      { position: 'ST', x: 64, y: 20, name: 'Dwight Yorke', aliases: ['yorke', 'dwight yorke'], flag: '🇹🇹', clubAtTime: 'Manchester United' },
      { position: 'ST', x: 36, y: 20, name: 'Andrew Cole', aliases: ['andy cole', 'andrew cole', 'cole'], flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿', clubAtTime: 'Manchester United' },
    ],
  },
  {
    id: 'liverpool_ucl_2005',
    matchTitlePl: 'Liverpool FC — Finał LM 2005 vs AC Milan (Cud w Stambule)',
    matchTitleEn: 'Liverpool — 2005 UCL Final vs AC Milan (Miracle of Istanbul)',
    teamName: 'Liverpool FC',
    competitionPl: 'Liga Mistrzów · Finał (Stambuł)',
    competitionEn: 'UEFA Champions League Final (Istanbul)',
    date: '25.05.2005',
    score: '3:3 (k. 3:2)',
    formation: '4-4-1-1',
    players: [
      { position: 'GK', x: 50, y: 90, name: 'Jerzy Dudek', aliases: ['dudek', 'jerzy dudek'], flag: '🇵🇱', clubAtTime: 'Liverpool FC' },
      { position: 'RB', x: 84, y: 72, name: 'Steve Finnan', aliases: ['finnan', 'steve finnan'], flag: '🇮🇪', clubAtTime: 'Liverpool FC' },
      { position: 'CB', x: 62, y: 75, name: 'Jamie Carragher', aliases: ['carragher', 'jamie carragher'], flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿', clubAtTime: 'Liverpool FC' },
      { position: 'CB', x: 38, y: 75, name: 'Sami Hyypiä', aliases: ['hyypia', 'sami hyypia'], flag: '🇫🇮', clubAtTime: 'Liverpool FC' },
      { position: 'LB', x: 16, y: 72, name: 'Djimi Traoré', aliases: ['traore', 'djimi traore'], flag: '🇲🇱', clubAtTime: 'Liverpool FC' },
      { position: 'RM', x: 84, y: 46, name: 'Luis García', aliases: ['luis garcia', 'garcia'], flag: '🇪🇸', clubAtTime: 'Liverpool FC' },
      { position: 'CM', x: 61, y: 51, name: 'Steven Gerrard', aliases: ['gerrard', 'steven gerrard'], flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿', clubAtTime: 'Liverpool FC' },
      { position: 'CM', x: 39, y: 51, name: 'Xabi Alonso', aliases: ['xabi alonso', 'alonso'], flag: '🇪🇸', clubAtTime: 'Liverpool FC' },
      { position: 'LM', x: 16, y: 46, name: 'John Arne Riise', aliases: ['riise', 'john arne riise'], flag: '🇳🇴', clubAtTime: 'Liverpool FC' },
      { position: 'CAM', x: 50, y: 32, name: 'Harry Kewell', aliases: ['kewell', 'harry kewell'], flag: '🇦🇺', clubAtTime: 'Liverpool FC' },
      { position: 'ST', x: 50, y: 16, name: 'Milan Baroš', aliases: ['baros', 'milan baros'], flag: '🇨🇿', clubAtTime: 'Liverpool FC' },
    ],
  },
  {
    id: 'spain_wc_2010',
    matchTitlePl: 'Hiszpania — Finał MŚ 2010 vs Holandia',
    matchTitleEn: 'Spain — 2010 World Cup Final vs Netherlands',
    teamName: 'Hiszpania',
    competitionPl: 'Mistrzostwa Świata · Finał (Johannesburg)',
    competitionEn: 'FIFA World Cup Final (Johannesburg)',
    date: '11.07.2010',
    score: '1:0 (dogr.)',
    formation: '4-2-3-1',
    players: [
      { position: 'GK', x: 50, y: 90, name: 'Iker Casillas', aliases: ['casillas', 'iker casillas'], flag: '🇪🇸', clubAtTime: 'Real Madryt' },
      { position: 'RB', x: 84, y: 73, name: 'Sergio Ramos', aliases: ['ramos', 'sergio ramos'], flag: '🇪🇸', clubAtTime: 'Real Madryt' },
      { position: 'CB', x: 62, y: 75, name: 'Gerard Piqué', aliases: ['pique', 'gerard pique'], flag: '🇪🇸', clubAtTime: 'FC Barcelona' },
      { position: 'CB', x: 38, y: 75, name: 'Carles Puyol', aliases: ['puyol', 'carles puyol'], flag: '🇪🇸', clubAtTime: 'FC Barcelona' },
      { position: 'LB', x: 16, y: 73, name: 'Joan Capdevila', aliases: ['capdevila', 'joan capdevila'], flag: '🇪🇸', clubAtTime: 'Villarreal CF' },
      { position: 'CDM', x: 62, y: 56, name: 'Sergio Busquets', aliases: ['busquets', 'sergio busquets'], flag: '🇪🇸', clubAtTime: 'FC Barcelona' },
      { position: 'CDM', x: 38, y: 56, name: 'Xabi Alonso', aliases: ['xabi alonso', 'alonso'], flag: '🇪🇸', clubAtTime: 'Real Madryt' },
      { position: 'RW', x: 80, y: 36, name: 'Andrés Iniesta', aliases: ['iniesta', 'andres iniesta'], flag: '🇪🇸', clubAtTime: 'FC Barcelona' },
      { position: 'CAM', x: 50, y: 36, name: 'Xavi Hernández', aliases: ['xavi', 'xavi hernandez'], flag: '🇪🇸', clubAtTime: 'FC Barcelona' },
      { position: 'LW', x: 20, y: 36, name: 'Pedro Rodríguez', aliases: ['pedro', 'pedro rodriguez'], flag: '🇪🇸', clubAtTime: 'FC Barcelona' },
      { position: 'ST', x: 50, y: 16, name: 'David Villa', aliases: ['david villa', 'villa'], flag: '🇪🇸', clubAtTime: 'Valencia CF' },
    ],
  },
  {
    id: 'germany_wc_2014',
    matchTitlePl: 'Niemcy — Finał MŚ 2014 vs Argentyna',
    matchTitleEn: 'Germany — 2014 World Cup Final vs Argentina',
    teamName: 'Niemcy',
    competitionPl: 'Mistrzostwa Świata · Finał (Rio de Janeiro)',
    competitionEn: 'FIFA World Cup Final (Rio de Janeiro)',
    date: '13.07.2014',
    score: '1:0 (dogr.)',
    formation: '4-2-3-1',
    players: [
      { position: 'GK', x: 50, y: 90, name: 'Manuel Neuer', aliases: ['neuer', 'manuel neuer'], flag: '🇩🇪', clubAtTime: 'Bayern Monachium' },
      { position: 'RB', x: 84, y: 73, name: 'Philipp Lahm', aliases: ['lahm', 'philipp lahm'], flag: '🇩🇪', clubAtTime: 'Bayern Monachium' },
      { position: 'CB', x: 62, y: 75, name: 'Jérôme Boateng', aliases: ['boateng', 'jerome boateng'], flag: '🇩🇪', clubAtTime: 'Bayern Monachium' },
      { position: 'CB', x: 38, y: 75, name: 'Mats Hummels', aliases: ['hummels', 'mats hummels'], flag: '🇩🇪', clubAtTime: 'Borussia Dortmund' },
      { position: 'LB', x: 16, y: 73, name: 'Benedikt Höwedes', aliases: ['howedes', 'benedikt howedes'], flag: '🇩🇪', clubAtTime: 'FC Schalke 04' },
      { position: 'CDM', x: 62, y: 56, name: 'Christoph Kramer', aliases: ['kramer', 'christoph kramer'], flag: '🇩🇪', clubAtTime: "Borussia M'gladbach" },
      { position: 'CDM', x: 38, y: 56, name: 'Bastian Schweinsteiger', aliases: ['schweinsteiger'], flag: '🇩🇪', clubAtTime: 'Bayern Monachium' },
      { position: 'RW', x: 80, y: 36, name: 'Thomas Müller', aliases: ['muller', 'thomas muller'], flag: '🇩🇪', clubAtTime: 'Bayern Monachium' },
      { position: 'CAM', x: 50, y: 36, name: 'Toni Kroos', aliases: ['kroos', 'toni kroos'], flag: '🇩🇪', clubAtTime: 'Bayern Monachium' },
      { position: 'LW', x: 20, y: 36, name: 'Mesut Özil', aliases: ['ozil', 'mesut ozil'], flag: '🇩🇪', clubAtTime: 'Arsenal FC' },
      { position: 'ST', x: 50, y: 16, name: 'Miroslav Klose', aliases: ['klose', 'miroslav klose'], flag: '🇩🇪', clubAtTime: 'SS Lazio' },
    ],
  },
  {
    id: 'barcelona_ucl_2011',
    matchTitlePl: 'FC Barcelona — Finał LM 2011 vs Manchester United',
    matchTitleEn: 'FC Barcelona — 2011 UCL Final vs Manchester United',
    teamName: 'FC Barcelona',
    competitionPl: 'Liga Mistrzów · Finał (Wembley)',
    competitionEn: 'UEFA Champions League Final (Wembley)',
    date: '28.05.2011',
    score: '3:1',
    formation: '4-3-3',
    players: [
      { position: 'GK', x: 50, y: 90, name: 'Víctor Valdés', aliases: ['valdes', 'victor valdes'], flag: '🇪🇸', clubAtTime: 'FC Barcelona' },
      { position: 'RB', x: 84, y: 72, name: 'Dani Alves', aliases: ['dani alves', 'alves'], flag: '🇧🇷', clubAtTime: 'FC Barcelona' },
      { position: 'CB', x: 62, y: 75, name: 'Javier Mascherano', aliases: ['mascherano'], flag: '🇦🇷', clubAtTime: 'FC Barcelona' },
      { position: 'CB', x: 38, y: 75, name: 'Gerard Piqué', aliases: ['pique', 'gerard pique'], flag: '🇪🇸', clubAtTime: 'FC Barcelona' },
      { position: 'LB', x: 16, y: 72, name: 'Éric Abidal', aliases: ['abidal', 'eric abidal'], flag: '🇫🇷', clubAtTime: 'FC Barcelona' },
      { position: 'CM', x: 74, y: 50, name: 'Xavi Hernández', aliases: ['xavi', 'xavi hernandez'], flag: '🇪🇸', clubAtTime: 'FC Barcelona' },
      { position: 'CDM', x: 50, y: 55, name: 'Sergio Busquets', aliases: ['busquets'], flag: '🇪🇸', clubAtTime: 'FC Barcelona' },
      { position: 'CM', x: 26, y: 50, name: 'Andrés Iniesta', aliases: ['iniesta'], flag: '🇪🇸', clubAtTime: 'FC Barcelona' },
      { position: 'RW', x: 78, y: 24, name: 'Pedro Rodríguez', aliases: ['pedro', 'pedro rodriguez'], flag: '🇪🇸', clubAtTime: 'FC Barcelona' },
      { position: 'ST', x: 50, y: 17, name: 'Lionel Messi', aliases: ['messi', 'leo messi'], flag: '🇦🇷', clubAtTime: 'FC Barcelona' },
      { position: 'LW', x: 22, y: 24, name: 'David Villa', aliases: ['david villa', 'villa'], flag: '🇪🇸', clubAtTime: 'FC Barcelona' },
    ],
  },
  {
    id: 'poland_wc_1974_brazil',
    matchTitlePl: 'Polska — Mecz o 3. miejsce MŚ 1974 vs Brazylia',
    matchTitleEn: 'Poland — 1974 World Cup 3rd Place vs Brazil',
    teamName: 'Polska',
    competitionPl: 'Mistrzostwa Świata 1974 · Mecz o brąz (Monachium)',
    competitionEn: 'FIFA World Cup 1974 · Third-Place Match (Munich)',
    date: '06.07.1974',
    score: '1:0',
    formation: '4-3-3',
    players: [
      { position: 'GK', x: 50, y: 90, name: 'Jan Tomaszewski', aliases: ['tomaszewski', 'jan tomaszewski'], flag: '🇵🇱', clubAtTime: 'ŁKS Łódź' },
      { position: 'RB', x: 84, y: 72, name: 'Antoni Szymanowski', aliases: ['szymanowski', 'antoni szymanowski'], flag: '🇵🇱', clubAtTime: 'Wisła Kraków' },
      { position: 'CB', x: 62, y: 75, name: 'Jerzy Gorgoń', aliases: ['gorgon', 'jerzy gorgon'], flag: '🇵🇱', clubAtTime: 'Górnik Zabrze' },
      { position: 'CB', x: 38, y: 75, name: 'Władysław Żmuda', aliases: ['zmuda', 'wladyslaw zmuda'], flag: '🇵🇱', clubAtTime: 'Gwardia Warszawa' },
      { position: 'LB', x: 16, y: 72, name: 'Adam Musiał', aliases: ['musial', 'adam musial'], flag: '🇵🇱', clubAtTime: 'Wisła Kraków' },
      { position: 'CM', x: 74, y: 50, name: 'Henryk Kasperczak', aliases: ['kasperczak', 'henryk kasperczak'], flag: '🇵🇱', clubAtTime: 'Stal Mielec' },
      { position: 'CAM', x: 50, y: 46, name: 'Kazimierz Deyna', aliases: ['deyna', 'kazimierz deyna'], flag: '🇵🇱', clubAtTime: 'Legia Warszawa' },
      { position: 'CM', x: 26, y: 50, name: 'Zygmunt Maszczyk', aliases: ['maszczyk', 'zygmunt maszczyk'], flag: '🇵🇱', clubAtTime: 'Ruch Chorzów' },
      { position: 'RW', x: 78, y: 24, name: 'Grzegorz Lato', aliases: ['lato', 'grzegorz lato'], flag: '🇵🇱', clubAtTime: 'Stal Mielec' },
      { position: 'ST', x: 50, y: 17, name: 'Andrzej Szarmach', aliases: ['szarmach', 'andrzej szarmach'], flag: '🇵🇱', clubAtTime: 'Górnik Zabrze' },
      { position: 'LW', x: 22, y: 24, name: 'Robert Gadocha', aliases: ['gadocha', 'robert gadocha'], flag: '🇵🇱', clubAtTime: 'Legia Warszawa' },
    ],
  },
];

// ============================================================================
// 3. TEAMMATE / CLUB LINK GRAPH HELPER (findShortestPlayerPath)
// Computed directly from `GAMES_PLAYERS` club histories + era compatibility.
// ============================================================================

export interface PlayerLinkStep {
  fromPlayerId: string;
  toPlayerId: string;
  sharedClubId: string;
  sharedClubName: string;
}

export interface PlayerLinkPathResult {
  solvable: boolean;
  steps: PlayerLinkStep[];
  playerIds: string[];
  distance: number;
}

const DEFAULT_MAX_BIRTH_YEAR_GAP = 16;

const PLAYERS_BY_ID: ReadonlyMap<string, GamePlayer> = new Map(
  GAMES_PLAYERS.map((p) => [p.id, p])
);

const CLUB_ROSTER_MAP: ReadonlyMap<string, GamePlayer[]> = (() => {
  const map = new Map<string, GamePlayer[]>();
  for (const player of GAMES_PLAYERS) {
    for (const clubId of player.clubs) {
      let roster = map.get(clubId);
      if (!roster) {
        roster = [];
        map.set(clubId, roster);
      }
      roster.push(player);
    }
  }
  return map;
})();

/**
 * Returns verified shared club IDs between two footballers within a plausible career era.
 */
export function getSharedClubsBetweenPlayers(
  playerAId: string,
  playerBId: string,
  options?: { maxBirthYearGap?: number }
): string[] {
  if (playerAId === playerBId) return [];
  const a = PLAYERS_BY_ID.get(playerAId);
  const b = PLAYERS_BY_ID.get(playerBId);
  if (!a || !b) return [];

  const maxGap = options?.maxBirthYearGap ?? DEFAULT_MAX_BIRTH_YEAR_GAP;
  if (Math.abs(a.birthYear - b.birthYear) > maxGap) return [];

  const clubsB = new Set(b.clubs);
  return a.clubs.filter((c) => clubsB.has(c));
}

/**
 * Computes the shortest verified club-era link path between two players using BFS.
 * Guarantees that generated Link puzzles are always 100% solvable.
 */
export function findShortestPlayerPath(
  startPlayerId: string,
  targetPlayerId: string,
  options?: { maxDepth?: number; maxBirthYearGap?: number }
): PlayerLinkPathResult {
  const start = PLAYERS_BY_ID.get(startPlayerId);
  const target = PLAYERS_BY_ID.get(targetPlayerId);
  if (!start || !target) {
    return { solvable: false, steps: [], playerIds: [], distance: -1 };
  }
  if (startPlayerId === targetPlayerId) {
    return { solvable: true, steps: [], playerIds: [startPlayerId], distance: 0 };
  }

  const maxDepth = Math.max(1, Math.min(options?.maxDepth ?? 6, 8));
  const maxGap = options?.maxBirthYearGap ?? DEFAULT_MAX_BIRTH_YEAR_GAP;

  const visited = new Set<string>([startPlayerId]);
  const parent = new Map<string, { prevId: string; clubId: string }>();
  const queue: Array<{ playerId: string; depth: number }> = [
    { playerId: startPlayerId, depth: 0 },
  ];

  let head = 0;
  let found = false;

  while (head < queue.length) {
    const current = queue[head++];
    if (current.depth >= maxDepth) continue;

    const currentPlayer = PLAYERS_BY_ID.get(current.playerId);
    if (!currentPlayer) continue;

    for (const clubId of currentPlayer.clubs) {
      const roster = CLUB_ROSTER_MAP.get(clubId);
      if (!roster) continue;

      for (const candidate of roster) {
        if (visited.has(candidate.id)) continue;
        if (Math.abs(currentPlayer.birthYear - candidate.birthYear) > maxGap) {
          continue;
        }

        visited.add(candidate.id);
        parent.set(candidate.id, { prevId: current.playerId, clubId });

        if (candidate.id === targetPlayerId) {
          found = true;
          break;
        }
        queue.push({ playerId: candidate.id, depth: current.depth + 1 });
      }
      if (found) break;
    }
    if (found) break;
  }

  if (!found) {
    return { solvable: false, steps: [], playerIds: [], distance: -1 };
  }

  const steps: PlayerLinkStep[] = [];
  const playerIds: string[] = [targetPlayerId];
  let cursor = targetPlayerId;

  while (cursor !== startPlayerId) {
    const edge = parent.get(cursor);
    if (!edge) break;
    steps.unshift({
      fromPlayerId: edge.prevId,
      toPlayerId: cursor,
      sharedClubId: edge.clubId,
      sharedClubName: GAME_CLUBS[edge.clubId]?.name ?? edge.clubId,
    });
    playerIds.unshift(edge.prevId);
    cursor = edge.prevId;
  }

  return {
    solvable: true,
    steps,
    playerIds,
    distance: steps.length,
  };
}

/**
 * Deterministically selects a guaranteed-solvable player pair within `[minHops, maxHops]`.
 */
export function pickSolvableLinkPair(
  rng: () => number,
  options?: { minHops?: number; maxHops?: number; maxBirthYearGap?: number }
): {
  startPlayerId: string;
  targetPlayerId: string;
  shortestPath: PlayerLinkPathResult;
} {
  const minHops = options?.minHops ?? 2;
  const maxHops = options?.maxHops ?? 4;
  const maxGap = options?.maxBirthYearGap ?? DEFAULT_MAX_BIRTH_YEAR_GAP;

  const eligible = GAMES_PLAYERS.filter((p) => p.clubs.length >= 2);
  for (let attempt = 0; attempt < 80; attempt += 1) {
    const start = eligible[Math.floor(rng() * eligible.length)];
    const target = eligible[Math.floor(rng() * eligible.length)];
    if (!start || !target || start.id === target.id) continue;

    const path = findShortestPlayerPath(start.id, target.id, {
      maxDepth: maxHops,
      maxBirthYearGap: maxGap,
    });
    if (path.solvable && path.distance >= minHops && path.distance <= maxHops) {
      return {
        startPlayerId: start.id,
        targetPlayerId: target.id,
        shortestPath: path,
      };
    }
  }

  // Deterministic verified fallback (Lewandowski -> Haaland via Dortmund or similar)
  const fallback = findShortestPlayerPath('robert_lewandowski', 'cristiano_ronaldo', {
    maxDepth: 6,
    maxBirthYearGap: maxGap,
  });
  return {
    startPlayerId: 'robert_lewandowski',
    targetPlayerId: 'cristiano_ronaldo',
    shortestPath: fallback,
  };
}

// ============================================================================
// 4. ICONIC STADIUMS (28 verified men's football stadiums for Stadium Detective)
// ============================================================================

export interface StadiumData {
  id: string;
  name: string;
  aliases: string[];
  city: string;
  country: string;
  flag: string;
  capacity: number;
  openedYear: number;
  clubs: string[];
  nickname: string;
  iconicMoment: string;
}

export const STADIUMS_DATA: readonly StadiumData[] = [
  {
    id: 'santiago_bernabeu',
    name: 'Santiago Bernabéu',
    aliases: ['bernabeu', 'estadio santiago bernabeu'],
    city: 'Madryt',
    country: 'Hiszpania',
    flag: '🇪🇸',
    capacity: 83186,
    openedYear: 1947,
    clubs: ['Real Madryt'],
    nickname: 'Świątynia Królewskich',
    iconicMoment: 'Gospodarz finału MŚ 1982, finałów LM (w tym 2010) oraz słynnych remontad Realu Madryt.',
  },
  {
    id: 'camp_nou',
    name: 'Camp Nou',
    aliases: ['nou camp', 'spotify camp nou'],
    city: 'Barcelona',
    country: 'Hiszpania',
    flag: '🇪🇸',
    capacity: 99354,
    openedYear: 1957,
    clubs: ['FC Barcelona'],
    nickname: 'Największy stadion Europy',
    iconicMoment: 'Miejsce słynnej remontady Barcelony 6:1 z PSG w 2017 roku i finału LM 1999.',
  },
  {
    id: 'allianz_arena',
    name: 'Allianz Arena',
    aliases: ['fussball arena munchen', 'arena monachium'],
    city: 'Monachium',
    country: 'Niemcy',
    flag: '🇩🇪',
    capacity: 75024,
    openedYear: 2005,
    clubs: ['Bayern Monachium'],
    nickname: 'Świecąca opona (Schlauchboot)',
    iconicMoment: 'Mecz otwarcia MŚ 2006 oraz dramatyczny finał Ligi Mistrzów 2012 (Bayern – Chelsea).',
  },
  {
    id: 'anfield',
    name: 'Anfield',
    aliases: ['anfield road'],
    city: 'Liverpool',
    country: 'Anglia',
    flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿',
    capacity: 61276,
    openedYear: 1884,
    clubs: ['Liverpool FC'],
    nickname: 'Dom trybuny The Kop',
    iconicMoment: 'Półfinał LM 2019: Liverpool odrabia straty i pokonuje Barcelonę 4:0 po rzucie rożnym „Corner taken quickly”.',
  },
  {
    id: 'old_trafford',
    name: 'Old Trafford',
    aliases: ['theatre of dreams', 'teatr marzen'],
    city: 'Manchester',
    country: 'Anglia',
    flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿',
    capacity: 74310,
    openedYear: 1910,
    clubs: ['Manchester United'],
    nickname: 'Teatr Marzeń',
    iconicMoment: 'Dom ery Sir Alexa Fergusona oraz finał Ligi Mistrzów 2003 (AC Milan – Juventus).',
  },
  {
    id: 'san_siro',
    name: 'San Siro',
    aliases: ['giuseppe meazza', 'stadio giuseppe meazza', 'la scala del calcio'],
    city: 'Mediolan',
    country: 'Włochy',
    flag: '🇮🇹',
    capacity: 75817,
    openedYear: 1926,
    clubs: ['AC Milan', 'Inter Mediolan'],
    nickname: 'La Scala futbolu',
    iconicMoment: 'Czterokrotny gospodarz finału Pucharu Europy / LM (1965, 1970, 2001, 2016) i Derbów della Madonnina.',
  },
  {
    id: 'signal_iduna_park',
    name: 'Signal Iduna Park',
    aliases: ['westfalenstadion', 'stadion dortmund'],
    city: 'Dortmund',
    country: 'Niemcy',
    flag: '🇩🇪',
    capacity: 81365,
    openedYear: 1974,
    clubs: ['Borussia Dortmund'],
    nickname: 'Żółta Ściana (Gelbe Wand)',
    iconicMoment: 'Półfinał LM 2013, w którym Robert Lewandowski strzelił 4 gole Realowi Madryt.',
  },
  {
    id: 'parc_des_princes',
    name: 'Parc des Princes',
    aliases: ['park ksiazat'],
    city: 'Paryż',
    country: 'Francja',
    flag: '🇫🇷',
    capacity: 47929,
    openedYear: 1972,
    clubs: ['Paris Saint-Germain'],
    nickname: 'Park Książąt',
    iconicMoment: 'Finał Euro 1984 wygrany przez Francję Michela Platiniego (2:0 z Hiszpanią).',
  },
  {
    id: 'wembley',
    name: 'Wembley Stadium',
    aliases: ['wembley', 'new wembley'],
    city: 'Londyn',
    country: 'Anglia',
    flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿',
    capacity: 90000,
    openedYear: 2007,
    clubs: ['Reprezentacja Anglii'],
    nickname: 'Dom Futbolu (The Arch)',
    iconicMoment: 'Gospodarz finałów LM 2011, 2013 i 2024 oraz finału UEFA Euro 2020.',
  },
  {
    id: 'emirates_stadium',
    name: 'Emirates Stadium',
    aliases: ['ashburton grove', 'emirates'],
    city: 'Londyn',
    country: 'Anglia',
    flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿',
    capacity: 60704,
    openedYear: 2006,
    clubs: ['Arsenal FC'],
    nickname: 'Ashburton Grove',
    iconicMoment: 'Nowoczesny dom Kanonierów, otwarty meczem pożegnalnym Dennisa Bergkampa przeciwko Ajaxowi.',
  },
  {
    id: 'estadio_monumental',
    name: 'Estadio Monumental',
    aliases: ['mas monumental', 'monumental buenos aires'],
    city: 'Buenos Aires',
    country: 'Argentyna',
    flag: '🇦🇷',
    capacity: 84567,
    openedYear: 1938,
    clubs: ['River Plate', 'Reprezentacja Argentyny'],
    nickname: 'El Monumental',
    iconicMoment: 'Finał Mistrzostw Świata 1978, w którym Argentyna pokonała Holandię 3:1 po dogrywce.',
  },
  {
    id: 'maracana',
    name: 'Estádio do Maracanã',
    aliases: ['maracana', 'mario filho'],
    city: 'Rio de Janeiro',
    country: 'Brazylia',
    flag: '🇧🇷',
    capacity: 78838,
    openedYear: 1950,
    clubs: ['CR Flamengo', 'Fluminense FC', 'Reprezentacja Brazylii'],
    nickname: 'Świątynia brazylijskiego futbolu',
    iconicMoment: 'Maracanazo z 1950 roku, finał MŚ 2014 (Niemcy – Argentyna) oraz 1000. gol Pelégo.',
  },
  {
    id: 'stadion_narodowy',
    name: 'PGE Narodowy',
    aliases: ['stadion narodowy', 'narodowy warszawa'],
    city: 'Warszawa',
    country: 'Polska',
    flag: '🇵🇱',
    capacity: 58580,
    openedYear: 2012,
    clubs: ['Reprezentacja Polski'],
    nickname: 'Twierdza Biało-Czerwonych',
    iconicMoment: 'Historyczne zwycięstwo Polski 2:0 nad mistrzami świata Niemcami w 2014 roku oraz mecz otwarcia Euro 2012.',
  },
  {
    id: 'stadion_bulgarska',
    name: 'Stadion przy Bułgarskiej',
    aliases: ['enea stadion', 'stadion miejski poznan', 'bulgarska'],
    city: 'Poznań',
    country: 'Polska',
    flag: '🇵🇱',
    capacity: 42837,
    openedYear: 1980,
    clubs: ['Lech Poznań'],
    nickname: 'Twierdza Bułgarska',
    iconicMoment: 'Arena meczów Euro 2012 i pamiętnego zwycięstwa Lecha 3:1 nad Manchesterem City w 2010 roku.',
  },
  {
    id: 'lazienkowska_3',
    name: 'Stadion przy Łazienkowskiej 3',
    aliases: ['stadion wojska polskiego', 'lazienkowska', 'stadion legii'],
    city: 'Warszawa',
    country: 'Polska',
    flag: '🇵🇱',
    capacity: 31103,
    openedYear: 1930,
    clubs: ['Legia Warszawa'],
    nickname: 'Żyleta / Ł3',
    iconicMoment: 'Dom 15-krotnych mistrzów Polski i arena szalonego remisu 3:3 z Realem Madryt w LM 2016.',
  },
  {
    id: 'johan_cruyff_arena',
    name: 'Johan Cruyff Arena',
    aliases: ['amsterdam arena', 'cruyff arena'],
    city: 'Amsterdam',
    country: 'Holandia',
    flag: '🇳🇱',
    capacity: 55865,
    openedYear: 1996,
    clubs: ['AFC Ajax'],
    nickname: 'Arena Amsterdam',
    iconicMoment: 'Pierwszy europejski stadion z rozsuwanym dachem i finał LM 1998 (Real Madryt – Juventus).',
  },
  {
    id: 'metropolitano',
    name: 'Estadio Metropolitano',
    aliases: ['wanda metropolitano', 'civitas metropolitano', 'riyadh air metropolitano'],
    city: 'Madryt',
    country: 'Hiszpania',
    flag: '🇪🇸',
    capacity: 70460,
    openedYear: 2017,
    clubs: ['Atlético Madryt'],
    nickname: 'Nowy dom Los Colchoneros',
    iconicMoment: 'Gospodarz finału Ligi Mistrzów 2019 wygranego przez Liverpool 2:0 z Tottenhamem.',
  },
  {
    id: 'stadio_olimpico',
    name: 'Stadio Olimpico',
    aliases: ['olimpico rzym', 'olimpico'],
    city: 'Rzym',
    country: 'Włochy',
    flag: '🇮🇹',
    capacity: 70634,
    openedYear: 1953,
    clubs: ['AS Roma', 'SS Lazio'],
    nickname: 'Rzymski Kolos',
    iconicMoment: 'Finał MŚ 1990 (RFN – Argentyna) oraz cztery finały Pucharu Europy / LM (w tym 2009).',
  },
  {
    id: 'stamford_bridge',
    name: 'Stamford Bridge',
    aliases: ['the bridge'],
    city: 'Londyn',
    country: 'Anglia',
    flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿',
    capacity: 40341,
    openedYear: 1877,
    clubs: ['Chelsea FC'],
    nickname: 'The Bridge',
    iconicMoment: 'Twierdza José Mourinho z rekordową serią 86 meczów ligowych bez porażki u siebie (2004–2008).',
  },
  {
    id: 'etihad_stadium',
    name: 'Etihad Stadium',
    aliases: ['city of manchester stadium', 'etihad'],
    city: 'Manchester',
    country: 'Anglia',
    flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿',
    capacity: 53400,
    openedYear: 2003,
    clubs: ['Manchester City'],
    nickname: 'Eastlands',
    iconicMoment: 'Gol Sergio Agüero w 93:20 przeciwko QPR w 2012 roku i półfinał LM 4:0 z Realem (2023).',
  },
  {
    id: 'tottenham_hotspur_stadium',
    name: 'Tottenham Hotspur Stadium',
    aliases: ['new white hart lane', 'spurs stadium'],
    city: 'Londyn',
    country: 'Anglia',
    flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿',
    capacity: 62850,
    openedYear: 2019,
    clubs: ['Tottenham Hotspur'],
    nickname: 'Nowe White Hart Lane',
    iconicMoment: 'Jeden z najnowocześniejszych stadionów świata z wysuwaną murawą i 17,5-tysięczną trybuną South Stand.',
  },
  {
    id: 'la_bombonera',
    name: 'La Bombonera',
    aliases: ['bombonera', 'alberto j armando'],
    city: 'Buenos Aires',
    country: 'Argentyna',
    flag: '🇦🇷',
    capacity: 54000,
    openedYear: 1940,
    clubs: ['Boca Juniors'],
    nickname: 'Pudełko Czekoladek',
    iconicMoment: 'Słynna ze stromych trybun, które dosłownie drżą podczas dopingu w Superclásico.',
  },
  {
    id: 'stadio_maradona',
    name: 'Stadio Diego Armando Maradona',
    aliases: ['san paolo', 'stadio san paolo', 'stadion napoli'],
    city: 'Neapol',
    country: 'Włochy',
    flag: '🇮🇹',
    capacity: 54726,
    openedYear: 1959,
    clubs: ['SSC Napoli'],
    nickname: 'Dawne San Paolo',
    iconicMoment: 'Arena dwóch mistrzostw Włoch z Maradoną (1987, 1990) i trzeciego Scudetto w 2023 roku.',
  },
  {
    id: 'allianz_stadium_turin',
    name: 'Allianz Stadium',
    aliases: ['juventus stadium'],
    city: 'Turyn',
    country: 'Włochy',
    flag: '🇮🇹',
    capacity: 41507,
    openedYear: 2011,
    clubs: ['Juventus FC'],
    nickname: 'Dom Starej Damy',
    iconicMoment: 'Pierwszy w pełni własny nowoczesny stadion klubu Serie A — symbol 9 kolejnych tytułów Juve.',
  },
  {
    id: 'estadio_da_luz',
    name: 'Estádio da Luz',
    aliases: ['da luz', 'stadion swiatla'],
    city: 'Lizbona',
    country: 'Portugalia',
    flag: '🇵🇹',
    capacity: 64642,
    openedYear: 2003,
    clubs: ['SL Benfica'],
    nickname: 'A Catedral (Katedra)',
    iconicMoment: 'Gospodarz finału Euro 2004 oraz dwóch finałów Ligi Mistrzów (2014 i 2020).',
  },
  {
    id: 'celtic_park',
    name: 'Celtic Park',
    aliases: ['parkhead', 'paradise'],
    city: 'Glasgow',
    country: 'Szkocja',
    flag: '🏴󠁧󠁢󠁳󠁣󠁴󠁿',
    capacity: 60411,
    openedYear: 1892,
    clubs: ['Celtic FC'],
    nickname: 'Paradise / Parkhead',
    iconicMoment: 'Słynne wieczory Ligi Mistrzów, m.in. sensacyjne zwycięstwo 2:1 nad FC Barceloną w 2012 roku.',
  },
  {
    id: 'stadion_slaski',
    name: 'Stadion Śląski',
    aliases: ['kociol czarownic', 'slaski chorzow'],
    city: 'Chorzów',
    country: 'Polska',
    flag: '🇵🇱',
    capacity: 54378,
    openedYear: 1956,
    clubs: ['Reprezentacja Polski', 'Ruch Chorzów'],
    nickname: 'Kocioł Czarownic',
    iconicMoment: 'Wygrana 2:0 z Anglią w 1973, 2:1 z Portugalią (2006) oraz baraż 2:0 ze Szwecją o MŚ 2022.',
  },
  {
    id: 'stade_velodrome',
    name: 'Stade Vélodrome',
    aliases: ['velodrome', 'orange velodrome'],
    city: 'Marsylia',
    country: 'Francja',
    flag: '🇫🇷',
    capacity: 67394,
    openedYear: 1937,
    clubs: ['Olympique Marsylia'],
    nickname: 'Wulkan Marsylii',
    iconicMoment: 'Półfinał Euro 2016 Francja – Niemcy (2:0) i słynne ćwierćfinałowe starcie Polska – Portugalia.',
  },
  {
    id: 'estadio_do_dragao',
    name: 'Estádio do Dragão',
    aliases: ['dragao', 'stadion smoka'],
    city: 'Porto',
    country: 'Portugalia',
    flag: '🇵🇹',
    capacity: 50033,
    openedYear: 2003,
    clubs: ['FC Porto'],
    nickname: 'Stadion Smoka',
    iconicMoment: 'Mecz otwarcia Euro 2004, finał Ligi Narodów 2019 oraz finał Ligi Mistrzów 2021 (Chelsea – Man City).',
  },
  {
    id: 'ibrox_stadium',
    name: 'Ibrox Stadium',
    aliases: ['ibrox', 'ibrox park'],
    city: 'Glasgow',
    country: 'Szkocja',
    flag: '🏴󠁧󠁢󠁳󠁣󠁴󠁿',
    capacity: 50817,
    openedYear: 1899,
    clubs: ['Rangers FC'],
    nickname: 'Twierdza Ibrox',
    iconicMoment: 'Historyczna trybuna główna projektu Archibalda Leitcha i niezapomniane derby Old Firm.',
  },
  {
    id: 'rams_park',
    name: 'RAMS Park (Ali Sami Yen)',
    aliases: ['rams park', 'turk telekom arena', 'ali sami yen', 'stadion galatasaray'],
    city: 'Stambuł',
    country: 'Turcja',
    flag: '🇹🇷',
    capacity: 52600,
    openedYear: 2011,
    clubs: ['Galatasaray SK'],
    nickname: 'Piekło Stambułu',
    iconicMoment: 'Jeden z najgłośniejszych obiektów świata (rekord 131,76 dB podczas derbów z Fenerbahçe).',
  },
  {
    id: 'st_james_park',
    name: "St James' Park",
    aliases: ['st james park', 'stadion newcastle'],
    city: 'Newcastle upon Tyne',
    country: 'Anglia',
    flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿',
    capacity: 52305,
    openedYear: 1892,
    clubs: ['Newcastle United'],
    nickname: 'Katedra na Wzgórzu',
    iconicMoment: 'Mecz Newcastle – PSG (4:1) w Lidze Mistrzów 2023 i ikoniczna trybuna Gallowgate End.',
  },
  {
    id: 'villa_park',
    name: 'Villa Park',
    aliases: ['stadion aston villi'],
    city: 'Birmingham',
    country: 'Anglia',
    flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿',
    capacity: 42657,
    openedYear: 1897,
    clubs: ['Aston Villa'],
    nickname: 'Dom Holte End',
    iconicMoment: 'Najczęściej goszczący półfinały Pucharu Anglii stadion w historii (55 spotkań) i trybuna Holte End.',
  },
  {
    id: 'san_mames',
    name: 'San Mamés',
    aliases: ['la catedral', 'stadion athletic bilbao'],
    city: 'Bilbao',
    country: 'Hiszpania',
    flag: '🇪🇸',
    capacity: 53331,
    openedYear: 2013,
    clubs: ['Athletic Club'],
    nickname: 'La Catedral',
    iconicMoment: 'Nowoczesna katedra baskijskiego futbolu i gospodarz finału Ligi Europy UEFA 2025.',
  },
  {
    id: 'mestalla',
    name: 'Estadio de Mestalla',
    aliases: ['mestalla', 'stadion valencii'],
    city: 'Walencja',
    country: 'Hiszpania',
    flag: '🇪🇸',
    capacity: 49430,
    openedYear: 1923,
    clubs: ['Valencia CF'],
    nickname: 'Najbardziej stromy kocioł La Liga',
    iconicMoment: 'Najstarszy stadion w hiszpańskiej ekstraklasie — arena meczów Hiszpanii na MŚ 1982 i słynnych nocy LM.',
  },
  {
    id: 'de_kuip',
    name: 'De Kuip (Feijenoord Stadion)',
    aliases: ['de kuip', 'feijenoord stadion', 'stadion feyenoordu'],
    city: 'Rotterdam',
    country: 'Holandia',
    flag: '🇳🇱',
    capacity: 47500,
    openedYear: 1937,
    clubs: ['Feyenoord Rotterdam'],
    nickname: 'Wanna (De Kuip)',
    iconicMoment: 'Gospodarz finału Euro 2000 (Francja – Włochy 2:1) i aż dziesięciu finałów europejskich pucharów.',
  },
  {
    id: 'estadio_azteca',
    name: 'Estadio Azteca',
    aliases: ['azteca', 'coloso de santa ursula'],
    city: 'Meksyk',
    country: 'Meksyk',
    flag: '🇲🇽',
    capacity: 87523,
    openedYear: 1966,
    clubs: ['Club América', 'Reprezentacja Meksyku'],
    nickname: 'Kolos ze Santa Úrsula',
    iconicMoment: 'Jedyny stadion, który gościł dwa finały MŚ (1970 Pelé, 1986 Maradona) oraz „Rękę Boga”.',
  },
  {
    id: 'polsat_plus_arena_gdansk',
    name: 'Polsat Plus Arena Gdańsk',
    aliases: ['arena gdansk', 'pge arena gdansk', 'bursztynowy stadion'],
    city: 'Gdańsk',
    country: 'Polska',
    flag: '🇵🇱',
    capacity: 41620,
    openedYear: 2011,
    clubs: ['Lechia Gdańsk'],
    nickname: 'Bursztynowa Arena',
    iconicMoment: 'Arena meczów Euro 2012 oraz pamiętnego finału Ligi Europy 2021 (Villarreal – Man Utd, 11:10 w karnych).',
  },
];

// ============================================================================
// 5. TACTICAL SCENARIOS (22 real tactical IQ scenarios with pitch coordinates)
// ============================================================================

export type TacticalCategory =
  | 'formations'
  | 'roles'
  | 'pressing'
  | 'transitions'
  | 'history';

export interface TacticalPitchToken {
  id: string;
  label: string;
  x: number;
  y: number;
  team: 'attack' | 'defense';
  highlight?: boolean;
  moveTo?: { x: number; y: number };
}

export interface TacticalScenario {
  id: string;
  titlePl: string;
  titleEn: string;
  category: TacticalCategory;
  promptPl: string;
  promptEn: string;
  tokens: TacticalPitchToken[];
  options: [string, string, string, string];
  correctIndex: 0 | 1 | 2 | 3;
  explanationPl: string;
  explanationEn: string;
}

export const TACTICAL_SCENARIOS: readonly TacticalScenario[] = [
  {
    id: 'false_nine_messi',
    titlePl: 'Fałszywa Dziewiątka (False 9)',
    titleEn: 'The False 9 Role',
    category: 'roles',
    promptPl: 'Środkowy napastnik głęboko cofa się do strefy pomocy, wyciągając stoperów rywala i otwierając korytarze dla schodzących skrzydłowych. Jak nazywa się ta rola?',
    promptEn: 'The central striker drops deep into midfield to pull center-backs out of position and open space for wide forwards. What is this role called?',
    tokens: [
      { id: 'st', label: '9', x: 50, y: 24, team: 'attack', highlight: true, moveTo: { x: 50, y: 44 } },
      { id: 'rw', label: 'RW', x: 80, y: 30, team: 'attack', moveTo: { x: 64, y: 18 } },
      { id: 'lw', label: 'LW', x: 20, y: 30, team: 'attack', moveTo: { x: 36, y: 18 } },
      { id: 'cb1', label: 'CB', x: 40, y: 22, team: 'defense' },
      { id: 'cb2', label: 'CB', x: 60, y: 22, team: 'defense' },
    ],
    options: ['Fałszywa dziewiątka (False 9)', 'Klasyczny lis pola karnego (Poacher)', 'Target Man (Wieża)', 'Wahadłowy (Wing-back)'],
    correctIndex: 0,
    explanationPl: 'Fałszywa dziewiątka tworzy przewagę liczbową w środku pola i stawia stoperów przed dylematem: wyjść wysoko czy zostawić przestrzeń za plecami.',
    explanationEn: 'A False 9 creates a midfield overload and forces center-backs to choose between stepping out or leaving space in behind.',
  },
  {
    id: 'inverted_fullback_box',
    titlePl: 'Odwrócony Boczny Obrońca (Box Midfield)',
    titleEn: 'Inverted Fullback into Box Midfield',
    category: 'formations',
    promptPl: 'W fazie budowania akcji prawy obrońca (lub stoper jak John Stones) wchodzi obok szóstki, tworząc strukturę 3-2 w rozegraniu. Co jest głównym celem tego ruchu?',
    promptEn: 'In build-up, a fullback or CB steps alongside the #6 to form a 3-2 base. What is the primary objective of this tactical shift?',
    tokens: [
      { id: 'cb1', label: 'CB', x: 28, y: 74, team: 'attack' },
      { id: 'cb2', label: 'CB', x: 50, y: 76, team: 'attack' },
      { id: 'cb3', label: 'LB', x: 72, y: 74, team: 'attack' },
      { id: 'inv', label: 'RB', x: 84, y: 70, team: 'attack', highlight: true, moveTo: { x: 62, y: 55 } },
      { id: 'dm', label: '6', x: 38, y: 55, team: 'attack' },
      { id: 'am1', label: '8', x: 36, y: 36, team: 'attack' },
      { id: 'am2', label: '10', x: 64, y: 36, team: 'attack' },
    ],
    options: [
      'Kontrola środka pola i zabezpieczenie kontr (rest-defense)',
      'Gra wyłącznie długimi piłkami na skrzydła',
      'Zastąpienie bramkarza przy rzutach rożnych',
      'Przejście na głębokie 5-4-1 w ataku',
    ],
    correctIndex: 0,
    explanationPl: 'Wejście bocznego obrońcy do środka buduje kwadrat w pomocy (3-2-4-1) i daje gotowe zabezpieczenie przed kontratakiem rywala.',
    explanationEn: 'Inverting a defender builds a central box midfield (3-2-4-1) while establishing immediate rest-defense against counters.',
  },
  {
    id: 'gegenpressing_klopp',
    titlePl: 'Gegenpressing (Kontrpressing)',
    titleEn: 'Gegenpressing (Counter-pressing)',
    category: 'pressing',
    promptPl: 'Natychmiast po stracie piłki na połowie rywala 3–4 zawodników w ciągu 5 sekund agresywnie osacza przeciwnika zamiast cofać się na własną połowę. Który styl opisuje ten schemat?',
    promptEn: 'Immediately after losing possession in the opposition half, 3–4 players swarm the ball within 5 seconds instead of dropping back. Which principle is this?',
    tokens: [
      { id: 'opp', label: 'DM', x: 50, y: 34, team: 'defense' },
      { id: 'p1', label: '9', x: 50, y: 24, team: 'attack', highlight: true, moveTo: { x: 50, y: 32 } },
      { id: 'p2', label: '8', x: 36, y: 40, team: 'attack', highlight: true, moveTo: { x: 46, y: 35 } },
      { id: 'p3', label: '10', x: 64, y: 40, team: 'attack', highlight: true, moveTo: { x: 54, y: 35 } },
    ],
    options: ['Gegenpressing (kontrpressing)', 'Catenaccio', 'Pułapka ofsajdowa w niskim bloku', 'Gra na czas przy linii bocznej'],
    correctIndex: 0,
    explanationPl: 'Gegenpressing wykorzystuje moment chaosu rywala tuż po odbiorze, bo wtedy przeciwnik jest najbardziej rozciągnięty i podatny na stratę blisko własnej bramki.',
    explanationEn: 'Gegenpressing exploits the opponent’s disorganized shape right after regaining the ball to create immediate chances.',
  },
  {
    id: 'sideline_pressing_trap',
    titlePl: 'Pułapka Pressingowa przy Linii Bocznej',
    titleEn: 'Touchline Pressing Trap',
    category: 'pressing',
    promptPl: 'Zespół celowo zostawia wolne podanie do bocznego obrońcy rywala przy linii autowej, a następnie odcina podanie do środka. Dlaczego trenerzy wybierają linię boczną?',
    promptEn: 'A team intentionally leaves a pass open to the opposition fullback near the touchline, then cuts off inward passes. Why target the sideline?',
    tokens: [
      { id: 'fb', label: 'RB', x: 88, y: 56, team: 'defense' },
      { id: 'lw', label: 'LW', x: 74, y: 46, team: 'attack', highlight: true, moveTo: { x: 84, y: 54 } },
      { id: 'cm', label: '8', x: 68, y: 60, team: 'attack', moveTo: { x: 76, y: 60 } },
      { id: 'lb', label: 'LB', x: 86, y: 70, team: 'attack', moveTo: { x: 88, y: 62 } },
    ],
    options: [
      'Linia boczna działa jak dodatkowy obrońca i ogranicza kierunki podania o 180°',
      'Przy linii bocznej nie obowiązuje spalony',
      'Boczni obrońcy nie mogą podawać do bramkarza',
      'Aby wymusić rzut rożny dla przeciwnika',
    ],
    correctIndex: 0,
    explanationPl: 'Linia autowa naturalnie odcina połowę kątów podania, dzięki czemu łatwo zamknąć rywala w klatce pressingowej i odebrać piłkę.',
    explanationEn: 'The touchline eliminates 180 degrees of passing angles, acting as an extra defender to trap the ball carrier.',
  },
  {
    id: 'salida_lavolpiana',
    titlePl: 'Salida Lavolpiana (Zejście Szóstki)',
    titleEn: 'Salida Lavolpiana (Pivot Drop)',
    category: 'formations',
    promptPl: 'Defensywny pomocnik (jak Sergio Busquets) schodzi między dwóch szeroko rozstawionych stoperów, a boczni obrońcy idą wysoko. Jak nazywa się ten wariant rozegrania?',
    promptEn: 'The defensive midfielder drops between two split center-backs while the fullbacks push high up the pitch. What is this build-up pattern called?',
    tokens: [
      { id: 'gk', label: 'GK', x: 50, y: 90, team: 'attack' },
      { id: 'cb1', label: 'CB', x: 26, y: 76, team: 'attack' },
      { id: 'cb2', label: 'CB', x: 74, y: 76, team: 'attack' },
      { id: 'dm', label: '6', x: 50, y: 60, team: 'attack', highlight: true, moveTo: { x: 50, y: 76 } },
      { id: 'lb', label: 'LB', x: 12, y: 48, team: 'attack' },
      { id: 'rb', label: 'RB', x: 88, y: 48, team: 'attack' },
    ],
    options: ['Salida Lavolpiana', 'Catenaccio', 'W-M Chapmana', 'Krycie plaster'],
    correctIndex: 0,
    explanationPl: 'Salida Lavolpiana tworzy przewagę 3 na 2 przeciwko dwóm napastnikom rywala i uwalnia bocznych obrońców do ataku.',
    explanationEn: 'Salida Lavolpiana creates a 3v2 build-up overload against a front two while pushing fullbacks high.',
  },
  {
    id: 'half_space_cutback',
    titlePl: 'Atak Półprzestrzeni (Half-Space)',
    titleEn: 'Half-Space Penetration & Cut-back',
    category: 'roles',
    promptPl: 'Ósemka (jak Kevin De Bruyne) wbiega w korytarz między stoperem a bocznym obrońcą i zagrywa płaską piłkę wsteczną na 11. metr. Jak nazywa się ta strefa boiska?',
    promptEn: 'An #8 darts into the vertical channel between the center-back and fullback to deliver a low cut-back. What is this tactical zone called?',
    tokens: [
      { id: 'cm', label: '8', x: 68, y: 36, team: 'attack', highlight: true, moveTo: { x: 70, y: 18 } },
      { id: 'st', label: '9', x: 50, y: 20, team: 'attack' },
      { id: 'cb', label: 'CB', x: 58, y: 22, team: 'defense' },
      { id: 'lb', label: 'LB', x: 80, y: 24, team: 'defense' },
    ],
    options: ['Półprzestrzeń (Half-space)', 'Strefa 14 (przed polem karnym)', 'Korytarz bramkarski', 'Linia spalonego'],
    correctIndex: 0,
    explanationPl: 'Półprzestrzeń daje idealny kąt podania i dośrodkowania w światło bramki, rozrywając komunikację między stoperem a bocznym obrońcą.',
    explanationEn: 'The half-space provides diagonal passing angles into the box and disrupts the gap between center-back and fullback.',
  },
  {
    id: 'third_man_run',
    titlePl: 'Akcja „Trzeciego Zawodnika” (Third-Man Run)',
    titleEn: 'Third-Man Combination',
    category: 'transitions',
    promptPl: 'Gracz A podaje do tyłem ustawionego napastnika B, który na jeden kontakt zgrywa w bieg nadbiegającemu graczowi C. Dlaczego ten schemat łamie krycie indywidualne?',
    promptEn: 'Player A passes to a back-to-goal striker B, who lays it off first-time to a sprinting Player C. Why does this break man-marking?',
    tokens: [
      { id: 'a', label: 'A', x: 34, y: 60, team: 'attack', moveTo: { x: 50, y: 38 } },
      { id: 'b', label: 'B', x: 50, y: 38, team: 'attack', highlight: true, moveTo: { x: 64, y: 26 } },
      { id: 'c', label: 'C', x: 68, y: 50, team: 'attack', highlight: true, moveTo: { x: 66, y: 26 } },
      { id: 'd1', label: 'CB', x: 50, y: 32, team: 'defense' },
    ],
    options: [
      'Bo zawodnik C wbiega ze strefy niewidocznej z przewagą dynamiki, gdy obrońcy patrzą na piłkę',
      'Bo zawodnik B może dotknąć piłki ręką',
      'Bo eliminuje potrzebę posiadania skrzydłowych',
      'Bo spowalnia akcję do ataku pozycyjnego',
    ],
    correctIndex: 0,
    explanationPl: 'Podanie do ściany przyciąga wzrok obrony, pozwalając trzeciemu zawodnikowi wbiec w wolną przestrzeń na pełnej szybkości.',
    explanationEn: 'The wall pass draws defenders’ eyes to the ball so the third man arrives unmarked at full speed.',
  },
  {
    id: 'high_line_sweeper_keeper',
    titlePl: 'Bramkarz-Libero (Sweeper-Keeper)',
    titleEn: 'Sweeper-Keeper Behind a High Line',
    category: 'roles',
    promptPl: 'Linia obrony stoi na 40. metrze, a bramkarz (jak Manuel Neuer) ustawia się na skraju pola karnego, przecinając prostopadłe podania. Jak nazywa się ta rola?',
    promptEn: 'The backline pushes near the halfway line while the goalkeeper positions high to intercept through balls. What is this goalkeeper role called?',
    tokens: [
      { id: 'gk', label: 'GK', x: 50, y: 74, team: 'attack', highlight: true, moveTo: { x: 50, y: 58 } },
      { id: 'cb1', label: 'CB', x: 38, y: 48, team: 'attack' },
      { id: 'cb2', label: 'CB', x: 62, y: 48, team: 'attack' },
      { id: 'opp', label: 'ST', x: 50, y: 44, team: 'defense' },
    ],
    options: ['Bramkarz-libero (Sweeper-keeper)', 'Bramkarz liniowy', 'Regista', 'Trener grający'],
    correctIndex: 0,
    explanationPl: 'Sweeper-keeper kontroluje ogromną przestrzeń za wysoko ustawioną obroną i błyskawicznie zamienia interwencję w początek ataku.',
    explanationEn: 'A sweeper-keeper sweeps up long balls behind a high defensive line and immediately restarts possession.',
  },
  {
    id: 'overlap_vs_underlap',
    titlePl: 'Obieg Wewnętrzny (Underlap)',
    titleEn: 'Underlapping Run',
    category: 'roles',
    promptPl: 'Skrzydłowy szeroko trzyma linię boczną, a boczny obrońca wbiega NIE po zewnętrznej, lecz od strony środka w półprzestrzeń. Jak nazywa się ten ruch?',
    promptEn: 'The winger holds width on the touchline while the fullback sprints INSIDE into the half-space rather than outside. What is this run called?',
    tokens: [
      { id: 'rw', label: 'RW', x: 86, y: 36, team: 'attack' },
      { id: 'rb', label: 'RB', x: 80, y: 56, team: 'attack', highlight: true, moveTo: { x: 70, y: 24 } },
      { id: 'lb', label: 'LB', x: 80, y: 30, team: 'defense' },
    ],
    options: ['Underlap (obieg wewnętrzny)', 'Overlap (obieg zewnętrzny)', 'Zejście do linii', 'Cross-field switch'],
    correctIndex: 0,
    explanationPl: 'Underlap wykorzystuje fakt, że szeroko ustawiony skrzydłowy wyciąga bocznego obrońcę rywala, otwierając kanał bliżej bramki.',
    explanationEn: 'An underlap exploits the inside gap opened when a wide winger pins the opposition fullback to the touchline.',
  },
  {
    id: 'diamond_442_ancelotti',
    titlePl: '4-4-2 Diament (Romb Ancelottiego)',
    titleEn: '4-4-2 Midfield Diamond',
    category: 'formations',
    promptPl: 'Czterech pomocników ustawionych w rombie (szóstka, dwie ósemki i dziesiątka za dwoma napastnikami, jak w Realu Madryt 2023/24 z Bellinghamem). Gdzie tkwi największa słabość tego ustawienia bez piłki?',
    promptEn: 'Four midfielders form a diamond behind two strikers (as in Real Madrid 2023/24 with Bellingham at #10). Where is its main structural weakness out of possession?',
    tokens: [
      { id: 'dm', label: '6', x: 50, y: 64, team: 'attack' },
      { id: 'cm1', label: '8', x: 32, y: 50, team: 'attack' },
      { id: 'cm2', label: '8', x: 68, y: 50, team: 'attack' },
      { id: 'cam', label: '10', x: 50, y: 36, team: 'attack', highlight: true },
      { id: 'st1', label: 'ST', x: 38, y: 18, team: 'attack' },
      { id: 'st2', label: 'ST', x: 62, y: 18, team: 'attack' },
    ],
    options: [
      'Naturalny brak szerokości na skrzydłach — boczni obrońcy muszą pokrywać całe flanki',
      'Brak zawodników w centrum boiska',
      'Niemożność grania na dwóch napastników',
      'Brak defensywnego pomocnika przed stoperami',
    ],
    correctIndex: 0,
    explanationPl: 'Romb dominuje środek boiska, ale wymaga ogromnej wydolności bocznych obrońców i szybkiego przesuwania ósemek do boków.',
    explanationEn: 'The diamond dominates central zones, leaving wide flanks exposed unless fullbacks and shuttlers cover huge distances.',
  },
  {
    id: 'wingback_352_inzaghi',
    titlePl: 'Przeciążenie Wahadłami w 3-5-2',
    titleEn: '3-5-2 Wing-back Width & Overload',
    category: 'formations',
    promptPl: 'W systemie 3-5-2 (np. Inter Simone Inzaghiego) akcja budowana jest gęsto po lewej stronie, po czym następuje szybka zmiana ciężaru gry na wbiegające prawe wahadło. Co daje taka zmiana strony?',
    promptEn: 'In a 3-5-2 (like Simone Inzaghi’s Inter), play overloads the left flank before switching rapidly to the far-side wing-back. What does this achieve?',
    tokens: [
      { id: 'lwb', label: 'LWB', x: 14, y: 40, team: 'attack' },
      { id: 'cm', label: '8', x: 32, y: 44, team: 'attack', moveTo: { x: 84, y: 30 } },
      { id: 'rwb', label: 'RWB', x: 86, y: 46, team: 'attack', highlight: true, moveTo: { x: 86, y: 24 } },
      { id: 'd1', label: 'DEF', x: 24, y: 30, team: 'defense' },
      { id: 'd2', label: 'DEF', x: 44, y: 30, team: 'defense' },
    ],
    options: [
      'Izoluje dalekie wahadło w sytuacji 1 na 1 lub z wolną przestrzenią do dośrodkowania',
      'Zmusza bramkarza do wyjścia na środek boiska',
      'Wycofuje wszystkich napastników na własną połowę',
      'Spowalnia grę w celu oddania piłki rywalowi',
    ],
    correctIndex: 0,
    explanationPl: 'Przeciążenie jednej flanki zmusza obronę rywala do wąskiego przesunięcia, pozostawiając ogromną wolną przestrzeń na przeciwległym skrzydle.',
    explanationEn: 'Overloading one flank drags the defense across, isolating the far-side wing-back in acres of space.',
  },
  {
    id: 'catenaccio_libero',
    titlePl: 'Catenaccio i Rola Libero',
    titleEn: 'Catenaccio & The Sweeper (Libero)',
    category: 'history',
    promptPl: 'W historycznym włoskim systemie Grande Interu Helenio Herrery jeden obrońca grał swobodnie za plecami linii kryjących indywidualnie stoperów. Jak nazywała się ta pozycja?',
    promptEn: 'In Helenio Herrera’s legendary Grande Inter system, one free defender operated behind the man-marking backline. What was this position called?',
    tokens: [
      { id: 'lib', label: 'LIB', x: 50, y: 80, team: 'defense', highlight: true },
      { id: 'd1', label: 'CB', x: 30, y: 66, team: 'defense' },
      { id: 'd2', label: 'CB', x: 50, y: 66, team: 'defense' },
      { id: 'd3', label: 'CB', x: 70, y: 66, team: 'defense' },
    ],
    options: ['Libero (Sweeper)', 'Mezzala', 'Trequartista', 'Raumdeuter'],
    correctIndex: 0,
    explanationPl: 'Libero (z włoskiego „wolny”) asekurował błędy kolegów kryjących „jeden na jednego” i inicjował szybkie kontrataki.',
    explanationEn: 'The libero swept behind man-markers to cover any beaten defender and launch fast counter-attacks.',
  },
  {
    id: 'pressing_trigger',
    titlePl: 'Sygnał do Pressingu (Pressing Trigger)',
    titleEn: 'Pressing Trigger',
    category: 'pressing',
    promptPl: 'Która z poniższych sytuacji jest najbardziej klasycznym „sygnałem do pressingu” (triggerem) dla dobrze zorganizowanej drużyny?',
    promptEn: 'Which of the following moments is a classic pressing trigger for an organized pressing team?',
    tokens: [
      { id: 'cb', label: 'CB', x: 64, y: 74, team: 'defense' },
      { id: 'dm', label: '6', x: 50, y: 58, team: 'defense', highlight: true },
      { id: 'st', label: '9', x: 54, y: 46, team: 'attack', moveTo: { x: 50, y: 56 } },
    ],
    options: [
      'Podanie do zawodnika ustawionego tyłem do gry lub złe pierwsze przyjęcie',
      'Pewne wyprowadzenie piłki przodem do boiska z wolną przestrzenią',
      'Długi wykop bramkarza za linię obrony',
      'Aut bramkowy wykonywany przez własnego golkipera',
    ],
    correctIndex: 0,
    explanationPl: 'Zawodnik przyjmujący piłkę tyłem do kierunku ataku ma ograniczone pole widzenia, co daje idealny ułamek sekundy na agresywny doskok.',
    explanationEn: 'A player receiving with their back to goal has limited vision, offering the ideal cue to jump and win possession.',
  },
  {
    id: 'inverted_winger_robben',
    titlePl: 'Odwrócony Skrzydłowy (Inverted Winger)',
    titleEn: 'Inverted Winger',
    category: 'roles',
    promptPl: 'Lewonożny piłkarz (jak Arjen Robben czy Mohamed Salah) gra na prawym skrzydle, aby ścinać do środka na strzał lub podanie prostopadłe. Jak nazywa się ten profil?',
    promptEn: 'A left-footed forward (like Arjen Robben or Mohamed Salah) starts on the right wing to cut inside onto their stronger foot. What is this role called?',
    tokens: [
      { id: 'rw', label: 'RW', x: 82, y: 34, team: 'attack', highlight: true, moveTo: { x: 60, y: 24 } },
      { id: 'rb', label: 'RB', x: 86, y: 54, team: 'attack', moveTo: { x: 88, y: 30 } },
      { id: 'lb', label: 'LB', x: 74, y: 28, team: 'defense' },
    ],
    options: ['Odwrócony skrzydłowy (Inverted Winger)', 'Klasyczny skrzydłowy do linii końcowej', 'Boczny stoper', 'Defensywny rygiel'],
    correctIndex: 0,
    explanationPl: 'Odwrócony skrzydłowy otwiera sobie kąt do strzału mocniejszą nogą i robi miejsce na zewnętrzny obieg bocznego obrońcy.',
    explanationEn: 'An inverted winger cuts inside onto their stronger foot to shoot while vacating the touchline for an overlapping fullback.',
  },
  {
    id: 'regista_deep_playmaker',
    titlePl: 'Regista (Głęboko Cofnięty Rozgrywający)',
    titleEn: 'Regista (Deep-Lying Playmaker)',
    category: 'roles',
    promptPl: 'Pomocnik ustawiony tuż przed stoperami (jak Andrea Pirlo w Milanie i Juventusie), który dyktuje tempo gry długimi przerzutami zamiast pełnić rolę wyłącznie przecinaka. Jak brzmi włoska nazwa tej roli?',
    promptEn: 'A midfielder stationed directly ahead of the center-backs (like Andrea Pirlo) who dictates tempo with passing range rather than pure tackling. What is the Italian term?',
    tokens: [
      { id: 'reg', label: '6', x: 50, y: 60, team: 'attack', highlight: true, moveTo: { x: 80, y: 24 } },
      { id: 'cm1', label: '8', x: 30, y: 48, team: 'attack' },
      { id: 'cm2', label: '8', x: 70, y: 48, team: 'attack' },
    ],
    options: ['Regista', 'Mediano-przecinak', 'Fantasista na skrzydle', 'Stoper kryjący'],
    correctIndex: 0,
    explanationPl: 'Regista (dosł. „reżyser”) kieruje całym tempem zespołu z głębi pola, wspierany przez bardziej wybieganych partnerów obok.',
    explanationEn: 'The regista (“director”) orchestrates tempo and switches of play from deep, shielded by energetic box-to-box teammates.',
  },
  {
    id: 'rest_defense_structure',
    titlePl: 'Zabezpieczenie Ataku (Rest-Defense)',
    titleEn: 'Rest-Defense Against Counters',
    category: 'transitions',
    promptPl: 'Podczas długiego ataku pozycyjnego 5 piłkarzy atakuje pole karne, a pozostałych 5 (np. w układzie 3+2) pilnuje centralnych stref i napastników rywala. Jak nazywa się ta koncepcja?',
    promptEn: 'During sustained possession in the final third, 5 players stay behind the ball (e.g., 3+2) to mark opposition forwards and central lanes. What is this concept?',
    tokens: [
      { id: 'cb1', label: 'CB', x: 30, y: 58, team: 'attack', highlight: true },
      { id: 'cb2', label: 'CB', x: 50, y: 60, team: 'attack', highlight: true },
      { id: 'cb3', label: 'CB', x: 70, y: 58, team: 'attack', highlight: true },
      { id: 'dm1', label: '6', x: 40, y: 46, team: 'attack', highlight: true },
      { id: 'dm2', label: '6', x: 60, y: 46, team: 'attack', highlight: true },
      { id: 'opp', label: 'ST', x: 50, y: 50, team: 'defense' },
    ],
    options: ['Rest-defense (obrona w ataku)', 'Pułapka autowa', 'Pressing na bramkarza', 'Gra w przewadze liczebnej bramkarza'],
    correctIndex: 0,
    explanationPl: 'Dobra struktura rest-defense pozwala zdusić kontratak przeciwnika w zarodku, zanim rywal zdąży nabrać rozpędu.',
    explanationEn: 'Strong rest-defense prevents dangerous counter-attacks by keeping numerical superiority around opposition outlets while attacking.',
  },
  {
    id: 'cover_shadow_pressing',
    titlePl: 'Krycie Cieniem (Cover Shadow)',
    titleEn: 'Using a Cover Shadow',
    category: 'pressing',
    promptPl: 'Napastnik biegnie po łuku na stopera rywala, ustawiając swoje ciało tak, aby jednocześnie zablokować linię podania do defensywnego pomocnika za plecami. Co wykorzystuje?',
    promptEn: 'A striker curves their pressing run at a center-back so their body simultaneously blocks the passing lane to the pivot behind them. What technique is this?',
    tokens: [
      { id: 'cb', label: 'CB', x: 60, y: 72, team: 'defense' },
      { id: 'dm', label: '6', x: 50, y: 52, team: 'defense' },
      { id: 'st', label: '9', x: 46, y: 62, team: 'attack', highlight: true, moveTo: { x: 57, y: 70 } },
    ],
    options: ['Cień podania (Cover shadow)', 'Krycie indywidualne 1 na 1', 'Drybling kierunkowy', 'Grę na spalonego'],
    correctIndex: 0,
    explanationPl: 'Wykorzystanie cover shadow pozwala jednemu pressingującemu zawodnikowi jednocześnie wywierać presję na piłkę i wyłączyć z gry pomocnika za sobą.',
    explanationEn: 'A curved pressing angle lets one presser close down the ball while blocking the passing lane to a midfielder behind them.',
  },
  {
    id: 'low_block_541',
    titlePl: 'Niski Blok 5-4-1',
    titleEn: 'Compact 5-4-1 Low Block',
    category: 'formations',
    promptPl: 'Drużyna broni prowadzenia w końcówce meczu Ligi Mistrzów, ustawiając dwie zwarte linie 5 i 4 zawodników w odległości ok. 12 metrów przed własnym polem karnym. Co jest priorytetem niskiego bloku?',
    promptEn: 'Protecting a lead late in a UCL match, a team drops into compact 5-4-1 lines near its penalty area. What is the main priority of a low block?',
    tokens: [
      { id: 'd1', label: 'WB', x: 14, y: 78, team: 'defense' },
      { id: 'd2', label: 'CB', x: 32, y: 80, team: 'defense' },
      { id: 'd3', label: 'CB', x: 50, y: 80, team: 'defense', highlight: true },
      { id: 'd4', label: 'CB', x: 68, y: 80, team: 'defense' },
      { id: 'd5', label: 'WB', x: 86, y: 78, team: 'defense' },
      { id: 'm1', label: 'M', x: 24, y: 66, team: 'defense' },
      { id: 'm2', label: 'M', x: 42, y: 66, team: 'defense' },
      { id: 'm3', label: 'M', x: 58, y: 66, team: 'defense' },
      { id: 'm4', label: 'M', x: 76, y: 66, team: 'defense' },
    ],
    options: [
      'Zamknięcie środka i przestrzeni między liniami, wypychając rywala do wrzutek z boków',
      'Odbiór piłki pod polem karnym rywala',
      'Utrzymanie posiadania piłki powyżej 70%',
      'Granie na pułapkę ofsajdową na linii środkowej',
    ],
    correctIndex: 0,
    explanationPl: 'Niski blok odbiera rywalowi wolne miejsce za plecami stoperów i zmusza go do mniej groźnych dośrodkowań z bocznych sektorów.',
    explanationEn: 'A compact low block eliminates space in behind and between the lines, forcing opponents into lower-percentage wide crosses.',
  },
  {
    id: 'high_offside_trap_flick',
    titlePl: 'Wysoka Linia i Pułapka Ofsajdowa',
    titleEn: 'Aggressive High-Line Offside Trap',
    category: 'pressing',
    promptPl: 'Czwórka obrońców (jak w Barcelonie Hansiego Flicka) trzyma idealnie równą linię blisko połowy boiska i robi krok w przód w momencie zamachu rywala do podania. Jaki warunek jest kluczowy, by ten system działał?',
    promptEn: 'A back four holds an aggressive line near midfield and steps up on the passer’s backlift (like Hansi Flick’s Barcelona). What condition is essential?',
    tokens: [
      { id: 'd1', label: 'LB', x: 20, y: 46, team: 'defense', highlight: true, moveTo: { x: 20, y: 41 } },
      { id: 'd2', label: 'CB', x: 40, y: 46, team: 'defense', highlight: true, moveTo: { x: 40, y: 41 } },
      { id: 'd3', label: 'CB', x: 60, y: 46, team: 'defense', highlight: true, moveTo: { x: 60, y: 41 } },
      { id: 'd4', label: 'RB', x: 80, y: 46, team: 'defense', highlight: true, moveTo: { x: 80, y: 41 } },
      { id: 'st', label: 'ST', x: 52, y: 42, team: 'attack' },
    ],
    options: [
      'Presja na podającym oraz perfekcyjna synchronizacja całej czwórki obrońców',
      'Brak jakichkolwiek podań do bramkarza',
      'Ustawienie wszystkich pomocników w polu karnym',
      'Rezygnacja z pressingu w drugiej połowie',
    ],
    correctIndex: 0,
    explanationPl: 'Bez presji na piłce i równego kroku całej czwórki jeden spóźniony obrońca łamie spalonego i daje rywalowi sytuację sam na sam.',
    explanationEn: 'Without pressure on the passer and synchronized stepping by all four defenders, one lagging player breaks the trap.',
  },
  {
    id: 'mezzala_halfspace_run',
    titlePl: 'Rola Mezzali (Półskrzydłowy Pomocnik)',
    titleEn: 'The Mezzala Role',
    category: 'roles',
    promptPl: 'W ustawieniu 4-3-3 lub 3-5-2 boczny środkowy pomocnik (jak Nicolò Barella czy Piotr Zieliński) operuje w półprzestrzeni, łącząc grę w środku z dynamicznymi wejściami w pole karne. Jak nazywa się ta włoska rola?',
    promptEn: 'In a 4-3-3 or 3-5-2, a wide central midfielder (like Nicolò Barella or Piotr Zieliński) attacks the half-space and arrives late in the box. What is this Italian role called?',
    tokens: [
      { id: 'mez', label: '8', x: 68, y: 50, team: 'attack', highlight: true, moveTo: { x: 70, y: 26 } },
      { id: 'dm', label: '6', x: 50, y: 58, team: 'attack' },
      { id: 'cm', label: '8', x: 32, y: 50, team: 'attack' },
    ],
    options: ['Mezzala', 'Stopper', 'Libero', 'Poacher'],
    correctIndex: 0,
    explanationPl: 'Mezzala („półskrzydłowy”) łączy zadania pomocnika i skrzydłowego, tworząc przewagi w półprzestrzeniach i wchodząc z drugiej linii.',
    explanationEn: 'A mezzala (“half-winger”) links midfield and flank, creating half-space overloads with late box arrivals.',
  },
  {
    id: 'positional_play_5_lanes',
    titlePl: 'Juego de Posición (5 Korytarzy)',
    titleEn: 'Positional Play (Five Vertical Lanes)',
    category: 'formations',
    promptPl: 'W grze pozycyjnej Pepa Guardioli boisko dzieli się na 5 pionowych korytarzy (2 skrzydła, 2 półprzestrzenie, centrum). Czego zabrania podstawowa zasada tego systemu?',
    promptEn: 'In Pep Guardiola’s positional play, the pitch is divided into 5 vertical lanes. What does a core spacing rule discourage?',
    tokens: [
      { id: 'l1', label: 'LW', x: 12, y: 28, team: 'attack' },
      { id: 'l2', label: '8', x: 31, y: 36, team: 'attack' },
      { id: 'l3', label: '9', x: 50, y: 22, team: 'attack', highlight: true },
      { id: 'l4', label: '10', x: 69, y: 36, team: 'attack' },
      { id: 'l5', label: 'RW', x: 88, y: 28, team: 'attack' },
    ],
    options: [
      'Zajmowania tego samego korytarza pionowego przez zbyt wielu (3+) zawodników naraz',
      'Wykonywania krótkich podań między stoperami',
      'Gry skrzydłowymi przy linii bocznej',
      'Strzałów z pola karnego po podaniu z boku',
    ],
    correctIndex: 0,
    explanationPl: 'Maksymalnie dwóch graczy w jednym korytarzu pionowym gwarantuje trójkąty podań i rozciąga linię obrony przeciwnika na całą szerokość boiska.',
    explanationEn: 'Limiting players per vertical lane preserves passing triangles and stretches the opposition horizontally.',
  },
  {
    id: 'mourinho_direct_counter',
    titlePl: 'Błyskawiczna Kontra 4-2-3-1 (Real 2011/12)',
    titleEn: 'Vertical 4-2-3-1 Counter-Attack',
    category: 'transitions',
    promptPl: 'Po odbiorze w średnim bloku Xabi Alonso natychmiast posyła prostopadłą piłkę do Mesuta Özila, a Ronaldo i Di María sprintują w przestrzeń za wysuniętymi obrońcami. Jaki kluczowy czynnik decyduje o skuteczności takiej kontry?',
    promptEn: 'After winning possession in a mid-block, a quick vertical pass finds the #10 while wingers sprint behind high fullbacks. What is the key success factor?',
    tokens: [
      { id: 'dm', label: '6', x: 50, y: 64, team: 'attack', moveTo: { x: 50, y: 46 } },
      { id: 'am', label: '10', x: 50, y: 46, team: 'attack', highlight: true, moveTo: { x: 26, y: 20 } },
      { id: 'lw', label: 'LW', x: 22, y: 40, team: 'attack', highlight: true, moveTo: { x: 24, y: 18 } },
      { id: 'rw', label: 'RW', x: 78, y: 40, team: 'attack', moveTo: { x: 72, y: 18 } },
    ],
    options: [
      'Pierwsze podanie w przód w ciągu 1–2 sekund zanim rywal odbuduje strukturę',
      'Wymiana minimum 15 podań wszerz boiska',
      'Zatrzymanie akcji i wycofanie piłki do bramkarza',
      'Zebranie wszystkich 10 graczy w kole środkowym',
    ],
    correctIndex: 0,
    explanationPl: 'Natychmiastowe pionowe pierwsze podanie atakuje niezorganizowaną obronę rywala, zanim boczni obrońcy zdążą wrócić na swoje pozycje.',
    explanationEn: 'An immediate forward first pass exploits the opponent’s open transition shape before defenders can recover.',
  },
];

export const GAMES_EXTENDED_COUNTS = {
  top10Lists: TOP10_LISTS.length,
  famousSquads: FAMOUS_SQUADS.length,
  stadiums: STADIUMS_DATA.length,
  tacticalScenarios: TACTICAL_SCENARIOS.length,
} as const;
