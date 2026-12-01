import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, expect, test, vi } from 'vitest';
import Extent from '@arcgis/core/geometry/Extent';
import ArcGISCommunityMap from './ArcGISCommunityMap';

const mocks = vi.hoisted(() => ({ maps: [], views: [], basemaps: [], failMap: false, delayedRoute: null, paths: {} }));

vi.mock('@arcgis/core/layers/GraphicsLayer', () => ({
  default: class {
    constructor(properties) { Object.assign(this, properties); this.graphics = { items: [] }; }
    addMany(items) { this.graphics.items.push(...items); }
    removeMany(items) { this.graphics.items = this.graphics.items.filter((item) => !items.includes(item)); }
  },
}));

vi.mock('@arcgis/core/layers/MediaLayer', () => ({
  default: class {
    constructor(properties) {
      Object.assign(this, properties);
      this.source = { elements: { items: [], removeAll() { this.items.length = 0; }, add(element) { this.items.push(element); } } };
    }
  },
}));
vi.mock('@arcgis/core/layers/support/ImageElement', () => ({ default: class { constructor(properties) { Object.assign(this, properties); } } }));
vi.mock('@arcgis/core/layers/support/ExtentAndRotationGeoreference', () => ({ default: class { constructor(properties) { Object.assign(this, properties); } } }));

vi.mock('@arcgis/core/Graphic', () => ({
  default: class {
    constructor(properties) { Object.assign(this, properties); }
  },
}));

vi.mock('@arcgis/core/WebMap', () => ({
  default: class {
    constructor(options) {
      if (options.portalItem.id !== 'fc684cffe014422090d640cbffb97458') {
        this.basemap = {
          id: options.portalItem.id,
          loadAll: () => options.portalItem.id === '13c280d4b2384e809015d23031796d89' ? Promise.reject(new Error('offline')) : Promise.resolve(),
        };
        mocks.basemaps.push(this.basemap);
        return;
      }
      const makeRoute = (id, title) => ({
        id, title, visible: true,
        load: vi.fn().mockResolvedValue(),
        createQuery: () => ({}),
        queryFeatures: vi.fn(() => mocks.delayedRoute?.id === id ? mocks.delayedRoute.promise : Promise.resolve({ features: [{ geometry: {
          type: 'polyline', paths: [mocks.paths[id] || [[0, 0], [100, 50]]],
          extent: new Extent({ xmin: 0, ymin: 0, xmax: 100, ymax: 50, spatialReference: { wkid: 3857 } }),
        } }] })),
      });
      this.walk = makeRoute('1a20b19f26a-layer-66', 'Tracy Walk');
      this.other = makeRoute('other', 'Walk / Bailey / Another walk');
      this.group = { id: 'walk-group', title: 'Walk', visible: false, layers: [this.walk, this.other] };
      this.walk.parent = this.group;
      this.other.parent = this.group;
      this.photo = {
        id: '1a20b1a5356-layer-67', visible: true, minScale: 37481, load: vi.fn().mockResolvedValue(),
        renderer: {
          clone: () => ({
            type: 'simple', symbol: {
              type: 'simple-marker', color: [255, 255, 255, 0.85], size: 12,
              outline: { color: { hex: '#4e5894', clone: () => ({ hex: '#4e5894' }) } },
              clone() { return { ...this }; },
            },
            visualVariables: [{ type: 'size' }],
          }),
        },
        objectIdField: 'OBJECTID', capabilities: { data: { supportsAttachment: true }, operations: { supportsQueryAttachments: true } },
        fields: [{ name: 'OBJECTID', type: 'oid' }, { name: 'note', alias: 'Observation', type: 'string' }],
        createQuery: () => ({}),
        queryFeatures: vi.fn((query) => Promise.resolve({ features: query.objectIds
          ? query.objectIds.map((id) => ({ geometry: { id }, attributes: { OBJECTID: id } }))
          : query.returnGeometry
            ? [{ geometry: { type: 'point', x: 150, y: 60 }, attributes: { OBJECTID: 1 } }]
            : [{ attributes: { OBJECTID: 1, note: 'A street' } }] })),
        queryAttachments: vi.fn().mockResolvedValue({ 1: [{ url: '/photo.jpg', name: 'Photo', contentType: 'image/jpeg' }] }),
      };
      this.context = { id: 'map-context', visible: true };
      this.hiddenContext = { id: 'hidden-context', visible: false };
      this.run = makeRoute('1a20b1b7ca9-layer-68', 'Run / Oliver / Case study');
      this.cycle = makeRoute('1a20b1d1511-layer-70', 'Bike / Don / Case study');
      this.cycle.queryFeatures.mockResolvedValue({ features: [{ geometry: {
        type: 'polyline', paths: [[[0, 0], [400, 80]]],
        extent: new Extent({ xmin: 0, ymin: 0, xmax: 400, ymax: 80, spatialReference: { wkid: 3857 } }),
      } }] });
      this.runGroup = { id: 'run-group', title: 'Run', visible: true, layers: [this.run] };
      this.cycleGroup = { id: 'cycle-group', title: 'Cycling', visible: true, layers: [this.cycle] };
      this.run.parent = this.runGroup;
      this.cycle.parent = this.cycleGroup;
      this.runPhoto = { ...this.photo, id: '1a20b1bd1d0-layer-69',
        queryFeatures: vi.fn().mockResolvedValue({ features: [{ geometry: { type: 'point', x: 100, y: 260 } }] }) };
      this.cyclePhoto = { ...this.photo, id: '1a20b1d7d43-layer-71' };
      this.layers = [this.group, this.photo, this.context, this.hiddenContext, this.runGroup, this.cycleGroup, this.runPhoto, this.cyclePhoto];
      this.layers.reorder = (layer, index) => {
        this.layers.splice(this.layers.indexOf(layer), 1);
        this.layers.splice(index, 0, layer);
      };
      this.basemapBase = { id: 'basemap-base', visible: true };
      this.basemapReference = { id: 'basemap-reference', visible: true };
      this.hiddenBasemap = { id: 'hidden-basemap', visible: false };
      this.allLayers = [this.basemapBase, this.group, this.walk, this.other, this.photo, this.context, this.hiddenContext,
        this.runGroup, this.run, this.cycleGroup, this.cycle, this.runPhoto, this.cyclePhoto, this.basemapReference, this.hiddenBasemap];
      this.basemap = { name: 'original' };
      mocks.maps.push(this);
    }
    add(layer, index = this.layers.length) { this.layers.splice(index, 0, layer); }
    reorder(layer, index) { this.layers.reorder(layer, index); }
    remove(layer) { this.layers.splice(this.layers.indexOf(layer), 1); }
    load() { return mocks.failMap && this.layers ? Promise.reject(new Error('offline')) : Promise.resolve(this); }
    findLayerById(id) { return this.allLayers.find((layer) => layer.id === id); }
  },
}));
vi.mock('@arcgis/core/views/MapView', () => ({
  default: class {
    constructor({ map }) {
      this.map = map;
      this.extent = { clone: () => ({ initial: true }) };
      this.spatialReference = { wkid: 3857 };
      this.width = 311;
      this.height = 298;
      this.ui = { remove: vi.fn() };
      this.goTo = vi.fn().mockResolvedValue();
      this.whenLayerView = vi.fn().mockResolvedValue({});
      this.destroy = vi.fn(() => { this.map = null; });
      this.on = vi.fn((name, callback) => { this.click = callback; return { remove: vi.fn() }; });
      this.hitTest = vi.fn();
      this.graphics = {
        items: [],
        addMany: vi.fn((items) => this.graphics.items.push(...items)),
        removeMany: vi.fn((items) => { this.graphics.items = this.graphics.items.filter((item) => !items.includes(item)); }),
      };
      mocks.views.push(this);
    }
    when() { return Promise.resolve(this); }
  },
}));
vi.mock('@arcgis/core/geometry/geometryEngine', () => ({ geodesicLength: () => 1 }));

