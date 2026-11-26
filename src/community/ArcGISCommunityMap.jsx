import { useEffect, useRef, useState } from 'react';
import WebMap from '@arcgis/core/WebMap';
import MapView from '@arcgis/core/views/MapView';
import { CASE_STUDIES, discoverJourneys, WEB_MAP_ITEM_ID } from './journeys';
import { loadJourneyGeometry } from './journeyGeometry';

import '@arcgis/core/assets/esri/themes/light/main.css';

const BASEMAP_IDS = {
  topographic: 'f20a11bc63b345bfbb1e838c67b96af2',
  imagery: '13c280d4b2384e809015d23031796d89',
};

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

export default function ArcGISCommunityMap({
  selectedActivities, showPictures, showMapContext, basemapChoice, onBasemapChoice,
  selectedJourneyId, visibleJourneyIds, onJourneys, onCatalogStatus, onMoments,
  activeMarkerIds, onMarkerSelect,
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
  const callbacksRef = useRef({ onJourneys, onCatalogStatus, onBasemapChoice, onMoments, onMarkerSelect });
  callbacksRef.current = { onJourneys, onCatalogStatus, onBasemapChoice, onMoments, onMarkerSelect };
  const interactiveMarkers = Boolean(onMarkerSelect);
  const [ready, setReady] = useState(false);
  const [geometryVersion, setGeometryVersion] = useState(0);
  const [error, setError] = useState('');
  const [basemapError, setBasemapError] = useState('');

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
    if (!ready) return;
    const map = viewRef.current.map;
    const journeys = journeysRef.current;
    const photos = new Map(Object.values(CASE_STUDIES).map((study) => [study.photoId, study]));
    const routeIds = new Set(journeys.map((journey) => journey.id));
    forEachOperationalLayer(map.layers, (layer) => {
      if (layer.layers || routeIds.has(layer.id) || photos.has(layer.id)) return;
      showLayer(layer, selectedJourneyId && !showMapContext ? false : initialVisibilityRef.current.get(layer.id));
    });
    journeys.forEach((journey) => {
      const visible = selectedJourneyId
        ? journey.id === selectedJourneyId
        : selectedActivities.includes(journey.activity) && (!visibleJourneyIds || visibleJourneyIds.includes(journey.id));
      showLayer(journey.layer, visible);
    });
    photos.forEach((study, photoId) => {
      const matchingJourney = journeys.find((journey) => journey.photoId === photoId);
      const visible = showPictures && matchingJourney && (selectedJourneyId
        ? matchingJourney.id === selectedJourneyId
        : selectedActivities.includes(study.activity) && (!visibleJourneyIds || visibleJourneyIds.includes(matchingJourney.id)));
      showLayer(map.findLayerById(photoId), Boolean(visible));
    });
  }, [ready, selectedActivities, showPictures, showMapContext, selectedJourneyId, visibleJourneyIds]);

  useEffect(() => {
    if (!ready) return;
    const view = viewRef.current;
    if (zoomedJourneyRef.current === selectedJourneyId) return;
    const geometries = selectedJourneyId ? geometryRef.current[selectedJourneyId] : null;
    if (selectedJourneyId && !geometries) return;
    if (selectedJourneyId && !zoomedJourneyRef.current) collectiveViewpointRef.current = view.viewpoint?.clone() || view.extent?.clone();
    const target = selectedJourneyId ? geometries : (zoomedJourneyRef.current ? collectiveViewpointRef.current || initialExtentRef.current : null);
    zoomedJourneyRef.current = selectedJourneyId;
    if (target) view.goTo(target, { animate: false }).catch((goToError) => {
      if (goToError.name !== 'AbortError') {
        console.error('Unable to zoom to the journey.', goToError);
        setError('The route could not be zoomed to.');
      }
    });
  }, [ready, selectedJourneyId, geometryVersion]);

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
    let highlight;
    let highlightOptions;
    layer.load().then(() => view.whenLayerView(layer)).then((layerView) => {
      if (cancelled) return;
      const outline = layer.renderer?.symbol?.outline?.color;
      if (!outline) throw new Error('The journey marker outline color is unavailable.');
      view.highlights.add({
        name: 'journey-moment', color: outline, haloOpacity: 1, fillOpacity: 0,
      });
      highlightOptions = view.highlights.find((options) => options.name === 'journey-moment');
      highlight = layerView.highlight(activeMarkerIds, { name: 'journey-moment' });
    }).catch((highlightError) => {
      if (cancelled) return;
      console.error('Unable to highlight journey marker.', highlightError);
      setError('The journey marker could not be highlighted.');
    });
    return () => {
      cancelled = true;
      highlight?.remove();
      if (highlightOptions) view.highlights.remove(highlightOptions);
    };
  }, [ready, selectedJourneyId, interactiveMarkers, activeMarkerIds]);

  useEffect(() => {
    if (!ready || !basemapChoice) return undefined;
    if (basemapChoice === workingChoiceRef.current) return undefined;
    const request = ++basemapRequestRef.current;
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
        callbacksRef.current.onBasemapChoice(workingChoiceRef.current);
      }
    };
    changeBasemap();
    return () => { basemapRequestRef.current += 1; };
  }, [ready, basemapChoice]);

  return (
    <div className="arcgis-community-map">
      <div ref={containerRef} className="arcgis-community-map-canvas" />
      {error && <div className="arcgis-map-error" role="alert">Map error: {error}</div>}
      {basemapError && <div className="arcgis-map-error" role="alert">{basemapError}</div>}
    </div>
  );
}
