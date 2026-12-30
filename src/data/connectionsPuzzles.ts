/**
 * Curated (20 verified Polish men's football puzzles) + Dynamic Unlimited
 * Connections (4×4) Puzzle Engine for VeloGoal Games Hub.
 */

import {
  GAMES_PLAYERS,
  playerMatchesCriterion,
  type GamePlayer,
} from './gamesPlayers';
import {
  seededRandom,
  seededShuffle,
  type GameDifficulty,
} from '../utils/gamesEngine';
import { filterPlayersByDifficulty } from '../utils/gamesDifficulty';

export type ConnectionsDifficulty = 'yellow' | 'green' | 'blue' | 'purple';

export interface ConnectionsGroup {
  id: string;
  difficulty: ConnectionsDifficulty;
  titlePl: string;
  titleEn: string;
  players: [string, string, string, string];
}

export interface ConnectionsPuzzle {
  id: string;
  source: 'curated' | 'generated';
  groups: [
    ConnectionsGroup,
    ConnectionsGroup,
    ConnectionsGroup,
    ConnectionsGroup,
  ];
}

export const DIFFICULTY_META: Record<
  ConnectionsDifficulty,
  {
    order: number;
    emoji: string;
    labelPl: string;
    labelEn: string;
    bannerClass: string;
    pillClass: string;
  }
> = {
  yellow: {
    order: 0,
    emoji: '🟨',
    labelPl: 'Łatwy',
    labelEn: 'Easy',
    bannerClass:
      'bg-[#FFB340]/18 dark:bg-[#FFB340]/20 border-[#FFB340]/45 text-[#92400E] dark:text-[#FFD685]',
    pillClass:
      'bg-[#FFB340]/25 text-[#92400E] dark:text-[#FFD685] border-[#FFB340]/40',
  },
  green: {
    order: 1,
    emoji: '🟩',
    labelPl: 'Średni',
    labelEn: 'Medium',
    bannerClass:
      'bg-[#30D158]/16 dark:bg-[#30D158]/18 border-[#30D158]/45 text-[#15803D] dark:text-[#6EE7B7]',
    pillClass:
      'bg-[#30D158]/22 text-[#15803D] dark:text-[#6EE7B7] border-[#30D158]/40',
  },
  blue: {
    order: 2,
    emoji: '🟦',
    labelPl: 'Trudny',
    labelEn: 'Hard',
    bannerClass:
      'bg-[#0A84FF]/16 dark:bg-[#0A84FF]/20 border-[#0A84FF]/45 text-[#0055B3] dark:text-[#7CC4FF]',
    pillClass:
      'bg-[#0A84FF]/22 text-[#0055B3] dark:text-[#7CC4FF] border-[#0A84FF]/40',
  },
  purple: {
    order: 3,
    emoji: '🟪',
    labelPl: 'Ekspert',
    labelEn: 'Expert',
    bannerClass:
      'bg-[#BF5AF2]/16 dark:bg-[#BF5AF2]/20 border-[#BF5AF2]/45 text-[#7E22CE] dark:text-[#E2B4FF]',
    pillClass:
      'bg-[#BF5AF2]/22 text-[#7E22CE] dark:text-[#E2B4FF] border-[#BF5AF2]/40',
  },
};

/**
 * 20 hand-crafted, 100% factual, men's-only football puzzles with zero cross-group overlaps.
 */