beforeEach(() => {
  vi.stubGlobal('ImageData', class { constructor(data, width, height) { Object.assign(this, { data, width, height }); } });
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ putImageData: vi.fn() });
  mocks.paths = {};
  mocks.maps.length = 0;
  mocks.views.length = 0;
  mocks.basemaps.length = 0;
  mocks.failMap = false;
  mocks.delayedRoute = null;
});

const routeGraphics = () => mocks.maps[0]?.layers.find((layer) => layer.id === 'community-route-graphics')?.graphics;

test('draws and filters locally imported geometry on the existing map', async () => {
  const props = {
    selectedActivities: ['walking'], showPictures: true, basemapChoice: 'original',
    onJourneys: vi.fn(), onCatalogStatus: vi.fn(),
    importedRoutes: [{ id: 'local', activity: 'walking', paths: [[[-86.5, 39.1], [-86.6, 39.2]]] }],
  };
  const { rerender } = render(<ArcGISCommunityMap {...props} />);
  await waitFor(() => expect(routeGraphics()?.items).toHaveLength(1));
  expect(routeGraphics().items[0].geometry.paths).toEqual(props.importedRoutes[0].paths);
  rerender(<ArcGISCommunityMap {...props} selectedActivities={['running']} />);
  await waitFor(() => expect(routeGraphics().items).toHaveLength(0));
});

test('movement view hides photo markers and restores them in map view', async () => {
  const props = {
    selectedActivities: ['walking'], showPictures: true, basemapChoice: 'original',
    onJourneys: vi.fn(), onCatalogStatus: vi.fn(), onBasemapChoice: vi.fn(),
    importedRoutes: [{ id: 'local', activity: 'walking', paths: [[[-86.5, 39.1], [-86.6, 39.2]]] }],
  };
  const { rerender } = render(<ArcGISCommunityMap {...props} />);
  await waitFor(() => expect(props.onJourneys).toHaveBeenCalledWith(expect.arrayContaining([expect.objectContaining({ id: 'other', preview: expect.any(Array) })])));
  const map = mocks.maps[0];
  const view = mocks.views[0];
  const originalBasemap = map.basemap;
  const originalRenderer = map.photo.renderer;
  rerender(<ArcGISCommunityMap {...props} movementView />);
  await waitFor(() => expect(routeGraphics().items).toHaveLength(3));
  expect(map.basemap).toBeNull();
  expect(view.background).toEqual({ color: '#f3ede0' });
  expect(map.walk.visible).toBe(false);
  expect(map.context.visible).toBe(false);
  expect(map.photo.visible).toBe(false);
  expect(routeGraphics().items[0].geometry.paths).toEqual([[[0, 0], [100, 50]]]);
  expect(routeGraphics().items[0].symbol.color).toEqual([78, 88, 148, 0.48]);
  expect(routeGraphics().items[2].geometry.paths).toEqual(props.importedRoutes[0].paths);
  expect(map.photo.renderer).toBe(originalRenderer);
  rerender(<ArcGISCommunityMap {...props} movementView selectedJourneyId="other" />);
  await waitFor(() => expect(routeGraphics().items).toHaveLength(1));
  expect(routeGraphics().items[0].symbol.width).toBe(3);
  rerender(<ArcGISCommunityMap {...props} />);
  await waitFor(() => expect(map.basemap).toBe(originalBasemap));
  expect(map.photo.renderer).toBe(originalRenderer);
  expect(map.photo.visible).toBe(true);
  expect(map.walk.visible).toBe(true);
  expect(map.context.visible).toBe(true);
  expect(routeGraphics().items).toHaveLength(1);
});

