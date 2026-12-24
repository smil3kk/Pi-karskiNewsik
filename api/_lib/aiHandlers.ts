import { isSafeExternalUrl } from './ssrfGuard.js';
import { ensurePolish, truncateWords } from './translatePl.js';
import { handleBootstrapFeed } from './rssBootstrap.js';

const GEMINI_TIMEOUT_MS = 12000;
const DEFAULT_GEMINI_MODEL = (process.env.GEMINI_MODEL || 'gemini-2.0-flash').trim() || 'gemini-2.0-flash';

function getGeminiApiKey(): string | null {
  const key = (process.env.GEMINI_API_KEY || '').trim();
  if (!key || key === 'MY_GEMINI_API_KEY') return null;
  return key;
}

function parseJsonSafe<T>(raw: string | undefined): T | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  try {
    return JSON.parse(candidate) as T;
  } catch {
    const objStart = candidate.indexOf('{');
    const objEnd = candidate.lastIndexOf('}');
    if (objStart !== -1 && objEnd > objStart) {
      try {
        return JSON.parse(candidate.slice(objStart, objEnd + 1)) as T;
      } catch {
        return null;
      }
    }
    return null;
  }
}

async function callGeminiJson<T>(input: {
  systemInstruction: string;
  prompt: string;
  temperature?: number;
  maxOutputTokens?: number;
}): Promise<{ data: T | null; modelUsed: string; rateLimited?: boolean }> {
  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    return { data: null, modelUsed: 'deterministic-fallback' };
  }

  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        DEFAULT_GEMINI_MODEL
      )}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        signal: AbortSignal.timeout(GEMINI_TIMEOUT_MS),
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: input.systemInstruction }],
          },
          contents: [{ parts: [{ text: input.prompt }] }],
          generationConfig: {
            temperature: input.temperature ?? 0.4,
            maxOutputTokens: input.maxOutputTokens ?? 1200,
            responseMimeType: 'application/json',
          },
        }),
      }
    );

    if (res.status === 429) {
      return { data: null, modelUsed: DEFAULT_GEMINI_MODEL, rateLimited: true };
    }
    if (!res.ok) {
      return { data: null, modelUsed: DEFAULT_GEMINI_MODEL };
    }

    const json = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const text = json.candidates?.[0]?.content?.parts?.[0]?.text;
    const parsed = parseJsonSafe<T>(text);
    return { data: parsed, modelUsed: DEFAULT_GEMINI_MODEL };
  } catch {
    return { data: null, modelUsed: DEFAULT_GEMINI_MODEL };
  }
}

export function buildSocialFallback(params: {
  type: 'news' | 'transfer' | 'pick';
  headline: string;
  details: string;
  targetLang: 'pl' | 'en';
}): { igCaption: string; hook: string; core: string; cta: string; fallback: true } {
  const isPl = params.targetLang === 'pl';
  const emoji =
    params.type === 'transfer' ? '💣' : params.type === 'pick' ? '📊' : '🚨';
  const compliance =
    params.type === 'pick'
      ? isPl
        ? '\n18+ | Analiza statystyczna — charakter wyłącznie informacyjny.'
        : '\n18+ | Statistical analysis for informational purposes only.'
      : '';

  const tags =
    params.type === 'transfer'
      ? '#velogoal #pilkanozna #transfery #football #mercato'
      : params.type === 'pick'
        ? '#velogoal #pilkanozna #football #meczdnia #statystyki'
        : '#velogoal #pilkanozna #football #newsypilkarskie #sport';

  const shortDetails = truncateWords(params.details || params.headline, 220);

  if (isPl) {
    return {
      igCaption: `${emoji} ${params.headline}\n\n${shortDetails}\n\n👇 Co o tym sądzisz? Napisz w komentarzu!\n👉 Więcej na velogoal.vercel.app | TikTok: velogoal6${compliance}\n\n${tags}`,
      hook: `${emoji} Gorący temat w piłce nożnej: ${truncateWords(params.headline, 95)}`,
      core: shortDetails,
      cta: '👇 Napisz swoją opinię w komentarzu i obserwuj velogoal6 po codzienne raporty!',
      fallback: true,
    };
  }

  return {
    igCaption: `${emoji} ${params.headline}\n\n${shortDetails}\n\n👇 What is your take? Drop a comment below!\n👉 More live on velogoal.vercel.app | TikTok: velogoal6${compliance}\n\n${tags}`,
    hook: `${emoji} Breaking football update: ${truncateWords(params.headline, 95)}`,
    core: shortDetails,
    cta: '👇 Drop your thoughts in the comments and follow velogoal6 for daily football drops!',
    fallback: true,
  };
}

