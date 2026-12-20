"use client";
import { useEffect, useRef, useState } from "react";
import type { PDFDocumentProxy, RenderTask } from "pdfjs-dist";
import { Button } from "@/components/ui/button";
import Loading from "../loading";

// Fetch the existing owner-scoped attachment. Render pixels only, never PDF actions or links.
export function PdfPreview({ id }: { id: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [pdf, setPdf] = useState<PDFDocumentProxy>();
  const [page, change] = useState(1);
  const [ready, rendered] = useState(0);
  const [failed, fail] = useState(false);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    let release: (() => void) | undefined;
    async function open() {
      const [lib, bytes] = await Promise.all([
        import("pdfjs-dist"),
        fetch("/api/resumes/" + id, {
          cache: "no-store",
          signal: controller.signal,
        }).then((r) => {
          if (
            !r.ok ||
            r.headers.get("Content-Type")?.split(";")[0] !== "application/pdf"
          )
            throw Error();
          return r.arrayBuffer();
        }),
      ]);
      if (controller.signal.aborted) return;
      lib.GlobalWorkerOptions.workerSrc = new URL(
        "pdfjs-dist/build/pdf.worker.min.mjs",
        import.meta.url,
      ).href;
      const task = lib.getDocument({
        data: bytes,
        isEvalSupported: false,
        enableXfa: false,
        maxImageSize: 16777216,
      });
      release = () => {
        void task.destroy();
      };
      const doc = await task.promise;
      if (!controller.signal.aborted) setPdf(doc);
    }
    queueMicrotask(() => {
      if (!controller.signal.aborted)
        void open().catch(() => {
          if (!controller.signal.aborted) fail(true);
        });
    });
    return () => {
      controller.abort();
      release?.();
    };
  }, [id, attempt]);
  useEffect(() => {
    if (!pdf) return;
    let cancelled = false,
      task: RenderTask | undefined;
    async function draw(doc: PDFDocumentProxy) {
      const source = await doc.getPage(page);
      const target = canvas.current;
      if (cancelled || !target) return;
      const { width, height } = source.getViewport({ scale: 1 });
      const viewport = source.getViewport({
        scale: Math.min(1440 / width, 2048 / height),
      });
      target.width = Math.ceil(viewport.width);
      target.height = Math.ceil(viewport.height);
      task = source.render({ canvas: target, viewport });
      await task.promise;
      if (!cancelled) {
        rendered(page);
        source.cleanup();
      }
    }
    draw(pdf).catch(() => {
      if (!cancelled) fail(true);
    });
    return () => {
      cancelled = true;
      task?.cancel();
    };
  }, [pdf, page]);
  if (failed)
    return (
      <p role="alert">
        PDF preview unavailable. Try extracted text or download the original.{" "}
        <Button
          variant="outline"
          onClick={() => {
            setPdf(undefined);
            rendered(0);
            fail(false);
            retry((n) => n + 1);
          }}
        >
          Retry
        </Button>
      </p>
    );
  return (
    <div className="min-h-64">
      {pdf && pdf.numPages > 1 && (
        <div className="mb-3 flex items-center justify-between">
          <Button
            variant="outline"
            disabled={page === 1}
            onClick={() => {
              rendered(0);
              change(page - 1);
            }}
          >
            Previous
          </Button>
          <span>
            {page} / {pdf.numPages}
          </span>
          <Button
            variant="outline"
            disabled={page === pdf.numPages}
            onClick={() => {
              rendered(0);
              change(page + 1);
            }}
          >
            Next
          </Button>
        </div>
      )}
      {ready !== page && <Loading label="Rendering PDF…" />}
      <canvas
        aria-label={"Original resume page " + page}
        hidden={ready !== page}
        ref={canvas}
        className="w-full border bg-white"
      />
    </div>
  );
}