const DEFAULT_SETTINGS = { intensity: { traces: 1, density: 1, corridors: 1, convergence: 1 }, minOverlap: 1, highlightedJourneyId: null };
const allLayers = { traces: true, density: true, corridors: true, convergence: true };

test('keeps photo layers above route and analytical layers through map updates', async () => {
  mocks.paths['1a20b1b7ca9-layer-68'] = [[50, -100], [50, 150]];
  const props = {
    selectedActivities: ['walking', 'running', 'cycling'], showPictures: true, basemapChoice: 'original',
    onJourneys: vi.fn(), onCatalogStatus: vi.fn(), onBasemapChoice: vi.fn(),
    importedRoutes: [{ id: 'local', activity: 'walking', paths: [[[0, 0], [0.0009, 0.00045]]] }],
  };
  const { rerender } = render(<ArcGISCommunityMap {...props} />);
  await waitFor(() => expect(routeGraphics()?.items).toHaveLength(1));
  const map = mocks.maps[0];
  const view = mocks.views[0];
  const expectOrder = () => {
    const graphics = map.layers.find((layer) => layer.id === 'community-route-graphics');
    const density = map.layers.find((layer) => layer.id === 'movement-density');
    const routes = [map.group, map.runGroup, map.cycleGroup, graphics, ...(density ? [density] : [])];
    [map.photo, map.runPhoto, map.cyclePhoto].forEach((photo) => {
      routes.forEach((route) => expect(map.layers.indexOf(photo)).toBeGreaterThan(map.layers.indexOf(route)));
    });
    expect(view.graphics.items).toEqual([]);
    expect(graphics.visible).not.toBe(false);
  };
  expectOrder();

  rerender(<ArcGISCommunityMap {...props} movementView movementLayers={allLayers} />);
  await waitFor(() => expect(routeGraphics().items.some((item) => item.attributes?.movementLayer === 'convergence')).toBe(true));
  expect(map.layers.some((layer) => layer.id === 'movement-density')).toBe(true);
  expect([map.photo.visible, map.runPhoto.visible, map.cyclePhoto.visible]).toEqual([false, false, false]);
  expectOrder();

  rerender(<ArcGISCommunityMap {...props} movementView movementLayers={{ ...allLayers, density: false }}
    selectedActivities={['walking']} importedRoutes={[...props.importedRoutes, { id: 'second', activity: 'walking', paths: [[[0, 0], [0.0003, 0]]] }]} />);
  await waitFor(() => expect(routeGraphics().items.some((item) => item.attributes?.journeyId === 'local:second')).toBe(true));
  expect(map.photo.visible).toBe(false);
  expectOrder();

  rerender(<ArcGISCommunityMap {...props} movementView movementLayers={allLayers} selectedActivities={['running']} />);
  await waitFor(() => expect(routeGraphics().items.some((item) => item.attributes?.journeyId === '1a20b1b7ca9-layer-68')).toBe(true));
  expect(map.runPhoto.visible).toBe(false);
  expect(map.photo.visible).toBe(false);
  expectOrder();

  rerender(<ArcGISCommunityMap {...props} />);
  await waitFor(() => expect(routeGraphics().items).toHaveLength(1));
  expect(map.photo.visible).toBe(true);
  expectOrder();
});