export const CURATED_CONNECTIONS_PUZZLES: readonly ConnectionsPuzzle[] = [
  {
    id: 'curated-01',
    source: 'curated',
    groups: [
      {
        id: 'c01-y',
        difficulty: 'yellow',
        titlePl: 'Bramkarze',
        titleEn: 'Goalkeepers',
        players: ['Alisson Becker', 'Thibaut Courtois', 'Jan Oblak', 'Manuel Neuer'],
      },
      {
        id: 'c01-g',
        difficulty: 'green',
        titlePl: 'Polacy w Serie A',
        titleEn: 'Polish Players in Serie A',
        players: ['Piotr Zieliński', 'Arkadiusz Milik', 'Krzysztof Piątek', 'Nicola Zalewski'],
      },
      {
        id: 'c01-b',
        difficulty: 'blue',
        titlePl: 'Koledzy Messiego z Interu Miami',
        titleEn: 'Messi Teammates at Inter Miami',
        players: ['Lionel Messi', 'Luis Suárez', 'Sergio Busquets', 'Jordi Alba'],
      },
      {
        id: 'c01-p',
        difficulty: 'purple',
        titlePl: 'Grali w obu klubach z Mediolanu',
        titleEn: 'Played for Both Milan Clubs',
        players: ['Zlatan Ibrahimović', 'Andrea Pirlo', 'Hakan Çalhanoğlu', 'Clarence Seedorf'],
      },
    ],
  },
  {
    id: 'curated-02',
    source: 'curated',
    groups: [
      {
        id: 'c02-y',
        difficulty: 'yellow',
        titlePl: 'Grali w Barcelonie',
        titleEn: 'Played for FC Barcelona',
        players: ['Pedri', 'Gavi', 'Lamine Yamal', 'Ronald Araújo'],
      },
      {
        id: 'c02-g',
        difficulty: 'green',
        titlePl: 'Brazylijczycy',
        titleEn: 'Brazilian Internationals',
        players: ['Vinícius Júnior', 'Rodrygo', 'Casemiro', 'Marquinhos'],
      },
      {
        id: 'c02-b',
        difficulty: 'blue',
        titlePl: 'Zdobywcy Złotej Piłki',
        titleEn: "Ballon d'Or Winners",
        players: ['Luka Modrić', 'Karim Benzema', 'Rodri', 'Pavel Nedvěd'],
      },
      {
        id: 'c02-p',
        difficulty: 'purple',
        titlePl: 'Strzelili gola w finale Mistrzostw Świata',
        titleEn: 'Scored in a World Cup Final',
        players: ['Kylian Mbappé', 'Ángel Di María', 'Paul Pogba', 'Mario Götze'],
      },
    ],
  },
  {
    id: 'curated-03',
    source: 'curated',
    groups: [
      {
        id: 'c03-y',
        difficulty: 'yellow',
        titlePl: 'Gwiazdy Saudi Pro League',
        titleEn: 'Saudi Pro League Stars',
        players: ['Cristiano Ronaldo', "N'Golo Kanté", 'Riyad Mahrez', 'Aleksandar Mitrović'],
      },
      {
        id: 'c03-g',
        difficulty: 'green',
        titlePl: 'Reprezentanci Anglii',
        titleEn: 'England Internationals',
        players: ['Bukayo Saka', 'Phil Foden', 'Declan Rice', 'Cole Palmer'],
      },
      {
        id: 'c03-b',
        difficulty: 'blue',
        titlePl: 'Grali zarówno w Bayernie, jak i w Barcelonie',
        titleEn: 'Played for Both Bayern & Barcelona',
        players: ['Robert Lewandowski', 'Arturo Vidal', 'Philippe Coutinho', 'Mark van Bommel'],
      },
      {
        id: 'c03-p',
        difficulty: 'purple',
        titlePl: 'Synowie byłych piłkarzy',
        titleEn: 'Sons of Former Footballers',
        players: ['Erling Haaland', 'Marcus Thuram', 'Federico Chiesa', 'Kasper Schmeichel'],
      },
    ],
  },
  {
    id: 'curated-04',
    source: 'curated',
    groups: [
      {
        id: 'c04-y',
        difficulty: 'yellow',
        titlePl: 'Włoscy mistrzowie świata 2006',
        titleEn: 'Italy 2006 World Cup Winners',
        players: ['Gianluigi Buffon', 'Alessandro Del Piero', 'Francesco Totti', 'Fabio Cannavaro'],
      },
      {
        id: 'c04-g',
        difficulty: 'green',
        titlePl: 'Mistrzowie Anglii z Manchesterem City',
        titleEn: 'Premier League Winners with Man City',
        players: ['Kevin De Bruyne', 'Bernardo Silva', 'Rúben Dias', 'Ederson'],
      },
      {
        id: 'c04-b',
        difficulty: 'blue',
        titlePl: 'Napastnicy Borussii Dortmund',
        titleEn: 'Borussia Dortmund Strikers',
        players: ['Pierre-Emerick Aubameyang', 'Alexander Isak', 'Serhou Guirassy', 'Paco Alcácer'],
      },
      {
        id: 'c04-p',
        difficulty: 'purple',
        titlePl: 'Grali w Realu Madryt i w Barcelonie',
        titleEn: 'Played for Both Real Madrid & Barcelona',
        players: ['Luís Figo', 'Ronaldo Nazário', "Samuel Eto'o", 'Michael Laudrup'],
      },
    ],
  },
  {
    id: 'curated-05',
    source: 'curated',
    groups: [
      {
        id: 'c05-y',
        difficulty: 'yellow',
        titlePl: 'Hiszpańscy mistrzowie Europy 2024',
        titleEn: 'Spain UEFA Euro 2024 Winners',
        players: ['Lamine Yamal', 'Nico Williams', 'Dani Olmo', 'Pedri'],
      },
      {
        id: 'c05-g',
        difficulty: 'green',
        titlePl: 'Gwiazdy Arsenalu',
        titleEn: 'Arsenal Stars',
        players: ['Bukayo Saka', 'Martin Ødegaard', 'William Saliba', 'Declan Rice'],
      },
      {
        id: 'c05-b',
        difficulty: 'blue',
        titlePl: 'Mistrzowie Niemiec z Bayernem',
        titleEn: 'Bundesliga Winners with Bayern',
        players: ['Manuel Neuer', 'Joshua Kimmich', 'Thomas Müller', 'Jamal Musiala'],
      },
      {
        id: 'c05-p',
        difficulty: 'purple',
        titlePl: 'Reprezentanci Urugwaju',
        titleEn: 'Uruguay Internationals',
        players: ['Luis Suárez', 'Edinson Cavani', 'Federico Valverde', 'Ronald Araújo'],
      },
    ],
  },
  {
    id: 'curated-06',
    source: 'curated',
    groups: [
      {
        id: 'c06-y',
        difficulty: 'yellow',
        titlePl: 'Legendy Manchesteru United',
        titleEn: 'Manchester United Legends',
        players: ['Wayne Rooney', 'Paul Scholes', 'Ryan Giggs', 'Rio Ferdinand'],
      },
      {
        id: 'c06-g',
        difficulty: 'green',
        titlePl: 'Polscy bramkarze',
        titleEn: 'Polish Goalkeepers',
        players: ['Wojciech Szczęsny', 'Łukasz Fabiański', 'Jerzy Dudek', 'Łukasz Skorupski'],
      },
      {
        id: 'c06-b',
        difficulty: 'blue',
        titlePl: 'Wygrali Ligę Mistrzów z PSG (2025)',
        titleEn: 'Won the Champions League with PSG (2025)',
        players: ['Ousmane Dembélé', 'Achraf Hakimi', 'Vitinha', 'Marquinhos'],
      },
      {
        id: 'c06-p',
        difficulty: 'purple',
        titlePl: 'Reprezentanci Holandii',
        titleEn: 'Netherlands Internationals',
        players: ['Virgil van Dijk', 'Frenkie de Jong', 'Wesley Sneijder', 'Arjen Robben'],
      },
    ],
  },
  {
    id: 'curated-07',
    source: 'curated',
    groups: [
      {
        id: 'c07-y',
        difficulty: 'yellow',
        titlePl: 'Wygrali Ligę Mistrzów z Chelsea',
        titleEn: 'Won the Champions League with Chelsea',
        players: ['Didier Drogba', 'John Terry', 'Petr Čech', 'Frank Lampard'],
      },
      {
        id: 'c07-g',
        difficulty: 'green',
        titlePl: 'Argentyńscy mistrzowie świata 2022',
        titleEn: 'Argentina 2022 World Cup Winners',
        players: ['Lautaro Martínez', 'Julián Álvarez', 'Alexis Mac Allister', 'Emiliano Martínez'],
      },
      {
        id: 'c07-b',
        difficulty: 'blue',
        titlePl: 'Reprezentanci Chorwacji',
        titleEn: 'Croatia Internationals',
        players: ['Luka Modrić', 'Joško Gvardiol', 'Ivan Perišić', 'Ivan Rakitić'],
      },
      {
        id: 'c07-p',
        difficulty: 'purple',
        titlePl: 'Gwiazdy i legendy Juventusu',
        titleEn: 'Juventus Stars & Legends',
        players: ['Alessandro Del Piero', 'Giorgio Chiellini', 'Pavel Nedvěd', 'Dušan Vlahović'],
      },
    ],
  },
  {
    id: 'curated-08',
    source: 'curated',
    groups: [
      {
        id: 'c08-y',
        difficulty: 'yellow',
        titlePl: 'Wygrali Ligę Mistrzów z Liverpoolem',
        titleEn: 'Won the Champions League with Liverpool',
        players: ['Mohamed Salah', 'Virgil van Dijk', 'Alisson Becker', 'Steven Gerrard'],
      },
      {
        id: 'c08-g',
        difficulty: 'green',
        titlePl: 'Gwiazdy Atlético Madryt',
        titleEn: 'Atlético Madrid Stars',
        players: ['Antoine Griezmann', 'Jan Oblak', 'Fernando Torres', 'Radamel Falcao'],
      },
      {
        id: 'c08-b',
        difficulty: 'blue',
        titlePl: 'Reprezentanci Belgii',
        titleEn: 'Belgium Internationals',
        players: ['Eden Hazard', 'Romelu Lukaku', 'Vincent Kompany', 'Kevin De Bruyne'],
      },
      {
        id: 'c08-p',
        difficulty: 'purple',
        titlePl: 'Polscy obrońcy',
        titleEn: 'Polish Defenders',
        players: ['Łukasz Piszczek', 'Kamil Glik', 'Matty Cash', 'Jakub Kiwior'],
      },
    ],
  },
  {
    id: 'curated-09',
    source: 'curated',
    groups: [
      {
        id: 'c09-y',
        difficulty: 'yellow',
        titlePl: 'Wygrali Ligę Mistrzów z Realem Madryt',
        titleEn: 'Won the Champions League with Real Madrid',
        players: ['Toni Kroos', 'Dani Carvajal', 'Federico Valverde', 'Eduardo Camavinga'],
      },
      {
        id: 'c09-g',
        difficulty: 'green',
        titlePl: 'Gwiazdy Tottenhamu',
        titleEn: 'Tottenham Hotspur Stars',
        players: ['Harry Kane', 'Son Heung-min', 'Hugo Lloris', 'Dele Alli'],
      },
      {
        id: 'c09-b',
        difficulty: 'blue',
        titlePl: 'Gwiazdy z Afryki',
        titleEn: 'African Football Stars',
        players: ['Sadio Mané', 'Mohamed Salah', 'Riyad Mahrez', 'Victor Osimhen'],
      },
      {
        id: 'c09-p',
        difficulty: 'purple',
        titlePl: 'Grali w obu klubach z Manchesteru',
        titleEn: 'Played for Both Manchester Clubs',
        players: ['Carlos Tévez', 'Peter Schmeichel', 'Andy Cole', 'Owen Hargreaves'],
      },
    ],
  },
  {
    id: 'curated-10',
    source: 'curated',
    groups: [
      {
        id: 'c10-y',
        difficulty: 'yellow',
        titlePl: 'Wygrali Ligę Mistrzów z Barceloną',
        titleEn: 'Won the Champions League with Barcelona',
        players: ['Xavi Hernández', 'Andrés Iniesta', 'Carles Puyol', 'Sergio Busquets'],
      },
      {
        id: 'c10-g',
        difficulty: 'green',
        titlePl: 'Reprezentanci Portugalii',
        titleEn: 'Portugal Internationals',
        players: ['Bruno Fernandes', 'Bernardo Silva', 'Rúben Dias', 'Rafael Leão'],
      },
      {
        id: 'c10-b',
        difficulty: 'blue',
        titlePl: 'Niemieccy mistrzowie świata 2014',
        titleEn: 'Germany 2014 World Cup Winners',
        players: ['Manuel Neuer', 'Philipp Lahm', 'Bastian Schweinsteiger', 'Mats Hummels'],
      },
      {
        id: 'c10-p',
        difficulty: 'purple',
        titlePl: 'Grali zarówno w Arsenalu, jak i w Chelsea',
        titleEn: 'Played for Both Arsenal & Chelsea',
        players: ['Ashley Cole', 'Olivier Giroud', 'Kai Havertz', 'Petr Čech'],
      },
    ],
  },
  {
    id: 'curated-11',
    source: 'curated',
    groups: [
      {
        id: 'c11-y',
        difficulty: 'yellow',
        titlePl: 'Grali w SSC Napoli',
        titleEn: 'Played for SSC Napoli',
        players: ['Piotr Zieliński', 'Victor Osimhen', 'Chwicza Kwaracchelia', 'Scott McTominay'],
      },
      {
        id: 'c11-g',
        difficulty: 'green',
        titlePl: 'Francuscy mistrzowie świata 2018',
        titleEn: 'France 2018 World Cup Winners',
        players: ['Kylian Mbappé', 'Antoine Griezmann', "N'Golo Kanté", 'Hugo Lloris'],
      },
      {
        id: 'c11-b',
        difficulty: 'blue',
        titlePl: 'Gwiazdy ze Skandynawii',
        titleEn: 'Scandinavian Stars',
        players: ['Erling Haaland', 'Martin Ødegaard', 'Alexander Isak', 'Christian Eriksen'],
      },
      {
        id: 'c11-p',
        difficulty: 'purple',
        titlePl: 'Brazylijscy zdobywcy Złotej Piłki',
        titleEn: "Brazilian Ballon d'Or Winners",
        players: ['Ronaldinho', 'Ronaldo Nazário', 'Kaká', 'Rivaldo'],
      },
    ],
  },
  {
    id: 'curated-12',
    source: 'curated',
    groups: [
      {
        id: 'c12-y',
        difficulty: 'yellow',
        titlePl: 'Polacy w Premier League',
        titleEn: 'Polish Players in the Premier League',
        players: ['Matty Cash', 'Jan Bednarek', 'Jakub Kiwior', 'Łukasz Fabiański'],
      },
      {
        id: 'c12-g',
        difficulty: 'green',
        titlePl: 'Grali w Benfice Lizbona',
        titleEn: 'Played for SL Benfica',
        players: ['Rúben Dias', 'Ederson', 'Enzo Fernández', 'Jan Oblak'],
      },
      {
        id: 'c12-b',
        difficulty: 'blue',
        titlePl: 'Mistrzowie Włoch z Interem',
        titleEn: 'Serie A Winners with Inter Milan',
        players: ['Lautaro Martínez', 'Nicolò Barella', 'Alessandro Bastoni', 'Marcus Thuram'],
      },
      {
        id: 'c12-p',
        difficulty: 'purple',
        titlePl: 'Grali w Liverpoolu i w Realu Madryt',
        titleEn: 'Played for Both Liverpool & Real Madrid',
        players: ['Xabi Alonso', 'Michael Owen', 'Steve McManaman', 'Trent Alexander-Arnold'],
      },
    ],
  },
  {
    id: 'curated-13',
    source: 'curated',
    groups: [
      {
        id: 'c13-y',
        difficulty: 'yellow',
        titlePl: 'Grali w Bayernie Monachium',
        titleEn: 'Played for Bayern Munich',
        players: ['Franck Ribéry', 'Arjen Robben', 'Harry Kane', 'Alphonso Davies'],
      },
      {
        id: 'c13-g',
        difficulty: 'green',
        titlePl: 'Grali w AS Romie',
        titleEn: 'Played for AS Roma',
        players: ['Francesco Totti', 'Daniele De Rossi', 'Edin Džeko', 'Nicola Zalewski'],
      },
      {
        id: 'c13-b',
        difficulty: 'blue',
        titlePl: 'Reprezentanci Kolumbii',
        titleEn: 'Colombia Internationals',
        players: ['Radamel Falcao', 'Luis Díaz', 'Juan Cuadrado', 'Davinson Sánchez'],
      },
      {
        id: 'c13-p',
        difficulty: 'purple',
        titlePl: 'Zwycięzcy Copa América',
        titleEn: 'Copa América Winners',
        players: ['Lionel Messi', 'Ángel Di María', 'Alexis Sánchez', 'Luis Suárez'],
      },
    ],
  },
  {
    id: 'curated-14',
    source: 'curated',
    groups: [
      {
        id: 'c14-y',
        difficulty: 'yellow',
        titlePl: 'Mistrzowie Niemiec z Bayerem Leverkusen',
        titleEn: 'Bundesliga Winners with Bayer Leverkusen',
        players: ['Florian Wirtz', 'Granit Xhaka', 'Alejandro Grimaldo', 'Jonathan Tah'],
      },
      {
        id: 'c14-g',
        difficulty: 'green',
        titlePl: 'Wygrali Ligę Mistrzów z AC Milanem',
        titleEn: 'Won the Champions League with AC Milan',
        players: ['Paolo Maldini', 'Alessandro Nesta', 'Andrij Szewczenko', 'Cafu'],
      },
      {
        id: 'c14-b',
        difficulty: 'blue',
        titlePl: 'Grali w Manchesterze United',
        titleEn: 'Played for Manchester United',
        players: ['Bruno Fernandes', 'Marcus Rashford', 'Nemanja Vidić', 'Casemiro'],
      },
      {
        id: 'c14-p',
        difficulty: 'purple',
        titlePl: 'Gwiazdy występujące w MLS',
        titleEn: 'European Stars Who Played in MLS',
        players: ['Marco Reus', 'Olivier Giroud', 'Hugo Lloris', 'Lorenzo Insigne'],
      },
    ],
  },
  {
    id: 'curated-15',
    source: 'curated',
    groups: [
      {
        id: 'c15-y',
        difficulty: 'yellow',
        titlePl: 'Grali w Paris Saint-Germain',
        titleEn: 'Played for Paris Saint-Germain',
        players: ['Neymar Jr.', 'Marquinhos', 'Bradley Barcola', 'Désiré Doué'],
      },
      {
        id: 'c15-g',
        difficulty: 'green',
        titlePl: 'Reprezentanci Turcji',
        titleEn: 'Turkey Internationals',
        players: ['Hakan Çalhanoğlu', 'Arda Güler', 'Kenan Yıldız', 'Burak Yılmaz'],
      },
      {
        id: 'c15-b',
        difficulty: 'blue',
        titlePl: 'Grali w Borussii Dortmund',
        titleEn: 'Played for Borussia Dortmund',
        players: ['Marco Reus', 'Julian Brandt', 'Łukasz Piszczek', 'Mats Hummels'],
      },
      {
        id: 'c15-p',
        difficulty: 'purple',
        titlePl: 'Angielscy pomocnicy',
        titleEn: 'English Midfielders',
        players: ['Steven Gerrard', 'Frank Lampard', 'Declan Rice', 'Phil Foden'],
      },
    ],
  },
  {
    id: 'curated-16',
    source: 'curated',
    groups: [
      {
        id: 'c16-y',
        difficulty: 'yellow',
        titlePl: 'Królowie strzelców Premier League',
        titleEn: 'Premier League Golden Boot Winners',
        players: ['Mohamed Salah', 'Erling Haaland', 'Harry Kane', 'Son Heung-min'],
      },
      {
        id: 'c16-g',
        difficulty: 'green',
        titlePl: 'Polscy pomocnicy',
        titleEn: 'Polish Midfielders',
        players: ['Piotr Zieliński', 'Grzegorz Krychowiak', 'Sebastian Szymański', 'Jakub Moder'],
      },
      {
        id: 'c16-b',
        difficulty: 'blue',
        titlePl: 'Hiszpańscy mistrzowie świata 2010',
        titleEn: 'Spain 2010 World Cup Winners',
        players: ['Iker Casillas', 'Sergio Ramos', 'David Villa', 'Xabi Alonso'],
      },
      {
        id: 'c16-p',
        difficulty: 'purple',
        titlePl: 'Grali w Juventusie i w Realu Madryt',
        titleEn: 'Played for Both Juventus & Real Madrid',
        players: ['Zinedine Zidane', 'Fabio Cannavaro', 'Gonzalo Higuaín', 'Ángel Di María'],
      },
    ],
  },
  {
    id: 'curated-17',
    source: 'curated',
    groups: [
      {
        id: 'c17-y',
        difficulty: 'yellow',
        titlePl: 'Grali w Sportingu CP',
        titleEn: 'Played for Sporting CP',
        players: ['Cristiano Ronaldo', 'Bruno Fernandes', 'Rafael Leão', 'Viktor Gyökeres'],
      },
      {
        id: 'c17-g',
        difficulty: 'green',
        titlePl: 'Reprezentanci Niemiec',
        titleEn: 'Germany Internationals',
        players: ['Jamal Musiala', 'Florian Wirtz', 'Joshua Kimmich', 'Antonio Rüdiger'],
      },
      {
        id: 'c17-b',
        difficulty: 'blue',
        titlePl: 'Mistrzowie Anglii z Leicester (2016)',
        titleEn: 'Leicester City 2016 Title Winners',
        players: ['Jamie Vardy', 'Riyad Mahrez', "N'Golo Kanté", 'Kasper Schmeichel'],
      },
      {
        id: 'c17-p',
        difficulty: 'purple',
        titlePl: 'Grali w Arsenalu i w Manchesterze United',
        titleEn: 'Played for Both Arsenal & Man United',
        players: ['Robin van Persie', 'Alexis Sánchez', 'Henrikh Mkhitaryan', 'Danny Welbeck'],
      },
    ],
  },
  {
    id: 'curated-18',
    source: 'curated',
    groups: [
      {
        id: 'c18-y',
        difficulty: 'yellow',
        titlePl: 'Wygrali Ligę Mistrzów z Realem Madryt',
        titleEn: 'Won the Champions League with Real Madrid',
        players: ['Vinícius Júnior', 'Rodrygo', 'Jude Bellingham', 'Marcelo'],
      },
      {
        id: 'c18-g',
        difficulty: 'green',
        titlePl: 'Polacy w lidze tureckiej (Süper Lig)',
        titleEn: 'Polish Players in the Turkish Süper Lig',
        players: ['Krzysztof Piątek', 'Sebastian Szymański', 'Przemysław Frankowski', 'Kamil Grosicki'],
      },
      {
        id: 'c18-b',
        difficulty: 'blue',
        titlePl: 'Reprezentanci Holandii',
        titleEn: 'Netherlands Internationals',
        players: ['Cody Gakpo', 'Xavi Simons', 'Virgil van Dijk', 'Matthijs de Ligt'],
      },
      {
        id: 'c18-p',
        difficulty: 'purple',
        titlePl: 'Francuskie gwiazdy Arsenalu',
        titleEn: 'French Stars of Arsenal',
        players: ['Thierry Henry', 'Robert Pirès', 'Patrick Vieira', 'William Saliba'],
      },
    ],
  },
  {
    id: 'curated-19',
    source: 'curated',
    groups: [
      {
        id: 'c19-y',
        difficulty: 'yellow',
        titlePl: 'Brazylijscy obrońcy',
        titleEn: 'Brazilian Defenders',
        players: ['Cafu', 'Roberto Carlos', 'Marcelo', 'Dani Alves'],
      },
      {
        id: 'c19-g',
        difficulty: 'green',
        titlePl: 'Grali w Lechu Poznań',
        titleEn: 'Played for Lech Poznań',
        players: ['Robert Lewandowski', 'Jan Bednarek', 'Jakub Moder', 'Łukasz Fabiański'],
      },
      {
        id: 'c19-b',
        difficulty: 'blue',
        titlePl: 'Angielscy napastnicy',
        titleEn: 'English Strikers',
        players: ['Wayne Rooney', 'Harry Kane', 'Marcus Rashford', 'Jamie Vardy'],
      },
      {
        id: 'c19-p',
        difficulty: 'purple',
        titlePl: 'Grali w Chelsea i w AC Milanie',
        titleEn: 'Played for Both Chelsea & AC Milan',
        players: ['Andrij Szewczenko', 'Christian Pulisic', 'Olivier Giroud', 'Hernán Crespo'],
      },
    ],
  },
  {
    id: 'curated-20',
    source: 'curated',
    groups: [
      {
        id: 'c20-y',
        difficulty: 'yellow',
        titlePl: 'Grali w Liverpoolu',
        titleEn: 'Played for Liverpool FC',
        players: ['Steven Gerrard', 'Trent Alexander-Arnold', 'Dominik Szoboszlai', 'Luis Díaz'],
      },
      {
        id: 'c20-g',
        difficulty: 'green',
        titlePl: 'Włoscy obrońcy',
        titleEn: 'Italian Defenders',
        players: ['Paolo Maldini', 'Alessandro Nesta', 'Giorgio Chiellini', 'Alessandro Bastoni'],
      },
      {
        id: 'c20-b',
        difficulty: 'blue',
        titlePl: 'Francuskie gwiazdy ataku',
        titleEn: 'French Attacking Stars',
        players: ['Thierry Henry', 'Franck Ribéry', 'Karim Benzema', 'Antoine Griezmann'],
      },
      {
        id: 'c20-p',
        difficulty: 'purple',
        titlePl: 'Grali w PSG i w Barcelonie',
        titleEn: 'Played for Both PSG & Barcelona',
        players: ['Lionel Messi', 'Neymar Jr.', 'Zlatan Ibrahimović', 'Ronaldinho'],
      },
    ],
  },
] as const;

