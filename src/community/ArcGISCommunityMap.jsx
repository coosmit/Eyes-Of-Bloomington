import { useEffect, useMemo, useRef, useState } from 'react';
import WebMap from '@arcgis/core/WebMap';
import MapView from '@arcgis/core/views/MapView';
import Graphic from '@arcgis/core/Graphic';
import Extent from '@arcgis/core/geometry/Extent';
import { geographicToWebMercator } from '@arcgis/core/geometry/support/webMercatorUtils';
import { CASE_STUDIES, discoverJourneys, WEB_MAP_ITEM_ID } from './journeys';
import { loadJourneyGeometry } from './journeyGeometry';
import { analyzeMovement } from './movementGeometry';

import '@arcgis/core/assets/esri/themes/light/main.css';

const BASEMAP_IDS = {
  topographic: 'f20a11bc63b345bfbb1e838c67b96af2',
  imagery: '13c280d4b2384e809015d23031796d89',
};
const MOVEMENT_COLORS = {
  walking: [78, 88, 148],
  running: [231, 109, 111],
  cycling: [226, 212, 137],
};
const DEFAULT_MOVEMENT_LAYERS = { traces: true };

function showLayer(layer, visible) {
  if (!layer) return;
  layer.visible = visible;
  if (visible) {
    let parent = layer.parent;
    while (parent) {
      if ('visible' in parent) parent.visible = true;
      parent = parent.parent;
    }
  }
}

function forEachOperationalLayer(layers, callback) {
  layers.forEach((layer) => {
    callback(layer);
    if (layer.layers) forEachOperationalLayer(layer.layers, callback);
  });
}

function goToJourneyExtent(view, extent, animate) {
  const { width, height } = view;
  if (!width || !height) throw new Error('The map has no visible area.');
  const padding = Math.min(24, width / 4, height / 4);
  const resolution = Math.max(extent.width / width, extent.height / height);
  if (!resolution) throw new Error('The journey extent has no area.');
  const paddedResolution = Math.max(extent.width / (width - 2 * padding), extent.height / (height - 2 * padding));
  return view.goTo(extent.clone().expand((paddedResolution / resolution) * 1.05), { animate });
}