test('movement layers render independently, combine, and follow activity and journey selection', async () => {
  mocks.paths['1a20b1b7ca9-layer-68'] = [[50, -100], [50, 150]];
  const props = {
    selectedActivities: ['walking', 'running'], showPictures: true, basemapChoice: 'original', movementView: true,
    onJourneys: vi.fn(), onCatalogStatus: vi.fn(), onBasemapChoice: vi.fn(),
  };
  const none = { traces: false, density: false, corridors: false, convergence: false };
  const { rerender } = render(<ArcGISCommunityMap {...props} movementLayers={{ ...none, density: true }} />);
  await waitFor(() => expect(props.onJourneys).toHaveBeenCalledWith(expect.arrayContaining([expect.objectContaining({ id: 'other', preview: expect.any(Array) })])));
  const view = mocks.views[0];
  const map = mocks.maps[0];
  const displayed = () => routeGraphics().items.map((graphic) => graphic.attributes?.movementLayer);
  const densityLayer = () => map.layers.find((layer) => layer.id === 'movement-density');
  await waitFor(() => expect(densityLayer()?.source.elements.items).toHaveLength(1));
  expect(densityLayer().visible).not.toBe(false);
  expect(displayed()).toEqual([]);

  rerender(<ArcGISCommunityMap {...props} movementLayers={{ ...none, corridors: true }} />);
  await waitFor(() => expect(displayed()).toContain('corridors'));
  expect(densityLayer()).toBeUndefined();
  expect(new Set(displayed())).toEqual(new Set(['corridors']));
  expect(routeGraphics().items[0].geometry.spatialReference.wkid).toBe(3857);
  rerender(<ArcGISCommunityMap {...props} movementLayers={{ ...none, convergence: true }} />);
  await waitFor(() => expect(new Set(displayed())).toEqual(new Set(['convergence'])));
  expect(routeGraphics().items.every((graphic) => graphic.geometry.type === 'point')).toBe(true);
  expect(routeGraphics().items.find((graphic) => graphic.symbol.type === 'text').symbol.text).toBe('3');
  rerender(<ArcGISCommunityMap {...props} movementLayers={allLayers} />);
  await waitFor(() => expect(new Set(displayed())).toEqual(new Set(['traces', 'corridors', 'convergence'])));
  expect(densityLayer()).toBeDefined();
  rerender(<ArcGISCommunityMap {...props} selectedActivities={[]} movementLayers={allLayers} />);
  await waitFor(() => expect(routeGraphics().items).toHaveLength(0));
  expect(densityLayer()).toBeUndefined();
  rerender(<ArcGISCommunityMap {...props} selectedJourneyId="other" movementLayers={{ ...none, traces: true }} />);
  await waitFor(() => expect(routeGraphics().items).toHaveLength(1));
  expect(routeGraphics().items[0].attributes.journeyId).toBe('other');
  expect(routeGraphics().items[0].symbol.width).toBe(3);
});

test('movement thresholds, intensity and highlighting reshape the layers', async () => {
  const props = {
    selectedActivities: ['walking'], showPictures: true, basemapChoice: 'original', movementView: true,
    onJourneys: vi.fn(), onCatalogStatus: vi.fn(), movementLayers: { ...allLayers, density: false, convergence: false },
  };
  const settings = { intensity: { traces: 1, density: 1, corridors: 1, convergence: 1 }, minOverlap: 1, highlightedJourneyId: null };
  const { rerender } = render(<ArcGISCommunityMap {...props} movementSettings={settings} />);
  const view = () => mocks.views[0];
  const layer = (name) => routeGraphics().items.filter((graphic) => graphic.attributes?.movementLayer === name);
  await waitFor(() => expect(layer('corridors')).toHaveLength(1));
  const width = layer('corridors')[0].symbol.width;
  rerender(<ArcGISCommunityMap {...props} movementSettings={{ ...settings, intensity: { ...settings.intensity, corridors: 1.5 } }} />);
  await waitFor(() => expect(layer('corridors')[0].symbol.width).toBeCloseTo(width * 1.5));
  rerender(<ArcGISCommunityMap {...props} movementSettings={{ ...settings, highlightedJourneyId: 'other' }} />);
  await waitFor(() => expect(layer('highlight').length).toBeGreaterThan(0));
  expect(layer('highlight').every((graphic) => graphic.attributes.journeyId === 'other')).toBe(true);
  expect(layer('traces').find((graphic) => graphic.attributes.journeyId === '1a20b19f26a-layer-66').symbol.color[3]).toBeLessThan(0.48);
  rerender(<ArcGISCommunityMap {...props} movementSettings={{ ...settings, minOverlap: 3 }} />);
  await waitFor(() => expect(layer('corridors')).toHaveLength(0));
});

test('selecting a convergence node reports its journeys and nearby memories, and reclusters on selection loss', async () => {
  mocks.paths['1a20b1b7ca9-layer-68'] = [[50, -100], [50, 150]];
  const onMovementSelect = vi.fn();
  const props = {
    selectedActivities: ['walking', 'running'], showPictures: true, basemapChoice: 'original', movementView: true, movementLayers: allLayers,
    onJourneys: vi.fn(), onCatalogStatus: vi.fn(), onMovementSelect,
  };
  const { rerender } = render(<ArcGISCommunityMap {...props} />);
  await waitFor(() => expect(routeGraphics()?.items.some((graphic) => graphic.attributes?.movementLayer === 'convergence')).toBe(true));
  const stopPropagation = vi.fn();
  const view = mocks.views[0];
  const node = routeGraphics().items.find((graphic) => graphic.attributes?.movementLayer === 'convergence').geometry;
  act(() => view.click({ mapPoint: { x: node.x, y: node.y }, stopPropagation }));
  expect(stopPropagation).toHaveBeenCalled();
  expect(onMovementSelect).toHaveBeenCalledWith(expect.objectContaining({
    type: 'convergence', count: 3, journeyIds: ['1a20b19f26a-layer-66', '1a20b1b7ca9-layer-68', 'other'], memories: { status: 'loading', items: [] },
  }));
  await waitFor(() => expect(onMovementSelect).toHaveBeenLastCalledWith(expect.objectContaining({
    memories: { status: 'ready', items: [expect.objectContaining({ id: 1, journeyId: '1a20b19f26a-layer-66', observations: ['Observation: A street'] })] },
  })));
  const nodeId = routeGraphics().items.find((graphic) => graphic.attributes?.movementLayer === 'convergence').attributes.nodeId;
  const selection = { type: 'convergence', key: nodeId, x: node.x, y: node.y, journeyIds: [] };
  onMovementSelect.mockClear();
  act(() => view.click({ mapPoint: { x: node.x + 100000, y: node.y }, stopPropagation }));
  expect(onMovementSelect).not.toHaveBeenCalled();
  rerender(<ArcGISCommunityMap {...props} movementSelection={selection} />);
  act(() => view.click({ mapPoint: { x: node.x + 100000, y: node.y }, stopPropagation }));
  expect(onMovementSelect).toHaveBeenLastCalledWith(null);
  onMovementSelect.mockClear();
  rerender(<ArcGISCommunityMap {...props} movementSelection={selection} movementSettings={{ ...DEFAULT_SETTINGS, minOverlap: 4 }} />);
  await waitFor(() => expect(onMovementSelect).toHaveBeenCalledWith(null));
});

