import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import TracePage from './TracePage';
import { TRACE_DISCOVERIES_KEY } from './traceStorage';

vi.mock('./TraceMap', () => ({
  default: ({ markers, onSelect }) => <div data-testid="trace-map">
    {markers.map((marker) => <button type="button" key={marker.id} onClick={() => onSelect(marker.id)}>{marker.id}</button>)}
  </div>,
}));

const navigate = vi.fn();
const header = <header><nav aria-label="Primary navigation"><a href="#/trace" aria-current="page">TRACE</a></nav><div role="region" aria-label="City ticker">City ticker</div></header>;

beforeEach(() => {
  localStorage.clear();
  navigate.mockClear();
});
afterEach(() => vi.restoreAllMocks());

test('shows a direct marker URL without treating it as proof of discovery', () => {
  render(<TracePage header={header} navigate={navigate} markerId="TRACE-001" />);
  expect(screen.getByRole('heading', { name: 'FOLLOW A TRACE.' })).toBeDefined();
  expect(screen.getByRole('region', { name: 'City ticker' })).toBeDefined();
  expect(screen.getByRole('heading', { name: 'TRACE-001' })).toBeDefined();
  expect(screen.getByText('Downtown Square · proposed demonstration location', { selector: 'p' })).toBeDefined();
  expect(screen.getByText(/Proposed demonstration location · not installed/)).toBeDefined();
  expect(screen.getByRole('link', { name: /Explore Tracy's journey/ }).getAttribute('href')).toBe('#/walking/story');
  expect(screen.getByText(/Opening this link does not verify physical proximity/)).toBeDefined();
  expect(localStorage.getItem(TRACE_DISCOVERIES_KEY)).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Save discovery to My Activity' }));
  expect(JSON.parse(localStorage.getItem(TRACE_DISCOVERIES_KEY))).toEqual(['TRACE-001']);
  expect(screen.getByRole('button', { name: 'Saved to My Activity' }).disabled).toBe(true);
});

test('filters the proposed register by activity and self-reported discoveries', () => {
  localStorage.setItem(TRACE_DISCOVERIES_KEY, JSON.stringify(['TRACE-003']));
  render(<TracePage header={header} navigate={navigate} />);
  const map = screen.getByTestId('trace-map');
  expect(within(map).getAllByRole('button')).toHaveLength(6);
  fireEvent.click(screen.getByRole('button', { name: 'Running' }));
  expect(within(map).getAllByRole('button').map((button) => button.textContent)).toEqual(['TRACE-003', 'TRACE-004']);
  fireEvent.click(screen.getByRole('button', { name: 'Discovered markers' }));
  expect(within(map).getAllByRole('button').map((button) => button.textContent)).toEqual(['TRACE-003']);
  expect(screen.getByText('1 / 6 SHOWN')).toBeDefined();
});

test('provides a unique hash URL for each marker and opens its detail from the map', () => {
  render(<TracePage header={header} navigate={navigate} />);
  fireEvent.click(screen.getByRole('button', { name: 'TRACE-002' }));
  expect(navigate).toHaveBeenCalledWith('/trace/TRACE-002', { scroll: false });
});

test('labels unregistered marker URLs without breaking the network page', () => {
  render(<TracePage header={header} navigate={navigate} markerId="TRACE-999" />);
  expect(screen.getByRole('alert').textContent).toContain('not registered');
  expect(screen.getByRole('link', { name: /Return to the network/ }).getAttribute('href')).toBe('#/trace');
});
