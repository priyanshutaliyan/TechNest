import { useEffect, useRef, useState } from "react";
import { getDocument, GlobalWorkerOptions } from "pdfjs-dist";
import worker from "pdfjs-dist/build/pdf.worker.min.mjs?url";

GlobalWorkerOptions.workerSrc = worker;

export default function PdfPreview({ blob }) {
  const [pdf, setPdf] = useState(null);
  const [page, select] = useState(1);
  const [zoom, scale] = useState(100);
  const [error, fail] = useState(false);
  const canvas = useRef(null);
  useEffect(() => {
    let active = true,
      task;
    blob
      .arrayBuffer()
      .then(async (data) => {
        if (!active) return;
        task = getDocument({ data, isEvalSupported: false });
        const doc = await task.promise;
        if (active) setPdf(doc);
      })
      .catch(() => {
        if (active) fail(true);
      });
    return () => {
      active = false;
      task?.destroy();
    };
  }, [blob]);

  useEffect(() => {
    if (!pdf) return;
    let active = true,
      render;
    const target = canvas.current;
    target.parentElement.scrollTop = 0;
    pdf
      .getPage(page)
      .then(async (p) => {
        if (!active) return;
        const { width, height } = p.getViewport({ scale: 1 });
        const viewport = p.getViewport({
          scale: Math.min(
            (1800 * zoom) / 100 / width,
            4096 / Math.max(width, height),
          ),
        });
        target.width = Math.ceil(viewport.width);
        target.height = Math.ceil(viewport.height);
        render = p.render({ canvas: target, viewport });
        await render.promise;
      })
      .catch(() => {
        if (active) fail(true);
      });
    return () => {
      active = false;
      render?.cancel();
    };
  }, [pdf, page, zoom]);

  if (error)
    return (
      <p role="alert">
        Cannot display this PDF. Download it to open it locally.
      </p>
    );
  if (!pdf) return <p role="status">Loading PDF…</p>;
  return (
    <div>
      <div className="flex flex-wrap items-center justify-center gap-3 py-3">
        <button disabled={page === 1} onClick={() => select(page - 1)}>
          Previous
        </button>
        <span>
          Page {page} of {pdf.numPages}
        </span>
        <button
          disabled={page === pdf.numPages}
          onClick={() => select(page + 1)}
        >
          Next
        </button>
        <button
          aria-label="Zoom out"
          disabled={zoom <= 50}
          onClick={() => scale(zoom - 25)}
        >
          −
        </button>
        <button onClick={() => scale(100)}>{zoom}%</button>
        <button
          aria-label="Zoom in"
          disabled={zoom >= 250}
          onClick={() => scale(zoom + 25)}
        >
          +
        </button>
      </div>
      <div className="max-h-[75vh] overflow-auto rounded-lg bg-slate-800 p-2">
        <canvas
          key={page}
          ref={canvas}
          aria-label={`PDF page ${page}`}
          className="mx-auto block max-w-none bg-white"
          style={{ width: zoom + "%" }}
        />
      </div>
    </div>
  );
}