test('selecting a shared corridor reports the journeys that share it', async () => {
  const onMovementSelect = vi.fn();
  const props = {
    selectedActivities: ['walking'], showPictures: true, basemapChoice: 'original', movementView: true,
    movementLayers: { ...allLayers, convergence: false }, onJourneys: vi.fn(), onCatalogStatus: vi.fn(), onMovementSelect,
  };
  render(<ArcGISCommunityMap {...props} />);
  await waitFor(() => expect(routeGraphics()?.items.some((graphic) => graphic.attributes?.movementLayer === 'corridors')).toBe(true));
  act(() => mocks.views[0].click({ mapPoint: { x: 50, y: 25 }, stopPropagation: vi.fn() }));
  expect(onMovementSelect).toHaveBeenCalledWith(expect.objectContaining({ type: 'corridor', count: 2, journeyIds: expect.arrayContaining(['other']) }));
});

test('waits for selected route geometry before showing aggregate movement', async () => {
  let resolveRoute;
  mocks.delayedRoute = { id: 'other', promise: new Promise((resolve) => { resolveRoute = resolve; }) };
  const props = {
    selectedActivities: ['walking'], showPictures: true, basemapChoice: 'original', movementView: true,
    movementLayers: allLayers,
    onJourneys: vi.fn(), onCatalogStatus: vi.fn(),
  };
  render(<ArcGISCommunityMap {...props} />);
  expect((await screen.findByRole('status')).textContent).toContain('movement patterns are incomplete');
  await waitFor(() => expect(routeGraphics().items.some((item) => item.attributes?.movementLayer === 'traces')).toBe(true));
  expect(routeGraphics().items.every((item) => item.attributes?.movementLayer === 'traces')).toBe(true);
  await act(async () => resolveRoute({ features: [{ geometry: {
    type: 'polyline', paths: [[[0, 0], [100, 50]]],
    extent: new Extent({ xmin: 0, ymin: 0, xmax: 100, ymax: 50, spatialReference: { wkid: 3857 } }),
  } }] }));
  await waitFor(() => expect(routeGraphics().items.some((item) => item.attributes?.movementLayer === 'corridors')).toBe(true));
  expect(screen.queryByRole('status')).toBeNull();
});

test('filters nested routes, isolates selection with its photos, and retains the working basemap on failure', async () => {
  const props = {
    selectedActivities: ['walking'], showPictures: true, basemapChoice: 'original',
    selectedJourneyId: null, visibleJourneyIds: null,
    onJourneys: vi.fn(), onCatalogStatus: vi.fn(), onBasemapChoice: vi.fn(), onMoments: vi.fn(),
  };
  const { rerender } = render(<ArcGISCommunityMap {...props} />);
  await waitFor(() => expect(mocks.views).toHaveLength(1));
  const map = mocks.maps[0];
  await waitFor(() => expect(props.onJourneys).toHaveBeenCalledWith(expect.arrayContaining([expect.objectContaining({ id: 'other', preview: expect.any(Array) })])));
  expect(map.group.visible).toBe(true);
  rerender(<ArcGISCommunityMap {...props} selectedJourneyId="other" />);
  await waitFor(() => expect(map.walk.visible).toBe(false));
  expect(map.other.visible).toBe(true);
  expect(map.photo.visible).toBe(false);
  rerender(<ArcGISCommunityMap {...props} selectedJourneyId="1a20b19f26a-layer-66" basemapChoice="topographic" />);
  await waitFor(() => expect(map.basemap).toBe(mocks.basemaps[0]));
  expect(map.photo.visible).toBe(true);
  expect(map.other.visible).toBe(false);
  await waitFor(() => expect(props.onMoments).toHaveBeenCalledWith({
    journeyId: '1a20b19f26a-layer-66', status: 'ready',
    moments: [{ id: 1, images: [{ url: '/photo.jpg', name: 'Photo', contentType: 'image/jpeg' }], observations: ['Observation: A street'] }],
  }));
  expect(mocks.views[0].goTo).toHaveBeenCalledWith(expect.arrayContaining([expect.objectContaining({ type: 'polyline' })]), { animate: false });
  rerender(<ArcGISCommunityMap {...props} selectedJourneyId="1a20b19f26a-layer-66" basemapChoice="imagery" />);
  await waitFor(() => expect(props.onBasemapChoice).toHaveBeenCalledWith('topographic'));
  expect(map.basemap).toBe(mocks.basemaps[0]);
  expect(mocks.views).toHaveLength(1);
  rerender(<ArcGISCommunityMap {...props} selectedActivities={[]} />);
  expect(map.walk.visible).toBe(false);
  expect(map.other.visible).toBe(false);
  expect(map.photo.visible).toBe(false);
  expect(mocks.views[0].goTo).toHaveBeenCalledWith({ initial: true }, { animate: false });
});

