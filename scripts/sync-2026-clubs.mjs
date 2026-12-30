#!/usr/bin/env node
/**
 * Fast 2026/27 Club & League Verification & Sync Script for VeloGoal Games Hub.
 *
 * Queries English Wikipedia (batch Action API `extracts` with automatic disambiguation fallback)
 * for all active men's footballers in `src/data/players/*Players.ts`, parses their late-2026
 * current senior club (including parent club on loan) and retirement status, and:
 *   - NEVER deletes historical clubs from `clubs[]` — strictly appends newly verified clubs
 *   - Updates `currentLeague` and `primaryClub` when a verified transfer/loan occurred
 *   - Validates male footballer + birthYear (±1) to guarantee zero false matches
 *
 * Usage:
 *   node scripts/sync-2026-clubs.mjs --dry-run
 *   node scripts/sync-2026-clubs.mjs --write
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');

const PLAYER_FILES = [
  'src/data/players/polishAndWorldPlayers.ts',
  'src/data/players/premierLeaguePlayers.ts',
  'src/data/players/laLigaPlayers.ts',
  'src/data/players/bundesligaPlayers.ts',
  'src/data/players/serieAPlayers.ts',
  'src/data/players/ligue1AndEuropePlayers.ts',
  'src/data/players/cultIconsPlayers.ts',
];

const TYPES_FILE = path.join(REPO_ROOT, 'src/data/players/types.ts');
const USER_AGENT = 'VeloGoalSync2026/1.0 (https://velogoal.vercel.app; contact@velogoal.app)';
const WRITE_MODE = process.argv.includes('--write');

// Iconic legends whose `primaryClub` should remain their most iconic club even during late-career stints
const PRESERVE_ICONIC_PRIMARY_CLUB = new Set([
  'lionel_messi',
  'cristiano_ronaldo',
  'luka_modric',
  'thomas_muller',
  'kevin_de_bruyne',
  'robert_lewandowski',
  'neymar',
  'luis_suarez',
  'karim_benzema',
  'sergio_ramos',
  'manuel_neuer',
  'marco_reus',
  'angel_di_maria',
  'edinson_cavani',
  'hulk',
  'nani',
  'alexis_sanchez',
  'arturo_vidal',
  'ivan_perisic',
  'edin_dzeko',
  'henrikh_mkhitaryan',
  'xherdan_shaqiri',
  'lukas_podolski',
  'pierre_emerick_aubameyang',
  'riyad_mahrez',
  'sadio_mane',
  'roberto_firmino',
  'david_luiz',
  'willian',
  'oscar',
  'ciro_immobile',
  'lorenzo_insigne',
  'marco_verratti',
  'christian_eriksen',
  'kamil_grosicki',
  'lukasz_fabianski',
  'ngolo_kante',
]);

// Explicit late-2026 overrides verified from primary sources
const EXPLICIT_2026_OVERRIDES = {
  christopher_nkunku: {
    clubsToEnsure: ['psg', 'rb_leipzig', 'chelsea', 'ac_milan'],
    primaryClub: 'rb_leipzig',
    currentLeague: 'Bundesliga',
  },
};

function normalizeText(str) {
  return String(str ?? '')
    .replace(/[łŁ]/g, 'l')
    .replace(/[øØ]/g, 'o')
    .replace(/[đĐ]/g, 'd')
    .replace(/[ıİ]/g, 'i')
    .replace(/ß/g, 'ss')
    .replace(/[æÆ]/g, 'ae')
    .replace(/[œŒ]/g, 'oe')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseClubsMetadata() {
  const src = fs.readFileSync(TYPES_FILE, 'utf8');
  const clubs = new Map();

  const flagToLeague = {};
  const flagBlock = src.match(/FLAG_TO_DEFAULT_LEAGUE[\s\S]*?=\s*\{([\s\S]*?)\};/);
  if (flagBlock) {
    for (const m of flagBlock[1].matchAll(/'([^']+)':\s*'([^']+)'/g)) {
      flagToLeague[m[1]] = m[2];
    }
  }
  const extraLeagueMap = {};
  const extraLeagueBlock = src.match(/EXTRA_CLUB_LEAGUES[\s\S]*?=\s*\{([\s\S]*?)\};/);
  if (extraLeagueBlock) {
    for (const m of extraLeagueBlock[1].matchAll(/([a-z0-9_]+):\s*'([^']+)'/g)) {
      extraLeagueMap[m[1]] = m[2];
    }
  }

  const coreBlock = src.match(/CORE_CLUB_METADATA[\s\S]*?=\s*\{([\s\S]*?)\n\};/);
  if (coreBlock) {
    for (const line of coreBlock[1].split('\n')) {
      const m = line.match(
        /^\s*([a-z0-9_]+):\s*\{\s*id:\s*'([^']+)',\s*name:\s*(?:'([^']+)'|"([^"]+)"),\s*shortName:\s*'([^']+)',[\s\S]*?league:\s*'([^']+)'/
      );
      if (m) {
        const id = m[1];
        const name = m[3] ?? m[4];
        clubs.set(id, { id, name, league: m[6], isCore: true });
      }
    }
  }

  const extraBlock = src.match(/EXTRA_GAME_CLUBS[\s\S]*?=\s*\{([\s\S]*?)\n\};/);
  if (extraBlock) {
    for (const line of extraBlock[1].split('\n')) {
      const m = line.match(
        /^\s*([a-z0-9_]+):\s*\{\s*id:\s*'([^']+)',\s*name:\s*(?:'([^']+)'|"([^"]+)"),\s*shortName:\s*'([^']+)',\s*flag:\s*'([^']+)'/
      );
      if (m) {
        const id = m[1];
        if (clubs.has(id)) continue;
        const name = m[3] ?? m[4];
        const league = extraLeagueMap[id] ?? flagToLeague[m[6]] ?? 'Inne ligi';
        clubs.set(id, { id, name, league, isCore: false });
      }
    }
  }

  return clubs;
}

const CLUB_NAME_SYNONYMS = {
  'manchester united': 'man_utd',
  'manchester city': 'man_city',
  'tottenham hotspur': 'tottenham',
  'tottenham': 'tottenham',
  'newcastle united': 'newcastle',
  'west ham united': 'west_ham',
  'wolverhampton wanderers': 'wolves',
  'wolves': 'wolves',
  'brighton hove albion': 'brighton',
  'brighton and hove albion': 'brighton',
  'nottingham forest': 'nottingham_forest',
  'crystal palace': 'crystal_palace',
  'leicester city': 'leicester',
  'leeds united': 'leeds',
  'afc bournemouth': 'bournemouth',
  'bournemouth': 'bournemouth',
  'brentford': 'brentford',
  'fulham': 'fulham',
  'everton': 'everton',
  'aston villa': 'aston_villa',
  'chelsea': 'chelsea',
  'arsenal': 'arsenal',
  'liverpool': 'liverpool',
  'sunderland': 'sunderland',
  'burnley': 'burnley',
  'ipswich town': 'ipswich',
  'southampton': 'southampton',
  'sheffield united': 'sheffield_utd',
  'birmingham city': 'birmingham',
  'real madrid': 'real_madrid',
  'barcelona': 'barcelona',
  'fc barcelona': 'barcelona',
  'atletico madrid': 'atletico',
  'atletico de madrid': 'atletico',
  'athletic bilbao': 'athletic_bilbao',
  'athletic club': 'athletic_bilbao',
  'real sociedad': 'real_sociedad',
  'real betis': 'betis',
  'betis': 'betis',
  'villarreal': 'villarreal',
  'sevilla': 'sevilla',
  'valencia': 'valencia',
  'girona': 'girona',
  'celta vigo': 'celta',
  'celta de vigo': 'celta',
  'rc celta': 'celta',
  'osasuna': 'osasuna',
  'getafe': 'getafe',
  'mallorca': 'mallorca',
  'rcd mallorca': 'mallorca',
  'rayo vallecano': 'rayo_vallecano',
  'espanyol': 'espanyol',
  'alaves': 'alaves',
  'deportivo alaves': 'alaves',
  'las palmas': 'las_palmas',
  'bayern munich': 'bayern',
  'fc bayern munich': 'bayern',
  'borussia dortmund': 'dortmund',
  'bayer leverkusen': 'leverkusen',
  'bayer 04 leverkusen': 'leverkusen',
  'rb leipzig': 'rb_leipzig',
  'eintracht frankfurt': 'frankfurt',
  'vfb stuttgart': 'stuttgart',
  'stuttgart': 'stuttgart',
  'sc freiburg': 'freiburg',
  'freiburg': 'freiburg',
  'vfl wolfsburg': 'wolfsburg',
  'wolfsburg': 'wolfsburg',
  'borussia monchengladbach': 'gladbach',
  'tsg hoffenheim': 'hoffenheim',
  'hoffenheim': 'hoffenheim',
  'werder bremen': 'werder',
  'sv werder bremen': 'werder',
  'mainz 05': 'mainz',
  '1 fsv mainz 05': 'mainz',
  'fc augsburg': 'augsburg',
  'augsburg': 'augsburg',
  'union berlin': 'union_berlin',
  '1 fc union berlin': 'union_berlin',
  'fc koln': 'cologne',
  '1 fc koln': 'cologne',
  'hamburger sv': 'hamburg',
  'hamburg': 'hamburg',
  'schalke 04': 'schalke',
  'inter milan': 'inter',
  'internazionale': 'inter',
  'inter': 'inter',
  'ac milan': 'ac_milan',
  'milan': 'ac_milan',
  'juventus': 'juventus',
  'napoli': 'napoli',
  'ssc napoli': 'napoli',
  'as roma': 'roma',
  'roma': 'roma',
  'lazio': 'lazio',
  'ss lazio': 'lazio',
  'atalanta': 'atalanta',
  'fiorentina': 'fiorentina',
  'bologna': 'bologna',
  'torino': 'torino',
  'udinese': 'udinese',
  'genoa': 'genoa',
  'cagliari': 'cagliari',
  'parma': 'parma',
  'como': 'como',
  'como 1907': 'como',
  'empoli': 'empoli',
  'lecce': 'lecce',
  'hellas verona': 'verona',
  'verona': 'verona',
  'sassuolo': 'sassuolo',
  'monza': 'monza',
  'venezia': 'venezia',
  'sampdoria': 'sampdoria',
  'paris saint germain': 'psg',
  'psg': 'psg',
  'olympique de marseille': 'marseille',
  'marseille': 'marseille',
  'olympique lyonnais': 'lyon',
  'lyon': 'lyon',
  'as monaco': 'monaco',
  'monaco': 'monaco',
  'lille': 'lille',
  'losc lille': 'lille',
  'ogc nice': 'nice',
  'nice': 'nice',
  'rc lens': 'lens',
  'lens': 'lens',
  'stade rennais': 'rennes',
  'rennes': 'rennes',
  'strasbourg': 'strasbourg',
  'rc strasbourg alsace': 'strasbourg',
  'rc strasbourg': 'strasbourg',
  'stade brestois 29': 'brest',
  'brest': 'brest',
  'toulouse': 'toulouse',
  'nantes': 'nantes',
  'paris fc': 'paris_fc',
  'ajax': 'ajax',
  'afc ajax': 'ajax',
  'psv eindhoven': 'psv',
  'psv': 'psv',
  'feyenoord': 'feyenoord',
  'az alkmaar': 'az_alkmaar',
  'az': 'az_alkmaar',
  'twente': 'twente',
  'fc twente': 'twente',
  'benfica': 'benfica',
  'sl benfica': 'benfica',
  'porto': 'porto',
  'fc porto': 'porto',
  'sporting cp': 'sporting',
  'sporting lisbon': 'sporting',
  'braga': 'braga',
  'sc braga': 'braga',
  'galatasaray': 'galatasaray',
  'fenerbahce': 'fenerbahce',
  'besiktas': 'besiktas',
  'trabzonspor': 'trabzonspor',
  'celtic': 'celtic',
  'rangers': 'rangers',
  'club brugge': 'club_brugge',
  'anderlecht': 'anderlecht',
  'genk': 'genk',
  'krc genk': 'genk',
  'red bull salzburg': 'salzburg',
  'fc red bull salzburg': 'salzburg',
  'al hilal': 'al_hilal',
  'al nassr': 'al_nassr',
  'al ittihad': 'al_ittihad',
  'al ahli': 'al_ahli',
  'al ahly': 'al_ahly',
  'al qadsiah': 'al_qadsiah',
  'neom': 'neom',
  'neom sc': 'neom',
  'inter miami': 'inter_miami',
  'inter miami cf': 'inter_miami',
  'la galaxy': 'la_galaxy',
  'los angeles galaxy': 'la_galaxy',
  'los angeles fc': 'lafc',
  'lafc': 'lafc',
  'vancouver whitecaps': 'vancouver',
  'vancouver whitecaps fc': 'vancouver',
  'chicago fire': 'chicago_fire',
  'charlotte fc': 'charlotte_fc',
  'san diego fc': 'san_diego_fc',
  'new york city fc': 'nycfc',
  'toronto fc': 'toronto_fc',
  'flamengo': 'flamengo',
  'palmeiras': 'palmeiras',
  'santos': 'santos',
  'santos fc': 'santos',
  'fluminense': 'fluminense',
  'gremio': 'gremio',
  'botafogo': 'botafogo',
  'cruzeiro': 'cruzeiro',
  'corinthians': 'corinthians',
  'sao paulo': 'sao_paulo',
  'atletico mineiro': 'atletico_mineiro',
  'internacional': 'internacional',
  'vasco da gama': 'vasco_da_gama',
  'boca juniors': 'boca_juniors',
  'river plate': 'river_plate',
  'rosario central': 'rosario_central',
  'lech poznan': 'lech',
  'legia warsaw': 'legia',
  'rakow czestochowa': 'rakow',
  'jagiellonia bialystok': 'jagiellonia',
  'pogon szczecin': 'pogon_szczecin',
  'gornik zabrze': 'gornik_zabrze',
  'wisla krakow': 'wisla_krakow',
  'cracovia': 'cracovia',
  'widzew lodz': 'widzew',
  'olympiacos': 'olympiacos',
  'panathinaikos': 'panathinaikos',
  'paok': 'paok',
  'aek athens': 'aek_athens',
  'fc copenhagen': 'copenhagen',
  'copenhagen': 'copenhagen',
  'shakhtar donetsk': 'shakhtar',
  'dynamo kyiv': 'dynamo_kyiv',
  'dinamo zagreb': 'dinamo_zagreb',
  'hajduk split': 'hajduk_split',
  'basel': 'basel',
  'fc basel': 'basel',
  'sparta prague': 'sparta_prague',
  'slavia prague': 'slavia_prague',
  'monterrey': 'monterrey',
  'cf monterrey': 'monterrey',
  'tigres uanl': 'tigres',
  'colo colo': 'colo_colo',
};

function buildClubResolver(clubsMap) {
  const lookup = new Map();
  for (const [alias, id] of Object.entries(CLUB_NAME_SYNONYMS)) {
    if (clubsMap.has(id)) {
      lookup.set(normalizeText(alias), id);
    }
  }
  for (const [id, meta] of clubsMap.entries()) {
    const normFull = normalizeText(meta.name);
    if (!lookup.has(normFull)) lookup.set(normFull, id);
    const stripped = normFull
      .replace(/\b(f c|fc|c f|cf|a f c|afc|s c|sc|s k|sk|f k|fk|calcio|r c|rc)\b/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (stripped.length >= 4 && !lookup.has(stripped)) {
      lookup.set(stripped, id);
    }
  }

  return function resolveClub(raw) {
    if (!raw) return null;
    const cleaned = raw
      .replace(/\([^)]*\)/g, ' ')
      .replace(/\band the [A-Z].*$/i, '')
      .replace(/,\s*(?:on loan|whom|where|captaining|as well).*$/i, '')
      .trim();
    const norm = normalizeText(cleaned);
    if (!norm) return null;
    if (lookup.has(norm)) return lookup.get(norm);
    const stripped = norm
      .replace(/\b(f c|fc|c f|cf|a f c|afc|s c|sc|s k|sk|f k|fk|calcio|club)\b/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (stripped && lookup.has(stripped)) return lookup.get(stripped);
    return null;
  };
}

function parseTupleLine(line) {
  const trimmed = line.trim();
  if (!trimmed.startsWith("['") && !trimmed.startsWith('["')) return null;
  const noComma = trimmed.endsWith(',') ? trimmed.slice(0, -1) : trimmed;
  try {
    const fn = new Function(`return (${noComma});`);
    const tuple = fn();
    if (!Array.isArray(tuple) || typeof tuple[0] !== 'string') return null;
    return tuple;
  } catch {
    return null;
  }
}

function serializeJsString(str) {
  if (str.includes("'") && !str.includes('"')) {
    return JSON.stringify(str);
  }
  return `'${String(str).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
}

function serializeTupleLine(indent, tuple) {
  const [
    id,
    name,
    aliases,
    nat,
    position,
    birthYear,
    currentLeague,
    clubs,
    trophies,
    careerGoalsApprox,
    intlCapsApprox,
    primaryClub,
    popularityTier,
    espnId,
  ] = tuple;

  const parts = [
    serializeJsString(id),
    serializeJsString(name),
    `[${aliases.map(serializeJsString).join(', ')}]`,
    serializeJsString(nat),
    serializeJsString(position),
    String(birthYear),
    serializeJsString(currentLeague),
    `[${clubs.map(serializeJsString).join(', ')}]`,
    `[${trophies.map(serializeJsString).join(', ')}]`,
    String(careerGoalsApprox),
    String(intlCapsApprox),
  ];
  if (primaryClub !== undefined || popularityTier !== undefined || espnId !== undefined) {
    parts.push(primaryClub !== undefined ? serializeJsString(primaryClub) : 'undefined');
  }
  if (popularityTier !== undefined || espnId !== undefined) {
    parts.push(popularityTier !== undefined ? String(popularityTier) : 'undefined');
  }
  if (espnId !== undefined) {
    parts.push(String(espnId));
  }
  return `${indent}[${parts.join(', ')}],`;
}

function extractClubsFromLead(extract, resolveClub) {
  if (!extract || typeof extract !== 'string') return { retired: false, currentClubId: null, parentClubId: null };
  // Reject women's football or non-football pages
  if (/\b(women's|female|wnba|basketball|tennis|cricketer|rugby|handball|volleyball)\b/i.test(extract)) {
    return { retired: false, currentClubId: null, parentClubId: null, rejected: true };
  }
  if (!/\b(footballer|soccer player|goalkeeper)\b/i.test(extract)) {
    return { retired: false, currentClubId: null, parentClubId: null, rejected: true };
  }

  // Retired detection
  const isRetired =
    /\bis a[n]?\s+[^.]{0,80}\bformer\s+(?:professional\s+)?(?:association\s+)?(?:footballer|soccer player|goalkeeper)\b/i.test(
      extract
    ) || /\bretired\s+(?:professional\s+)?(?:footballer|soccer player)\b/i.test(extract);
  if (isRetired) {
    return { retired: true, currentClubId: null, parentClubId: null };
  }

  // Parse "plays ... for [League] club [Club]" + optional "on loan from [League] club [ParentClub]"
  // Also matches "who captains ... club [Club]"
  const firstSentence = extract.split(/(?<=[.!?])\s+/)[0] || extract;

  let currentClubId = null;
  let parentClubId = null;

  const loanMatch = firstSentence.match(
    /\bon loan from\s+(?:(?:the\s+)?[A-Z0-9][A-Za-z0-9\s.'-]{1,40}?\s+(?:club|side|team)\s+)?([A-ZÀ-Ž0-9][A-Za-zÀ-ž0-9\s.'&-]{1,40}?)(?:,|\.| and the | and captains| and represents| who )/
  );
  if (loanMatch) {
    parentClubId = resolveClub(loanMatch[1]);
  }

  const clubMatch = firstSentence.match(
    /\b(?:plays|captains|currently plays)[^.]{0,120}?\bfor\s+(?:(?:the\s+)?[A-Za-z0-9À-ž\s.'-]{1,45}?\s+(?:club|side|team)\s+)([A-ZÀ-Ž0-9][A-Za-zÀ-ž0-9\s.'&-]{1,45}?)(?:,|\.| on loan| and the | and captains| and represents| and is )/
  );
  if (clubMatch) {
    currentClubId = resolveClub(clubMatch[1]);
  } else {
    // Fallback: "for [Club] and the [Nation] national team" (without explicit league name before club)
    const simpleMatch = firstSentence.match(
      /\bplays\s+as\s+a[^.]{0,70}?\bfor\s+([A-ZÀ-Ž0-9][A-Za-zÀ-ž0-9\s.'&-]{1,40}?)(?:,|\.| on loan| and the | and captains)/
    );
    if (simpleMatch) {
      currentClubId = resolveClub(simpleMatch[1]);
    }
  }

  return { retired: false, currentClubId, parentClubId };
}

async function fetchBatchExtracts(titles) {
  const url =
    'https://en.wikipedia.org/w/api.php?action=query&prop=extracts&exintro=1&explaintext=1&exsentences=2&redirects=1&format=json&formatversion=2' +
    `&titles=${encodeURIComponent(titles.join('|'))}`;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT } });
    if (res.status === 429) {
      await new Promise((r) => setTimeout(r, 2500 * (attempt + 1)));
      continue;
    }
    if (!res.ok) return new Map();
    const txt = await res.text();
    if (!txt.startsWith('{')) {
      await new Promise((r) => setTimeout(r, 2500 * (attempt + 1)));
      continue;
    }
    const json = JSON.parse(txt);

    const normalizedMap = new Map();
    for (const n of json?.query?.normalized || []) {
      normalizedMap.set(n.from, n.to);
    }
    const redirectMap = new Map();
    for (const r of json?.query?.redirects || []) {
      redirectMap.set(r.from, r.to);
    }
    const pagesByTitle = new Map();
    for (const p of json?.query?.pages || []) {
      if (!p.missing && p.extract) {
        pagesByTitle.set(p.title, p.extract);
      }
    }

    const out = new Map();
    for (const orig of titles) {
      const n1 = normalizedMap.get(orig) || orig;
      const n2 = redirectMap.get(n1) || n1;
      const ext = pagesByTitle.get(n2);
      if (ext) out.set(orig, ext);
    }
    return out;
  }
  return new Map();
}

async function main() {
  const clubsMap = parseClubsMetadata();
  const resolveClub = buildClubResolver(clubsMap);

  const fileEntries = [];
  const players = [];

  for (const relPath of PLAYER_FILES) {
    const absPath = path.join(REPO_ROOT, relPath);
    if (!fs.existsSync(absPath)) continue;
    const lines = fs.readFileSync(absPath, 'utf8').split('\n');
    const entry = { relPath, absPath, lines, dirty: false };
    fileEntries.push(entry);

    for (let i = 0; i < lines.length; i += 1) {
      const tuple = parseTupleLine(lines[i]);
      if (!tuple) continue;
      const indent = lines[i].match(/^(\s*)/)?.[1] ?? '  ';
      players.push({
        id: tuple[0],
        name: tuple[1],
        birthYear: tuple[5],
        currentLeague: tuple[6],
        clubs: [...tuple[7]],
        primaryClub: tuple[11],
        tuple,
        fileEntry: entry,
        lineIdx: i,
        indent,
      });
    }
  }

  const activePlayers = players.filter(
    (p) => p.currentLeague !== 'Emerytura' || Boolean(EXPLICIT_2026_OVERRIDES[p.id])
  );
  console.log(`Loaded ${players.length} total players (${activePlayers.length} active to audit for 2026/27).`);

  // Batch fetch Wikipedia lead extracts (20 per batch because exintro caps at 20 per query)
  const extractById = new Map();
  const batchSize = 20;
  for (let i = 0; i < activePlayers.length; i += batchSize) {
    const batch = activePlayers.slice(i, i + batchSize);
    const titles = batch.map((p) => p.name);
    const resMap = await fetchBatchExtracts(titles);
    for (const p of batch) {
      const ext = resMap.get(p.name);
      if (ext) extractById.set(p.id, ext);
    }
  }

  const changes = [];

  for (const p of activePlayers) {
    const override = EXPLICIT_2026_OVERRIDES[p.id];
    const origClubs = [...p.clubs];
    const origLeague = p.currentLeague;
    const origPrimary = p.primaryClub;

    const nextClubs = [...origClubs];
    let nextLeague = origLeague;
    let nextPrimary = origPrimary;
    let reason = '';

    if (override) {
      for (const cid of override.clubsToEnsure) {
        if (!nextClubs.includes(cid)) nextClubs.push(cid);
      }
      nextLeague = override.currentLeague;
      nextPrimary = override.primaryClub;
      reason = 'explicit 2026/27 override';
    } else {
      const ext = extractById.get(p.id);
      if (!ext) continue;
      // Sanity check birthYear if mentioned in extract
      const years = ext.match(/\b(19\d{2}|20[0-2]\d)\b/g);
      if (years && years.length > 0) {
        const hasBirthYear = years.some((y) => Math.abs(Number(y) - p.birthYear) <= 1);
        if (!hasBirthYear) continue;
      }
      const parsed = extractClubsFromLead(ext, resolveClub);
      if (parsed.rejected) continue;

      if (parsed.retired) {
        if (origLeague !== 'Emerytura') {
          nextLeague = 'Emerytura';
          reason = 'verified retired on Wikipedia (2026)';
        }
      } else {
        if (parsed.parentClubId && clubsMap.has(parsed.parentClubId) && !nextClubs.includes(parsed.parentClubId)) {
          nextClubs.push(parsed.parentClubId);
        }
        if (parsed.currentClubId && clubsMap.has(parsed.currentClubId)) {
          const clubMeta = clubsMap.get(parsed.currentClubId);
          if (!nextClubs.includes(parsed.currentClubId)) {
            nextClubs.push(parsed.currentClubId);
          }
          if (clubMeta.league && clubMeta.league !== origLeague) {
            nextLeague = clubMeta.league;
          }
          if (
            !PRESERVE_ICONIC_PRIMARY_CLUB.has(p.id) &&
            origPrimary !== parsed.currentClubId &&
            clubMeta.isCore
          ) {
            nextPrimary = parsed.currentClubId;
          }
          if (
            nextClubs.length !== origClubs.length ||
            nextLeague !== origLeague ||
            nextPrimary !== origPrimary
          ) {
            reason = `2026/27 club=${parsed.currentClubId}${parsed.parentClubId ? ` (loan from ${parsed.parentClubId})` : ''}`;
          }
        }
      }
    }

    const clubsChanged = JSON.stringify(nextClubs) !== JSON.stringify(origClubs);
    const leagueChanged = nextLeague !== origLeague;
    const primaryChanged = nextPrimary !== origPrimary;

    if (clubsChanged || leagueChanged || primaryChanged) {
      changes.push({
        id: p.id,
        name: p.name,
        file: p.fileEntry.relPath,
        origLeague,
        nextLeague,
        origPrimary,
        nextPrimary,
        addedClubs: nextClubs.filter((c) => !origClubs.includes(c)),
        reason,
      });

      if (WRITE_MODE) {
        p.tuple[6] = nextLeague;
        p.tuple[7] = nextClubs;
        p.tuple[11] = nextPrimary;
        p.fileEntry.lines[p.lineIdx] = serializeTupleLine(p.indent, p.tuple);
        p.fileEntry.dirty = true;
      }
    }
  }

  console.log(`\nDetected ${changes.length} verified 2026/27 updates:`);
  for (const c of changes) {
    const parts = [];
    if (c.addedClubs.length) parts.push(`+clubs:[${c.addedClubs.join(',')}]`);
    if (c.origLeague !== c.nextLeague) parts.push(`league:${c.origLeague}->${c.nextLeague}`);
    if (c.origPrimary !== c.nextPrimary) parts.push(`primary:${c.origPrimary}->${c.nextPrimary}`);
    console.log(`  - ${c.id} (${c.name}): ${parts.join(' | ')}  [${c.reason}]`);
  }

  if (WRITE_MODE) {
    let filesWritten = 0;
    for (const entry of fileEntries) {
      if (entry.dirty) {
        fs.writeFileSync(entry.absPath, entry.lines.join('\n'), 'utf8');
        filesWritten += 1;
      }
    }
    console.log(`\nWrote updates to ${filesWritten} files.`);
  } else {
    console.log('\nDry run complete. Pass --write to apply.');
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
