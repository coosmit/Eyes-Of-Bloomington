import { useEffect, useRef, useState } from 'react';
import WebMap from '@arcgis/core/WebMap';
import MapView from '@arcgis/core/views/MapView';
import Graphic from '@arcgis/core/Graphic';
import GraphicsLayer from '@arcgis/core/layers/GraphicsLayer';
import Point from '@arcgis/core/geometry/Point';
import { WEB_MAP_ITEM_ID } from './journeys';
import '@arcgis/core/assets/esri/themes/light/main.css';

const ACTIVITY_SYMBOLS = {
  walking: { style: 'circle', color: '#4E5894' },
  running: { style: 'square', color: '#E76D6F' },
  cycling: { style: 'triangle', color: '#E2D489' },
};

function hideOperationalLayers(layers) {
  layers.forEach((layer) => {
    layer.visible = false;
    if (layer.layers) hideOperationalLayers(layer.layers);
  });
}

export default function TraceMap({ markers, selectedMarkerId, onSelect, onStatus }) {
  const containerRef = useRef(null);
  const viewRef = useRef(null);
  const layerRef = useRef(null);
  const callbacksRef = useRef({ onSelect, onStatus });
  callbacksRef.current = { onSelect, onStatus };
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let destroyed = false;
    let view;
    const loadMap = async () => {
      try {
        callbacksRef.current.onStatus('loading');
        const map = new WebMap({ portalItem: { id: WEB_MAP_ITEM_ID } });
        await map.load();
        if (destroyed) return;
        hideOperationalLayers(map.layers);
        const markersLayer = new GraphicsLayer({ id: 'trace-marker-graphics', title: 'Trace Markers', listMode: 'hide' });
        map.add(markersLayer);
        layerRef.current = markersLayer;
        view = new MapView({ container: containerRef.current, map, center: [-86.53, 39.167], zoom: 13 });
        viewRef.current = view;
        await view.when();
        if (destroyed) return;
        setReady(true);
        callbacksRef.current.onStatus('ready');
        view.on('click', async (event) => {
          try {
            const result = await view.hitTest(event, { include: markersLayer });
            if (destroyed) return;
            const markerId = result.results.find((item) => item.graphic?.attributes?.markerId)?.graphic.attributes.markerId;
            if (markerId) callbacksRef.current.onSelect(markerId);
          } catch (error) {
            if (destroyed) return;
            console.error('Unable to select a Trace Marker on the map.', error);
            callbacksRef.current.onStatus('error');
          }
        });
      } catch (error) {
        if (destroyed) return;
        console.error('Unable to load the Trace map.', error);
        callbacksRef.current.onStatus('error');
      }
    };
    loadMap();
    return () => {
      destroyed = true;
      view?.destroy();
      viewRef.current = null;
      layerRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!ready || !layerRef.current) return;
    const graphics = [];
    markers.forEach((marker) => {
      const geometry = new Point({ longitude: marker.coordinates[0], latitude: marker.coordinates[1] });
      const selected = marker.id === selectedMarkerId;
      const activitySymbol = ACTIVITY_SYMBOLS[marker.activity];
      if (selected) {
        graphics.push(new Graphic({
          geometry,
          symbol: { type: 'simple-marker', style: 'circle', color: [0, 0, 0, 0], size: 34, outline: { color: '#34302d', width: 2 } },
          attributes: { markerId: marker.id },
        }));
      }
      graphics.push(new Graphic({
        geometry,
        symbol: { type: 'simple-marker', style: activitySymbol.style, color: activitySymbol.color, size: selected ? 18 : 14, outline: { color: '#F3F0E7', width: 1.5 } },
        attributes: { markerId: marker.id },
      }));
      graphics.push(new Graphic({
        geometry,
        symbol: {
          type: 'text', text: marker.id, color: '#34302d', haloColor: '#F3F0E7', haloSize: 2, yoffset: -19,
          font: { family: 'Arial', size: 9, weight: 'bold' },
        },
        attributes: { markerId: marker.id },
      }));
    });
    layerRef.current.removeAll();
    layerRef.current.addMany(graphics);
  }, [markers, ready, selectedMarkerId]);

  return <div className="trace-map-canvas" ref={containerRef} aria-label="Bloomington Trace Marker map" role="application" />;
}