test('preserves published map context and isolates the route in the detail view', async () => {
  const props = {
    selectedActivities: ['walking'], showPictures: true, basemapChoice: 'original',
    selectedJourneyId: null, onJourneys: vi.fn(), onCatalogStatus: vi.fn(), onBasemapChoice: vi.fn(), onMoments: vi.fn(),
  };
  const { rerender } = render(<ArcGISCommunityMap {...props} />);
  await waitFor(() => expect(mocks.views).toHaveLength(1));
  const map = mocks.maps[0];
  rerender(<ArcGISCommunityMap {...props} selectedJourneyId="1a20b19f26a-layer-66" showMapContext showPictures={false} />);
  await waitFor(() => expect(map.other.visible).toBe(false));
  expect(map.walk.visible).toBe(true);
  expect(map.context.visible).toBe(true);
  expect(map.hiddenContext.visible).toBe(false);
  expect(map.photo.visible).toBe(false);
  await waitFor(() => expect(props.onMoments).toHaveBeenCalledWith(expect.objectContaining({ status: 'ready' })));
  rerender(<ArcGISCommunityMap {...props} selectedJourneyId="1a20b19f26a-layer-66" />);
  expect(map.context.visible).toBe(false);
  expect(map.photo.visible).toBe(true);
  expect(map.basemapBase.visible).toBe(true);
  expect(map.basemapReference.visible).toBe(true);
  expect(map.hiddenBasemap.visible).toBe(false);
});

test('filters all archive routes and photo layers by activity', async () => {
  const props = {
    selectedActivities: ['walking'], showPictures: true, basemapChoice: 'original',
    onJourneys: vi.fn(), onCatalogStatus: vi.fn(),
  };
  const { rerender } = render(<ArcGISCommunityMap {...props} />);
  await waitFor(() => expect(mocks.views).toHaveLength(1));
  const map = mocks.maps[0];
  await waitFor(() => expect(map.run.visible).toBe(false));
  expect([map.walk.visible, map.other.visible, map.photo.visible, map.runPhoto.visible, map.cycle.visible, map.cyclePhoto.visible])
    .toEqual([true, true, true, false, false, false]);
  rerender(<ArcGISCommunityMap {...props} selectedActivities={['running']} />);
  await waitFor(() => expect(map.run.visible).toBe(true));
  expect([map.walk.visible, map.other.visible, map.photo.visible, map.runPhoto.visible, map.cycle.visible, map.cyclePhoto.visible])
    .toEqual([false, false, false, true, false, false]);
  rerender(<ArcGISCommunityMap {...props} selectedActivities={['cycling']} />);
  await waitFor(() => expect(map.cycle.visible).toBe(true));
  expect([map.walk.visible, map.other.visible, map.photo.visible, map.run.visible, map.runPhoto.visible, map.cyclePhoto.visible])
    .toEqual([false, false, false, false, false, true]);
});

test('frames, styles, filters and selects routes in the personal atlas', async () => {
  const onRouteSelect = vi.fn();
  const props = {
    personalAtlas: true, selectedActivities: ['walking', 'running', 'cycling'],
    visibleJourneyIds: ['1a20b19f26a-layer-66', '1a20b1b7ca9-layer-68', '1a20b1d1511-layer-70'],
    showPictures: true, basemapChoice: 'original', onJourneys: vi.fn(), onCatalogStatus: vi.fn(), onRouteSelect,
  };
  const { rerender, unmount } = render(<ArcGISCommunityMap {...props} />);
  await waitFor(() => expect(mocks.views[0]?.goTo).toHaveBeenCalled());
  const map = mocks.maps[0];
  const view = mocks.views[0];
  await waitFor(() => expect([map.photo.minScale, map.runPhoto.minScale, map.cyclePhoto.minScale]).toEqual([0, 0, 0]));
  expect([map.photo.renderer.symbol.color, map.runPhoto.renderer.symbol.color, map.cyclePhoto.renderer.symbol.color])
    .toEqual(['white', 'white', 'white']);
  expect(map.layers.indexOf(map.photo)).toBeGreaterThan(map.layers.indexOf(map.group));
  expect(map.layers.indexOf(map.runPhoto)).toBeGreaterThan(map.layers.indexOf(map.runGroup));
  expect(map.layers.indexOf(map.cyclePhoto)).toBeGreaterThan(map.layers.indexOf(map.cycleGroup));
  const extent = view.goTo.mock.calls[0][0];
  expect(extent.xmin).toBeLessThan(0);
  expect(extent.xmax).toBeGreaterThan(400);
  expect(extent.ymax).toBeGreaterThan(260);
  expect(view.popupEnabled).toBe(false);
  view.hitTest.mockResolvedValue({ results: [{ type: 'graphic', graphic: { layer: map.run } }] });
  await act(async () => { await view.click({}); });
  expect(onRouteSelect).toHaveBeenCalledWith(map.run.id);
  const fits = view.goTo.mock.calls.length;
  rerender(<ArcGISCommunityMap {...props} selectedActivities={['walking']} />);
  await waitFor(() => expect(view.goTo.mock.calls.length).toBeGreaterThan(fits));
  expect(map.walk.visible).toBe(true);
  expect(map.run.visible).toBe(false);
  expect(map.cycle.visible).toBe(false);
  expect(map.runPhoto.visible).toBe(false);
  view.hitTest.mockResolvedValue({ results: [{ type: 'graphic', graphic: { layer: map.photo } }] });
  await act(async () => { await view.click({}); });
  expect(onRouteSelect).toHaveBeenLastCalledWith(map.walk.id);
  rerender(<ArcGISCommunityMap {...props} selectedActivities={[]} />);
  expect(map.walk.visible).toBe(false);
  expect(map.photo.visible).toBe(false);
  unmount();
  expect(map.photo.minScale).toBe(37481);
  expect(map.layers.indexOf(map.photo)).toBeGreaterThan(map.layers.indexOf(map.group));
});