export async function handleAiSocial(body: Record<string, unknown>) {
  const rawType = typeof body.type === 'string' ? body.type.toLowerCase() : 'news';
  const type: 'news' | 'transfer' | 'pick' =
    rawType === 'transfer' || rawType === 'pick' ? rawType : 'news';
  const headline = String(body.headline ?? '').trim().slice(0, 300);
  const details = String(body.details ?? '').trim().slice(0, 1200);
  const targetLang: 'pl' | 'en' = body.targetLang === 'en' ? 'en' : 'pl';
  const durationSec = body.durationSec === 30 ? 30 : 15;

  if (!headline) {
    return { status: 400, payload: { error: 'Content headline is required.' } };
  }

  const bodyWindow =
    durationSec === 30 ? '3-27s (3-4 punchy sentences)' : '3-12s (1-2 crisp sentences)';
  const ctaWindow = durationSec === 30 ? '27-30s' : '12-15s';
  const langName = targetLang === 'pl' ? 'Polish' : 'English';
  const complianceLine =
    type === 'pick'
      ? targetLang === 'pl'
        ? 'Include a brief line: "18+ | Analiza statystyczna — charakter wyłącznie informacyjny."'
        : 'Include a brief line: "18+ | Statistical analysis for informational purposes only."'
      : '';

  const aiRes = await callGeminiJson<{
    igCaption?: string;
    hook?: string;
    core?: string;
    cta?: string;
  }>({
    systemInstruction: `You are an elite football social media producer creating engaging Instagram captions and ${durationSec}-second TikTok scripts in natural ${langName}. Return strictly valid JSON with keys: igCaption, hook, core, cta.`,
    prompt: [
      `Create an Instagram caption (with 4-6 relevant football hashtags) and a ${durationSec}-second TikTok voiceover script split into hook (0-3s), core (${bodyWindow}), and cta (engaging audience question at ${ctaWindow}) in ${langName}.`,
      `Category: ${type}`,
      `Headline: ${headline}`,
      `Details: ${details}`,
      complianceLine,
    ]
      .filter(Boolean)
      .join('\n'),
    maxOutputTokens: 700,
  });

  if (
    aiRes.data &&
    typeof aiRes.data.igCaption === 'string' &&
    aiRes.data.igCaption.trim() &&
    typeof aiRes.data.hook === 'string' &&
    typeof aiRes.data.core === 'string' &&
    typeof aiRes.data.cta === 'string'
  ) {
    return {
      status: 200,
      payload: {
        igCaption: aiRes.data.igCaption.trim(),
        hook: aiRes.data.hook.trim(),
        core: aiRes.data.core.trim(),
        cta: aiRes.data.cta.trim(),
      },
    };
  }

  return {
    status: 200,
    payload: buildSocialFallback({ type, headline, details, targetLang }),
  };
}

