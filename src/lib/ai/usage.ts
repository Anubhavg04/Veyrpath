import {aiEnabled} from "@/lib/beta";
import { APIConnectionTimeoutError } from "openai";
import { AsyncLocalStorage } from "node:async_hooks";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { defaultModel } from "./client";
import { digest, privateJson } from "@/lib/security/auth";
import { withWorkspace, workspaceSession } from "@/lib/security/workspace";

import {
  reported,
  settlement,
  failureType,
  lifetime,
  version,
  maxOutput,
  windowStart,
  type Report,
} from "./accounting";
import { ANALYZE_MATCH_PROMPT, EXTRACT_JOB_PROMPT } from "./prompts";
import { zodResponseFormat } from "openai/helpers/zod";

const usage = new AsyncLocalStorage<{ report: Report }>();
export const completionLimit = maxOutput;
export function recordUsage(response: unknown) {
  const meter = usage.getStore();
  if (meter) meter.report = reported(response);
}
const endpoint = process.env.OPENROUTER_API_KEY
  ? "https://openrouter.ai/api/v1"
  : process.env.OPENAI_BASE_URL || "https://api.openai.com/v1";
const fixture =
  !!(
    process.env.NODE_ENV !== "production" &&
    process.env.JOBPILOT_AI_FIXTURE_ORIGIN
  ) || /^http:\/\/127\.0\.0\.1[:/]/.test(endpoint);
const gateway = fixture
  ? "fixture"
  : process.env.OPENROUTER_API_KEY
    ? "openrouter"
    : process.env.OPENAI_BASE_URL
      ? "custom"
      : "openai";
export const cacheRevision = digest(
  JSON.stringify([
    version,
    defaultModel,
    gateway,
    endpoint,
    EXTRACT_JOB_PROMPT,
    ANALYZE_MATCH_PROMPT,
    completionLimit,
  ]),
);
export const workflowKey = (post: string) =>
  digest("opportunity:" + post.trim());
export class AiRejection extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

export function aiError(error: unknown) {
  if (error instanceof Error && error.message === "AI integration is disabled.")
    return privateJson(
      {
        error:
          "External AI is disabled. Try the fictional demo or review saved opportunities.",
      },
      503,
    );
  if (error instanceof AiRejection)
    return privateJson({ error: error.message }, error.status);
  return privateJson(
    { error: "AI provider could not complete the request. Try again." },
    502,
  );
}

function setting(name: string, fallback: number) {
  return z.coerce
    .number()
    .int()
    .min(1)
    .max(10000000)
    .catch(fallback)
    .parse(process.env[name] ?? fallback);
}

export function aiLimits() {
  return {
    dailyRequests: setting("JOBPILOT_AI_DAILY_REQUESTS", 30),
    dailyTokens: setting("JOBPILOT_AI_DAILY_TOKENS", 500000),
    perMinute: setting("JOBPILOT_AI_PER_MINUTE", 8),
    concurrency: setting("JOBPILOT_AI_CONCURRENCY", 2),
  };
}