test('reports a failed web map request without throwing', async () => {
  mocks.failMap = true;
  const onCatalogStatus = vi.fn();
  const { findByRole } = render(<ArcGISCommunityMap selectedActivities={[]} onJourneys={vi.fn()} onCatalogStatus={onCatalogStatus} />);
  expect((await findByRole('alert')).textContent).toContain('offline');
  expect(onCatalogStatus).toHaveBeenCalledWith('error');
});

test('reports failed moment requests without losing the selected route', async () => {
  const onMoments = vi.fn();
  const props = {
    selectedActivities: ['walking'], showPictures: true, basemapChoice: 'original',
    selectedJourneyId: null, onJourneys: vi.fn(), onCatalogStatus: vi.fn(), onBasemapChoice: vi.fn(), onMoments,
  };
  const { rerender } = render(<ArcGISCommunityMap {...props} />);
  await waitFor(() => expect(mocks.views).toHaveLength(1));
  mocks.maps[0].photo.queryAttachments.mockRejectedValue(new Error('offline'));
  rerender(<ArcGISCommunityMap {...props} selectedJourneyId="1a20b19f26a-layer-66" />);
  await waitFor(() => expect(onMoments).toHaveBeenCalledWith({ journeyId: '1a20b19f26a-layer-66', status: 'error', moments: [] }));
  expect(mocks.maps[0].walk.visible).toBe(true);
});

test('draws selected markers above the layer and reports clicks on the selected journey layer', async () => {
  const onMarkerSelect = vi.fn();
  const props = {
    selectedActivities: ['walking'], showPictures: true, basemapChoice: 'original',
    selectedJourneyId: '1a20b19f26a-layer-66', onJourneys: vi.fn(), onCatalogStatus: vi.fn(),
    onMarkerSelect, activeMarkerIds: [1],
  };
  const { rerender, unmount } = render(<ArcGISCommunityMap {...props} />);
  await waitFor(() => expect(mocks.views[0]?.graphics.items).toHaveLength(2));
  const view = mocks.views[0];
  const layer = mocks.maps[0].photo;
  await waitFor(() => expect(layer.minScale).toBe(0));
  expect(mocks.maps[0].layers.indexOf(layer)).toBeGreaterThan(mocks.maps[0].layers.indexOf(mocks.maps[0].group));
  expect(layer.renderer.symbol.color).toBe('white');
  expect(layer.renderer.symbol.outline.color.hex).toBe('#4e5894');
  expect(layer.renderer.visualVariables).toEqual([]);
  const [halo, marker] = view.graphics.items;
  expect(halo.geometry).toEqual({ id: 1 });
  expect(halo.symbol.color).toEqual({ hex: '#4e5894', a: 0.2 });
  expect(halo.symbol.outline).toBeNull();
  expect(halo.symbol.size).toBeCloseTo(20.4);
  expect(marker.symbol.color).toBe('white');
  expect(marker.symbol.outline.color.hex).toBe('#4e5894');
  expect(marker.symbol.size).toBe(15);
  expect(layer.queryFeatures).toHaveBeenCalledWith(expect.objectContaining({
    objectIds: [1], returnGeometry: true, outSpatialReference: { wkid: 3857 },
  }));
  view.hitTest.mockResolvedValue({ results: [{ type: 'graphic', graphic: { layer, attributes: { OBJECTID: 1 } } }] });
  await view.click({});
  expect(onMarkerSelect).toHaveBeenCalledWith(1);
  rerender(<ArcGISCommunityMap {...props} activeMarkerIds={[2]} />);
  await waitFor(() => expect(view.graphics.items[1]?.geometry).toEqual({ id: 2 }));
  expect(view.graphics.items).toHaveLength(2);
  expect(view.graphics.removeMany).toHaveBeenCalledWith([halo, marker]);
  rerender(<ArcGISCommunityMap {...props} activeMarkerIds={[2]} movementView />);
  expect(layer.visible).toBe(false);
  expect(view.graphics.items).toHaveLength(0);
  rerender(<ArcGISCommunityMap {...props} activeMarkerIds={[2]} />);
  await waitFor(() => expect(view.graphics.items[1]?.geometry).toEqual({ id: 2 }));
  expect(layer.visible).toBe(true);
  unmount();
  expect(layer.minScale).toBe(37481);
  expect(mocks.maps[0].layers.indexOf(layer)).toBeGreaterThan(mocks.maps[0].layers.indexOf(mocks.maps[0].group));
  expect(view.graphics.items).toEqual([]);
});