export async function handleAiArticle(body: Record<string, unknown>) {
  const title = String(body.title ?? '').trim().slice(0, 300);
  const description = String(body.description ?? '').trim().slice(0, 1800);
  const sourceName = String(body.sourceName ?? 'Football Press').trim().slice(0, 80);
  const targetLang: 'pl' | 'en' = body.targetLang === 'en' ? 'en' : 'pl';

  if (!title) {
    return { status: 400, payload: { error: 'Article title is required.' } };
  }

  const langName = targetLang === 'pl' ? 'Polish' : 'English';
  const aiRes = await callGeminiJson<{
    translatedTitle?: string;
    summary?: string;
    takeaways?: string[];
  }>({
    systemInstruction: `You are a senior European football editor writing in crisp, natural ${langName}. Never invent facts not supported by the source headline/excerpt. Return strictly valid JSON with keys: translatedTitle (string), summary (string), takeaways (array of 3 strings).`,
    prompt: [
      `Translate and concisely summarize this football news item into natural ${langName}:`,
      `Source: ${sourceName}`,
      `Title: ${title}`,
      `Excerpt: ${description || title}`,
    ].join('\n'),
    maxOutputTokens: 650,
  });

  if (aiRes.data?.translatedTitle && aiRes.data?.summary) {
    return {
      status: 200,
      payload: {
        translatedTitle: aiRes.data.translatedTitle.trim(),
        summary: aiRes.data.summary.trim(),
        takeaways: Array.isArray(aiRes.data.takeaways)
          ? aiRes.data.takeaways
              .filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
              .slice(0, 4)
          : [],
      },
    };
  }

  // Graceful deterministic fallback (uses free Polish translation if PL requested)
  const fallbackTitle = targetLang === 'pl' ? await ensurePolish(title) : title;
  const fallbackSummary =
    targetLang === 'pl'
      ? await ensurePolish(description || title)
      : description || title;

  return {
    status: 200,
    payload: {
      translatedTitle: fallbackTitle || title,
      summary: fallbackSummary || description || title,
      takeaways: [
        truncateWords(fallbackTitle || title, 110),
        targetLang === 'pl'
          ? `Źródło doniesień: ${sourceName}.`
          : `Reported by ${sourceName}.`,
        targetLang === 'pl'
          ? 'Sprawdź oryginalny link źródłowy po pełne szczegóły.'
          : 'Check the original source link for full details.',
      ],
      fallback: true,
    },
  };
}

