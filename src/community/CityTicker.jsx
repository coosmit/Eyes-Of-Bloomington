import { useEffect, useMemo, useState } from 'react';
import { discoverJourneys, WEB_MAP_ITEM_ID } from './journeys';
import ActivitySymbol from './ActivitySymbol';
import {
  archiveUpdates, featuredUpdates, findOverlaps, interleaveUpdates, observationUpdates, overlapUpdates,
} from './cityTickerData';

const MAX_OVERLAP_ROUTES = 24;

export default function CityTicker({ featured, navigate, imports = [] }) {
  const [journeys, setJourneys] = useState([]);
  const [observations, setObservations] = useState([]);
  const [overlaps, setOverlaps] = useState([]);
  const [position, setPosition] = useState(() => ({ id: featuredUpdates(featured)[0]?.id, cycle: 0 }));

  useEffect(() => {
    let cancelled = false;
    import('./caseStudyAssets.json')
      .then(({ default: assets }) => { if (!cancelled) setObservations(observationUpdates(assets)); })
      .catch((error) => console.error('Unable to load participant observations for the city ticker.', error));

    const loadArchive = async () => {
      try {
        const { default: WebMap } = await import('@arcgis/core/WebMap');
        if (cancelled) return;
        const map = new WebMap({ portalItem: { id: WEB_MAP_ITEM_ID } });
        await map.load();
        const entries = discoverJourneys(map.layers);
        if (cancelled) return;
        setJourneys(archiveUpdates(entries));

        const { loadJourneyGeometry } = await import('./journeyGeometry');
        const routes = (await Promise.allSettled(entries.slice(0, MAX_OVERLAP_ROUTES).map(async (journey) => {
          const { geometries } = await loadJourneyGeometry(journey);
          return { journey, paths: geometries.flatMap((geometry) => geometry.paths || []) };
        }))).filter((result) => result.status === 'fulfilled').map((result) => result.value);
        if (!cancelled) setOverlaps(overlapUpdates(findOverlaps(routes)));
      } catch (error) {
        console.error('Unable to load archive entries for the city ticker.', error);
      }
    };
    loadArchive();
    return () => { cancelled = true; };
  }, []);

  const updates = useMemo(
    () => interleaveUpdates([featuredUpdates(featured), journeys, observations, overlaps, imports.filter((entry) => entry.shared).map((entry) => ({
      id: `local-${entry.id}`, kind: 'LOCAL SIMULATION', activities: [entry.shared.activity],
      place: entry.shared.name, detail: 'Contributed on this device only', path: `/community/local/${entry.id}`,
    }))].filter((list) => list.length)),
    [featured, journeys, observations, overlaps, imports],
  );
  const current = updates.find((update) => update.id === position.id) || updates[0];

  const advance = (event) => {
    if (event.target !== event.currentTarget) return;
    const next = updates[(updates.indexOf(current) + 1) % updates.length];
    setPosition((state) => ({ id: next.id, cycle: state.cycle + 1 }));
  };

  return (
    <section className="city-ticker" aria-label="City ticker">
      <div className="city-ticker-inner">
        <p className="city-ticker-label"><span className="city-ticker-status" aria-hidden="true" />CITY TICKER</p>
        <div className="city-ticker-window">
          <a
            key={`${current.id}-${position.cycle}`}
            className="city-ticker-update"
            href={`#${current.path}`}
            onAnimationEnd={advance}
            onClick={(event) => {
              event.preventDefault();
              navigate(current.path);
            }}
          >
            <span className="city-ticker-symbols">
              {current.activities.map((activity) => <ActivitySymbol key={activity} activity={activity} className="city-ticker-symbol" />)}
            </span>
            <span className="city-ticker-place">{current.place}</span>
            <span className="city-ticker-info">
              <span className="city-ticker-kind">{current.kind}</span>
              <span className="city-ticker-detail">{current.detail}</span>
            </span>
            <svg className="city-ticker-arrow" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
              <path d="M2 12h19M14 4.5l7.5 7.5-7.5 7.5" fill="none" stroke="currentColor" strokeWidth="3" />
            </svg>
          </a>
        </div>
      </div>
    </section>
  );
}
