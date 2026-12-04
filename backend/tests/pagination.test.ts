import { describe, expect, it } from 'vitest';
import { buildPageMeta, parsePagination } from '../src/utils/pagination.js';

describe('parsePagination', () => {
  it('returns defaults when input is empty', () => {
    expect(parsePagination({})).toEqual({ page: 1, limit: 20, offset: 0 });
  });

  it('parses numeric strings from a query object', () => {
    expect(parsePagination({ page: '3', limit: '5' })).toEqual({ page: 3, limit: 5, offset: 10 });
  });

  it('falls back to defaults for NaN and non-positive values', () => {
    expect(parsePagination({ page: 'abc', limit: '-2' })).toEqual({ page: 1, limit: 20, offset: 0 });
    expect(parsePagination({ page: '0', limit: '0' })).toEqual({ page: 1, limit: 20, offset: 0 });
  });

  it('caps the limit at 100', () => {
    expect(parsePagination({ page: '2', limit: '500' })).toEqual({ page: 2, limit: 100, offset: 100 });
  });

  it('honours custom defaults', () => {
    expect(parsePagination({}, { page: 2, limit: 5 })).toEqual({ page: 2, limit: 5, offset: 5 });
  });
});

describe('buildPageMeta', () => {
  it('computes totalPages with a minimum of 1', () => {
    expect(buildPageMeta(1, 20, 0)).toEqual({ page: 1, limit: 20, total: 0, totalPages: 1 });
    expect(buildPageMeta(2, 20, 41)).toEqual({ page: 2, limit: 20, total: 41, totalPages: 3 });
  });
});