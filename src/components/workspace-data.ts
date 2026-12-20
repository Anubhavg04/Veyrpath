"use client";

import { useEffect, useState } from "react";

export function useWorkspaceData<T>(url: string, retainOnRefresh = false) {
  const [revision, setRevision] = useState(0);
  const key = url + ":" + revision;
  const [result, setResult] = useState<{
    key: string;
    url: string;
    data?: T;
    error?: string;
  }>();
  useEffect(() => {
    const controller = new AbortController();
    // A development Strict Mode mount can be disposed before the first request starts.
    queueMicrotask(() => {
      if (controller.signal.aborted) return;
      void fetch(url, { signal: controller.signal, cache: "no-store" })
        .then(async (response) => {
          const body = await response.json();
          if (!response.ok)
            throw new Error(body.error ?? "Could not load data.");
          if (!controller.signal.aborted) setResult({ url, key, data: body });
        })
        .catch((error) => {
          if (!controller.signal.aborted)
            setResult({
              url,
              key,
              error:
                error instanceof Error ? error.message : "Could not load data.",
            });
        });
    });
    return () => controller.abort();
  }, [key, url]);
  return {
    data:
      result && (result.key === key || (retainOnRefresh && result.url === url))
        ? result.data
        : undefined,
    error: result?.key === key ? result.error : undefined,
    loading: result?.key !== key,
    refresh: () => setRevision((value) => value + 1),
  };
}

export async function workspaceMutation(
  url: string,
  method: string,
  payload: unknown,
) {
  const response = await fetch(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const body = await response.json();
  if (!response.ok) throw new Error(body.error ?? "Request failed.");
  return body;
}
