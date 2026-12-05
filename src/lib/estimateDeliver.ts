/*
 * estimateDeliver — port of the ESTIMATE DELIVERY script in index.html
 * (lines 2314-2402), as a typed module. Same semantics:
 *  - one idempotency key per submission: minted lazily on first send,
 *    REUSED across retries and failed sends, cleared only after the
 *    server answers OK (so the next submission gets a fresh key);
 *  - `resetEstimateDeliverKey()` is the old window.estimateReset (called
 *    on each fresh form open, never while a send is in flight);
 *  - at most two attempts, 12s abort per attempt, 700ms gap, and the
 *    second attempt only when there was NO answer at all (network /
 *    timeout) — an HTTP error is final and carries status + body;
 *  - with no connection at all (navigator.onLine === false) it rejects
 *    immediately with `offline: true` and does not retry;
 *  - the posted body has EXACTLY these keys, in this order:
 *    service, zip, home, age, timing, name, phone, email, notes, claim,
 *    website, elapsed, slug, idempotencyKey.
 * The endpoint/fetch are injectable only so the payload shape can be
 * verified against a fake without a browser; production defaults match
 * the template (`fetch('/api/lead', …)`).
 */

export interface EstimateCollected {
  service: string;
  zip: string;
  home: string;
  age: string;
  timing: string;
  name: string;
  phone: string;
  email: string;
  notes: string;
  claim: boolean;
  website: string;
  elapsed: number;
}

export interface EstimateBody extends EstimateCollected {
  slug: string;
  idempotencyKey: string;
}

export interface EstimateDeliverError extends Error {
  /** HTTP status when the server answered; absent on a no-answer failure. */
  status?: number;
  /** Parsed response body (field errors / unavailable) when the server answered. */
  body?: Record<string, unknown>;
  /** True when no answer arrived at all (drop, timeout, abort). */
  network?: boolean;
  /** True when the browser reported no connection up front. */
  offline?: boolean;
}

export interface EstimateDeliverOptions {
  endpoint?: string;
  fetchFn?: typeof fetch;
}

const ATTEMPT_MS = 12000;
const RETRY_GAP_MS = 700;

let key = "";

export function newIdempotencyKey(): string {
  try {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
  } catch {
    /* fall through to the manual mint below */
  }
  const b = new Uint8Array(16);
  try {
    crypto.getRandomValues(b);
  } catch {
    for (let i = 0; i < 16; i++) b[i] = Math.floor(Math.random() * 256);
  }
  let out = "k";
  for (let j = 0; j < 16; j++) out += ("0" + b[j].toString(16)).slice(-2);
  return out;
}

/** One fresh key (old window.estimateReset): call on a fresh form open. */
export function resetEstimateDeliverKey(): void {
  key = newIdempotencyKey();
}

/** The key currently in flight, or "" — for tests/diagnostics only. */
export function currentEstimateKey(): string {
  return key;
}

function noAnswer(offline: boolean): EstimateDeliverError {
  const e = new Error(offline ? "offline" : "send failed: no answer") as EstimateDeliverError;
  e.network = true;
  e.offline = offline;
  return e;
}

async function attempt(
  body: EstimateBody,
  endpoint: string,
  fetchFn: typeof fetch,
): Promise<Record<string, unknown>> {
  let ctl: AbortController | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    if (typeof AbortController !== "undefined") ctl = new AbortController();
  } catch {
    ctl = null;
  }
  const opts: RequestInit = {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  };
  if (ctl) {
    opts.signal = ctl.signal;
    timer = setTimeout(() => {
      try {
        ctl?.abort();
      } catch {
        /* already settled */
      }
    }, ATTEMPT_MS);
  }
  const done = () => {
    if (timer !== undefined) {
      clearTimeout(timer);
      timer = undefined;
    }
  };
  let r: Response;
  try {
    r = await fetchFn(endpoint, opts);
  } catch {
    done();
    throw noAnswer(false);
  }
  done();
  const parsed = await r.json().catch(() => ({}));
  const b = (parsed && typeof parsed === "object" ? parsed : {}) as Record<string, unknown>;
  if (!r.ok) {
    const e = new Error("send failed: " + r.status) as EstimateDeliverError;
    e.status = r.status;
    e.body = b;
    throw e;
  }
  return b;
}

/**
 * Post the collected answers to /api/lead. Resolves with the parsed body
 * ({ok…}, {held:true}, …); rejects with an EstimateDeliverError carrying
 * status/body for HTTP answers or network/offline flags for no-answer.
 */
export async function estimateDeliver(
  data: EstimateCollected,
  slug: string,
  options: EstimateDeliverOptions = {},
): Promise<Record<string, unknown>> {
  if (!key) key = newIdempotencyKey();
  const body: EstimateBody = {
    service: data.service,
    zip: data.zip,
    home: data.home,
    age: data.age,
    timing: data.timing,
    name: data.name,
    phone: data.phone,
    email: data.email,
    notes: data.notes,
    claim: data.claim,
    website: data.website,
    elapsed: data.elapsed,
    slug,
    idempotencyKey: key,
  };
  const endpoint = options.endpoint ?? "/api/lead";
  const fetchFn = options.fetchFn ?? ((...args: Parameters<typeof fetch>) => fetch(...args));

  let offline = false;
  try {
    offline = typeof navigator !== "undefined" && navigator.onLine === false;
  } catch {
    offline = false;
  }
  if (offline) throw noAnswer(true);

  let out: Record<string, unknown>;
  try {
    out = await attempt(body, endpoint, fetchFn);
  } catch (err) {
    const e = err as EstimateDeliverError;
    if (!e || !e.network) throw err;
    /* No answer at all: ONE retry after the gap, under the SAME key, so a
       server that finishes the first attempt late cannot store twice. */
    await new Promise((res) => setTimeout(res, RETRY_GAP_MS));
    out = await attempt(body, endpoint, fetchFn);
  }
  key = ""; /* next open is a new submission */
  return out;
}