interface DynamicTraitRule {
  id: string;
  difficulty: ConnectionsDifficulty;
  titlePl: string;
  titleEn: string;
  matches: (player: GamePlayer) => boolean;
}

const DYNAMIC_TRAIT_RULES: readonly DynamicTraitRule[] = [
  // Yellow (Easy)
  {
    id: 'y_gk',
    difficulty: 'yellow',
    titlePl: 'Bramkarze',
    titleEn: 'Goalkeepers',
    matches: (p) => p.position === 'GK',
  },
  {
    id: 'y_real',
    difficulty: 'yellow',
    titlePl: 'Grali w Realu Madryt',
    titleEn: 'Played for Real Madrid',
    matches: (p) => p.clubs.includes('real_madrid'),
  },
  {
    id: 'y_barca',
    difficulty: 'yellow',
    titlePl: 'Grali w Barcelonie',
    titleEn: 'Played for Barcelona',
    matches: (p) => p.clubs.includes('barcelona'),
  },
  {
    id: 'y_bayern',
    difficulty: 'yellow',
    titlePl: 'Grali w Bayernie Monachium',
    titleEn: 'Played for Bayern Munich',
    matches: (p) => p.clubs.includes('bayern'),
  },
  {
    id: 'y_pl_nat',
    difficulty: 'yellow',
    titlePl: 'Reprezentanci Polski',
    titleEn: 'Poland Internationals',
    matches: (p) => p.nationality.code === 'PL',
  },
  {
    id: 'y_br_nat',
    difficulty: 'yellow',
    titlePl: 'Brazylijczycy',
    titleEn: 'Brazilian Players',
    matches: (p) => p.nationality.code === 'BR',
  },
  {
    id: 'y_fr_nat',
    difficulty: 'yellow',
    titlePl: 'Francuzi',
    titleEn: 'French Players',
    matches: (p) => p.nationality.code === 'FR',
  },
  {
    id: 'y_en_nat',
    difficulty: 'yellow',
    titlePl: 'Anglicy',
    titleEn: 'English Players',
    matches: (p) => p.nationality.code === 'EN',
  },

  // Green (Medium)
  {
    id: 'g_arsenal',
    difficulty: 'green',
    titlePl: 'Grali w Arsenalu',
    titleEn: 'Played for Arsenal',
    matches: (p) => p.clubs.includes('arsenal'),
  },
  {
    id: 'g_chelsea',
    difficulty: 'green',
    titlePl: 'Grali w Chelsea',
    titleEn: 'Played for Chelsea',
    matches: (p) => p.clubs.includes('chelsea'),
  },
  {
    id: 'g_liverpool',
    difficulty: 'green',
    titlePl: 'Grali w Liverpoolu',
    titleEn: 'Played for Liverpool',
    matches: (p) => p.clubs.includes('liverpool'),
  },
  {
    id: 'g_man_city',
    difficulty: 'green',
    titlePl: 'Grali w Manchesterze City',
    titleEn: 'Played for Manchester City',
    matches: (p) => p.clubs.includes('man_city'),
  },
  {
    id: 'g_man_utd',
    difficulty: 'green',
    titlePl: 'Grali w Manchesterze United',
    titleEn: 'Played for Manchester United',
    matches: (p) => p.clubs.includes('man_utd'),
  },
  {
    id: 'g_dortmund',
    difficulty: 'green',
    titlePl: 'Grali w Borussii Dortmund',
    titleEn: 'Played for Borussia Dortmund',
    matches: (p) => p.clubs.includes('dortmund'),
  },
  {
    id: 'g_juve',
    difficulty: 'green',
    titlePl: 'Grali w Juventusie',
    titleEn: 'Played for Juventus',
    matches: (p) => p.clubs.includes('juventus'),
  },
  {
    id: 'g_inter',
    difficulty: 'green',
    titlePl: 'Grali w Interze Mediolan',
    titleEn: 'Played for Inter Milan',
    matches: (p) => p.clubs.includes('inter'),
  },
  {
    id: 'g_ac_milan',
    difficulty: 'green',
    titlePl: 'Grali w AC Milanie',
    titleEn: 'Played for AC Milan',
    matches: (p) => p.clubs.includes('ac_milan'),
  },
  {
    id: 'g_psg',
    difficulty: 'green',
    titlePl: 'Grali w PSG',
    titleEn: 'Played for PSG',
    matches: (p) => p.clubs.includes('psg'),
  },
  {
    id: 'g_pl_serie_a',
    difficulty: 'green',
    titlePl: 'Polacy w klubach Serie A',
    titleEn: 'Polish Players in Serie A Clubs',
    matches: (p) =>
      playerMatchesCriterion(p, { type: 'nation', value: 'PL' }) &&
      playerMatchesCriterion(p, { type: 'league', value: 'Serie A' }),
  },

  // Blue (Hard)
  {
    id: 'b_ballon',
    difficulty: 'blue',
    titlePl: 'Zdobywcy Złotej Piłki',
    titleEn: "Ballon d'Or Winners",
    matches: (p) => playerMatchesCriterion(p, { type: 'trophy', value: 'ballon_dor' }),
  },
  {
    id: 'b_saudi',
    difficulty: 'blue',
    titlePl: 'Występowali w Saudi Pro League',
    titleEn: 'Played in the Saudi Pro League',
    matches: (p) => playerMatchesCriterion(p, { type: 'league', value: 'Saudi Pro League' }),
  },
  {
    id: 'b_mls',
    difficulty: 'blue',
    titlePl: 'Występowali w MLS',
    titleEn: 'Played in MLS',
    matches: (p) => playerMatchesCriterion(p, { type: 'league', value: 'MLS' }),
  },
  {
    id: 'b_world_cup',
    difficulty: 'blue',
    titlePl: 'Mistrzowie Świata',
    titleEn: 'FIFA World Cup Winners',
    matches: (p) => p.trophies.includes('world_cup'),
  },
  {
    id: 'b_euro',
    difficulty: 'blue',
    titlePl: 'Mistrzowie Europy (UEFA Euro)',
    titleEn: 'UEFA Euro Champions',
    matches: (p) => p.trophies.includes('euro'),
  },
  {
    id: 'b_copa',
    difficulty: 'blue',
    titlePl: 'Zwycięzcy Copa América',
    titleEn: 'Copa América Winners',
    matches: (p) => p.trophies.includes('copa_america'),
  },
  {
    id: 'b_ajax',
    difficulty: 'blue',
    titlePl: 'Grali w Ajaksie Amsterdam',
    titleEn: 'Played for AFC Ajax',
    matches: (p) => p.clubs.includes('ajax'),
  },
  {
    id: 'b_benfica',
    difficulty: 'blue',
    titlePl: 'Grali w Benfice Lizbona',
    titleEn: 'Played for SL Benfica',
    matches: (p) => p.clubs.includes('benfica'),
  },

  // Purple (Expert)
  {
    id: 'p_both_milan',
    difficulty: 'purple',
    titlePl: 'Grali w obu klubach z Mediolanu',
    titleEn: 'Played for Both Milan Clubs',
    matches: (p) => p.clubs.includes('ac_milan') && p.clubs.includes('inter'),
  },
  {
    id: 'p_psg_barca',
    difficulty: 'purple',
    titlePl: 'Grali w PSG i w Barcelonie',
    titleEn: 'Played for Both PSG & Barcelona',
    matches: (p) => p.clubs.includes('psg') && p.clubs.includes('barcelona'),
  },
  {
    id: 'p_real_juve',
    difficulty: 'purple',
    titlePl: 'Grali w Realu Madryt i Juventusie',
    titleEn: 'Played for Both Real Madrid & Juventus',
    matches: (p) => p.clubs.includes('real_madrid') && p.clubs.includes('juventus'),
  },
  {
    id: 'p_chelsea_arsenal',
    difficulty: 'purple',
    titlePl: 'Grali w Arsenalu i w Chelsea',
    titleEn: 'Played for Both Arsenal & Chelsea',
    matches: (p) => p.clubs.includes('arsenal') && p.clubs.includes('chelsea'),
  },
  {
    id: 'p_goals_350',
    difficulty: 'purple',
    titlePl: 'Ponad 350 goli w karierze',
    titleEn: 'Over 350 Career Goals',
    matches: (p) => p.careerGoalsApprox >= 350,
  },
  {
    id: 'p_caps_140',
    difficulty: 'purple',
    titlePl: 'Ponad 140 meczów w reprezentacji',
    titleEn: 'Over 140 International Caps',
    matches: (p) => p.intlCapsApprox >= 140,
  },
  {
    id: 'p_gen_2002',
    difficulty: 'purple',
    titlePl: 'Rocznik 2002 lub młodsi',
    titleEn: 'Born in 2002 or Later',
    matches: (p) => p.birthYear >= 2002,
  },
  {
    id: 'p_ucl_and_wc',
    difficulty: 'purple',
    titlePl: 'Wygrali Ligę Mistrzów i Mundial',
    titleEn: 'Won Both Champions League & World Cup',
    matches: (p) => p.trophies.includes('ucl') && p.trophies.includes('world_cup'),
  },
];

