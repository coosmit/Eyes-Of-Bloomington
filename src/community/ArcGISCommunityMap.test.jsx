import { render, waitFor } from '@testing-library/react';
import { beforeEach, expect, test, vi } from 'vitest';
import ArcGISCommunityMap from './ArcGISCommunityMap';

const mocks = vi.hoisted(() => ({ maps: [], views: [], basemaps: [], failMap: false }));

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
        queryFeatures: vi.fn().mockResolvedValue({ features: [{ geometry: { type: 'polyline', paths: [[[0, 0], [1, 1]]] } }] }),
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
            type: 'simple', symbol: { type: 'simple-marker', color: [255, 255, 255, 0.85], outline: { color: '#4e5894' } },
            visualVariables: [{ type: 'size' }],
          }),
        },
        objectIdField: 'OBJECTID', capabilities: { data: { supportsAttachment: true }, operations: { supportsQueryAttachments: true } },
        fields: [{ name: 'OBJECTID', type: 'oid' }, { name: 'note', alias: 'Observation', type: 'string' }],
        createQuery: () => ({}),
        queryFeatures: vi.fn().mockResolvedValue({ features: [{ attributes: { OBJECTID: 1, note: 'A street' } }] }),
        queryAttachments: vi.fn().mockResolvedValue({ 1: [{ url: '/photo.jpg', name: 'Photo', contentType: 'image/jpeg' }] }),
      };
      this.context = { id: 'map-context', visible: true };
      this.hiddenContext = { id: 'hidden-context', visible: false };
      this.layers = [this.group, this.photo, this.context, this.hiddenContext];
      this.layers.reorder = (layer, index) => {
        this.layers.splice(this.layers.indexOf(layer), 1);
        this.layers.splice(index, 0, layer);
      };
      this.basemapBase = { id: 'basemap-base', visible: true };
      this.basemapReference = { id: 'basemap-reference', visible: true };
      this.hiddenBasemap = { id: 'hidden-basemap', visible: false };
      this.allLayers = [this.basemapBase, this.group, this.walk, this.other, this.photo, this.context, this.hiddenContext, this.basemapReference, this.hiddenBasemap];
      this.basemap = { name: 'original' };
      mocks.maps.push(this);
    }
    load() { return mocks.failMap && this.layers ? Promise.reject(new Error('offline')) : Promise.resolve(this); }
    findLayerById(id) { return this.allLayers.find((layer) => layer.id === id); }
  },
}));
vi.mock('@arcgis/core/views/MapView', () => ({
  default: class {
    constructor({ map }) {
      this.map = map;
      this.extent = { clone: () => ({ initial: true }) };
      this.ui = { remove: vi.fn() };
      this.goTo = vi.fn().mockResolvedValue();
      this.destroy = vi.fn(() => { this.map = null; });
      this.on = vi.fn((name, callback) => { this.click = callback; return { remove: vi.fn() }; });
      this.hitTest = vi.fn();
      this.highlightHandle = { remove: vi.fn() };
      this.layerView = { highlight: vi.fn(() => this.highlightHandle) };
      this.whenLayerView = vi.fn().mockResolvedValue(this.layerView);
      this.highlights = {
        add: vi.fn((options) => { this.highlightOptions = options; return this.highlights; }),
        find: vi.fn(() => this.highlightOptions),
        remove: vi.fn(),
      };
      mocks.views.push(this);
    }
    when() { return Promise.resolve(this); }
  },
}));
vi.mock('@arcgis/core/geometry/geometryEngine', () => ({ geodesicLength: () => 1 }));

beforeEach(() => {
  mocks.maps.length = 0;
  mocks.views.length = 0;
  mocks.basemaps.length = 0;
  mocks.failMap = false;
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

test('highlights selected marker IDs and reports clicks on the selected journey layer', async () => {
  const onMarkerSelect = vi.fn();
  const props = {
    selectedActivities: ['walking'], showPictures: true, basemapChoice: 'original',
    selectedJourneyId: '1a20b19f26a-layer-66', onJourneys: vi.fn(), onCatalogStatus: vi.fn(),
    onMarkerSelect, activeMarkerIds: [1],
  };
  const { rerender, unmount } = render(<ArcGISCommunityMap {...props} />);
  await waitFor(() => expect(mocks.views[0]?.layerView.highlight).toHaveBeenCalledWith([1], { name: 'journey-moment' }));
  const view = mocks.views[0];
  const layer = mocks.maps[0].photo;
  await waitFor(() => expect(layer.minScale).toBe(0));
  expect(mocks.maps[0].layers.at(-1)).toBe(layer);
  expect(layer.renderer.symbol.color).toBe('white');
  expect(layer.renderer.symbol.outline.color).toBe('#4e5894');
  expect(layer.renderer.visualVariables).toEqual([]);
  expect(view.highlights.add).toHaveBeenCalledWith({
    name: 'journey-moment', color: '#4e5894', haloOpacity: 1, fillOpacity: 0,
  });
  view.hitTest.mockResolvedValue({ results: [{ type: 'graphic', graphic: { layer, attributes: { OBJECTID: 1 } } }] });
  await view.click({});
  expect(onMarkerSelect).toHaveBeenCalledWith(1);
  rerender(<ArcGISCommunityMap {...props} activeMarkerIds={[2]} />);
  await waitFor(() => expect(view.layerView.highlight).toHaveBeenCalledWith([2], { name: 'journey-moment' }));
  expect(view.highlightHandle.remove).toHaveBeenCalled();
  unmount();
  expect(layer.minScale).toBe(37481);
  expect(mocks.maps[0].layers[1]).toBe(layer);
  expect(view.highlights.remove).toHaveBeenCalled();
});

