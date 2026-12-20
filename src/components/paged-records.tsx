"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";

type Pagination = {
  page: number;
  limit: number;
  total?: number;
  hasNextPage: boolean;
};
type Result<T> = {
  key: string;
  rows: T[];
  pagination?: Pagination;
  error?: string;
};

export function usePaged<T>(
  endpoint: string,
  collection: string,
  filters: Record<string, string> = {},
) {
  const query = filters.q;
  const [settled, setSettled] = useState(query);
  useEffect(() => {
    if (query === settled) return;
    const timer = setTimeout(() => setSettled(query), 220);
    return () => clearTimeout(timer);
  }, [query, settled]);
  const search = new URLSearchParams(
    query === undefined ? filters : { ...filters, q: settled ?? "" },
  ).toString();
  const [position, setPosition] = useState({ search, page: 1 });
  const [reload, setReload] = useState(0);
  const page = position.search === search ? position.page : 1;
  const uri = `${endpoint}?${search ? `${search}&` : ""}page=${page}`;
  const key = `${uri}:${reload}`;
  const [state, setState] = useState<Result<T>>();
  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      try {
        const response = await fetch(uri, {
          signal: controller.signal,
          cache: "no-store",
        });
        if (!response.ok) throw new Error();
        const json: Record<string, unknown> = await response.json();
        if (!Array.isArray(json[collection])) throw new Error();
        if (!controller.signal.aborted) {
          setState({
            key,
            rows: json[collection] as T[],
            pagination: json.pagination as Pagination | undefined,
          });
        }
      } catch {
        if (!controller.signal.aborted)
          setState({ key, rows: [], error: "Could not load these records." });
      }
    })();
    return () => controller.abort();
  }, [key, uri, collection]);

  const current = state?.key === key ? state : undefined;
  return {
    rows: current?.rows ?? [],
    loading: !current,
    error: current?.error,
    page,
    total: current?.pagination?.total,
    hasNextPage: current?.pagination?.hasNextPage ?? false,
    setPage: (next: number) => setPosition({ search, page: next }),
    refresh: () => setReload((value) => value + 1),
  };
}

export function PageControls({
  data,
}: {
  data: {
    page: number;
    hasNextPage: boolean;
    loading: boolean;
    error?: string;
    setPage: (page: number) => void;
    refresh: () => void;
  };
}) {
  if (data.error)
    return (
      <div role="alert" className="flex items-center gap-3">
        {data.error}
        <Button size="sm" variant="outline" onClick={data.refresh}>
          Retry
        </Button>
      </div>
    );
  if (!data.hasNextPage && data.page === 1) return null;
  return (
    <nav aria-label="Pagination" className="flex items-center gap-3">
      <Button
        variant="outline"
        size="sm"
        disabled={data.page === 1 || data.loading}
        onClick={() => data.setPage(data.page - 1)}
      >
        Previous
      </Button>
      <span>Page {data.page}</span>
      <Button
        variant="outline"
        size="sm"
        disabled={!data.hasNextPage || data.loading}
        onClick={() => data.setPage(data.page + 1)}
      >
        Next
      </Button>
    </nav>
  );
}

export async function companyOptions() {
  const choices: { id: string; name: string }[] = [];
  for (let page = 1; ; page += 1) {
    const response = await fetch(`/api/crm/companies?limit=100&page=${page}`, {
      cache: "no-store",
    });
    if (!response.ok) throw new Error("Companies could not be loaded.");
    const data: {
      companies: { id: string; name: string }[];
      pagination: Pagination;
    } = await response.json();
    choices.push(...data.companies);
    if (!data.pagination.hasNextPage) return choices;
  }
}