function getDayIndexFromDateKey(dateKey: string): number {
  const [y, m, d] = dateKey.split('-').map((v) => Number.parseInt(v, 10));
  if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d)) return 0;
  const epochDay = Math.floor(Date.UTC(y, m - 1, d) / 86_400_000);
  const baseDay = Math.floor(Date.UTC(2026, 0, 1) / 86_400_000);
  return Math.abs(epochDay - baseDay);
}

/**
 * Returns today's deterministic hand-crafted Daily Connections puzzle (distinct offset per difficulty).
 */
export function getDailyConnectionsPuzzle(
  todayKey: string,
  difficulty: GameDifficulty = 'medium'
): ConnectionsPuzzle {
  const offset = difficulty === 'easy' ? 7 : difficulty === 'hard' ? 13 : 0;
  const idx =
    (getDayIndexFromDateKey(todayKey) + offset) %
    CURATED_CONNECTIONS_PUZZLES.length;
  return CURATED_CONNECTIONS_PUZZLES[idx];
}

/**
 * Generates a mathematically disjoint (zero cross-group overlap) Unlimited
 * Connections 4×4 puzzle from the verified database, shaped by difficulty.
 */
export function generateUnlimitedConnectionsPuzzle(
  seed: string,
  difficulty: GameDifficulty = 'medium'
): ConnectionsPuzzle {
  const rng = seededRandom(`${seed}:${difficulty}`);
  const diffPlayers = filterPlayersByDifficulty(GAMES_PLAYERS, difficulty);
  const candidatePlayers = diffPlayers.length >= 60 ? diffPlayers : GAMES_PLAYERS;
  const byTier: Record<ConnectionsDifficulty, DynamicTraitRule[]> = {
    yellow: DYNAMIC_TRAIT_RULES.filter((r) => r.difficulty === 'yellow'),
    green: DYNAMIC_TRAIT_RULES.filter((r) => r.difficulty === 'green'),
    blue: DYNAMIC_TRAIT_RULES.filter((r) => r.difficulty === 'blue'),
    purple: DYNAMIC_TRAIT_RULES.filter((r) => r.difficulty === 'purple'),
  };

  for (let attempt = 0; attempt < 240; attempt += 1) {
    const pickedRules: [
      DynamicTraitRule,
      DynamicTraitRule,
      DynamicTraitRule,
      DynamicTraitRule,
    ] = [
      byTier.yellow[Math.floor(rng() * byTier.yellow.length)],
      byTier.green[Math.floor(rng() * byTier.green.length)],
      byTier.blue[Math.floor(rng() * byTier.blue.length)],
      byTier.purple[Math.floor(rng() * byTier.purple.length)],
    ];

    // Strictly exclusive pools: every player matches ONLY their own group's rule
    const sourcePlayers = attempt < 150 ? candidatePlayers : GAMES_PLAYERS;
    const exclusivePools: GamePlayer[][] = pickedRules.map((rule, idx) =>
      sourcePlayers.filter(
        (player) =>
          rule.matches(player) &&
          pickedRules.every((other, j) => j === idx || !other.matches(player))
      )
    );

    if (exclusivePools.every((pool) => pool.length >= 4)) {
      const groups = pickedRules.map((rule, idx) => {
        const chosen = seededShuffle(exclusivePools[idx], rng).slice(0, 4);
        return {
          id: `${seed}:${rule.id}`,
          difficulty: rule.difficulty,
          titlePl: rule.titlePl,
          titleEn: rule.titleEn,
          players: [
            chosen[0].name,
            chosen[1].name,
            chosen[2].name,
            chosen[3].name,
          ] as [string, string, string, string],
        };
      }) as ConnectionsPuzzle['groups'];

      return {
        id: `gen:${seed}:${difficulty}`,
        source: 'generated',
        groups,
      };
    }
  }

  // Deterministic curated fallback if random combination hits retry cap
  const fallbackIdx = Math.floor(rng() * CURATED_CONNECTIONS_PUZZLES.length);
  return CURATED_CONNECTIONS_PUZZLES[fallbackIdx];
}

