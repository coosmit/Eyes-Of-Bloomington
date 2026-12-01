import { useEffect, useMemo, useRef, useState } from 'react';
import WebMap from '@arcgis/core/WebMap';
import MapView from '@arcgis/core/views/MapView';
import Graphic from '@arcgis/core/Graphic';
import GraphicsLayer from '@arcgis/core/layers/GraphicsLayer';
import Extent from '@arcgis/core/geometry/Extent';
import ExtentAndRotationGeoreference from '@arcgis/core/layers/support/ExtentAndRotationGeoreference';
import ImageElement from '@arcgis/core/layers/support/ImageElement';
import MediaLayer from '@arcgis/core/layers/MediaLayer';
import { watch } from '@arcgis/core/core/reactiveUtils';
import { geographicToWebMercator } from '@arcgis/core/geometry/support/webMercatorUtils';
import { CASE_STUDIES, discoverJourneys, WEB_MAP_ITEM_ID } from './journeys';
import { loadJourneyGeometry } from './journeyGeometry';
import {
  analyzeMovement, clusterConvergence, colorizeDensity, corridorMinimum, corridorPaths, corridorWidth,
  findCorridorAt, findNodeAt, nodeDiameter, summarizeMovement,
} from './movementGeometry';
import { loadNearbyMemories } from './movementMemories';
import { DEFAULT_MOVEMENT_LAYERS, DEFAULT_MOVEMENT_SETTINGS } from './movementSettings';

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
const DENSITY_LAYER_ID = 'movement-density';
const ROUTE_GRAPHICS_LAYER_ID = 'community-route-graphics';
const INK = [72, 64, 61];
const CREAM = [243, 237, 224];
const LABEL_FONT = 'Arial Unicode MS';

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
  movementView = false, movementLayers = DEFAULT_MOVEMENT_LAYERS, movementSettings = DEFAULT_MOVEMENT_SETTINGS,
  movementSelection = null, onMovementSelect, onMovementSummary,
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
  const densityLayerRef = useRef(null);
  const routeGraphicsRef = useRef(null);
  const selectionRequestRef = useRef(0);
  const interactionRef = useRef({});
  const selectNodeRef = useRef(null);
  const callbacksRef = useRef({ onJourneys, onCatalogStatus, onBasemapChoice, onMoments, onMarkerSelect, onRouteSelect, onMovementSelect, onMovementSummary });
  callbacksRef.current = { onJourneys, onCatalogStatus, onBasemapChoice, onMoments, onMarkerSelect, onRouteSelect, onMovementSelect, onMovementSummary };
  const interactiveMarkers = Boolean(onMarkerSelect);
  const [ready, setReady] = useState(false);
  const [geometryVersion, setGeometryVersion] = useState(0);
  const [error, setError] = useState('');
  const [basemapError, setBasemapError] = useState('');
  const [extentJourneyId, setExtentJourneyId] = useState(null);
  const [zoomBucket, setZoomBucket] = useState(0);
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
  const movementAnalysis = useMemo(() => (movementView && !movementLoading ? analyzeMovement(movementRoutes) : null),
    [movementView, movementLoading, movementRoutes]);
  const { minOverlap, highlightedJourneyId, intensity } = movementSettings;
  const mapResolution = 2 ** (zoomBucket / 2);
  const movementNodes = useMemo(() => (movementAnalysis && movementLayers.convergence
    ? clusterConvergence(movementAnalysis, mapResolution).filter((node) => node.count >= corridorMinimum(minOverlap)) : []),
  [movementAnalysis, movementLayers.convergence, mapResolution, minOverlap]);
  interactionRef.current = { analysis: movementAnalysis, nodes: movementNodes, layers: movementLayers, settings: movementSettings, routes: movementRoutes, selection: movementSelection };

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
        const routeGraphics = new GraphicsLayer({ id: ROUTE_GRAPHICS_LAYER_ID, listMode: 'hide' });
        map.add(routeGraphics);
        routeGraphicsRef.current = routeGraphics;
        // MapView.graphics is above every map layer; keep routes in a layer below the original photo layers.
        Object.values(CASE_STUDIES).forEach(({ photoId }) => {
          const layer = photoId && map.findLayerById(photoId);
          if (layer && map.layers.includes(layer)) map.reorder(layer, map.layers.length - 1);
        });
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
      routeGraphicsRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!ready || movementView || !importedRoutes?.length) return undefined;
    const graphicsLayer = routeGraphicsRef.current;
    const colors = { walking: '#4E5894', running: '#E76D6F', cycling: '#E2D489' };
    const graphics = importedRoutes.filter((journey) => selectedActivities.includes(journey.activity) && journey.paths?.length).map((journey) => new Graphic({
      geometry: { type: 'polyline', paths: journey.paths, spatialReference: { wkid: 4326 } },
      symbol: { type: 'simple-line', color: colors[journey.activity], width: 4 },
    }));
    graphicsLayer.addMany(graphics);
    return () => graphicsLayer.removeMany(graphics);
  }, [ready, importedRoutes, selectedActivities, movementView]);

  useEffect(() => {
    if (!ready || !movementView) return undefined;
    const view = viewRef.current;
    const update = () => {
      const resolution = view.resolution;
      if (Number.isFinite(resolution) && resolution > 0) setZoomBucket(Math.round(Math.log2(resolution) * 2));
    };
    update();
    const handle = watch(() => view.stationary && view.resolution, update);
    return () => handle.remove();
  }, [ready, movementView]);

  useEffect(() => {
    if (!movementAnalysis) {
      callbacksRef.current.onMovementSummary?.(null);
      return;
    }
    callbacksRef.current.onMovementSummary?.(summarizeMovement(movementAnalysis, minOverlap, mapResolution));
  }, [movementAnalysis, minOverlap, mapResolution]);

  const densityShown = ready && movementView && movementLayers.density && Boolean(movementAnalysis?.density);
  useEffect(() => {
    if (!densityShown) return undefined;
    const map = viewRef.current.map;
    const layer = new MediaLayer({ id: DENSITY_LAYER_ID, title: 'Movement density', listMode: 'hide', source: [] });
    map.add(layer, 0);
    densityLayerRef.current = layer;
    return () => {
      densityLayerRef.current = null;
      map.remove(layer);
    };
  }, [densityShown]);

  useEffect(() => {
    const layer = densityLayerRef.current;
    const density = movementAnalysis?.density;
    if (!densityShown || !layer || !density) return;
    const canvas = document.createElement('canvas');
    canvas.width = density.cols;
    canvas.height = density.rows;
    const context = canvas.getContext('2d');
    if (!context) return;
    context.putImageData(new ImageData(colorizeDensity(density, { intensity: intensity.density, minOverlap }), density.cols, density.rows), 0, 0);
    const element = new ImageElement({
      image: canvas,
      georeference: new ExtentAndRotationGeoreference({
        extent: new Extent({ xmin: density.xmin, ymin: density.ymin, xmax: density.xmax, ymax: density.ymax, spatialReference: { wkid: 3857 } }),
      }),
    });
    layer.source.elements.removeAll();
    layer.source.elements.add(element);
  }, [densityShown, movementAnalysis, intensity.density, minOverlap]);

  const selectedKey = movementSelection?.key;
  const selectedType = movementSelection?.type;
  const selectedX = movementSelection?.x;
  const selectedY = movementSelection?.y;
  useEffect(() => {
    if (!ready || !movementView) return undefined;
    const graphicsLayer = routeGraphicsRef.current;
    const graphics = [];
    const polyline = (paths) => ({ type: 'polyline', paths, spatialReference: { wkid: 3857 } });
    const highlighted = highlightedJourneyId && movementRoutes.find((journey) => journey.id === highlightedJourneyId);
    if (movementLayers.corridors && movementAnalysis) {
      corridorPaths(movementAnalysis, minOverlap).forEach(({ level, paths }) => graphics.push(new Graphic({
        geometry: polyline(paths),
        symbol: {
          type: 'simple-line', color: [...INK, Math.min(1, 0.5 * intensity.corridors + 0.1)], cap: 'round', join: 'round',
          width: Math.max(1, corridorWidth(level, movementAnalysis.maxOverlap) * intensity.corridors),
        },
        attributes: { movementLayer: 'corridors', level },
      })));
    }
    if (movementLayers.traces) {
      movementRoutes.forEach((journey) => journey.geometries.forEach((geometry) => {
        const base = selectedJourneyId ? 0.9 : 0.48;
        const alpha = Math.min(1, base * intensity.traces * (highlighted && highlighted !== journey ? 0.45 : 1));
        graphics.push(new Graphic({
          geometry,
          symbol: { type: 'simple-line', color: [...MOVEMENT_COLORS[journey.activity], alpha], width: selectedJourneyId ? 3 : 1.8, cap: 'round', join: 'round' },
          attributes: { movementLayer: 'traces', journeyId: journey.id },
        }));
      }));
    }
    if (highlighted) {
      if (movementLayers.corridors && movementAnalysis) {
        corridorPaths(movementAnalysis, minOverlap, highlighted.id).forEach(({ level, paths }) => graphics.push(new Graphic({
          geometry: polyline(paths),
          symbol: {
            type: 'simple-line', color: [...INK, 0.85], cap: 'round', join: 'round',
            width: Math.max(1, corridorWidth(level, movementAnalysis.maxOverlap) * intensity.corridors),
          },
          attributes: { movementLayer: 'highlight', journeyId: highlighted.id },
        })));
      }
      highlighted.geometries.forEach((geometry) => {
        graphics.push(new Graphic({
          geometry, symbol: { type: 'simple-line', color: [...CREAM, 0.95], width: 8, cap: 'round', join: 'round' },
          attributes: { movementLayer: 'highlight', journeyId: highlighted.id },
        }));
        graphics.push(new Graphic({
          geometry, symbol: { type: 'simple-line', color: [...MOVEMENT_COLORS[highlighted.activity], 1], width: 4, cap: 'round', join: 'round' },
          attributes: { movementLayer: 'highlight', journeyId: highlighted.id },
        }));
      });
    }
    if (movementLayers.convergence) {
      const scale = intensity.convergence;
      [...movementNodes].reverse().forEach((node) => {
        const size = Math.max(10, nodeDiameter(node.count) * scale);
        const geometry = { type: 'point', x: node.x, y: node.y, spatialReference: { wkid: 3857 } };
        graphics.push(new Graphic({
          geometry,
          symbol: { type: 'simple-marker', style: 'circle', color: [...CREAM, 0.92], size, outline: { color: [...INK, 0.9], width: 1.6 } },
          attributes: { movementLayer: 'convergence', nodeId: node.id, journeys: node.count },
        }));
        graphics.push(new Graphic({
          geometry,
          symbol: {
            type: 'text', text: String(node.count), color: [57, 50, 48, 1], verticalAlignment: 'middle', horizontalAlignment: 'center',
            font: { size: Math.min(15, 8 + size / 6), family: LABEL_FONT, weight: 'bold' },
          },
          attributes: { movementLayer: 'convergence', nodeId: node.id },
        }));
      });
    }
    if (selectedKey && Number.isFinite(selectedX)) {
      const node = selectedType === 'convergence' && movementNodes.find((item) => item.id === selectedKey);
      const size = node ? Math.max(10, nodeDiameter(node.count) * intensity.convergence) + 12 : 18;
      graphics.push(new Graphic({
        geometry: { type: 'point', x: selectedX, y: selectedY, spatialReference: { wkid: 3857 } },
        symbol: { type: 'simple-marker', style: 'circle', color: [0, 0, 0, 0], size, outline: { color: [...INK, 1], width: 2.4 } },
        attributes: { movementLayer: 'selection' },
      }));
    }
    graphicsLayer.addMany(graphics);
    return () => graphicsLayer.removeMany(graphics);
  }, [ready, movementView, movementLayers, movementRoutes, movementAnalysis, movementNodes, minOverlap, intensity, highlightedJourneyId, selectedJourneyId, selectedKey, selectedType, selectedX, selectedY]);

  useEffect(() => {
    if (!ready || !movementView) return undefined;
    const view = viewRef.current;
    const selectNode = (node) => {
      const request = ++selectionRequestRef.current;
      const { analysis, routes } = interactionRef.current;
      const base = { type: 'convergence', key: node.id, x: node.x, y: node.y, journeyIds: node.journeyIds, count: node.count };
      const publish = (memories) => {
        if (request === selectionRequestRef.current) callbacksRef.current.onMovementSelect?.({ ...base, memories });
      };
      publish({ status: 'loading', items: [] });
      const sources = journeysRef.current
        .filter((journey) => journey.photoId && routes.some((route) => route.id === journey.id))
        .map((journey) => ({ layer: view.map.findLayerById(journey.photoId), journeyId: journey.id }))
        .filter((source) => source.layer);
      loadNearbyMemories(sources, { x: node.x, y: node.y, distance: Math.min(250, Math.max(60, node.radius * analysis.k)) })
        .then((items) => publish({ status: 'ready', items }))
        .catch((memoryError) => {
          console.error('Unable to load memories near the convergence.', memoryError);
          publish({ status: 'error', items: [] });
        });
    };
    selectNodeRef.current = selectNode;
    const handle = view.on('click', (event) => {
      const { analysis, nodes, layers, settings, selection } = interactionRef.current;
      const point = event.mapPoint;
      const resolution = view.resolution || 1;
      if (point && analysis && layers.convergence) {
        const node = findNodeAt(nodes, point.x, point.y, (item) => (Math.max(10, nodeDiameter(item.count) * settings.intensity.convergence) / 2 + 4) * resolution);
        if (node) {
          event.stopPropagation?.();
          selectNode(node);
          return;
        }
      }
      if (point && analysis && layers.corridors) {
        const corridor = findCorridorAt(analysis, point.x, point.y, 10 * resolution, settings.minOverlap);
        if (corridor) {
          event.stopPropagation?.();
          selectionRequestRef.current += 1;
          callbacksRef.current.onMovementSelect?.({
            type: 'corridor', key: `corridor:${Math.round(corridor.x)}:${Math.round(corridor.y)}`, x: corridor.x, y: corridor.y,
            journeyIds: corridor.journeyIds, count: corridor.level,
          });
          return;
        }
      }
      if (selection) {
        selectionRequestRef.current += 1;
        callbacksRef.current.onMovementSelect?.(null);
      }
    });
    return () => {
      selectionRequestRef.current += 1;
      handle.remove();
    };
  }, [ready, movementView]);

  // Selections follow the analysis: nodes are re-resolved as zoom reclusters them and dropped when they vanish.
  useEffect(() => {
    const { selection } = interactionRef.current;
    const selectNode = selectNodeRef.current;
    if (!selection) return;
    if (selection.type === 'corridor') {
      callbacksRef.current.onMovementSelect?.(null);
      return;
    }
    if (movementNodes.some((node) => node.id === selection.key)) return;
    const replacement = findNodeAt(movementNodes, selection.x, selection.y, (node) => node.radius * 1.5);
    if (replacement && selectNode) selectNode(replacement);
    else callbacksRef.current.onMovementSelect?.(null);
  }, [movementNodes, movementAnalysis, movementLayers.corridors]);

  useEffect(() => {
    if (!ready) return;
    const map = viewRef.current.map;
    const journeys = journeysRef.current;
    const photos = new Map(Object.values(CASE_STUDIES).map((study) => [study.photoId, study]));
    const routeIds = new Set(journeys.map((journey) => journey.id));
    forEachOperationalLayer(map.layers, (layer) => {
      if (layer.layers || routeIds.has(layer.id) || photos.has(layer.id) || layer.id === DENSITY_LAYER_ID || layer.id === ROUTE_GRAPHICS_LAYER_ID) return;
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
      const visible = showPictures && !movementView && matchingJourney && (selectedJourneyId
        ? matchingJourney.id === selectedJourneyId
        : selectedActivities.includes(study.activity) && (!visibleJourneyIds || visibleJourneyIds.includes(matchingJourney.id)));
      showLayer(map.findLayerById(photoId), Boolean(visible));
    });
  }, [ready, selectedActivities, showPictures, showMapContext, selectedJourneyId, visibleJourneyIds, movementView]);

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
        if (!map.layers.includes(layer)) throw new Error('A journey marker layer is not in the map layer collection.');
        originalLayers.push({ layer, renderer: layer.renderer, minScale: layer.minScale });
      });
      layers.forEach(({ layer, renderer }) => {
        renderer.symbol.color = 'white';
        renderer.visualVariables = (renderer.visualVariables || []).filter((variable) => variable.type !== 'size');
        layer.renderer = renderer;
        layer.minScale = 0;
      });
    }).catch((layerError) => {
      if (cancelled) return;
      console.error('Unable to style personal atlas markers.', layerError);
      setError('The personal atlas markers could not be loaded.');
    });
    return () => {
      cancelled = true;
      view.popupEnabled = popupEnabled;
      originalLayers.forEach(({ layer, renderer, minScale }) => {
        layer.renderer = renderer;
        layer.minScale = minScale;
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
    if (!ready || !selectedJourneyId || !interactiveMarkers || movementView) return undefined;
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
    layer.load().then(() => {
      if (cancelled) return;
      const renderer = layer.renderer?.clone();
      if (renderer?.type !== 'simple' || renderer.symbol?.type !== 'simple-marker') {
        throw new Error('The journey marker renderer is not a simple marker renderer.');
      }
      if (!map.layers.includes(layer)) throw new Error('The journey marker layer is not in the map layer collection.');
      originalRenderer = layer.renderer;
      originalMinScale = layer.minScale;
      renderer.symbol.color = 'white';
      renderer.visualVariables = (renderer.visualVariables || []).filter((variable) => variable.type !== 'size');
      layer.renderer = renderer;
      layer.minScale = 0;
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
    };
  }, [ready, selectedJourneyId, interactiveMarkers, movementView]);

  useEffect(() => {
    if (!ready || !selectedJourneyId || !interactiveMarkers || movementView) return undefined;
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
  }, [ready, selectedJourneyId, interactiveMarkers, activeMarkerIds, movementView]);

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
