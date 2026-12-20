import {aiEnabled} from "@/lib/beta";
import OpenAI from "openai";

const isOpenRouter = !!process.env.OPENROUTER_API_KEY;
let client: OpenAI | undefined;

export function getOpenAIClient() {
  const fixture = process.env.NODE_ENV !== "production" ? process.env.JOBPILOT_AI_FIXTURE_ORIGIN : undefined;
  if (fixture) {
    const url = new URL(fixture);
    if (process.env.JOBPILOT_DISABLE_EXTERNAL_INTEGRATIONS !== "1" || url.protocol !== "http:"
      || url.hostname !== "127.0.0.1" || url.username || url.password) throw new Error("Invalid AI fixture configuration.");
    return new OpenAI({ apiKey: "synthetic-fixture", baseURL: new URL("/v1", url).href, timeout: 12000, maxRetries: 0 });
  }
  if (!aiEnabled()) throw new Error("AI integration is disabled.");
  client ??= new OpenAI({
    apiKey: process.env.OPENROUTER_API_KEY || process.env.OPENAI_API_KEY,
    baseURL: isOpenRouter ? "https://openrouter.ai/api/v1" : undefined,
    timeout: 12000, maxRetries: 0,
  });
  return client;
}

export const defaultModel = isOpenRouter
  ? process.env.OPENROUTER_MODEL?.trim() || "openai/gpt-4o-mini"
  : process.env.OPENAI_MODEL?.trim() || "gpt-4o-mini";
