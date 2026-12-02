import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { readTraceDiscoveries, saveTraceDiscovery, TRACE_DISCOVERIES_KEY } from './traceStorage';

beforeEach(() => localStorage.clear());
afterEach(() => vi.restoreAllMocks());

test('stores registered discoveries once in the visitor collection', () => {
  expect(saveTraceDiscovery('TRACE-001', [])).toEqual(['TRACE-001']);
  expect(saveTraceDiscovery('TRACE-001', ['TRACE-001'])).toEqual(['TRACE-001']);
  expect(JSON.parse(localStorage.getItem(TRACE_DISCOVERIES_KEY))).toEqual(['TRACE-001']);
});

test('rejects unknown markers and does not change saved discoveries', () => {
  localStorage.setItem(TRACE_DISCOVERIES_KEY, JSON.stringify(['TRACE-001']));
  expect(() => saveTraceDiscovery('TRACE-999', ['TRACE-001'])).toThrow('Unknown Trace Marker');
  expect(localStorage.getItem(TRACE_DISCOVERIES_KEY)).toBe('["TRACE-001"]');
});

test('reports invalid saved discoveries without replacing them', () => {
  localStorage.setItem(TRACE_DISCOVERIES_KEY, '{broken');
  vi.spyOn(console, 'error').mockImplementation(() => {});
  expect(readTraceDiscoveries()).toEqual({ ids: [], error: 'Saved Trace discoveries could not be loaded from this browser.' });
  expect(localStorage.getItem(TRACE_DISCOVERIES_KEY)).toBe('{broken');
});
