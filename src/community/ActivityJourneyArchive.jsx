import { useEffect, useState } from 'react';
import WebMap from '@arcgis/core/WebMap';
import { discoverJourneys, WEB_MAP_ITEM_ID } from './journeys';
import { loadJourneyGeometry } from './journeyGeometry';
import RoutePreview from './RoutePreview';

export default function ActivityJourneyArchive({ activity, query, navigate }) {
  const [journeys, setJourneys] = useState([]);
  const [status, setStatus] = useState('loading');

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        setStatus('loading');
        const map = new WebMap({ portalItem: { id: WEB_MAP_ITEM_ID } });
        await map.load();
        const entries = discoverJourneys(map.layers).filter((entry) => entry.activity === activity);
        const publish = () => {
          if (!cancelled) setJourneys(entries.map(({ layer, ...entry }) => entry));
        };
        publish();
        if (!cancelled) setStatus('ready');
        await Promise.all(entries.map(async (entry) => {
          try {
            const { preview, distance } = await loadJourneyGeometry(entry);
            entry.preview = preview;
            entry.distance = distance;
          } catch (error) {
            console.error(`Unable to load route ${entry.id}.`, error);
            entry.geometryError = true;
          }
          publish();
        }));
      } catch (error) {
        console.error('Unable to load activity journeys.', error);
        if (!cancelled) setStatus('error');
      }
    };
    load();
    return () => { cancelled = true; };
  }, [activity]);

  const matches = journeys.filter((entry) => `${entry.person} ${entry.title}`.toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a, b) => Number(b.isCaseStudy) - Number(a.isCaseStudy));
  if (status === 'loading') return <p>Loading journeys…</p>;
  if (status === 'error') return <p role="alert">Journeys could not be loaded from the map.</p>;
  return (
    <>
      <p className="activity-archive-note">Additional journeys are illustrative prototype contributions.</p>
      {matches.length ? matches.map((entry) => (
        <button className="community-card activity-journey-card" key={entry.id} onClick={() => navigate(`/community/journey/${encodeURIComponent(entry.id)}`)}>
          <RoutePreview journey={entry} />
          <span className="community-card-copy">
            <span className={`community-card-accent community-card-accent--${entry.activity}`} />
            <strong>{entry.title}</strong>
            <small>{entry.person} · {entry.activity === 'cycling' ? 'Cycling' : entry.activity === 'walking' ? 'Walking' : 'Running'}</small>
            <small>{entry.isCaseStudy ? 'Case study' : 'Illustrative prototype contribution'}</small>
          </span>
        </button>
      )) : <p className="empty-search">No journeys match that search.</p>}
    </>
  );
}
