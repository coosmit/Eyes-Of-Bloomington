import { lazy, Suspense, useState } from 'react';
import assets from './caseStudyAssets.json';
import { previewPaths } from './journeys';
import RoutePreview from './RoutePreview';
import Arrow from './Arrow';
import { MapErrorBoundary } from './CommunityArchivePage';
import ActivitySymbol from './ActivitySymbol';
import { readTraceDiscoveries } from './traceStorage';
import { traceMarkerById } from './traceMarkers';
import './ImportJourney.css';

const ArcGISCommunityMap = lazy(() => import('./ArcGISCommunityMap'));

const examples = Object.entries(assets.journeys).map(([activity, journey]) => ({
  ...journey,
  activity,
  preview: previewPaths(journey.route.geojson.features.flatMap(({ geometry }) => {
    if (geometry?.type === 'LineString') return [{ paths: [geometry.coordinates] }];
    if (geometry?.type === 'MultiLineString') return [{ paths: geometry.coordinates }];
    return [];
  })),
}));
const exampleMoments = examples.reduce((total, journey) => total + journey.markers.features.length, 0);
const exampleRouteIds = examples.map((journey) => journey.route.layerId);

function ignoreJourneys() {}

function openLink(event, path, navigate) {
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  navigate(path);
}

function photoDate(value) {
  if (!value) return 'Photo date unavailable';
  const date = new Date(`${value.slice(0, 10)}T12:00:00`);
  if (Number.isNaN(date.getTime())) return 'Photo date unavailable';
  return `Photo date · ${new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(date)}`;
}