export default function ArcGISCommunityMap({
  selectedActivities, showPictures, showMapContext, basemapChoice, onBasemapChoice,
  selectedJourneyId, visibleJourneyIds, onJourneys, onCatalogStatus, onMoments,
  activeMarkerIds, onMarkerSelect, personalAtlas = false, onRouteSelect, importedRoutes,
  movementView = false, movementLayers = DEFAULT_MOVEMENT_LAYERS,
}) {
  const containerRef = useRef(null);
  const viewRef = useRef(null);
  const journeysRef = useRef([]);
  const geometryRef = useRef({});
  const initialVisibilityRef = useRef(new Map());
  const initialExtentRef = useRef(null);
  const collectiveViewpointRef = useRef(null);
  const basemapsRef = useRef({});
  const workingChoiceRef = useRef('original');
  const basemapRequestRef = useRef(0);
  const zoomedJourneyRef = useRef(undefined);
  const journeyExtentRef = useRef(null);
  const atlasExtentKeyRef = useRef(null);
  const callbacksRef = useRef({ onJourneys, onCatalogStatus, onBasemapChoice, onMoments, onMarkerSelect, onRouteSelect });
  callbacksRef.current = { onJourneys, onCatalogStatus, onBasemapChoice, onMoments, onMarkerSelect, onRouteSelect };
  const interactiveMarkers = Boolean(onMarkerSelect);
  const [ready, setReady] = useState(false);
  const [geometryVersion, setGeometryVersion] = useState(0);
  const [error, setError] = useState('');
  const [basemapError, setBasemapError] = useState('');
  const [extentJourneyId, setExtentJourneyId] = useState(null);
  const selectedGeometries = selectedJourneyId ? geometryRef.current[selectedJourneyId] : null;
  const movementRoutes = useMemo(() => {
    if (!ready || !movementView) return [];
    const routes = journeysRef.current.filter((journey) => selectedJourneyId
      ? journey.id === selectedJourneyId
      : selectedActivities.includes(journey.activity) && (!visibleJourneyIds || visibleJourneyIds.includes(journey.id)))
      .map((journey) => ({
        id: journey.id, activity: journey.activity, geometries: geometryRef.current[journey.id] || [],
        loading: !geometryRef.current[journey.id] && !journey.geometryError,
      }));
    if (!selectedJourneyId) {
      (importedRoutes || []).filter((journey) => selectedActivities.includes(journey.activity) && journey.paths?.length).forEach((journey) => {
        routes.push({ id: `local:${journey.id}`, activity: journey.activity, geometries: [{ type: 'polyline', paths: journey.paths, spatialReference: { wkid: 4326 } }] });
      });
    }
    return routes;
  }, [ready, movementView, geometryVersion, selectedActivities, selectedJourneyId, visibleJourneyIds, importedRoutes]);
  const movementLoading = movementRoutes.some((journey) => journey.loading);
  const movementAnalysis = useMemo(() => movementView && !movementLoading && (movementLayers.heatmap || movementLayers.hierarchy || movementLayers.convergence)
    ? analyzeMovement(movementRoutes) : { samples: [], nodes: [] },
  [movementView, movementLoading, movementLayers.heatmap, movementLayers.hierarchy, movementLayers.convergence, movementRoutes]);

  useEffect(() => {
    let destroyed = false;
    let view;
    const loadMap = async () => {
      try {
        callbacksRef.current.onCatalogStatus('loading');
        const map = new WebMap({ portalItem: { id: WEB_MAP_ITEM_ID } });
        await map.load();
        if (destroyed) return;
        const journeys = discoverJourneys(map.layers);
        journeysRef.current = journeys;
        journeys.forEach((journey) => {
          if (journey.photoId) journey.photoAvailable = Boolean(map.findLayerById(journey.photoId));
        });
        map.allLayers.forEach((layer) => initialVisibilityRef.current.set(layer.id, layer.visible));
        basemapsRef.current.original = map.basemap;
        callbacksRef.current.onJourneys(journeys.map(({ layer, ...journey }) => journey));
        callbacksRef.current.onCatalogStatus('ready');
        view = new MapView({ container: containerRef.current, map });
        viewRef.current = view;
        await view.when();
        if (destroyed) return;
        initialExtentRef.current = view.extent?.clone();
        setReady(true);

        const photoRequests = journeys.filter((journey) => journey.photoAvailable).map(async (journey) => {
          try {
            await map.findLayerById(journey.photoId).load();
          } catch (photoError) {
            console.error(`Unable to load photo layer ${journey.photoId}.`, photoError);
            journey.photoAvailable = false;
            if (!destroyed) callbacksRef.current.onJourneys(journeys.map(({ layer, ...item }) => item));
          }
        });
        await Promise.all([...photoRequests, ...journeys.map(async (journey) => {
          try {
            const { geometries, preview, distance } = await loadJourneyGeometry(journey);
            geometryRef.current[journey.id] = geometries;
            journey.preview = preview;
            journey.distance = distance;
          } catch (loadError) {
            console.error(`Unable to load route ${journey.id}.`, loadError);
            journey.geometryError = true;
          }
          if (!destroyed) {
            callbacksRef.current.onJourneys(journeys.map(({ layer, ...item }) => item));
            setGeometryVersion((version) => version + 1);
          }
        })]);
      } catch (loadError) {
        if (!destroyed) {
          console.error('Unable to load community map.', loadError);
          setError(loadError?.message || 'Unknown ArcGIS load error.');
          callbacksRef.current.onCatalogStatus('error');
        }
      }
    };
    loadMap();
    return () => {
      destroyed = true;
      basemapRequestRef.current += 1;
      if (view) view.destroy();
      viewRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!ready || movementView || !importedRoutes?.length) return undefined;
    const view = viewRef.current;
    const colors = { walking: '#4E5894', running: '#E76D6F', cycling: '#E2D489' };
    const graphics = importedRoutes.filter((journey) => selectedActivities.includes(journey.activity) && journey.paths?.length).map((journey) => new Graphic({
      geometry: { type: 'polyline', paths: journey.paths, spatialReference: { wkid: 4326 } },
      symbol: { type: 'simple-line', color: colors[journey.activity], width: 4 },
    }));
    view.graphics.addMany(graphics);
    return () => view.graphics.removeMany(graphics);
  }, [ready, importedRoutes, selectedActivities, movementView]);

  useEffect(() => {
    if (!ready || !movementView) return undefined;
    const view = viewRef.current;
    const graphics = [];
    if (movementLayers.heatmap) {
      const densityPaths = new Map();
      movementAnalysis.samples.forEach((sample) => {
        const level = Math.min(sample.density, 5);
        if (!densityPaths.has(level)) densityPaths.set(level, []);
        densityPaths.get(level).push([sample.a, sample.b]);
      });
      [...densityPaths].sort(([a], [b]) => a - b).forEach(([level, paths]) => {
        graphics.push(new Graphic({
          geometry: { type: 'polyline', paths, spatialReference: { wkid: 3857 } },
          symbol: { type: 'simple-line', color: [113, 92, 82, 0.04 + level * 0.025], width: 9 + level * 2, cap: 'round', join: 'round' },
          attributes: { movementLayer: 'heatmap' },
        }));
      });
    }
    if (movementLayers.hierarchy) {
      const corridorPaths = new Map();
      movementAnalysis.samples.forEach((sample) => {
        const level = Math.min(sample.corridors, 5);
        if (!corridorPaths.has(level)) corridorPaths.set(level, []);
        corridorPaths.get(level).push([sample.a, sample.b]);
      });
      [...corridorPaths].sort(([a], [b]) => a - b).forEach(([level, paths]) => {
        graphics.push(new Graphic({
          geometry: { type: 'polyline', paths, spatialReference: { wkid: 3857 } },
          symbol: { type: 'simple-line', color: [72, 64, 61, 0.42], width: 0.8 + level * 1.15, cap: 'round', join: 'round' },
          attributes: { movementLayer: 'hierarchy' },
        }));
      });
    }
    if (movementLayers.traces) movementRoutes.forEach((journey) => journey.geometries.forEach((geometry) => graphics.push(new Graphic({
      geometry,
      symbol: { type: 'simple-line', color: [...MOVEMENT_COLORS[journey.activity], selectedJourneyId ? 0.9 : 0.48], width: selectedJourneyId ? 3 : 1.8, cap: 'round', join: 'round' },
      attributes: { movementLayer: 'traces', journeyId: journey.id },
    }))));
    if (movementLayers.convergence) movementAnalysis.nodes.forEach((node) => graphics.push(new Graphic({
      geometry: { type: 'point', x: node.x, y: node.y, spatialReference: { wkid: 3857 } },
      symbol: { type: 'simple-marker', style: 'circle', color: '#f3ede0', size: Math.min(7 + node.density, 12), outline: { color: [72, 64, 61, 0.8], width: 1.3 } },
      attributes: { movementLayer: 'convergence' },
    })));
    view.graphics.addMany(graphics);
    return () => view.graphics.removeMany(graphics);
  }, [ready, movementView, movementLayers, movementRoutes, movementAnalysis, selectedJourneyId]);

  useEffect(() => {
    if (!ready) return;
    const map = viewRef.current.map;
    const journeys = journeysRef.current;
    const photos = new Map(Object.values(CASE_STUDIES).map((study) => [study.photoId, study]));
    const routeIds = new Set(journeys.map((journey) => journey.id));
    forEachOperationalLayer(map.layers, (layer) => {
      if (layer.layers || routeIds.has(layer.id) || photos.has(layer.id)) return;
      showLayer(layer, movementView || (selectedJourneyId && !showMapContext) ? false : initialVisibilityRef.current.get(layer.id));
    });
    journeys.forEach((journey) => {
      const visible = selectedJourneyId
        ? journey.id === selectedJourneyId
        : selectedActivities.includes(journey.activity) && (!visibleJourneyIds || visibleJourneyIds.includes(journey.id));
      showLayer(journey.layer, !movementView && visible);
    });
    photos.forEach((study, photoId) => {
      const matchingJourney = journeys.find((journey) => journey.photoId === photoId);
      const visible = showPictures && matchingJourney && (selectedJourneyId
        ? matchingJourney.id === selectedJourneyId
        : selectedActivities.includes(study.activity) && (!visibleJourneyIds || visibleJourneyIds.includes(matchingJourney.id)));
      showLayer(map.findLayerById(photoId), Boolean(visible));
    });
  }, [ready, selectedActivities, showPictures, showMapContext, selectedJourneyId, visibleJourneyIds, movementView]);

  useEffect(() => {
    if (!ready || !movementView) return undefined;
    const map = viewRef.current.map;
    let cancelled = false;
    const originals = [];
    Promise.all(journeysRef.current.filter((journey) => journey.photoAvailable).map(async (journey) => {
      const layer = map.findLayerById(journey.photoId);
      await layer.load();
      return layer;
    })).then((layers) => {
      if (cancelled) return;
      layers.forEach((layer) => {
        const renderer = layer.renderer?.clone();
        if (renderer?.type !== 'simple' || renderer.symbol?.type !== 'simple-marker') return;
        originals.push({ layer, renderer: layer.renderer, minScale: layer.minScale });
        renderer.symbol.color = '#f3ede0';
        renderer.symbol.size = 5;
        renderer.symbol.outline = { color: '#625b50', width: 1 };
        renderer.visualVariables = (renderer.visualVariables || []).filter((variable) => variable.type !== 'size');
        layer.renderer = renderer;
        layer.minScale = 0;
      });
    }).catch((markerError) => {
      if (cancelled) return;
      console.error('Unable to style movement view markers.', markerError);
      setError('Movement view markers could not be styled.');
    });
    return () => {
      cancelled = true;
      originals.forEach(({ layer, renderer, minScale }) => {
        layer.renderer = renderer;
        layer.minScale = minScale;
      });
    };
  }, [ready, movementView]);

  useEffect(() => {
    if (!ready || !personalAtlas) return undefined;
    const view = viewRef.current;
    const map = view.map;
    const journeys = journeysRef.current.filter((journey) => visibleJourneyIds?.includes(journey.id));
    const originalLayers = [];
    let cancelled = false;
    const popupEnabled = view.popupEnabled;
    view.popupEnabled = false;
    Promise.all(journeys.map(async (journey) => {
      const layer = journey.photoId && map.findLayerById(journey.photoId);
      if (!layer) throw new Error(`The marker layer for ${journey.title} is unavailable.`);
      await layer.load();
      if (cancelled) return null;
      const renderer = layer.renderer?.clone();
      if (renderer?.type !== 'simple' || renderer.symbol?.type !== 'simple-marker') {
        throw new Error(`The marker renderer for ${journey.title} is unavailable.`);
      }
      return { layer, renderer };
    })).then((layers) => {
      if (cancelled) return;
      layers.forEach(({ layer, renderer }) => {
        const index = map.layers.indexOf(layer);
        if (index < 0) throw new Error('A journey marker layer is not in the map layer collection.');
        originalLayers.push({ layer, renderer: layer.renderer, minScale: layer.minScale, index });
      });
      layers.forEach(({ layer, renderer }) => {
        renderer.symbol.color = 'white';
        renderer.visualVariables = (renderer.visualVariables || []).filter((variable) => variable.type !== 'size');
        layer.renderer = renderer;
        layer.minScale = 0;
        map.layers.reorder(layer, map.layers.length - 1);
      });
    }).catch((layerError) => {
      if (cancelled) return;
      console.error('Unable to style personal atlas markers.', layerError);
      setError('The personal atlas markers could not be loaded.');
    });
    return () => {
      cancelled = true;
      view.popupEnabled = popupEnabled;
      originalLayers.sort((a, b) => a.index - b.index).forEach(({ layer, renderer, minScale, index }) => {
        layer.renderer = renderer;
        layer.minScale = minScale;
        map.layers.reorder(layer, index);
      });
    };
  }, [ready, personalAtlas, visibleJourneyIds]);

  useEffect(() => {
    if (!ready || !personalAtlas) return undefined;
    const view = viewRef.current;
    if (visibleJourneyIds?.some((id) => !journeysRef.current.some((journey) => journey.id === id))) {
      setError('A personal atlas journey is unavailable in the community map.');
      return undefined;
    }
    const journeys = journeysRef.current.filter((journey) =>
      visibleJourneyIds?.includes(journey.id) && selectedActivities.includes(journey.activity));
    const imported = (importedRoutes || []).filter((journey) => selectedActivities.includes(journey.activity) && journey.paths?.length);
    if (!journeys.length && !imported.length) {
      atlasExtentKeyRef.current = null;
      return undefined;
    }
    const key = `${journeys.map((journey) => journey.id).sort().join('|')}|${JSON.stringify(imported.map(({ id, paths }) => ({ id, paths })))}`;
    if (atlasExtentKeyRef.current === key) return undefined;
    if (journeys.some((journey) => journey.geometryError)) {
      setError('A personal atlas route could not be loaded.');
      return undefined;
    }
    if (journeys.some((journey) => !geometryRef.current[journey.id])) return undefined;
    let cancelled = false;
    const fitAtlas = async () => {
      try {
        const markerLayers = journeys.map((journey) => journey.photoId && view.map.findLayerById(journey.photoId));
        if (markerLayers.some((layer) => !layer)) throw new Error('A personal atlas marker layer is unavailable.');
        await Promise.all([...journeys.map(({ layer }) => layer.load()), ...markerLayers.map((layer) => layer.load())]);
        await Promise.all([...journeys.map(({ layer }) => view.whenLayerView(layer)), ...markerLayers.map((layer) => view.whenLayerView(layer))]);
        if (cancelled) return;
        const extents = journeys.flatMap((journey) => geometryRef.current[journey.id].map((geometry) => geometry.extent?.clone()));
        imported.forEach((journey) => {
          const bounds = journey.paths.reduce((result, path) => path.reduce((box, [longitude, latitude]) => ({
            xmin: Math.min(box.xmin, longitude), xmax: Math.max(box.xmax, longitude),
            ymin: Math.min(box.ymin, latitude), ymax: Math.max(box.ymax, latitude),
          }), result), { xmin: Infinity, ymin: Infinity, xmax: -Infinity, ymax: -Infinity });
          extents.push(geographicToWebMercator(new Extent({ ...bounds, spatialReference: { wkid: 4326 } })));
        });
        if (!extents.length || extents.some((extent) => !extent)) throw new Error('A personal atlas route extent is unavailable.');
        const extent = extents.slice(1).reduce((combined, item) => combined.union(item), extents[0]);
        await Promise.all(markerLayers.map(async (layer) => {
          const query = layer.createQuery();
          query.outSpatialReference = extent.spatialReference;
          query.outFields = [layer.objectIdField];
          query.returnGeometry = true;
          query.start = 0;
          query.num = 1000;
          let result;
          let count = 0;
          do {
            result = await layer.queryFeatures(query);
            count += result.features.length;
            result.features.forEach(({ geometry }) => {
              if (geometry?.type !== 'point' || !Number.isFinite(geometry.x) || !Number.isFinite(geometry.y)) {
                throw new Error('A personal atlas marker has no valid point geometry.');
              }
              extent.xmin = Math.min(extent.xmin, geometry.x);
              extent.ymin = Math.min(extent.ymin, geometry.y);
              extent.xmax = Math.max(extent.xmax, geometry.x);
              extent.ymax = Math.max(extent.ymax, geometry.y);
            });
            if (result.exceededTransferLimit && !result.features.length) throw new Error('Marker paging returned no features.');
            query.start += result.features.length;
          } while (result.exceededTransferLimit);
          if (!count) throw new Error('A personal atlas marker layer has no markers.');
        }));
        if (cancelled) return;
        atlasExtentKeyRef.current = key;
        await goToJourneyExtent(view, extent, false);
      } catch (fitError) {
        if (cancelled || fitError.name === 'AbortError') return;
        console.error('Unable to frame the personal atlas.', fitError);
        setError('The personal atlas routes could not be framed.');
      }
    };
    fitAtlas();
    return () => { cancelled = true; };
  }, [ready, personalAtlas, selectedActivities, visibleJourneyIds, geometryVersion, importedRoutes]);

  useEffect(() => {
    if (!ready || !personalAtlas) return undefined;
    const view = viewRef.current;
    const journeys = journeysRef.current.filter((journey) =>
      visibleJourneyIds?.includes(journey.id) && selectedActivities.includes(journey.activity));
    const layers = journeys.flatMap((journey) => [journey.layer, journey.photoId && view.map.findLayerById(journey.photoId)].filter(Boolean));
    let cancelled = false;
    let request = 0;
    const clickHandle = view.on('click', async (event) => {
      const current = ++request;
      try {
        const result = await view.hitTest(event, { include: layers });
        if (cancelled || current !== request) return;
        const hit = result.results.find((item) => item.type === 'graphic' && layers.includes(item.graphic.layer));
        const journey = journeys.find((entry) => hit && (entry.layer === hit.graphic.layer || entry.photoId === hit.graphic.layer.id));
        if (journey) callbacksRef.current.onRouteSelect?.(journey.id);
      } catch (hitError) {
        if (cancelled) return;
        console.error('Unable to select a personal atlas route.', hitError);
        setError('The personal atlas route could not be selected.');
      }
    });
    return () => { cancelled = true; clickHandle.remove(); };
  }, [ready, personalAtlas, selectedActivities, visibleJourneyIds]);

  useEffect(() => {
    if (!ready) return;
    const view = viewRef.current;
    if (zoomedJourneyRef.current === selectedJourneyId) return;
    const geometries = selectedGeometries;
    if (selectedJourneyId && !geometries) return;
    if (selectedJourneyId && interactiveMarkers) {
      let cancelled = false;
      const fit = async () => {
        try {
          const journey = journeysRef.current.find((entry) => entry.id === selectedJourneyId);
          const markerLayer = journey?.photoId && view.map.findLayerById(journey.photoId);
          if (!journey || !markerLayer) throw new Error('The journey route or marker layer is unavailable.');
          await Promise.all([journey.layer.load(), markerLayer.load()]);
          if (cancelled) return;
          await Promise.all([view.whenLayerView(journey.layer), view.whenLayerView(markerLayer)]);
          if (cancelled) return;
          const extents = geometries.map((geometry) => geometry.extent?.clone());
          if (extents.some((extent) => !extent)) throw new Error('The route extent is unavailable.');
          const extent = extents.slice(1).reduce((combined, item) => combined.union(item), extents[0]);
          const query = markerLayer.createQuery();
          query.outSpatialReference = extent.spatialReference;
          query.outFields = [markerLayer.objectIdField];
          query.returnGeometry = true;
          query.start = 0;
          query.num = 1000;
          let markerCount = 0;
          let result;
          do {
            result = await markerLayer.queryFeatures(query);
            if (cancelled) return;
            result.features.forEach(({ geometry }) => {
              if (geometry?.type !== 'point' || !Number.isFinite(geometry.x) || !Number.isFinite(geometry.y)) {
                throw new Error('A journey marker has no valid point geometry.');
              }
              extent.xmin = Math.min(extent.xmin, geometry.x);
              extent.ymin = Math.min(extent.ymin, geometry.y);
              extent.xmax = Math.max(extent.xmax, geometry.x);
              extent.ymax = Math.max(extent.ymax, geometry.y);
            });
            markerCount += result.features.length;
            if (result.exceededTransferLimit && !result.features.length) throw new Error('Marker paging returned no features.');
            query.start += result.features.length;
          } while (result.exceededTransferLimit);
          if (!markerCount) throw new Error('The journey has no markers to frame.');
          if (cancelled) return;
          journeyExtentRef.current = { journeyId: selectedJourneyId, extent };
          zoomedJourneyRef.current = selectedJourneyId;
          setExtentJourneyId(selectedJourneyId);
          await goToJourneyExtent(view, extent, false);
        } catch (fitError) {
          if (cancelled || fitError.name === 'AbortError') return;
          console.error('Unable to fit the journey route and markers.', fitError);
          setError('The journey route and markers could not be framed.');
        }
      };
      fit();
      return () => { cancelled = true; };
    }
    if (selectedJourneyId && !zoomedJourneyRef.current) collectiveViewpointRef.current = view.viewpoint?.clone() || view.extent?.clone();
    const target = selectedJourneyId ? geometries : (zoomedJourneyRef.current ? collectiveViewpointRef.current || initialExtentRef.current : null);
    zoomedJourneyRef.current = selectedJourneyId;
    if (target) view.goTo(target, { animate: false }).catch((goToError) => {
      if (goToError.name !== 'AbortError') {
        console.error('Unable to zoom to the journey.', goToError);
        setError('The route could not be zoomed to.');
      }
    });
  }, [ready, selectedJourneyId, selectedGeometries, interactiveMarkers]);

  const resetJourneyView = () => {
    const journeyExtent = journeyExtentRef.current;
    const view = viewRef.current;
    if (!view || journeyExtent?.journeyId !== selectedJourneyId) return;
    try {
      goToJourneyExtent(view, journeyExtent.extent, true).catch((resetError) => {
        if (resetError.name === 'AbortError') return;
        console.error('Unable to reset the journey view.', resetError);
        setError('The journey view could not be reset.');
      });
    } catch (resetError) {
      console.error('Unable to reset the journey view.', resetError);
      setError('The journey view could not be reset.');
    }
  };

  useEffect(() => {
    if (!ready || !selectedJourneyId) return undefined;
    let cancelled = false;
    const journey = journeysRef.current.find((entry) => entry.id === selectedJourneyId);
    if (!journey) return undefined;
    const publish = (status, moments = []) => {
      if (!cancelled) callbacksRef.current.onMoments?.({ journeyId: selectedJourneyId, status, moments });
    };
    const loadMoments = async () => {
      if (!journey.photoId) {
        publish('ready');
        return;
      }
      publish('loading');
      try {
        const layer = viewRef.current.map.findLayerById(journey.photoId);
        if (!layer) throw new Error('The documented moments layer is unavailable.');
        await layer.load();
        const query = layer.createQuery();
        query.outFields = ['*'];
        query.returnGeometry = false;
        query.start = 0;
        query.num = 1000;
        const features = [];
        let result;
        do {
          result = await layer.queryFeatures(query);
          features.push(...result.features);
          if (result.exceededTransferLimit && !result.features.length) throw new Error('Moment paging returned no features.');
          query.start += result.features.length;
        } while (result.exceededTransferLimit);
        const ids = features.map((feature) => feature.attributes[layer.objectIdField]);
        let attachments = {};
        if (layer.capabilities.data.supportsAttachment && ids.length) {
          if (layer.capabilities.operations.supportsQueryAttachments) {
            attachments = await layer.queryAttachments({ objectIds: ids });
          } else {
            const results = await Promise.all(ids.map((id) => layer.queryAttachments({ objectIds: [id] })));
            attachments = Object.assign({}, ...results);
          }
        }
        const moments = features.map((feature) => {
          const id = feature.attributes[layer.objectIdField];
          const images = (attachments[id] || []).filter((attachment) => attachment.contentType?.startsWith('image/') && attachment.url);
          const observations = (layer.fields || []).filter((field) =>
            !['oid', 'global-id', 'guid', 'geometry'].includes(field.type)
            && field.name !== layer.objectIdField
            && feature.attributes[field.name] != null
            && feature.attributes[field.name] !== '')
            .map((field) => `${field.alias || field.name}: ${feature.attributes[field.name]}`);
          return { id, images, observations };
        }).filter((moment) => moment.images.length || moment.observations.length);
        publish('ready', moments);
      } catch (momentError) {
        console.error(`Unable to load documented moments for ${selectedJourneyId}.`, momentError);
        publish('error');
      }
    };
    loadMoments();
    return () => { cancelled = true; };
  }, [ready, selectedJourneyId]);

  useEffect(() => {
    if (!ready || !selectedJourneyId || !interactiveMarkers) return undefined;
    const journey = journeysRef.current.find((entry) => entry.id === selectedJourneyId);
    const view = viewRef.current;
    const map = view.map;
    const layer = journey?.photoId && map.findLayerById(journey.photoId);
    if (!layer) {
      setError('The journey marker layer is unavailable.');
      return undefined;
    }
    const popupEnabled = view.popupEnabled;
    view.popupEnabled = false;
    let cancelled = false;
    let request = 0;
    let originalMinScale;
    let originalRenderer;
    let originalIndex;
    layer.load().then(() => {
      if (cancelled) return;
      const renderer = layer.renderer?.clone();
      if (renderer?.type !== 'simple' || renderer.symbol?.type !== 'simple-marker') {
        throw new Error('The journey marker renderer is not a simple marker renderer.');
      }
      const index = map.layers.indexOf(layer);
      if (index < 0) throw new Error('The journey marker layer is not in the map layer collection.');
      originalRenderer = layer.renderer;
      originalMinScale = layer.minScale;
      originalIndex = index;
      renderer.symbol.color = 'white';
      renderer.visualVariables = (renderer.visualVariables || []).filter((variable) => variable.type !== 'size');
      layer.renderer = renderer;
      layer.minScale = 0;
      map.layers.reorder(layer, map.layers.length - 1);
    }).catch((layerError) => {
      if (cancelled) return;
      console.error('Unable to load journey markers.', layerError);
      setError('The journey marker layer could not be loaded.');
    });
    const clickHandle = view.on('click', async (event) => {
      const current = ++request;
      try {
        const result = await view.hitTest(event, { include: [layer] });
        if (cancelled || current !== request) return;
        const hit = result.results.find((item) => item.type === 'graphic' && item.graphic.layer === layer);
        const id = hit?.graphic.attributes[layer.objectIdField];
        if (id != null) callbacksRef.current.onMarkerSelect?.(id);
      } catch (hitError) {
        if (cancelled) return;
        console.error('Unable to select journey marker.', hitError);
        setError('The journey marker could not be selected.');
      }
    });
    return () => {
      cancelled = true;
      clickHandle.remove();
      view.popupEnabled = popupEnabled;
      if (originalMinScale !== undefined) layer.minScale = originalMinScale;
      if (originalRenderer) layer.renderer = originalRenderer;
      if (originalIndex !== undefined) map.layers.reorder(layer, originalIndex);
    };
  }, [ready, selectedJourneyId, interactiveMarkers]);

  useEffect(() => {
    if (!ready || !selectedJourneyId || !interactiveMarkers) return undefined;
    const journey = journeysRef.current.find((entry) => entry.id === selectedJourneyId);
    const view = viewRef.current;
    const layer = journey?.photoId && view.map.findLayerById(journey.photoId);
    if (!layer || !activeMarkerIds?.length) return undefined;
    let cancelled = false;
    let selectionGraphics = [];
    const graphics = view.graphics;
    layer.load().then(async () => {
      const query = layer.createQuery();
      query.objectIds = activeMarkerIds;
      query.returnGeometry = true;
      query.outFields = [layer.objectIdField];
      query.outSpatialReference = view.spatialReference;
      const result = await layer.queryFeatures(query);
      if (cancelled) return;
      if (result.features.length !== activeMarkerIds.length || result.features.some((feature) => !feature.geometry)) {
        throw new Error('The selected marker geometry is unavailable.');
      }
      const symbol = layer.renderer?.symbol;
      const outline = symbol?.outline?.color;
      if (!outline) throw new Error('The journey marker outline color is unavailable.');
      const selectedSymbol = symbol.clone();
      selectedSymbol.color = 'white';
      selectedSymbol.size *= 1.25;
      const haloSymbol = symbol.clone();
      const haloColor = outline.clone();
      haloColor.a = 0.2;
      haloSymbol.color = haloColor;
      haloSymbol.outline = null;
      haloSymbol.size *= 1.7;
      selectionGraphics = [
        ...result.features.map((feature) => new Graphic({ geometry: feature.geometry, symbol: haloSymbol })),
        ...result.features.map((feature) => new Graphic({ geometry: feature.geometry, symbol: selectedSymbol })),
      ];
      graphics.addMany(selectionGraphics);
    }).catch((highlightError) => {
      if (cancelled) return;
      console.error('Unable to highlight journey marker.', highlightError);
      setError('The journey marker could not be highlighted.');
    });
    return () => {
      cancelled = true;
      graphics.removeMany(selectionGraphics);
    };
  }, [ready, selectedJourneyId, interactiveMarkers, activeMarkerIds]);

  useEffect(() => {
    if (!ready || !basemapChoice) return undefined;
    const request = ++basemapRequestRef.current;
    const view = viewRef.current;
    if (movementView) {
      const background = view.background;
      view.background = { color: '#f3ede0' };
      view.map.basemap = null;
      return () => {
        basemapRequestRef.current += 1;
        view.background = background;
      };
    }
    const changeBasemap = async () => {
      try {
        let basemap = basemapsRef.current[basemapChoice];
        if (!basemap) {
          if (!BASEMAP_IDS[basemapChoice]) throw new Error('Unknown basemap.');
          const basemapMap = new WebMap({ portalItem: { id: BASEMAP_IDS[basemapChoice] } });
          await basemapMap.load();
          basemap = basemapMap.basemap;
          if (!basemap) throw new Error('The requested web map has no basemap.');
          await basemap.loadAll();
          basemapsRef.current[basemapChoice] = basemap;
        }
        if (request !== basemapRequestRef.current || !viewRef.current) return;
        viewRef.current.map.basemap = basemap;
        workingChoiceRef.current = basemapChoice;
        setBasemapError('');
      } catch (basemapLoadError) {
        if (request !== basemapRequestRef.current || !viewRef.current) return;
        console.error('Unable to load basemap.', basemapLoadError);
        setBasemapError('This basemap could not load. The previous basemap was retained.');
        viewRef.current.map.basemap = basemapsRef.current[workingChoiceRef.current];
        callbacksRef.current.onBasemapChoice(workingChoiceRef.current);
      }
    };
    changeBasemap();
    return () => { basemapRequestRef.current += 1; };
  }, [ready, basemapChoice, movementView]);

  return (
    <div className={`arcgis-community-map${movementView ? ' arcgis-community-map--movement' : ''}`}>
      <div ref={containerRef} className="arcgis-community-map-canvas" />
      <div className="movement-map-texture" aria-hidden="true" />
      {interactiveMarkers && selectedJourneyId && (
        <button type="button" className="journey-map-reset" onClick={resetJourneyView}
          disabled={extentJourneyId !== selectedJourneyId}>Reset view</button>
      )}
      {error && <div className="arcgis-map-error" role="alert">Map error: {error}</div>}
      {movementView && journeysRef.current.some((journey) => journey.geometryError) && <div className="arcgis-map-error" role="alert">Some routes could not be drawn in Movement View.</div>}
      {movementView && movementLoading && <div className="movement-map-status" role="status">Loading routes; movement patterns are incomplete.</div>}
      {basemapError && <div className="arcgis-map-error" role="alert">{basemapError}</div>}
    </div>
  );
}
