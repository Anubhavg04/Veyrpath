// Ledger v3 uses a namespaced envelope inside the existing RLS-protected JSONB
// column. No raw provider payload, prompt or candidate document is telemetry.
export const version = "v3";
export const maxOutput = 1000;
export const lifetime = 120000;
const object = (v: unknown): Record<string, unknown> =>
  v && typeof v === "object" ? (v as Record<string, unknown>) : {};
const count = (n: unknown) =>
  typeof n === "number" && Number.isSafeInteger(n) && n >= 0 && n <= 2147483647
    ? n
    : null;
const label = (s: unknown) =>
  typeof s === "string" && /^[a-z0-9][a-z0-9_. :/@+-]{0,119}$/i.test(s)
    ? s
    : null;
export function reported(raw: unknown) {
  const data = object(raw),
    u = object(data.usage);
  const input = count(u.prompt_tokens),
    output = count(u.completion_tokens),
    total = count(u.total_tokens);
  const sum = input !== null && output !== null ? count(input + output) : null;
  const cost =
    typeof u.cost === "number" && Number.isFinite(u.cost) && u.cost >= 0
      ? u.cost
      : null;
  const reconciled =
    total !== null && sum !== null && total !== sum ? null : (total ?? sum);
  return {
    model: label(data.model),
    provider: label(data.provider),
    input,
    output,
    total,
    cachedInput: count(object(u.prompt_tokens_details).cached_tokens),
    cost,
    reconciled,
  };
}
export type Report = ReturnType<typeof reported>;
export function settlement(held: number, r: Report) {
  // Do not release the hold on missing, zero or inconsistent telemetry.
  return r.reconciled
    ? r.reconciled
    : Math.max(
        held,
        r.total ?? 0,
        Math.min(2147483647, (r.input ?? 0) + (r.output ?? 0)),
      );
}
export function failureType(e: unknown) {
  const name = object(e).name;
  if (e instanceof Error && e.constructor.name === "APIConnectionTimeoutError")
    return "timeout";
  return name === "APIConnectionTimeoutError" ||
    name === "TimeoutError" ||
    name === "AbortError"
    ? "timeout"
    : name === "ZodError" || name === "SyntaxError"
      ? "invalid"
      : "failed";
}
export type LedgerRow = {
  kind: string;
  status: string;
  reservedTokens: number;
  actualTokens: number | null;
  createdAt: Date;
  meter: unknown;
};
export function totals(rows: LedgerRow[]) {
  let requests = 0,
    reportedTokens = 0,
    reservedTokens = 0,
    originalReservations = 0,
    inputTokens = 0,
    outputTokens = 0,
    missingSplits = 0,
    cacheHits = 0,
    unknownTokens = 0,
    unknownCosts = 0;
  const models: Record<string, number> = {};
  const statuses: Record<string, number> = {},
    operations: Record<string, number> = {},
    costs: Record<string, number> = {};
  for (const row of rows) {
    const meter = object(row.meter);
    if (row.status === "cached") {
      cacheHits += count(meter.hits) ?? 1;
      continue;
    }
    requests++;
    const route = [
      meter.gateway ?? "unknown",
      meter.provider ?? "unknown",
      meter.model ?? "unknown",
    ].join("/");
    models[route] = (models[route] ?? 0) + 1;
    statuses[row.status] = (statuses[row.status] ?? 0) + 1;
    operations[row.kind] = (operations[row.kind] ?? 0) + 1;
    originalReservations += count(meter.held) ?? row.reservedTokens;
    reservedTokens += row.reservedTokens;
    reportedTokens += row.actualTokens ?? 0;
    if (row.actualTokens === null) unknownTokens++;
    if (count(meter.input) === null || count(meter.output) === null)
      missingSplits++;
    inputTokens += count(meter.input) ?? 0;
    outputTokens += count(meter.output) ?? 0;
    if (typeof meter.cost === "number" && typeof meter.unit === "string")
      costs[meter.unit] = (costs[meter.unit] ?? 0) + meter.cost;
    else unknownCosts++;
  }
  return {
    requests,
    reportedTokens,
    reservedTokens,
    originalReservations,
    inputTokens,
    outputTokens,
    missingSplits,
    unknownTokens,
    cacheHits,
    avoidedCalls: cacheHits,
    models,
    reportedCostByUnit: costs,
    unknownCosts,
    statuses,
    operations,
  };
}
export function windowStart(now: Date, monthly = false) {
  return new Date(
    Date.UTC(
      now.getUTCFullYear(),
      now.getUTCMonth(),
      monthly ? 1 : now.getUTCDate(),
    ),
  );
}
