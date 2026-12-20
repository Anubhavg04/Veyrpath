import { z } from "zod";

export class BodyLimitError extends Error {}

export async function readBody(request: Request, maxBytes: number) {
  const contentLength = request.headers.get("content-length");
  if (contentLength && Number(contentLength) > maxBytes) throw new BodyLimitError();
  const reader = request.body?.getReader();
  if (!reader) return new Uint8Array();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const next = await reader.read();
      if (next.done) break;
      total += next.value.byteLength;
      if (total > maxBytes) {
        void reader.cancel().catch(() => {});
        throw new BodyLimitError();
      }
      chunks.push(next.value);
    }
    const bytes = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return bytes;
  } finally { reader.releaseLock(); }
}

export async function readJson(request: Request, maxBytes = 128 * 1024): Promise<unknown> {
  return JSON.parse(new TextDecoder().decode(await readBody(request, maxBytes)));
}

export function paging(url: URL, defaultLimit = 20) {
  const page = z.coerce.number().int().min(1).max(100000).catch(1).parse(url.searchParams.get("page") ?? 1);
  const limit = z.coerce.number().int().min(1).max(100).catch(defaultLimit).parse(url.searchParams.get("limit") ?? defaultLimit);
  return { page, limit, skip: (page - 1) * limit };
}

export const optionalUrl = z.string().trim().max(2048).url().refine((value) => {
  const url = new URL(value);
  return ["https:", "http:"].includes(url.protocol) && !url.username && !url.password;
}).nullable().optional();

export const shortText = z.string().trim().max(255);
