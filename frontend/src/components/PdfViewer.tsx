import { useEffect, useRef, useState } from 'react';
import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist';
import Icon from './Icon';

interface PdfViewerProps {
  pdfDoc: PDFDocumentProxy;
  fileName: string;
}

interface PdfPageCanvasProps {
  pdfDoc: PDFDocumentProxy;
  pageNumber: number;
  fitWidth: number;
  zoom: number;
}

const MIN_ZOOM = 0.75;
const MAX_ZOOM = 2.5;
const ZOOM_STEP = 0.25;

function PdfPageCanvas({ pdfDoc, pageNumber, fitWidth, zoom }: PdfPageCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [renderError, setRenderError] = useState<string | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || fitWidth <= 0) return;

    let cancelled = false;
    let renderTask: RenderTask | null = null;
    setRenderError(null);

    void (async () => {
      try {
        const page = await pdfDoc.getPage(pageNumber);
        if (cancelled) return;

        const baseViewport = page.getViewport({ scale: 1 });
        const scale = (fitWidth / baseViewport.width) * zoom;
        const viewport = page.getViewport({ scale });
        const dpr = Math.min(window.devicePixelRatio || 1, 2);

        canvas.width = Math.max(1, Math.floor(viewport.width * dpr));
        canvas.height = Math.max(1, Math.floor(viewport.height * dpr));
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;

        renderTask = page.render({
          canvas,
          viewport,
          transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : undefined,
        });
        await renderTask.promise;
      } catch (err) {
        const name = err instanceof Error ? err.name : '';
        if (!cancelled && name !== 'RenderingCancelledException') {
          setRenderError(`Could not render page ${pageNumber}`);
        }
      }
    })();

    return () => {
      cancelled = true;
      renderTask?.cancel();
    };
  }, [pdfDoc, pageNumber, fitWidth, zoom]);

  if (renderError) {
    return (
      <div className="flex w-full items-center justify-center rounded-lg border border-outline-variant bg-white px-4 py-8 text-xs text-on-surface-variant">
        {renderError}
      </div>
    );
  }

  return (
    <canvas
      ref={canvasRef}
      aria-label={`Page ${pageNumber}`}
      className="block rounded-lg bg-white shadow-soft"
    />
  );
}

/**
 * Renders all pages of a PDFDocumentProxy to responsive high-DPI canvases so
 * PDFs preview identically on mobile and desktop browsers without iframe plugins.
 */
export default function PdfViewer({ pdfDoc, fileName }: PdfViewerProps) {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const [fitWidth, setFitWidth] = useState(0);
  const [zoom, setZoom] = useState(1);

  useEffect(() => {
    setZoom(1);
  }, [pdfDoc]);

  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;

    const updateWidth = () => {
      // Subtract horizontal padding (p-3 = 24px on mobile, sm:p-5 = 40px on desktop).
      const styles = window.getComputedStyle(el);
      const padX = parseFloat(styles.paddingLeft) + parseFloat(styles.paddingRight);
      const inner = Math.max(240, Math.floor(el.clientWidth - padX));
      setFitWidth((prev) => (prev === inner ? prev : inner));
    };

    updateWidth();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', updateWidth);
      return () => window.removeEventListener('resize', updateWidth);
    }

    const observer = new ResizeObserver(updateWidth);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const pages = Array.from({ length: pdfDoc.numPages }, (_, index) => index + 1);
  const zoomPercent = Math.round(zoom * 100);

  return (
    <div className="flex h-[72vh] flex-col">
      <div className="flex items-center justify-between gap-2 border-b border-outline-variant/60 bg-surface-container-lowest px-3 py-2 text-xs text-on-surface-variant">
        <span className="tabular-nums font-medium">
          {pdfDoc.numPages} {pdfDoc.numPages === 1 ? 'page' : 'pages'}
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            aria-label="Zoom out"
            className="btn-ghost px-2 py-1 text-xs"
            disabled={zoom <= MIN_ZOOM}
            onClick={() => setZoom((z) => Math.max(MIN_ZOOM, Number((z - ZOOM_STEP).toFixed(2))))}
          >
            <Icon name="remove" className="text-[16px]" />
          </button>
          <button
            type="button"
            aria-label="Reset zoom"
            className="btn-ghost min-w-[3.25rem] px-2 py-1 text-xs tabular-nums"
            onClick={() => setZoom(1)}
          >
            {zoomPercent}%
          </button>
          <button
            type="button"
            aria-label="Zoom in"
            className="btn-ghost px-2 py-1 text-xs"
            disabled={zoom >= MAX_ZOOM}
            onClick={() => setZoom((z) => Math.min(MAX_ZOOM, Number((z + ZOOM_STEP).toFixed(2))))}
          >
            <Icon name="add" className="text-[16px]" />
          </button>
        </div>
      </div>

      <div
        ref={viewportRef}
        aria-label={`PDF preview of ${fileName}`}
        className="flex-1 overflow-auto bg-surface-container-low/60 p-3 sm:p-5"
      >
        {fitWidth > 0 && (
          <div className="mx-auto flex w-fit min-w-full flex-col items-center gap-4">
            {pages.map((pageNumber) => (
              <PdfPageCanvas
                key={pageNumber}
                pdfDoc={pdfDoc}
                pageNumber={pageNumber}
                fitWidth={fitWidth}
                zoom={zoom}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
