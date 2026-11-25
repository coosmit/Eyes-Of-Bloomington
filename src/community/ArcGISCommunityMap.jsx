import { useEffect, useRef, useState } from 'react';
import WebMap from '@arcgis/core/WebMap';
import MapView from '@arcgis/core/views/MapView';

import '@arcgis/core/assets/esri/themes/light/main.css';

const WEB_MAP_ITEM_ID = 'fc684cffe014422090d640cbffb97458';
const TOPOGRAPHIC_WEB_MAP_ITEM_ID = 'f20a11bc63b345bfbb1e838c67b96af2';
const IMAGERY_WEB_MAP_ITEM_ID = '13c280d4b2384e809015d23031796d89';

export const ARC_GIS_LAYER_IDS = {
  walkingRoute: '1a20b19f26a-layer-66',
  walkingPhotos: '1a20b1a5356-layer-67',
  runningRoute: '1a20b1b7ca9-layer-68',
  runningPhotos: '1a20b1bd1d0-layer-69',
  cyclingRoute: '1a20b1d1511-layer-70',
  cyclingPhotos: '1a20b1d7d43-layer-71',
};

export function getActivityVisibility(selectedActivities, showPictures) {
  const selected = Array.isArray(selectedActivities) ? selectedActivities : [];
  return {
    walkingRoute: selected.includes('walking'),
    walkingPhotos: showPictures && selected.includes('walking'),
    runningRoute: selected.includes('running'),
    runningPhotos: showPictures && selected.includes('running'),
    cyclingRoute: selected.includes('cycling'),
    cyclingPhotos: showPictures && selected.includes('cycling'),
  };
}