/**
 * Returns the 16 player tiles in deterministic shuffled order for a given puzzle & seed.
 */
export function getInitialShuffledTiles(
  puzzle: ConnectionsPuzzle,
  seed: string
): string[] {
  const allNames = puzzle.groups.flatMap((g) => g.players);
  return seededShuffle(allNames, seededRandom(`${seed}:tiles`));
}

/**
 * Evaluates a 4-player submission against the remaining unsolved groups.
 */
export function evaluateConnectionsGuess(
  selectedPlayers: readonly string[],
  unsolvedGroups: readonly ConnectionsGroup[]
):
  | { status: 'solved'; group: ConnectionsGroup }
  | { status: 'one_away'; matchedGroup: ConnectionsGroup }
  | { status: 'wrong' } {
  const selectedSet = new Set(selectedPlayers);
  let bestOverlap = 0;
  let bestGroup: ConnectionsGroup | null = null;

  for (const group of unsolvedGroups) {
    let overlap = 0;
    for (const player of group.players) {
      if (selectedSet.has(player)) overlap += 1;
    }
    if (overlap === 4) {
      return { status: 'solved', group };
    }
    if (overlap > bestOverlap) {
      bestOverlap = overlap;
      bestGroup = group;
    }
  }

  if (bestOverlap === 3 && bestGroup) {
    return { status: 'one_away', matchedGroup: bestGroup };
  }
  return { status: 'wrong' };
}

