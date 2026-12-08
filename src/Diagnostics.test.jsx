import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import DebugOverlay from './DebugOverlay';

beforeEach(() => {
  window.history.replaceState(null, '', '/');
  vi.stubGlobal('matchMedia', (query) => ({ matches: query === '(orientation: portrait)' }));
  Object.defineProperty(document.documentElement, 'clientWidth', { configurable: true, value: 800 });
});

afterEach(() => {
  cleanup();
  document.getElementById('root')?.remove();
  delete document.documentElement.clientWidth;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  window.history.replaceState(null, '', '/');
});

test('stays hidden unless debug=1 is present in the URL or hash query', async () => {
  render(<DebugOverlay />);
  expect(screen.queryByLabelText('Layout diagnostics')).toBeNull();
  window.history.replaceState(null, '', '/?debug=0');
  fireEvent.popState(window);
  expect(screen.queryByLabelText('Layout diagnostics')).toBeNull();
  window.history.replaceState(null, '', '/#/about?debug=1');
  fireEvent(window, new Event('hashchange'));
  expect(await screen.findByLabelText('Layout diagnostics')).toBeTruthy();
  window.history.replaceState(null, '', '/#/about');
  fireEvent(window, new Event('hashchange'));
  await waitFor(() => expect(screen.queryByLabelText('Layout diagnostics')).toBeNull());
});

test('reports out-of-bounds elements and toggles their outlines without flagging fixed content below the page', async () => {
  window.history.replaceState(null, '', '/?debug=1');
  const root = document.createElement('div');
  root.id = 'root';
  root.innerHTML = '<main><div class="overflow"></div><div class="fixed"><span></span></div></main>';
  document.body.appendChild(root);
  const page = root.querySelector('main');
  const overflowing = root.querySelector('.overflow');
  const fixed = root.querySelector('.fixed');
  const fixedChild = fixed.querySelector('span');
  fixed.style.position = 'fixed';
  vi.spyOn(page, 'getBoundingClientRect').mockReturnValue({ left: 0, right: 800, top: 0, bottom: 600, width: 800, height: 600 });
  vi.spyOn(overflowing, 'getBoundingClientRect').mockReturnValue({ left: 780, right: 850, top: 590, bottom: 650, width: 70, height: 60 });
  vi.spyOn(fixed, 'getBoundingClientRect').mockReturnValue({ left: 0, right: 50, top: 610, bottom: 660, width: 50, height: 50 });
  vi.spyOn(fixedChild, 'getBoundingClientRect').mockReturnValue({ left: 0, right: 20, top: 620, bottom: 640, width: 20, height: 20 });

  const { unmount } = render(<DebugOverlay />);
  expect(await screen.findAllByText('div.overflow', { selector: 'code' })).toHaveLength(3);
  expect(screen.getByText('Beyond page bottom (1)')).toBeTruthy();
  expect(screen.getByText('Horizontal overflow (1)')).toBeTruthy();
  expect(screen.getByText('Outside parent bounds (1)')).toBeTruthy();
  expect(screen.getByText('Build timestamp')).toBeTruthy();
  fireEvent.click(screen.getByLabelText('Outline flagged elements in red'));
  expect(overflowing.hasAttribute('data-layout-diagnostic-overflow')).toBe(true);
  expect(fixed.hasAttribute('data-layout-diagnostic-overflow')).toBe(false);
  unmount();
  expect(overflowing.hasAttribute('data-layout-diagnostic-overflow')).toBe(false);
});

test('reports parent overflow within the page and excess scroll extent', async () => {
  window.history.replaceState(null, '', '/?debug=1');
  const root = document.createElement('div');
  root.id = 'root';
  root.innerHTML = '<main><section class="container"><div class="child"></div></section></main>';
  document.body.appendChild(root);
  const page = root.querySelector('main');
  const container = root.querySelector('.container');
  const child = root.querySelector('.child');
  vi.spyOn(page, 'getBoundingClientRect').mockReturnValue({ left: 0, right: 800, top: 0, bottom: 700, width: 800, height: 700 });
  vi.spyOn(container, 'getBoundingClientRect').mockReturnValue({ left: 0, right: 800, top: 100, bottom: 300, width: 800, height: 200 });
  vi.spyOn(child, 'getBoundingClientRect').mockReturnValue({ left: 0, right: 800, top: 250, bottom: 330, width: 800, height: 80 });
  Object.defineProperties(container, {
    clientHeight: { value: 200 },
    scrollHeight: { value: 230 },
  });
  render(<DebugOverlay />);
  expect(await screen.findByText('Outside parent bounds (1)')).toBeTruthy();
  expect(screen.getByText(/bottom 30.0px outside section.container/)).toBeTruthy();
  expect(screen.getByText('Overflowing scroll extents (1)')).toBeTruthy();
  expect(screen.getByText(/30px vertically/)).toBeTruthy();
  expect(screen.getByText('Beyond page bottom (0)')).toBeTruthy();
  fireEvent.click(screen.getByLabelText('Outline flagged elements in red'));
  expect(child.hasAttribute('data-layout-diagnostic-overflow')).toBe(true);
  expect(container.hasAttribute('data-layout-diagnostic-overflow')).toBe(true);
});