export default function YourActivityPage({
  history, historyError, activityHistory, activityHistoryError, navigate, Brand, ActivityNav, activities, imports = [], importsError,
}) {
  const activityFor = (id) => activities.find((item) => item.id === id);
  const [selectedActivities, setSelectedActivities] = useState(() => activities.map((item) => item.id));
  const [selectedRouteId, setSelectedRouteId] = useState(null);
  const [mapStatus, setMapStatus] = useState('loading');
  const [traceDiscoveries] = useState(readTraceDiscoveries);
  const displayedExamples = examples.filter((journey) => selectedActivities.includes(journey.activity));
  const selectedExample = displayedExamples.find((journey) => journey.route.layerId === selectedRouteId);
  const toggleActivity = (activity) => {
    setSelectedActivities((current) => current.includes(activity)
      ? current.filter((id) => id !== activity) : [...current, activity]);
    if (selectedExample?.activity === activity) setSelectedRouteId(null);
  };
  return (
    <main className="activity-page personal-page">
      <header className="page-header">
        <Brand />
        <ActivityNav current={null} navigate={navigate} />
        <a className="submit-link" href="#/your-activity" aria-current="page">YOUR ACTIVITY</a>
      </header>
      <div className="personal-content">
        <div className="personal-intro">
          <div>
            <p className="eyebrow"><span className="eyebrow-dot" /> PERSONAL MOVEMENT ARCHIVE</p>
            <h1>Your Activity</h1>
            <a className="import-secondary-link" href="#/import">＋ Import a Journey</a>
          </div>
          <aside className="personal-profile" aria-label="Demonstration profile">
            <div className="personal-profile-identity">
              <span className="personal-avatar" aria-hidden="true">CS</span>
              <div><span className="personal-profile-label">DEMONSTRATION PROFILE</span><strong>Cooper Smith</strong><span>@coopsndip</span></div>
            </div>
            <div className="personal-profile-details">
              <div><strong>{examples.length}</strong><span>EXAMPLE JOURNEYS</span></div>
              <div><strong>{exampleMoments}</strong><span>EXAMPLE MOMENTS</span></div>
              <div><strong>Bloomington, IN</strong><span>LOCATION</span></div>
            </div>
          </aside>
        </div>

        <section className="personal-section" aria-labelledby="personal-contributions-title">
          <div className="personal-section-heading">
            <p className="eyebrow">01 / THE COLLECTION</p>
            <h2 id="personal-contributions-title">Your Contributions</h2>
            <p>Demonstration examples from the community archive, not actual uploads by Cooper.</p>
          </div>
          <div className="personal-contributions">
            {imports.map((journey) => <a className="personal-contribution imported-contribution" href={`#/import/${journey.id}`} key={journey.id}>
              <span className="personal-contribution-meta" style={{ '--personal-accent': activityFor(journey.activity)?.color }}>
                <span>{journey.activity} · SAVED ON THIS DEVICE{journey.shared ? ' · LOCALLY CONTRIBUTED' : ' · PRIVATE'}</span>
                <strong>{journey.name}</strong><small>{journey.date || 'Date not specified'}</small><span className="personal-contribution-link">EDIT JOURNEY <Arrow /></span>
              </span>
            </a>)}
            {examples.map((journey) => {
              const activity = activityFor(journey.activity);
              const path = `/${journey.activity}/story`;
              return (
                <a className="personal-contribution" href={`#${path}`} key={journey.activity}
                  onClick={(event) => openLink(event, path, navigate)}>
                  <RoutePreview journey={journey} />
                  <span className="personal-contribution-meta" style={{ '--personal-accent': activity.color }}>
                    <span>{activity.label} · EXAMPLE</span>
                    <strong>{journey.title}</strong>
                    <small>{journey.person} · {photoDate(journey.photos[0]?.capturedAtLocal)}</small>
                    <span className="personal-contribution-link">REVISIT JOURNEY <Arrow /></span>
                  </span>
                </a>
              );
            })}
          </div>
          <div className="personal-trace-collection" aria-label="Trace Marker discoveries">
            <div className="personal-trace-heading"><p className="eyebrow">TRACE / YOUR DISCOVERIES</p><a href="#/trace" onClick={(event) => openLink(event, '/trace', navigate)}>Explore the Trace network <Arrow /></a></div>
            {traceDiscoveries.error && <p className="history-error" role="alert">{traceDiscoveries.error}</p>}
            {traceDiscoveries.ids.length === 0
              ? <p className="personal-trace-empty">Markers you save as discovered will appear here. Discoveries are self-reported and stored in this browser.</p>
              : <ul>{traceDiscoveries.ids.map((id) => {
                const marker = traceMarkerById[id];
                return <li key={id}><a href={`#/trace/${id}`} onClick={(event) => openLink(event, `/trace/${id}`, navigate)}>
                  <ActivitySymbol activity={marker.activity} className="personal-trace-symbol" />
                  <strong>{marker.id}</strong><span>{marker.location}</span><small>{marker.journeyTitle} · {marker.person}</small><Arrow />
                </a></li>;
              })}</ul>}
          </div>
          {importsError && <p role="alert" className="history-error">{importsError}</p>}
        </section>

        <section className="personal-section" aria-labelledby="personal-map-title">
          <div className="personal-section-heading">
            <p className="eyebrow">02 / THE PERSONAL ATLAS</p>
            <h2 id="personal-map-title">Your Map</h2>
            <p>Example community routes and journeys saved on this device, shown in your personal atlas.</p>
          </div>
          <div className="personal-map-filters" role="group" aria-label="Filter atlas by activity">
            {activities.map((activity) => (
              <button type="button" key={activity.id} aria-pressed={selectedActivities.includes(activity.id)}
                onClick={() => toggleActivity(activity.id)}>
                <span style={{ background: activity.color }} aria-hidden="true" />{activity.label}
              </button>
            ))}
          </div>
          <div className="personal-atlas-map" aria-label="Interactive example contribution map">
            <MapErrorBoundary onError={() => setMapStatus('error')}>
              <Suspense fallback={<div className="arcgis-map-loading">Loading your map…</div>}>
                <ArcGISCommunityMap personalAtlas selectedActivities={selectedActivities} visibleJourneyIds={exampleRouteIds}
                  showPictures basemapChoice="original" onJourneys={ignoreJourneys}
                  onCatalogStatus={setMapStatus} onRouteSelect={setSelectedRouteId} importedRoutes={imports} />
              </Suspense>
            </MapErrorBoundary>
          </div>
          <div className="personal-atlas-routes">
            <p>{mapStatus === 'loading' ? 'Loading routes…' : 'Select a route on the map or below.'}</p>
            <div className="personal-atlas-route-buttons" role="group" aria-label="Select an example route">
              {displayedExamples.map((journey) => (
                <button type="button" key={journey.activity} aria-pressed={selectedRouteId === journey.route.layerId}
                  onClick={() => setSelectedRouteId(journey.route.layerId)}>
                  <span style={{ background: activityFor(journey.activity).color }} aria-hidden="true" />{journey.title}
                </button>
              ))}
            </div>
            <div className="personal-atlas-selection" aria-live="polite">
              {selectedExample && (
                <p><strong>{selectedExample.title}</strong> · {selectedExample.person} · {activityFor(selectedExample.activity).label}
                  {' '}<a href={`#/${selectedExample.activity}/story`}
                    onClick={(event) => openLink(event, `/${selectedExample.activity}/story`, navigate)}>View journey <Arrow /></a>
                </p>
              )}
              {selectedActivities.length === 0 && <p>Select an activity to display its route.</p>}
            </div>
          </div>
        </section>

        <section className="personal-section" aria-labelledby="personal-recent-title">
          <div className="personal-section-heading">
            <p className="eyebrow">03 / YOUR HISTORY</p>
            <h2 id="personal-recent-title">Recently Viewed</h2>
            <p>Journey visits saved on this device.</p>
          </div>
          {historyError && <p className="history-error" role="alert">{historyError}</p>}
          {history.length === 0 ? (
            <div className="personal-empty">
              <p>Journeys you explore will appear here.</p>
              <a href="#/community" onClick={(event) => openLink(event, '/community', navigate)}>Explore the community archive <Arrow /></a>
            </div>
          ) : (
            <ol className="personal-history-list">
              {history.map((entry) => (
                <li key={entry.path}>
                  <a href={`#${entry.path}`} onClick={(event) => openLink(event, entry.path, navigate)}>
                    <span className="personal-history-thumbnail">
                      {entry.thumbnail
                        ? <img src={entry.thumbnail} alt="" />
                        : <RoutePreview journey={{ ...entry, geometryError: !entry.preview?.length }} />}
                    </span>
                    <span className="personal-history-copy">
                      <strong>{entry.title}</strong>
                      <span>{entry.person} · {activityFor(entry.activity).label}</span>
                    </span>
                    <span className="personal-history-date">
                      {new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date(entry.visitedAt))}
                    </span>
                    <span className="personal-route-arrow"><Arrow /></span>
                  </a>
                </li>
              ))}
            </ol>
          )}
          {activityHistoryError && <p className="history-error" role="alert">{activityHistoryError}</p>}
          {activityHistory.length > 0 && (
            <div className="personal-earlier">
              <h3>Activity pages visited</h3>
              <p>Earlier activity-page visits, not individual journey views.</p>
              <div className="personal-earlier-links">
                {activities.filter((activity) => activityHistory.some((entry) => entry.id === activity.id)).map((activity) => (
                  <a key={activity.id} href={`#/${activity.id}`} onClick={(event) => openLink(event, `/${activity.id}`, navigate)}>
                    <span style={{ background: activity.color }} />{activity.label} <Arrow />
                  </a>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>
      <footer className="page-footer">
        <span>Walk, run, cycle. Do it in Bloomington.</span>
        <Brand />
        <span>39°09' N &nbsp; 86°32' W</span>
      </footer>
    </main>
  );
}
