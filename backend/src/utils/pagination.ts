export interface PageParams {
  page: number;
  limit: number;
  offset: number;
}

export interface PageMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export function parsePagination(
  source: Record<string, unknown>,
  defaults: { page: number; limit: number } = { page: 1, limit: 20 },
): PageParams {
  const parsedPage = Number.parseInt(String(source.page ?? defaults.page), 10);
  const parsedLimit = Number.parseInt(String(source.limit ?? defaults.limit), 10);
  const page = Number.isNaN(parsedPage) || parsedPage < 1 ? defaults.page : parsedPage;
  const limit = Number.isNaN(parsedLimit) || parsedLimit < 1 ? defaults.limit : Math.min(parsedLimit, 100);
  return { page, limit, offset: (page - 1) * limit };
}

export function buildPageMeta(page: number, limit: number, total: number): PageMeta {
  return { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) };
}