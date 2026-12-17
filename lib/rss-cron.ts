import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  isDedicatedTransferFeed,
  processRssItemWithAi,
  type AiProcessorOptions,
  type IncomingRssItem,
} from './ai-processor';
import {
  defaultTransferStore,
  type TransferRumorRecord,
  type TransferRumorStore,
  type UpsertTransferAction,
} from './transfer-store';

export interface RssFeedConfig {
  id: string;
  name: string;
  url: string;
  sourceName: string;
  isTransferFeed: boolean;
  language: 'pl' | 'en' | 'de';
}

export const RSS_FEEDS: RssFeedConfig[] = [
  {
    id: 'sky-sports-transfer-centre',
    name: 'Sky Sports Transfer Centre',
    url: 'https://www.skysports.com/rss/12040',
    sourceName: 'Sky Sports Transfer Centre',
    isTransferFeed: true,
    language: 'en',
  },
  {
    id: 'transfery-info',
    name: 'Transfery.info',
    url: 'https://transfery.info/rss',
    sourceName: 'Transfery.info',
    isTransferFeed: true,
    language: 'pl',
  },
  {
    id: 'bbc-sport-football',
    name: 'BBC Sport Football',
    url: 'https://feeds.bbci.co.uk/sport/football/rss.xml',
    sourceName: 'BBC Sport',
    isTransferFeed: false,
    language: 'en',
  },
  {
    id: 'meczyki-pl',
    name: 'Meczyki.pl',
    url: 'https://www.meczyki.pl/rss',
    sourceName: 'Meczyki.pl',
    isTransferFeed: false,
    language: 'pl',
  },
  {
    id: 'kicker-fussball',
    name: 'Kicker Football',
    url: 'https://newsfeed.kicker.de/news/fussball',
    sourceName: 'Kicker',
    isTransferFeed: false,
    language: 'de',
  },
];

export interface RssItemProcessingOutcome {
  item: IncomingRssItem;
  isTransfer: boolean;
  triggeredByDedicatedFeed: boolean;
  action: UpsertTransferAction | 'non_transfer' | 'error';
  record?: TransferRumorRecord;
  error?: string;
}

export interface RssCronRunSummary {
  ranAt: string;
  fetchedFeeds: number;
  fetchedItems: number;
  processedTransfers: number;
  inserted: number;
  updated: number;
  skippedWeaker: number;
  nonTransfer: number;
  errors: Array<{ source: string; message: string }>;
  outcomes: RssItemProcessingOutcome[];
}

export interface RssCronPipelineOptions extends AiProcessorOptions {
  feeds?: RssFeedConfig[];
  store?: TransferRumorStore;
  fetchImpl?: typeof fetch;
  maxItemsPerFeed?: number;
  timeoutMs?: number;
  now?: Date;
  skipClassificationForTransferFeeds?: boolean;
}

function decodeXmlEntities(input: string): string {
  return input
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#39;/g, "'")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex: string) =>
      String.fromCodePoint(parseInt(hex, 16))
    )
    .replace(/&#(\d+);/g, (_, dec: string) =>
      String.fromCodePoint(parseInt(dec, 10))
    );
}

function stripHtml(input: string): string {
  return decodeXmlEntities(input)
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractTagContent(block: string, tagName: string): string | undefined {
  const escaped = tagName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`<${escaped}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${escaped}>`, 'i');
  const match = block.match(regex);
  return match?.[1];
}

function extractAtomLink(block: string): string | undefined {
  const hrefMatch = block.match(/<link\b[^>]*\bhref=["']([^"']+)["'][^>]*\/?>/i);
  if (hrefMatch?.[1]) return decodeXmlEntities(hrefMatch[1]).trim();
  const tagContent = extractTagContent(block, 'link');
  return tagContent ? stripHtml(tagContent) : undefined;
}

/**
 * Lightweight RSS 2.0 and Atom XML parser with CDATA and HTML entity handling.
 */