export async function handleAiDeepArticle(body: Record<string, unknown>) {
  const articleId = String(body.articleId ?? 'article').trim().slice(0, 120);
  const title = String(body.title ?? '').trim().slice(0, 320);
  const summary = String(body.summary ?? '').trim().slice(0, 2200);
  const sourceName = String(body.sourceName ?? 'Sports Desk').trim().slice(0, 100);
  const rawSourceUrl = typeof body.sourceUrl === 'string' ? body.sourceUrl.trim().slice(0, 500) : '';
  const sourceUrl = isSafeExternalUrl(rawSourceUrl) ? rawSourceUrl : '';
  const leagueLabel =
    typeof body.leagueLabel === 'string' ? body.leagueLabel.trim().slice(0, 60) : '';
  const targetLang: 'pl' | 'en' = body.targetLang === 'en' ? 'en' : 'pl';

  if (!title) {
    return { status: 400, payload: { error: 'Article title is required for deep expansion.' } };
  }

  const isPl = targetLang === 'pl';
  const langName = isPl ? 'Polish' : 'English';

  const aiRes = await callGeminiJson<{
    headline?: string;
    deck?: string;
    sections?: Array<{ heading?: string; body?: string }>;
    keyFacts?: string[];
  }>({
    systemInstruction: `You are a flagship football correspondent writing factual 4-section articles in crisp ${langName}. Never fabricate statistics or quotes not grounded in the provided dispatch. Return strictly valid JSON with keys: headline (string), deck (string), sections (exact array of 4 objects { heading, body }), keyFacts (array of 3 strings).`,
    prompt: [
      `Expand this football story into 4 clear editorial sections in ${langName}:`,
      `Source: ${sourceName}`,
      leagueLabel ? `Competition: ${leagueLabel}` : '',
      `Title: ${title}`,
      `Summary: ${summary || title}`,
      `Sections: (1) Co się wydarzyło / What Happened, (2) Kontekst sportowy / Tactical & Club Context, (3) Co to oznacza dalej / Impact Ahead, (4) Podsumowanie redakcyjne / Editorial Takeaway.`,
    ]
      .filter(Boolean)
      .join('\n'),
    maxOutputTokens: 1400,
  });

  const citations = sourceUrl ? [{ title: sourceName, url: sourceUrl }] : [];
  const generatedAt = new Date().toISOString();

  if (aiRes.data && Array.isArray(aiRes.data.sections) && aiRes.data.sections.length >= 4) {
    const validSections = aiRes.data.sections.slice(0, 4).map((s, idx) => ({
      heading: String(s?.heading || (isPl ? `Sekcja ${idx + 1}` : `Section ${idx + 1}`)).trim(),
      body: String(s?.body || summary || title).trim(),
    }));
    const rawFacts = Array.isArray(aiRes.data.keyFacts)
      ? aiRes.data.keyFacts.filter((f): f is string => typeof f === 'string' && f.trim().length > 0)
      : [];
    const keyFacts: [string, string, string] = [
      rawFacts[0] || truncateWords(title, 110),
      rawFacts[1] || (isPl ? `Źródło: ${sourceName}` : `Source: ${sourceName}`),
      rawFacts[2] ||
        (isPl
          ? 'Monitorujemy dalsze doniesienia i oficjalne komunikaty klubów.'
          : 'Tracking further developments and official club announcements.'),
    ];

    return {
      status: 200,
      payload: {
        articleId,
        lang: targetLang,
        headline: String(aiRes.data.headline || title).trim(),
        deck: String(aiRes.data.deck || summary || title).trim(),
        sections: validSections,
        keyFacts,
        citations,
        generatedAt,
        modelUsed: aiRes.modelUsed,
      },
    };
  }

  // Graceful 4-section deterministic fallback
  const plTitle = isPl ? await ensurePolish(title) : title;
  const plSummary = isPl ? await ensurePolish(summary || title) : summary || title;

  return {
    status: 200,
    payload: {
      articleId,
      lang: targetLang,
      headline: plTitle || title,
      deck: truncateWords(plSummary || plTitle || title, 220),
      sections: isPl
        ? [
            {
              heading: 'Najważniejsze informacje',
              body: plSummary || plTitle,
            },
            {
              heading: 'Kontekst rozgrywek',
              body: leagueLabel
                ? `Temat dotyczy rywalizacji w ramach ${leagueLabel}. Redakcja ${sourceName} wskazuje, że sprawa może mieć bezpośrednie przełożenie na najbliższe tygodnie sezonu.`
                : `Według doniesień ${sourceName} sprawa znajduje się w centrum uwagi europejskich mediów piłkarskich i może wpłynąć na najbliższe decyzje sportowe.`,
            },
            {
              heading: 'Co warto obserwować dalej',
              body: 'Kluczowe będą oficjalne komunikaty klubów, raporty zdrowotne oraz decyzje sztabu szkoleniowego przed kolejnymi spotkaniami ligowymi i pucharowymi.',
            },
            {
              heading: 'Źródło i weryfikacja',
              body: `Powyższe streszczenie opiera się bezpośrednio na depeszy źródłowej opublikowanej przez ${sourceName}. Aby przeczytać pełny materiał, otwórz link źródłowy poniżej.`,
            },
          ]
        : [
            {
              heading: 'What Happened',
              body: plSummary || plTitle,
            },
            {
              heading: 'Competition Context',
              body: leagueLabel
                ? `This development directly impacts ${leagueLabel}, with ${sourceName} highlighting its significance for the upcoming stretch of fixtures.`
                : `As reported by ${sourceName}, this story is drawing close attention across European football ahead of the next round of matches.`,
            },
            {
              heading: 'What to Watch Next',
              body: 'Keep an eye on official club statements, squad updates, and manager press conferences for confirmation on the next steps.',
            },
            {
              heading: 'Source & Verification',
              body: `This editorial summary is grounded directly in the original dispatch from ${sourceName}. Use the source link below to read the full report.`,
            },
          ],
      keyFacts: isPl
        ? [
            truncateWords(plTitle || title, 110),
            `Źródło depeszy: ${sourceName}${leagueLabel ? ` · ${leagueLabel}` : ''}.`,
            'Kliknij link źródłowy, aby przejść do pełnej publikacji oryginalnej.',
          ]
        : [
            truncateWords(plTitle || title, 110),
            `Source: ${sourceName}${leagueLabel ? ` · ${leagueLabel}` : ''}.`,
            'Follow the source link below to read the full original report.',
          ],
      citations,
      generatedAt,
      modelUsed: 'deterministic-fallback',
      fallback: true,
    },
  };
}

