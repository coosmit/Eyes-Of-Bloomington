import { render, waitFor } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import ImportMap from './ImportMap';

const mocks = vi.hoisted(() => ({ views: [] }));
vi.mock('@arcgis/core/WebMap', () => ({
  default: class {
    constructor() { this.layers = [{ visible: true }]; }
    load() { return Promise.resolve(); }
  },
}));
vi.mock('@arcgis/core/Graphic', () => ({ default: class { constructor(value) { Object.assign(this, value); } } }));
vi.mock('@arcgis/core/views/MapView', () => ({
  default: class {
    constructor({ map }) {
      this.map = map;
      this.graphics = { items: [], removeAll() { this.items = []; }, add(item) { this.items.push(item); } };
      this.goTo = vi.fn().mockResolvedValue();
      this.destroy = vi.fn();
      mocks.views.push(this);
    }
    when() { return Promise.resolve(); }
    on(name, callback) { this.click = callback; }
  },
}));

test('draws and fits uploaded geometry, updates color and accepts map locations', async () => {
  mocks.views.length = 0;
  const paths = [[[-86.5, 39.1], [-86.6, 39.2]]];
  const onLocation = vi.fn();
  const { rerender, unmount } = render(<ImportMap paths={paths} color="#4E5894" onLocation={onLocation} />);
  await waitFor(() => expect(mocks.views[0]?.graphics.items).toHaveLength(1));
  const view = mocks.views[0];
  expect(view.map.layers[0].visible).toBe(false);
  expect(view.graphics.items[0].geometry.paths).toEqual(paths);
  expect(view.goTo).toHaveBeenCalledWith(expect.objectContaining({ xmin: -86.601, xmax: -86.499, spatialReference: { wkid: 4326 } }), { animate: false });
  rerender(<ImportMap paths={paths} color="#E76D6F" onLocation={onLocation} />);
  expect(view.graphics.items[0].symbol.color).toBe('#E76D6F');
  view.click({ mapPoint: { longitude: -86.55, latitude: 39.15 } });
  expect(onLocation).toHaveBeenCalledWith([-86.55, 39.15]);
  unmount();
  expect(view.destroy).toHaveBeenCalled();
});