export function parseRssXml(xml: string, feed: RssFeedConfig): IncomingRssItem[] {
  const items: IncomingRssItem[] = [];
  const itemMatches = xml.match(/<item\b[\s\S]*?<\/item>/gi) ?? [];
  const entryMatches =
    itemMatches.length === 0 ? (xml.match(/<entry\b[\s\S]*?<\/entry>/gi) ?? []) : [];
  const blocks = itemMatches.length > 0 ? itemMatches : entryMatches;

  for (const block of blocks) {
    const rawTitle = extractTagContent(block, 'title');
    const title = rawTitle ? stripHtml(rawTitle) : '';
    const link = extractAtomLink(block) || '';
    if (!title || !link) continue;

    const rawDesc =
      extractTagContent(block, 'description') ??
      extractTagContent(block, 'summary') ??
      '';
    const rawContent =
      extractTagContent(block, 'content:encoded') ??
      extractTagContent(block, 'content') ??
      '';
    const rawDate =
      extractTagContent(block, 'pubDate') ??
      extractTagContent(block, 'updated') ??
      extractTagContent(block, 'published');
    const rawGuid =
      extractTagContent(block, 'guid') ?? extractTagContent(block, 'id');
    const rawAuthor =
      extractTagContent(block, 'dc:creator') ?? extractTagContent(block, 'author');

    const authorClean = rawAuthor ? stripHtml(rawAuthor) : '';
    const sourceName =
      authorClean && authorClean.length <= 60 && !authorClean.includes('@')
        ? `${feed.sourceName} (${authorClean})`
        : feed.sourceName;

    let publishedAt: string | undefined;
    if (rawDate) {
      const parsedMs = Date.parse(stripHtml(rawDate));
      if (Number.isFinite(parsedMs)) {
        publishedAt = new Date(parsedMs).toISOString();
      }
    }

    items.push({
      guid: rawGuid ? stripHtml(rawGuid) : link,
      title,
      link,
      summary: stripHtml(rawDesc),
      content: stripHtml(rawContent),
      publishedAt,
      sourceName,
      feedName: feed.name,
      feedUrl: feed.url,
      isTransferFeed: feed.isTransferFeed,
    });
  }

  return items;
}

/**
 * Processes a single RSS item: classifies via Gemini, invokes extractTransferDetails()
 * whenever classified as a transfer rumor OR coming from a dedicated transfer feed,
 * and upserts the extracted deal into TransferRumor (with 7-day stronger-source deduplication).
 */
