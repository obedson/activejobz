import type mysql from 'mysql2/promise';
import { execute, query, transaction } from '../../config/db.js';
import type { AuthUser } from '../../middleware/auth.js';
import { ApiError } from '../../utils/ApiError.js';
import { deleteStoredFile } from '../../utils/storage.js';

export interface UploadedFile {
  originalname: string;
  size: number;
  mimetype: string;
  filename: string;
}

type Row = Record<string, unknown>;

const SELECT_COLUMNS =
  'id, user_id, kind, file_name, file_path, file_size, mime_type, is_primary_cv, created_at';

export async function listDocuments(userId: number): Promise<Row[]> {
  return query<Row>(
    `SELECT ${SELECT_COLUMNS} FROM documents WHERE user_id = ? ORDER BY is_primary_cv DESC, created_at DESC`,
    [userId],
  );
}

export async function getDocument(userId: number, id: number): Promise<Row> {
  const rows = await query<Row>(`SELECT ${SELECT_COLUMNS} FROM documents WHERE id = ? AND user_id = ?`, [id, userId]);
  if (!rows[0]) throw ApiError.notFound('Document not found');
  return rows[0];
}

export async function getDocumentForActor(actor: AuthUser, id: number): Promise<Row> {
  if (actor.role === 'job_seeker') {
    return getDocument(actor.id, id);
  }

  const rows = await query<Row>(
    `SELECT d.id, d.user_id, d.kind, d.file_name, d.file_path, d.file_size, d.mime_type, d.is_primary_cv, d.created_at
     FROM documents d
     JOIN applications a ON a.document_id = d.id
     JOIN job_listings j ON j.id = a.job_id
     WHERE d.id = ? AND j.employer_id = ?
     LIMIT 1`,
    [id, actor.id],
  );
  if (!rows[0]) {
    throw ApiError.notFound('Document not found');
  }
  return rows[0];
}

export async function createDocument(userId: number, file: UploadedFile, kind: string): Promise<Row> {
  const result = await execute(
    'INSERT INTO documents (user_id, kind, file_name, file_path, file_size, mime_type) VALUES (?, ?, ?, ?, ?, ?)',
    [userId, kind, file.originalname, file.filename, file.size, file.mimetype],
  );
  return getDocument(userId, Number(result.insertId));
}

export async function setPrimaryCv(userId: number, id: number): Promise<Row> {
  const document = await getDocument(userId, id);
  if (document.kind !== 'cv') {
    throw ApiError.badRequest('Only a CV document can be set as primary');
  }
  await transaction(async (conn: mysql.PoolConnection) => {
    await conn.execute('UPDATE documents SET is_primary_cv = 0 WHERE user_id = ?', [userId]);
    await conn.execute('UPDATE documents SET is_primary_cv = 1 WHERE id = ? AND user_id = ?', [id, userId]);
    await conn.execute('UPDATE job_seeker_profiles SET primary_document_id = ? WHERE user_id = ?', [id, userId]);
  });
  return getDocument(userId, id);
}

export async function deleteDocument(userId: number, id: number): Promise<void> {
  const document = await getDocument(userId, id);
  await transaction(async (conn: mysql.PoolConnection) => {
    await conn.execute('DELETE FROM documents WHERE id = ? AND user_id = ?', [id, userId]);
    await conn.execute(
      'UPDATE job_seeker_profiles SET primary_document_id = NULL WHERE user_id = ? AND primary_document_id = ?',
      [userId, id],
    );
  });
  if (typeof document.file_path === 'string') {
    deleteStoredFile(document.file_path);
  }
}

export async function listByKind(userId: number, kind: string): Promise<Row[]> {
  return query<Row>(
    `SELECT ${SELECT_COLUMNS} FROM documents WHERE user_id = ? AND kind = ? ORDER BY created_at DESC`,
    [userId, kind],
  );
}

export async function getPrimaryCv(userId: number): Promise<Row | null> {
  const rows = await query<Row>(
    `SELECT ${SELECT_COLUMNS} FROM documents WHERE user_id = ? AND kind = 'cv' ORDER BY is_primary_cv DESC, created_at DESC LIMIT 1`,
    [userId],
  );
  return rows[0] ?? null;
}