test('does not draw an outdated selection after a newer marker is selected', async () => {
  const props = {
    selectedActivities: ['walking'], showPictures: true, basemapChoice: 'original',
    selectedJourneyId: '1a20b19f26a-layer-66', onJourneys: vi.fn(), onCatalogStatus: vi.fn(),
    onMarkerSelect: vi.fn(),
  };
  const { rerender } = render(<ArcGISCommunityMap {...props} />);
  await waitFor(() => expect(mocks.maps[0]?.photo.minScale).toBe(0));
  const layer = mocks.maps[0].photo;
  let resolveFirst;
  layer.queryFeatures.mockImplementation((query) => query.objectIds?.[0] === 1
    ? new Promise((resolve) => { resolveFirst = resolve; })
    : Promise.resolve({ features: [{ geometry: { id: 2 } }] }));
  rerender(<ArcGISCommunityMap {...props} activeMarkerIds={[1]} />);
  await waitFor(() => expect(resolveFirst).toBeDefined());
  rerender(<ArcGISCommunityMap {...props} activeMarkerIds={[2]} />);
  await waitFor(() => expect(mocks.views[0].graphics.items[1]?.geometry).toEqual({ id: 2 }));
  await act(async () => { resolveFirst({ features: [{ geometry: { id: 1 } }] }); });
  expect(mocks.views[0].graphics.items).toHaveLength(2);
  expect(mocks.views[0].graphics.items[1].geometry).toEqual({ id: 2 });
});

test('frames the route and outlying markers once, and resets after manual navigation', async () => {
  const props = {
    selectedActivities: ['walking'], showPictures: true, basemapChoice: 'original',
    selectedJourneyId: '1a20b19f26a-layer-66', onJourneys: vi.fn(), onCatalogStatus: vi.fn(),
    onMarkerSelect: vi.fn(),
  };
  const { rerender } = render(<ArcGISCommunityMap {...props} />);
  const reset = screen.getByRole('button', { name: 'Reset view' });
  expect(reset.disabled).toBe(true);
  await waitFor(() => expect(reset.disabled).toBe(false));
  const view = mocks.views[0];
  const map = mocks.maps[0];
  expect(view.whenLayerView).toHaveBeenCalledWith(map.walk);
  expect(view.whenLayerView).toHaveBeenCalledWith(map.photo);
  const [extent, options] = view.goTo.mock.calls[0];
  expect(options).toEqual({ animate: false });
  expect(extent.xmin).toBeLessThan(0);
  expect(extent.xmax).toBeGreaterThan(150);
  expect(extent.ymin).toBeLessThan(0);
  expect(extent.ymax).toBeGreaterThan(60);
  const resolution = Math.max(extent.width / view.width, extent.height / view.height);
  expect(Math.min((view.width - 150 / resolution) / 2, (view.height - 60 / resolution) / 2)).toBeGreaterThanOrEqual(24);
  expect(map.photo.queryFeatures).toHaveBeenCalledWith(expect.objectContaining({
    returnGeometry: true, outFields: ['OBJECTID'], outSpatialReference: extent.spatialReference,
  }));
  view.goTo.mockClear();
  rerender(<ArcGISCommunityMap {...props} activeMarkerIds={[1]} />);
  await waitFor(() => expect(view.graphics.items).toHaveLength(2));
  expect(view.goTo).not.toHaveBeenCalled();
  fireEvent.click(reset);
  expect(view.goTo).toHaveBeenCalledTimes(1);
  expect(view.goTo.mock.calls[0][0].toJSON()).toEqual(extent.toJSON());
  expect(view.goTo.mock.calls[0][1]).toEqual({ animate: true });
});

test('reports missing marker geometry instead of fitting an incomplete extent', async () => {
  const props = {
    selectedActivities: ['walking'], showPictures: true, basemapChoice: 'original',
    selectedJourneyId: null, onJourneys: vi.fn(), onCatalogStatus: vi.fn(), onMarkerSelect: vi.fn(),
  };
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  const { rerender } = render(<ArcGISCommunityMap {...props} />);
  await waitFor(() => expect(props.onJourneys).toHaveBeenCalledWith(
    expect.arrayContaining([expect.objectContaining({ id: '1a20b19f26a-layer-66', preview: expect.any(Array) })]),
  ));
  const layer = mocks.maps[0].photo;
  const queryFeatures = layer.queryFeatures.getMockImplementation();
  layer.queryFeatures.mockImplementation((query) => query.returnGeometry && !query.objectIds
    ? Promise.resolve({ features: [{ geometry: null }] })
    : queryFeatures(query));
  rerender(<ArcGISCommunityMap {...props} selectedJourneyId="1a20b19f26a-layer-66" />);
  expect((await screen.findByRole('alert')).textContent).toContain('could not be framed');
  expect(screen.getByRole('button', { name: 'Reset view' }).disabled).toBe(true);
  log.mockRestore();
});

