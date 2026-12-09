import { FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import Alert from '../../components/Alert';
import ConfirmModal from '../../components/ConfirmModal';
import DocumentPreviewModal from '../../components/DocumentPreviewModal';
import EmptyState from '../../components/EmptyState';
import ErrorState from '../../components/ErrorState';
import Icon from '../../components/Icon';
import PageHeader from '../../components/PageHeader';
import Spinner from '../../components/Spinner';
import { ApiError, api, downloadApiFile, formatApiError, putFileWithProgress } from '../../lib/api';
import { usePageTitle } from '../../lib/useTitle';
import type { DocumentItem } from '../../lib/types';
import { formatBytes, formatDate } from '../../lib/utils';

interface DocumentsResponse {
  documents: DocumentItem[];
}

const KIND_LABELS: Record<DocumentItem['kind'], string> = {
  cv: 'CV',
  cover_letter: 'Cover letter',
  certificate: 'Certificate',
  portfolio: 'Portfolio',
  other: 'Other',
};

const MAX_BYTES = 10 * 1024 * 1024;
const ALLOWED_EXT_RE = /\.(pdf|doc|docx|png|jpe?g)$/i;

const EXTENSION_MIME: Record<string, string> = {
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
};

function resolveUploadMimeType(file: File): string {
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  const canonical = EXTENSION_MIME[ext];
  const raw = file.type.trim().toLowerCase().split(';')[0] ?? '';
  if (!canonical) return raw || 'application/octet-stream';
  if (
    raw === '' ||
    raw === 'application/octet-stream' ||
    raw === 'binary/octet-stream' ||
    raw === canonical ||
    ((ext === 'jpg' || ext === 'jpeg') && raw === 'image/jpg') ||
    (ext === 'docx' && (raw === 'application/zip' || raw === 'application/x-zip-compressed'))
  ) {
    return canonical;
  }
  return raw;
}

async function materializeFile(selected: File): Promise<File> {
  const resolvedType = resolveUploadMimeType(selected);
  try {
    // Snapshot Android content:// URIs into memory before XHR/fetch so the
    // upload cannot fail mid-stream with net::ERR_UPLOAD_FILE_CHANGED.
    const buffer = await selected.arrayBuffer();
    return new File([buffer], selected.name, {
      type: resolvedType,
      lastModified: selected.lastModified,
    });
  } catch {
    throw new Error(
      'Could not read the selected file from your device. Save it to Downloads and select it again.',
    );
  }
}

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
  const [progress, setProgress] = useState(0);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [confirmDoc, setConfirmDoc] = useState<DocumentItem | null>(null);
  const [previewDoc, setPreviewDoc] = useState<DocumentItem | null>(null);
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

  const uploadMultipart = async (selected: File, selectedKind: DocumentItem['kind']): Promise<void> => {
    const formData = new FormData();
    formData.append('file', selected);
    formData.append('kind', selectedKind);
    await api('/documents', { method: 'POST', formData });
  };

  const uploadDirect = async (selected: File, selectedKind: DocumentItem['kind']): Promise<void> => {
    const preset = await api<{ uploadUrl: string; key: string; contentType: string; expiresIn: number }>(
      '/documents/presign',
      {
        method: 'POST',
        body: { kind: selectedKind, fileName: selected.name, contentType: selected.type, size: selected.size },
      },
    );
    await putFileWithProgress(preset.uploadUrl, selected, preset.contentType, setProgress);
    await api('/documents/confirm', {
      method: 'POST',
      body: {
        key: preset.key,
        kind: selectedKind,
        fileName: selected.name,
        size: selected.size,
        contentType: preset.contentType,
      },
    });
  };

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
    if (file.size === 0) {
      setActionError('The selected file is empty.');
      return;
    }
    if (file.size > MAX_BYTES) {
      setActionError('File exceeds the 10 MB size limit.');
      return;
    }

    setUploading(true);
    setProgress(0);
    try {
      const readyFile = await materializeFile(file);
      try {
        await uploadDirect(readyFile, kind);
      } catch (directErr) {
        const shouldFallback =
          !(directErr instanceof ApiError) ||
          directErr.status >= 500 ||
          directErr.message.toLowerCase().includes('not configured');
        if (!shouldFallback) {
          throw directErr;
        }
        setProgress(0);
        await uploadMultipart(readyFile, kind);
      }
      setNotice('Document uploaded.');
      setFile(null);
      setKind('cv');
      if (fileInput.current) fileInput.current.value = '';
      await load();
    } catch (err) {
      setActionError(formatApiError(err, 'Upload failed'));
    } finally {
      setUploading(false);
      setProgress(0);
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
        title="Document Vault"
        subtitle="Upload your CV, cover letters, and portfolio files for quick reuse across applications."
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <form onSubmit={upload} className="card h-fit min-w-0 p-6 lg:col-span-1">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-surface-container text-primary">
              <Icon name="upload_file" className="text-[19px]" />
            </div>
            <div>
              <h2 className="font-display text-base font-semibold text-on-surface">Upload a document</h2>
              <p className="text-xs text-on-surface-variant">PDF, DOC, DOCX, PNG or JPG up to 10 MB.</p>
            </div>
          </div>

          <div className="mt-5 space-y-4">
            <div>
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

            <div>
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

            <button type="submit" className="btn-primary w-full" disabled={uploading || !file}>
              <Icon name="cloud_upload" className="text-[18px]" />
              {uploading ? (progress > 0 ? `Uploading... ${progress}%` : 'Uploading...') : 'Upload document'}
            </button>
          </div>
        </form>

        <div className="min-w-0 space-y-4 lg:col-span-2">
          {notice && <Alert variant="success">{notice}</Alert>}
          {actionError && <Alert variant="error">{actionError}</Alert>}

          {loading ? (
            <Spinner full />
          ) : loadError ? (
            <ErrorState message={loadError} onRetry={() => void load()} />
          ) : documents.length === 0 ? (
            <EmptyState
              icon="folder_open"
              title="No documents yet"
              description="Upload your CV so employers can review your application."
            />
          ) : (
            <div className="card overflow-hidden">
              <ul className="divide-y divide-outline-variant/60">
                {documents.map((document) => (
                  <li key={document.id} className="px-5 py-4 transition-colors hover:bg-surface-container-low/40">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex min-w-0 items-start gap-3">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-surface-container-low text-primary">
                          <Icon name="description" className="text-[20px]" />
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-on-surface">{document.file_name}</p>
                          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-on-surface-variant">
                            <span className="badge bg-surface-container text-on-surface-variant">
                              {KIND_LABELS[document.kind]}
                            </span>
                            <span className="tabular-nums">{formatBytes(document.file_size)}</span>
                            <span>· {formatDate(document.created_at)}</span>
                            {document.is_primary_cv ? (
                              <span className="badge bg-tertiary-fixed/50 text-on-tertiary-fixed-variant">
                                Primary CV
                              </span>
                            ) : null}
                          </div>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          aria-label={`Preview ${document.file_name}`}
                          className="btn-secondary px-3 py-1.5 text-xs"
                          onClick={() => setPreviewDoc(document)}
                        >
                          Preview
                        </button>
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

          <p className="text-xs text-on-surface-variant">
            Need a tailored CV or cover letter?{' '}
            <Link to="/jobs" className="font-semibold text-primary hover:text-on-primary-fixed-variant">
              Open a job
            </Link>{' '}
            and use the AI tools on the apply panel.
          </p>
        </div>
      </div>

      <DocumentPreviewModal document={previewDoc} onClose={() => setPreviewDoc(null)} />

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