/**
 * Maps a 4-player guess into its 4 NYT/Futbol11 difficulty color emojis.
 */
export function getGuessEmojiRow(
  selectedPlayers: readonly string[],
  puzzle: ConnectionsPuzzle
): string {
  const difficultyByPlayer = new Map<string, ConnectionsDifficulty>();
  for (const g of puzzle.groups) {
    for (const p of g.players) {
      difficultyByPlayer.set(p, g.difficulty);
    }
  }
  return selectedPlayers
    .map((name) => {
      const diff = difficultyByPlayer.get(name) ?? 'yellow';
      return DIFFICULTY_META[diff].emoji;
    })
    .join('');
}

/**
 * Formats `YYYY-MM-DD` into `DD.MM.YYYY`.
 */
export function formatConnectionsDatePl(dateKey: string): string {
  const parts = dateKey.split('-');
  if (parts.length !== 3) return dateKey;
  return `${parts[2]}.${parts[1]}.${parts[0]}`;
}

/**
 * Builds the viral emoji-grid share summary for Futbol Connections 4×4.
 */
export function buildConnectionsShareText(params: {
  mode: 'daily' | 'unlimited';
  dateKey: string;
  guessEmojiRows: readonly string[];
  solvedCount: number;
  lang?: 'pl' | 'en';
}): string {
  const { mode, dateKey, guessEmojiRows, solvedCount, lang = 'pl' } = params;
  const tag =
    mode === 'daily'
      ? formatConnectionsDatePl(dateKey)
      : lang === 'pl'
      ? 'Nieskończony'
      : 'Unlimited';

  const title =
    lang === 'pl'
      ? `🔗 VeloGoal Połączenia (${tag}) — ${solvedCount}/4`
      : `🔗 VeloGoal Connections (${tag}) — ${solvedCount}/4`;

  const rowsBlock = guessEmojiRows.join('\n');
  const footer =
    lang === 'pl' ? 'Zagraj: velogoal.vercel.app' : 'Play: velogoal.vercel.app';

  return rowsBlock ? `${title}\n${rowsBlock}\n${footer}` : `${title}\n${footer}`;
}
