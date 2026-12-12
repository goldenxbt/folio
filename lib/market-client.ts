import { getCoin, getInterval, getSpan } from "@/lib/coins";
import { getCandles, getRatioCandles, getQuotes } from "@/lib/market";
import type { CandlesResponse, QuotesResponse } from "@/lib/types";

export type CandleQuery = {
  coin: string;
  interval: string;
  span?: string | null;
  before?: string | null;
  versus?: string | null;
};

function assertBrowser(): void {
  if (typeof window === "undefined") {
    throw new Error("Market data is loaded in the browser.");
  }
}

function parseBefore(value: string | null | undefined): number | null {
  if (!value || !/^[0-9]{9,10}$/.test(value)) return null;
  const parsed = Number(value);
  const now = Math.floor(Date.now() / 1000);
  const oldest = now - 20 * 365 * 24 * 60 * 60;
  if (parsed < oldest || parsed > now + 24 * 60 * 60) return null;
  return parsed;
}

function unavailable(error: unknown): never {
  if (error instanceof Error && error.name === "AbortError") throw error;
  throw new Error("Market data is temporarily unavailable.");
}

/** Quote board previously served by GET /api/quotes. Runs in the browser. */
export async function loadQuotes(): Promise<QuotesResponse> {
  assertBrowser();
  try {
    const result = await getQuotes();
    return {
      updatedAt: Date.now(),
      source: result.source,
      quotes: result.quotes,
    };
  } catch (error) {
    unavailable(error);
  }
}

/** Candle history previously served by GET /api/candles. Runs in the browser. */
export async function loadCandles(query: CandleQuery): Promise<CandlesResponse> {
  assertBrowser();
  const coin = getCoin(query.coin ?? "");
  const interval = getInterval(query.interval ?? "");
  const spanParam = query.span ?? null;
  const span = spanParam ? getSpan(spanParam) : null;
  const before = parseBefore(query.before);
  const versusParam = query.versus ?? null;
  const versus = versusParam ? getCoin(versusParam) : null;

  if (!coin || !interval || (spanParam && !span) || (versusParam && !versus) || (before == null && !span)) {
    throw new Error("Unknown market.");
  }
  if (versus && versus.id === coin.id) {
    throw new Error("A ratio needs two different coins.");
  }

  const now = Math.floor(Date.now() / 1000);
  const earliest = span ? now - span.windowSec : now - interval.seconds * 300;

  try {
    const result = versus
      ? await getRatioCandles(coin, versus, interval, earliest, before)
      : await getCandles(coin, interval, earliest, before);
    return {
      coin: coin.id,
      interval: interval.name,
      intervalId: interval.id,
      span: span?.id ?? null,
      versus: versus?.id ?? null,
      source: result.source,
      candles: result.candles,
    };
  } catch (error) {
    unavailable(error);
  }
}