export default function ArcGISCommunityMap({ selectedActivities, showPictures, basemapChoice, onBasemapChoice }) {
  const containerRef = useRef(null);
  const viewRef = useRef(null);
  const webMapRef = useRef(null);
  const layerRefsRef = useRef({});
  const [loadError, setLoadError] = useState(null);
  const [discoveredLayers, setDiscoveredLayers] = useState([]);
  const [basemapError, setBasemapError] = useState('');
  const originalBasemapRef = useRef(null);
  const workingBasemapRef = useRef(null);
  const alternativeBasemapsRef = useRef({});

  useEffect(() => {
    if (!containerRef.current) return undefined;
    let destroyed = false;

    const loadMap = async () => {
      try {
        const webMap = new WebMap({ portalItem: { id: WEB_MAP_ITEM_ID } });
        await webMap.load();
        if (destroyed) return;

        const discovered = [];
        webMap.allLayers.forEach((layer) => {
          discovered.push({ id: layer.id, title: layer.title, type: layer.type });
          if (layer.id === ARC_GIS_LAYER_IDS.walkingRoute) layerRefsRef.current.walkingRoute = layer;
          if (layer.id === ARC_GIS_LAYER_IDS.walkingPhotos) layerRefsRef.current.walkingPhotos = layer;
          if (layer.id === ARC_GIS_LAYER_IDS.runningRoute) layerRefsRef.current.runningRoute = layer;
          if (layer.id === ARC_GIS_LAYER_IDS.runningPhotos) layerRefsRef.current.runningPhotos = layer;
          if (layer.id === ARC_GIS_LAYER_IDS.cyclingRoute) layerRefsRef.current.cyclingRoute = layer;
          if (layer.id === ARC_GIS_LAYER_IDS.cyclingPhotos) layerRefsRef.current.cyclingPhotos = layer;
        });

        setDiscoveredLayers(discovered);
        webMapRef.current = webMap;
        originalBasemapRef.current = webMap.basemap;
        workingBasemapRef.current = webMap.basemap;

        const view = new MapView({ container: containerRef.current, map: webMap });
        viewRef.current = view;
        await view.when();
        if (!destroyed) view.ui.remove('attribution');

        const refs = layerRefsRef.current;
        const setInitialVisible = (layer, visible) => {
          if (!layer) return;
          layer.visible = visible;
          let parent = layer.parent;
          while (parent) {
            if ('visible' in parent) parent.visible = true;
            parent = parent.parent;
          }
        };
        setInitialVisible(refs.walkingRoute, selectedActivities.includes('walking'));
        setInitialVisible(refs.runningRoute, selectedActivities.includes('running'));
        setInitialVisible(refs.cyclingRoute, selectedActivities.includes('cycling'));
        setInitialVisible(refs.walkingPhotos, showPictures && selectedActivities.includes('walking'));
        setInitialVisible(refs.runningPhotos, showPictures && selectedActivities.includes('running'));
        setInitialVisible(refs.cyclingPhotos, showPictures && selectedActivities.includes('cycling'));
      } catch (error) {
        if (!destroyed) {
          setLoadError({
            code: error?.code ?? 'unknown',
            message: error?.message ?? 'Unknown ArcGIS load error',
            url: error?.details?.url ?? error?.url ?? `https://www.arcgis.com/sharing/rest/content/items/${WEB_MAP_ITEM_ID}/data?f=json`,
          });
        }
      }
    };

    loadMap();
    return () => {
      destroyed = true;
      if (viewRef.current) viewRef.current.destroy();
      viewRef.current = null;
      webMapRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!viewRef.current || !basemapChoice) return;
    changeBasemap(basemapChoice);
  }, [basemapChoice]);

  useEffect(() => {
    const refs = layerRefsRef.current;
    const setLayerVisible = (layer, visible) => {
      if (!layer) return;
      layer.visible = visible;
      let parent = layer.parent;
      while (parent) {
        if ('visible' in parent) parent.visible = true;
        parent = parent.parent;
      }
    };

    setLayerVisible(refs.walkingRoute, selectedActivities.includes('walking'));
    setLayerVisible(refs.runningRoute, selectedActivities.includes('running'));
    setLayerVisible(refs.cyclingRoute, selectedActivities.includes('cycling'));
    setLayerVisible(refs.walkingPhotos, showPictures && selectedActivities.includes('walking'));
    setLayerVisible(refs.runningPhotos, showPictures && selectedActivities.includes('running'));
    setLayerVisible(refs.cyclingPhotos, showPictures && selectedActivities.includes('cycling'));
  }, [selectedActivities, showPictures]);

  const changeBasemap = async (choice) => {
    const view = viewRef.current;
    if (!view) {
      setBasemapError('The map is still loading. Try again shortly.');
      return;
    }

    try {
      setBasemapError('');
      let nextBasemap;
      if (choice === 'original') {
        nextBasemap = originalBasemapRef.current;
      } else {
        const itemId = choice === 'topographic' ? TOPOGRAPHIC_WEB_MAP_ITEM_ID : IMAGERY_WEB_MAP_ITEM_ID;
        if (!alternativeBasemapsRef.current[choice]) {
          const alternativeWebMap = new WebMap({ portalItem: { id: itemId } });
          await alternativeWebMap.load();
          alternativeBasemapsRef.current[choice] = alternativeWebMap.basemap;
        }
        nextBasemap = alternativeBasemapsRef.current[choice];
      }

      if (!nextBasemap) throw new Error('The requested basemap could not be created.');
      await nextBasemap.load();
      view.map.basemap = nextBasemap;
      workingBasemapRef.current = nextBasemap;
      onBasemapChoice(choice);
    } catch (error) {
      view.map.basemap = workingBasemapRef.current;
      onBasemapChoice(workingBasemapRef.current === originalBasemapRef.current ? 'original' : basemapChoice);
      setBasemapError(error?.message || 'This basemap could not load. The previous basemap was retained.');
    }
  };

  return (
    <div className="arcgis-community-map">
      <div ref={containerRef} className="arcgis-community-map-canvas" />
      {loadError && (
        <div className="arcgis-map-error" role="alert">
          <strong>Community map could not load</strong>
          <span>Resource: {loadError.url}</span>
          <span>Error {loadError.code}: {loadError.message}</span>
          {discoveredLayers.length > 0 && (
            <small>Discovered layers: {discoveredLayers.map((layer) => `${layer.title} (${layer.id})`).join(', ')}</small>
          )}
        </div>
      )}
    </div>
  );
}

export { WEB_MAP_ITEM_ID };