import { useEffect, useRef, useState } from 'react';
import WebMap from '@arcgis/core/WebMap';
import MapView from '@arcgis/core/views/MapView';
import Graphic from '@arcgis/core/Graphic';
import { WEB_MAP_ITEM_ID } from './journeys';
import '@arcgis/core/assets/esri/themes/light/main.css';

export default function ImportMap({ paths, color, markers = [], onLocation }) {
  const container = useRef(null);
  const viewRef = useRef(null);
  const callback = useRef(onLocation);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  callback.current = onLocation;

  useEffect(() => {
    let view;
    let cancelled = false;
    async function load() {
      try {
        const map = new WebMap({ portalItem: { id: WEB_MAP_ITEM_ID } });
        await map.load();
        if (cancelled) return;
        map.layers.forEach((layer) => { layer.visible = false; });
        view = new MapView({ container: container.current, map });
        viewRef.current = view;
        await view.when();
        if (cancelled) return;
        view.on('click', (event) => {
          if (callback.current && event.mapPoint) callback.current([event.mapPoint.longitude, event.mapPoint.latitude]);
        });
        setReady(true);
      } catch (loadError) {
        if (!cancelled) {
          console.error('Unable to load import map.', loadError);
          setError('The map could not load. Check your connection and try again.');
        }
      }
    }
    load();
    return () => { cancelled = true; if (view) view.destroy(); viewRef.current = null; };
  }, []);

  useEffect(() => {
    if (!ready) return;
    const view = viewRef.current;
    view.graphics.removeAll();
    const route = new Graphic({
      geometry: { type: 'polyline', paths, spatialReference: { wkid: 4326 } },
      symbol: { type: 'simple-line', color, width: 4 },
    });
    view.graphics.add(route);
    markers.filter((marker) => marker.location).forEach((marker, index) => {
      view.graphics.add(new Graphic({
        geometry: { type: 'point', longitude: marker.location[0], latitude: marker.location[1] },
        symbol: { type: 'simple-marker', color: '#fff', size: 12, outline: { color: '#262b29', width: 2 } },
        attributes: { index },
      }));
    });
  }, [ready, paths, color, markers]);

  useEffect(() => {
    if (!ready) return;
    const view = viewRef.current;
    const bounds = paths.reduce((result, path) => path.reduce((box, [longitude, latitude]) => ({
      xmin: Math.min(box.xmin, longitude), xmax: Math.max(box.xmax, longitude),
      ymin: Math.min(box.ymin, latitude), ymax: Math.max(box.ymax, latitude),
    }), result), { xmin: Infinity, xmax: -Infinity, ymin: Infinity, ymax: -Infinity });
    const extent = {
      type: 'extent',
      xmin: bounds.xmin - 0.001, xmax: bounds.xmax + 0.001,
      ymin: bounds.ymin - 0.001, ymax: bounds.ymax + 0.001,
      spatialReference: { wkid: 4326 },
    };
    view.goTo(extent, { animate: false }).catch((fitError) => {
      if (fitError.name !== 'AbortError') {
        console.error('Unable to fit imported route.', fitError);
        setError('The route could not be centered on the map.');
      }
    });
  }, [ready, paths]);

  return <div className="import-map-wrap"><div className="import-map" ref={container} aria-label="Imported journey map" />{error && <p role="alert">{error}</p>}</div>;
}