export const utcBudgetStart = windowStart;
type Links = {
  workflow: string;
  candidateRevision?: string;
  snapshot?: unknown;
};
export function schemaRevision(schema: z.ZodType) {
  return digest(JSON.stringify(zodResponseFormat(schema, "response")));
}
export async function useAi<T>(
  kind: "extract" | "match",
  input: unknown,
  schema: z.ZodType<T>,
  run: () => Promise<T | null>,
  links?: Links,
): Promise<T> {
  const { userId } = workspaceSession();
  if(!aiEnabled())throw new Error("AI integration is disabled.");
  const source = JSON.stringify(input);
  const workflow = links?.workflow ?? workflowKey(String(input));
  const requestKey = digest(
    JSON.stringify([
      cacheRevision,
      schemaRevision(schema),
      kind,
      source,
      links?.candidateRevision,
    ]),
  );
  const limits = aiLimits();
  // Upper bound in bytes, including the system prompt, response format and a framing allowance.
  const bytes =
    Buffer.byteLength(source) +
    Buffer.byteLength(
      kind === "extract" ? EXTRACT_JOB_PROMPT : ANALYZE_MATCH_PROMPT,
    ) +
    Buffer.byteLength(JSON.stringify(zodResponseFormat(schema, "response")));
  const held = Math.max(
    Buffer.byteLength(source) + 13000,
    bytes + maxOutput + 2048,
  );
  const base = {
    version,
    workflow,
    gateway,
    requestedModel: defaultModel,
    held,
  };
  const reservation = await withWorkspace(async (tx) => {
    const now = new Date(),
      today = windowStart(now),
      activeSince = new Date(+now - lifetime),
      recentSince = new Date(+now - 60000);
    await tx.aiUsage.updateMany({
      where: { userId, status: "pending", createdAt: { lt: activeSince } },
      data: { status: "timeout", finishedAt: now },
    });
    const prev = await tx.aiUsage.findFirst({
      where: {
        userId,
        requestKey,
        OR: [
          { status: "pending" },
          { status: "complete", createdAt: { gte: today } },
        ],
      },
      orderBy: { createdAt: "desc" },
      select: { result: true, status: true },
    });
    if (prev?.status === "pending")
      throw new AiRejection("The same AI request is already running.", 409);
    const snapshot = schema.safeParse(links?.snapshot);
    const cached = snapshot.success
      ? snapshot
      : schema.safeParse((prev?.result as { data?: unknown } | null)?.data);
    if (cached.success) {
      // Aggregate replays by account, workflow, operation, cache layer and UTC day.
      const layer = snapshot.success ? "snapshot" : "request";
      const key = digest(
        JSON.stringify(["cached", workflow, kind, layer, today]),
      );
      const hit = await tx.aiUsage.findFirst({
        where: { userId, requestKey: key, status: "cached" },
        select: { id: true, result: true },
      });
      const meter = {
        version,
        workflow,
        layer,
        hits:
          1 +
          ((hit?.result as { meter?: { hits?: number } } | null)?.meter?.hits ??
            0),
      };
      if (hit)
        await tx.aiUsage.update({
          where: { id: hit.id },
          data: { result: { meter }, finishedAt: now },
        });
      else
        await tx.aiUsage.create({
          data: {
            userId,
            kind,
            requestKey: key,
            status: "cached",
            reservedTokens: 0,
            actualTokens: 0,
            createdAt: now,
            finishedAt: now,
            result: { meter },
          },
        });
      return { cached: cached.data } as const;
    }
    const [counts] = await tx.$queryRaw<
      { daily: number; tokens: number; recent: number; active: number }[]
    >`
 SELECT count(*) FILTER(WHERE "createdAt">=${today})::int AS daily,
 coalesce(sum("reservedTokens") FILTER(WHERE "createdAt">=${today}),0)::float8 AS tokens,
 count(*) FILTER(WHERE "createdAt">=${recentSince})::int AS recent,
 count(*) FILTER(WHERE status='pending')::int AS active
 FROM "AiUsage" WHERE "userId"=${userId} AND status<>'cached' AND "createdAt">=${new Date(Math.min(+today, +activeSince))}`;
    if (
      counts.daily >= limits.dailyRequests ||
      counts.tokens + held > limits.dailyTokens ||
      counts.recent >= limits.perMinute ||
      counts.active >= limits.concurrency
    )
      throw new AiRejection("AI usage limit reached. Try again later.", 429);
    return tx.aiUsage.create({
      data: {
        userId,
        kind,
        requestKey,
        reservedTokens: held,
        createdAt: now,
        result: { meter: base },
      },
      select: { id: true },
    });
  }, true);
  if ("cached" in reservation) return reservation.cached as T;
  const reservationId = reservation.id;
  const state = { report: reported(null) },
    start = Date.now();
  async function finish(status: string, data?: T) {
    const r = state.report;
    const meter = {
      ...base,
      ...r,
      unit:
        gateway === "openrouter"
          ? "credits"
          : gateway === "fixture"
            ? "fixture"
            : "providerUnits",
      elapsedMs: Date.now() - start,
    };
    const updated = await withWorkspace(
      (tx) =>
        tx.aiUsage.updateMany({
          where: { id: reservationId, userId, status: "pending" },
          data: {
            status,
            result: {
              meter,
              ...(status === "complete" ? { data } : {}),
            } as Prisma.InputJsonValue,
            actualTokens: r.reconciled,
            reservedTokens: settlement(held, r),
            finishedAt: new Date(),
          },
        }),
      true,
    );
    if (!updated.count)
      throw new AiRejection(
        "The reservation expired. Retry the operation.",
        409,
      );
  }
  let result: T;
  try {
    const response = await usage.run(state, run);
    result = schema.parse(response);
  } catch (error) {
    const status =
      error instanceof APIConnectionTimeoutError
        ? "timeout"
        : failureType(error);
    await finish(status);
    if (status === "invalid")
      throw new AiRejection("The provider returned an invalid response. Retry the operation.", 502);
    if (status === "timeout")
      throw new AiRejection(
        "The AI provider timed out. Retry the operation.",
        504,
      );
    throw error;
  }
  await finish("complete", result);
  return result;
}