export async function processRssItem(
  item: IncomingRssItem,
  options?: Pick<
    RssCronPipelineOptions,
    'client' | 'apiKey' | 'model' | 'store' | 'now' | 'skipClassificationForTransferFeeds'
  >
): Promise<RssItemProcessingOutcome> {
  const store = options?.store ?? defaultTransferStore;
  const now = options?.now ?? new Date();
  const dedicatedFeed = isDedicatedTransferFeed(item);

  try {
    const aiResult = await processRssItemWithAi(item, {
      client: options?.client,
      apiKey: options?.apiKey,
      model: options?.model,
      skipClassificationForTransferFeeds:
        options?.skipClassificationForTransferFeeds ?? true,
    });

    if (!aiResult.transferDetails) {
      return {
        item,
        isTransfer: false,
        triggeredByDedicatedFeed: dedicatedFeed,
        action: 'non_transfer',
      };
    }

    const upsertResult = store.upsertTransferRumor(
      {
        ...aiResult.transferDetails,
        sourceName: item.sourceName,
        sourceUrl: item.link,
        feedName: item.feedName,
        keywords: aiResult.classification?.keywords ?? [],
      },
      now
    );

    return {
      item,
      isTransfer: true,
      triggeredByDedicatedFeed: aiResult.triggeredByDedicatedFeed,
      action: upsertResult.action,
      record: upsertResult.record,
    };
  } catch (err) {
    return {
      item,
      isTransfer: dedicatedFeed,
      triggeredByDedicatedFeed: dedicatedFeed,
      action: 'error',
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

/**
 * Executes one full RSS cron ingestion cycle across all configured feeds.
 */
export async function runRssCronPipeline(
  options?: RssCronPipelineOptions
): Promise<RssCronRunSummary> {
  const feeds = options?.feeds ?? RSS_FEEDS;
  const fetchImpl = options?.fetchImpl ?? fetch;
  const maxItemsPerFeed = options?.maxItemsPerFeed ?? 10;
  const timeoutMs = options?.timeoutMs ?? 12_000;
  const now = options?.now ?? new Date();

  const summary: RssCronRunSummary = {
    ranAt: now.toISOString(),
    fetchedFeeds: 0,
    fetchedItems: 0,
    processedTransfers: 0,
    inserted: 0,
    updated: 0,
    skippedWeaker: 0,
    nonTransfer: 0,
    errors: [],
    outcomes: [],
  };

  for (const feed of feeds) {
    let xml: string;
    try {
      const response = await fetchImpl(feed.url, {
        headers: {
          'User-Agent': 'PitchPulse-RSS-Bot/1.0 (+https://pitchpulse.media)',
          Accept: 'application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.8',
        },
        signal: AbortSignal.timeout(timeoutMs),
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status} ${response.statusText}`);
      }
      xml = await response.text();
      summary.fetchedFeeds += 1;
    } catch (err) {
      summary.errors.push({
        source: feed.name,
        message: err instanceof Error ? err.message : String(err),
      });
      continue;
    }

    const parsedItems = parseRssXml(xml, feed).slice(0, maxItemsPerFeed);
    summary.fetchedItems += parsedItems.length;

    for (const item of parsedItems) {
      const outcome = await processRssItem(item, {
        client: options?.client,
        apiKey: options?.apiKey,
        model: options?.model,
        store: options?.store,
        now,
        skipClassificationForTransferFeeds:
          options?.skipClassificationForTransferFeeds ?? true,
      });

      summary.outcomes.push(outcome);

      if (outcome.action === 'inserted') {
        summary.processedTransfers += 1;
        summary.inserted += 1;
      } else if (outcome.action === 'updated') {
        summary.processedTransfers += 1;
        summary.updated += 1;
      } else if (outcome.action === 'skipped_weaker') {
        summary.processedTransfers += 1;
        summary.skippedWeaker += 1;
      } else if (outcome.action === 'non_transfer') {
        summary.nonTransfer += 1;
      } else if (outcome.action === 'error') {
        summary.errors.push({
          source: `${feed.name} :: ${item.title}`,
          message: outcome.error || 'Unknown error',
        });
      }
    }
  }

  return summary;
}

export interface CronSchedulerHandle {
  stop: () => void;
  triggerNow: () => Promise<RssCronRunSummary | null>;
  getLastSummary: () => RssCronRunSummary | null;
}

/**
 * Starts a recurring RSS cron scheduler with overlap protection.
 */
export function startRssCronScheduler(
  options?: RssCronPipelineOptions & {
    intervalMs?: number;
    runImmediately?: boolean;
    onRunComplete?: (summary: RssCronRunSummary) => void;
  }
): CronSchedulerHandle {
  const intervalMs =
    options?.intervalMs ??
    Math.max(60_000, Number(process.env.RSS_CRON_INTERVAL_MS || 15 * 60 * 1000));
  let isRunning = false;
  let lastSummary: RssCronRunSummary | null = null;

  const triggerNow = async (): Promise<RssCronRunSummary | null> => {
    if (isRunning) return null;
    isRunning = true;
    try {
      const summary = await runRssCronPipeline(options);
      lastSummary = summary;
      options?.onRunComplete?.(summary);
      return summary;
    } finally {
      isRunning = false;
    }
  };

  if (options?.runImmediately) {
    void triggerNow();
  }

  const timer = setInterval(() => {
    void triggerNow();
  }, intervalMs);

  // Do not keep Node process alive solely for the background timer
  if (typeof timer.unref === 'function') {
    timer.unref();
  }

  return {
    stop: () => clearInterval(timer),
    triggerNow,
    getLastSummary: () => lastSummary,
  };
}

// Allow running `tsx lib/rss-cron.ts` directly as a one-shot cron job
const isDirectCliExecution =
  typeof process !== 'undefined' &&
  process.argv[1] &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isDirectCliExecution) {
  import('dotenv/config')
    .catch(() => {})
    .then(() => runRssCronPipeline())
    .then((summary) => {
      console.log(
        JSON.stringify(
          {
            ranAt: summary.ranAt,
            fetchedFeeds: summary.fetchedFeeds,
            fetchedItems: summary.fetchedItems,
            processedTransfers: summary.processedTransfers,
            inserted: summary.inserted,
            updated: summary.updated,
            skippedWeaker: summary.skippedWeaker,
            nonTransfer: summary.nonTransfer,
            errors: summary.errors,
          },
          null,
          2
        )
      );
    })
    .catch((err) => {
      console.error('RSS cron pipeline failed:', err);
      process.exitCode = 1;
    });
}