export async function handleAiMatch(body: Record<string, unknown>) {
  const homeTeam = String(body.homeTeam ?? '').trim().slice(0, 100);
  const awayTeam = String(body.awayTeam ?? '').trim().slice(0, 100);
  const leagueName = String(body.leagueName ?? 'Football').trim().slice(0, 80);

  if (!homeTeam || !awayTeam) {
    return { status: 400, payload: { error: 'Home and away team names are required.' } };
  }

  const aiRes = await callGeminiJson<{
    probHome?: number;
    probDraw?: number;
    probAway?: number;
    confidence?: number;
    recommendedPickPl?: string;
    recommendedPickEn?: string;
    rationalePl?: string;
    rationaleEn?: string;
    keyStatsPl?: string[];
    keyStatsEn?: string[];
  }>({
    systemInstruction:
      'You are a quantitative football match analyst. Return strictly valid JSON with probHome, probDraw, probAway (integers summing to 100), confidence (1-5), recommendedPickPl, recommendedPickEn, rationalePl, rationaleEn, keyStatsPl (array of 2 strings), keyStatsEn (array of 2 strings).',
    prompt: [
      `Competition: ${leagueName}`,
      `Match: ${homeTeam} vs ${awayTeam}`,
      `Kickoff / Status: ${String(body.kickoff || 'Upcoming').slice(0, 60)} (${String(body.matchState || 'pre').slice(0, 12)})`,
    ].join('\n'),
    maxOutputTokens: 700,
  });

  const data = aiRes.data;
  let h = Math.max(5, Math.min(85, Math.round(Number(data?.probHome) || 42)));
  let d = Math.max(5, Math.min(50, Math.round(Number(data?.probDraw) || 26)));
  let a = Math.max(5, Math.min(85, Math.round(Number(data?.probAway) || 32)));
  const total = h + d + a;
  if (total !== 100) {
    h = Math.round((h / total) * 100);
    d = Math.round((d / total) * 100);
    a = Math.max(1, 100 - h - d);
  }
  const confidence = Math.min(5, Math.max(1, Math.round(Number(data?.confidence) || 3)));

  return {
    status: 200,
    payload: {
      probabilities: { home: h, draw: d, away: a },
      confidence,
      recommendedPick: {
        pl: data?.recommendedPickPl || `Podwójna szansa 1X (${homeTeam})`,
        en: data?.recommendedPickEn || `Double Chance 1X (${homeTeam})`,
      },
      rationale: {
        pl:
          data?.rationalePl ||
          `Atut własnego boiska lekko faworyzuje ${homeTeam} w starciu z ${awayTeam} (${leagueName}).`,
        en:
          data?.rationaleEn ||
          `Home advantage slightly favors ${homeTeam} against ${awayTeam} in ${leagueName}.`,
      },
      keyStats: {
        pl: Array.isArray(data?.keyStatsPl)
          ? data.keyStatsPl.slice(0, 3)
          : [`Rozgrywki: ${leagueName}`, `Model bazowy 1-X-2: ${h}% / ${d}% / ${a}%`],
        en: Array.isArray(data?.keyStatsEn)
          ? data.keyStatsEn.slice(0, 3)
          : [`Competition: ${leagueName}`, `Baseline 1-X-2: ${h}% / ${d}% / ${a}%`],
      },
      ...(data ? {} : { fallback: true }),
    },
  };
}

export async function handleIntelligenceNews() {
  const bootstrap = await handleBootstrapFeed();
  const combined = [...bootstrap.news.slice(0, 12), ...bootstrap.transfers.slice(0, 8)];

  const items = combined.map((s) => ({
    category: s.category === 'transfer' ? 'transfer' : 'news',
    headlineEn: s.title,
    headlinePl: s.title,
    summaryEn: s.summary,
    summaryPl: s.summary,
    sourceName: s.sourceName,
    sourceUrl: s.sourceUrl,
    publishedAt: s.publishedAt,
    reliability: s.category === 'transfer' ? 7 : 8,
    imageUrl: s.imageUrl,
  }));

  const groundedSources = combined
    .filter((s) => Boolean(s.sourceUrl))
    .slice(0, 12)
    .map((s) => ({
      title: s.sourceName,
      url: s.sourceUrl,
    }));

  return {
    status: 200,
    payload: {
      items,
      groundedSources,
      fetchedAt: bootstrap.generatedAt,
      modelUsed: 'rss-bootstrap-live',
    },
  };
}
