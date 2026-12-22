interface CachedIdempotentResponse {
  status: number;
  body: Record<string, unknown>;
  expiresAt: number;
}

const MAX_IDEMPOTENCY_ENTRIES = 1_000;
const IDEMPOTENCY_TTL_MS = 5 * 60_000;

const globalIdempotency = globalThis as unknown as {
  idempotencyResponses?: Map<string, CachedIdempotentResponse>;
  idempotencyInFlight?: Map<string, Promise<{ status: number; body: Record<string, unknown> }>>;
};

function getResponseMap(): Map<string, CachedIdempotentResponse> {
  return (globalIdempotency.idempotencyResponses ??= new Map());
}

function getInFlightMap(): Map<
  string,
  Promise<{ status: number; body: Record<string, unknown> }>
> {
  return (globalIdempotency.idempotencyInFlight ??= new Map());
}

export function normalizeIdempotencyKey(raw: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (trimmed.length < 8 || trimmed.length > 128) return null;
  if (!/^[a-zA-Z0-9._:-]+$/.test(trimmed)) return null;
  return trimmed;
}

export function getCachedIdempotentResponse(
  scopedKey: string
): { status: number; body: Record<string, unknown> } | null {
  const map = getResponseMap();
  const entry = map.get(scopedKey);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    map.delete(scopedKey);
    return null;
  }
  return { status: entry.status, body: entry.body };
}

export function getInFlightIdempotentRequest(
  scopedKey: string
): Promise<{ status: number; body: Record<string, unknown> }> | null {
  return getInFlightMap().get(scopedKey) ?? null;
}

export function trackIdempotentExecution(
  scopedKey: string,
  task: Promise<{ status: number; body: Record<string, unknown> }>
): Promise<{ status: number; body: Record<string, unknown> }> {
  const inFlight = getInFlightMap();
  const responses = getResponseMap();

  const wrapped = task
    .then((result) => {
      if (result.status >= 200 && result.status < 300) {
        if (responses.size >= MAX_IDEMPOTENCY_ENTRIES) {
          const now = Date.now();
          for (const [k, v] of responses) {
            if (v.expiresAt <= now) responses.delete(k);
          }
          if (responses.size >= MAX_IDEMPOTENCY_ENTRIES) {
            const oldest = responses.keys().next().value;
            if (oldest !== undefined) responses.delete(oldest);
          }
        }
        responses.set(scopedKey, {
          status: result.status,
          body: result.body,
          expiresAt: Date.now() + IDEMPOTENCY_TTL_MS,
        });
      }
      return result;
    })
    .finally(() => {
      if (inFlight.get(scopedKey) === wrapped) {
        inFlight.delete(scopedKey);
      }
    });

  inFlight.set(scopedKey, wrapped);
  return wrapped;
}
