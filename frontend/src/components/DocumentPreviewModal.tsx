import { useEffect, useState } from 'react';
import type { PDFDocumentLoadingTask, PDFDocumentProxy } from 'pdfjs-dist';
import { downloadApiFile, fetchApiBlob, formatApiError } from '../lib/api';
import type { DocumentItem } from '../lib/types';
import { formatBytes } from '../lib/utils';
import Icon from './Icon';
import PdfViewer from './PdfViewer';
import Spinner from './Spinner';

interface DocumentPreviewModalProps {
  document: DocumentItem | null;
  onClose: () => void;
}

type PreviewKind = 'pdf' | 'image' | 'unsupported';

function previewKind(document: DocumentItem): PreviewKind {
  const mime = (document.mime_type || '').toLowerCase();
  const name = document.file_name.toLowerCase();
  if (mime === 'application/pdf' || name.endsWith('.pdf')) return 'pdf';
  if (mime.startsWith('image/') || /\.(png|jpe?g|gif|webp)$/i.test(name)) return 'image';
  return 'unsupported';
}

export default function DocumentPreviewModal({ document, onClose }: DocumentPreviewModalProps) {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const kind = document ? previewKind(document) : null;
  const canRender = kind === 'pdf' || kind === 'image';

  useEffect(() => {
    if (!document || !canRender) {
      setBlobUrl(null);
      setPdfDoc(null);
      setError(null);
      setLoading(false);
      return;
    }
    let cancelled = false;
    let objectUrl: string | null = null;
    let loadingTask: PDFDocumentLoadingTask | null = null;

    setLoading(true);
    setError(null);
    setBlobUrl(null);
    setPdfDoc(null);

    void (async () => {
      try {
        const blob = await fetchApiBlob(`/documents/${document.id}/download`, 'Preview failed');
        if (cancelled) return;

        if (kind === 'pdf') {
          const [pdfjs, { default: workerSrc }, buffer] = await Promise.all([
            import('pdfjs-dist'),
            import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
            blob.arrayBuffer(),
          ]);
          if (cancelled) return;

          if (!pdfjs.GlobalWorkerOptions.workerSrc) {
            pdfjs.GlobalWorkerOptions.workerSrc = workerSrc;
          }

          loadingTask = pdfjs.getDocument({ data: new Uint8Array(buffer) });
          const loadedPdf = await loadingTask.promise;
          if (cancelled) {
            void loadingTask.destroy();
            return;
          }
          setPdfDoc(loadedPdf);
        } else {
          objectUrl = URL.createObjectURL(blob);
          setBlobUrl(objectUrl);
        }
      } catch (err) {
        if (!cancelled) setError(formatApiError(err, 'Could not load the document'));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      if (loadingTask) void loadingTask.destroy();
    };
  }, [document, kind, canRender]);

  useEffect(() => {
    if (!document) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [document, onClose]);

  if (!document) return null;

  const download = async () => {
    try {
      await downloadApiFile(`/documents/${document.id}/download`, document.file_name);
    } catch (err) {
      setError(formatApiError(err, 'Could not download the document'));
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-on-surface/40 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="document-preview-title"
      onClick={onClose}
    >
      <div
        className="card animate-fade-in flex max-h-[92vh] w-full max-w-4xl flex-col p-5 shadow-elevated"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 id="document-preview-title" className="truncate font-display text-lg font-semibold text-on-surface">
              {document.file_name}
            </h2>
            <p className="mt-1 text-xs text-on-surface-variant">
              {formatBytes(document.file_size)} · {document.mime_type || 'Unknown type'}
            </p>
          </div>
          <button
            type="button"
            aria-label="Close preview"
            className="btn-secondary shrink-0 px-3 py-1.5 text-xs"
            onClick={onClose}
          >
            <Icon name="close" className="text-[16px]" />
            Close
          </button>
        </div>

        <div className="mt-4 min-h-0 flex-1 overflow-hidden rounded-xl border border-outline-variant/70 bg-surface-container-low/40">
          {loading ? (
            <div className="flex h-[60vh] items-center justify-center">
              <Spinner label="Loading preview" />
            </div>
          ) : error ? (
            <div className="flex h-[60vh] flex-col items-center justify-center gap-3 px-6 text-center">
              <Icon name="error" className="text-[28px] text-on-primary-fixed-variant" />
              <p className="text-sm text-on-surface-variant">{error}</p>
            </div>
          ) : !canRender ? (
            <div className="flex h-[60vh] flex-col items-center justify-center gap-3 px-6 text-center">
              <Icon name="description" className="text-[28px] text-on-surface-variant" />
              <p className="text-sm font-semibold text-on-surface">Preview is not available for this file type</p>
              <p className="max-w-sm text-sm text-on-surface-variant">
                Word documents cannot be rendered in the browser. Download the file to open it in a word processor.
              </p>
            </div>
          ) : kind === 'pdf' && pdfDoc ? (
            <PdfViewer pdfDoc={pdfDoc} fileName={document.file_name} />
          ) : kind === 'image' && blobUrl ? (
            <div className="flex h-[72vh] items-center justify-center overflow-auto p-4">
              <img src={blobUrl} alt={document.file_name} className="max-h-full max-w-full object-contain" />
            </div>
          ) : null}
        </div>

        <div className="mt-4 flex flex-wrap justify-end gap-2">
          <button type="button" className="btn-secondary" onClick={() => void download()}>
            <Icon name="download" className="text-[16px]" />
            Download
          </button>
          <button type="button" className="btn-primary" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </div>
  );
}