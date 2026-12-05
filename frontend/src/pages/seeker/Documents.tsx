import { FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import Alert from '../../components/Alert';
import ConfirmModal from '../../components/ConfirmModal';
import EmptyState from '../../components/EmptyState';
import ErrorState from '../../components/ErrorState';
import PageHeader from '../../components/PageHeader';
import Spinner from '../../components/Spinner';
import { api, downloadApiFile, formatApiError } from '../../lib/api';
import { usePageTitle } from '../../lib/useTitle';
import type { DocumentItem } from '../../lib/types';
import { formatBytes, formatDate } from '../../lib/utils';

interface DocumentsResponse {
  documents: DocumentItem[];
}

const KIND_LABELS: Record<DocumentItem['kind'], string> = {
  cv: 'CV',
  cover_letter: 'Cover letter',
  portfolio: 'Portfolio',
  other: 'Other',
};

const MAX_BYTES = 10 * 1024 * 1024;
const ALLOWED_EXT_RE = /\.(pdf|doc|docx|png|jpe?g)$/i;

export default function SeekerDocuments() {
  usePageTitle('Documents');
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [kind, setKind] = useState<DocumentItem['kind']>('cv');
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [confirmDoc, setConfirmDoc] = useState<DocumentItem | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await api<DocumentsResponse>('/documents');
      setDocuments(data.documents);
    } catch (err) {
      setLoadError(formatApiError(err, 'Failed to load documents'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const upload = async (event: FormEvent) => {
    event.preventDefault();
    setActionError(null);
    setNotice(null);
    if (!file) {
      setActionError('Choose a file to upload');
      return;
    }
    if (!ALLOWED_EXT_RE.test(file.name)) {
      setActionError('Unsupported file extension. Upload PDF, DOC, DOCX, PNG or JPG.');
      return;
    }
    if (file.size > MAX_BYTES) {
      setActionError('File exceeds the 10 MB size limit.');
      return;
    }

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('kind', kind);
      await api('/documents', { method: 'POST', formData });
      setNotice('Document uploaded.');
      setFile(null);
      setKind('cv');
      if (fileInput.current) fileInput.current.value = '';
      await load();
    } catch (err) {
      setActionError(formatApiError(err, 'Upload failed'));
    } finally {
      setUploading(false);
    }
  };

  const download = async (doc: DocumentItem) => {
    setActionError(null);
    try {
      await downloadApiFile(`/documents/${doc.id}/download`, doc.file_name);
    } catch (err) {
      setActionError(formatApiError(err, 'Could not download the document'));
    }
  };

  const makePrimary = async (doc: DocumentItem) => {
    setBusyId(doc.id);
    setActionError(null);
    try {
      await api(`/documents/${doc.id}/primary`, { method: 'POST' });
      setNotice('Primary CV updated.');
      await load();
    } catch (err) {
      setActionError(formatApiError(err, 'Could not update primary CV'));
    } finally {
      setBusyId(null);
    }
  };

  const confirmDelete = async () => {
    if (!confirmDoc) return;
    setBusyId(confirmDoc.id);
    setActionError(null);
    try {
      await api(`/documents/${confirmDoc.id}`, { method: 'DELETE' });
      setNotice('Document deleted.');
      setConfirmDoc(null);
      await load();
    } catch (err) {
      setActionError(formatApiError(err, 'Could not delete document'));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <PageHeader
        title="Documents"
        subtitle="Upload your CV, cover letters and portfolio files."
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <form onSubmit={upload} className="card h-fit px-5 py-5 lg:col-span-1">
          <h2 className="text-base font-semibold text-slate-900">Upload a document</h2>
          <p className="mt-1 text-xs text-slate-600">PDF, DOC, DOCX, PNG or JPG up to 10 MB.</p>

          <div className="mt-4">
            <label className="label" htmlFor="kind">Document type</label>
            <select
              id="kind"
              className="input"
              value={kind}
              onChange={(event) => setKind(event.target.value as DocumentItem['kind'])}
            >
              {(Object.keys(KIND_LABELS) as DocumentItem['kind'][]).map((value) => (
                <option key={value} value={value}>{KIND_LABELS[value]}</option>
              ))}
            </select>
          </div>

          <div className="mt-4">
            <label className="label" htmlFor="file">File</label>
            <input
              id="file"
              ref={fileInput}
              type="file"
              className="input"
              accept=".pdf,.doc,.docx,.png,.jpg,.jpeg"
              onChange={(event) => setFile(event.target.files?.[0] ?? null)}
            />
          </div>

          <button type="submit" className="btn-primary mt-5 w-full" disabled={uploading || !file}>
            {uploading ? 'Uploading...' : 'Upload document'}
          </button>
        </form>

        <div className="lg:col-span-2">
          {notice && <div className="mb-4"><Alert variant="success">{notice}</Alert></div>}
          {actionError && <div className="mb-4"><Alert variant="error">{actionError}</Alert></div>}

          {loading ? (
            <Spinner full />
          ) : loadError ? (
            <ErrorState message={loadError} onRetry={() => void load()} />
          ) : documents.length === 0 ? (
            <EmptyState
              title="No documents yet"
              description="Upload your CV so employers can review your application."
            />
          ) : (
            <div className="card overflow-hidden">
              <ul className="divide-y divide-slate-100">
                {documents.map((document) => (
                  <li key={document.id} className="px-5 py-4">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-slate-900">{document.file_name}</p>
                        <p className="mt-0.5 text-xs text-slate-600">
                          <span className="badge bg-slate-100 text-slate-700">{KIND_LABELS[document.kind]}</span>
                          <span className="ml-2">{formatBytes(document.file_size)}</span>
                          <span className="ml-2">{formatDate(document.created_at)}</span>
                          {document.is_primary_cv ? (
                            <span className="badge ml-2 bg-emerald-100 text-emerald-700">Primary CV</span>
                          ) : null}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          aria-label={`Download ${document.file_name}`}
                          className="btn-secondary px-3 py-1.5 text-xs"
                          onClick={() => void download(document)}
                        >
                          Download
                        </button>
                        {document.kind === 'cv' && !document.is_primary_cv && (
                          <button
                            type="button"
                            aria-label={`Set ${document.file_name} as primary CV`}
                            className="btn-secondary px-3 py-1.5 text-xs"
                            disabled={busyId === document.id}
                            onClick={() => void makePrimary(document)}
                          >
                            Make primary
                          </button>
                        )}
                        <button
                          type="button"
                          aria-label={`Delete ${document.file_name}`}
                          className="btn-danger px-3 py-1.5 text-xs"
                          disabled={busyId === document.id}
                          onClick={() => setConfirmDoc(document)}
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <p className="mt-4 text-xs text-slate-600">
            Need a tailored CV or cover letter?{' '}
            <Link to="/jobs" className="font-medium text-brand-600">Open a job</Link> and use the AI tools on the apply panel.
          </p>
        </div>
      </div>

      <ConfirmModal
        open={confirmDoc !== null}
        title="Delete document"
        message={confirmDoc ? `Delete "${confirmDoc.file_name}"? This cannot be undone.` : ''}
        confirmLabel="Delete"
        busy={busyId !== null}
        onConfirm={() => void confirmDelete()}
        onCancel={() => setConfirmDoc(null)}
      />
    </div>
  );
}
