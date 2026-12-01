import { Component, lazy, Suspense, useEffect, useMemo, useState } from 'react';
import RoutePreview from './RoutePreview';
import Arrow from './Arrow';
import MovementControls from './MovementControls';
import { DEFAULT_MOVEMENT_LAYERS, DEFAULT_MOVEMENT_SETTINGS } from './movementSettings';

const ArcGISCommunityMap = lazy(() => import('./ArcGISCommunityMap'));

export class MapErrorBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() { return { failed: true }; }

  componentDidCatch(error) {
    console.error('Unable to render community map.', error);
    this.props.onError();
  }

  render() {
    return this.state.failed
      ? <div className="arcgis-map-error" role="alert">The community map could not load. Please try again later.</div>
      : this.props.children;
  }
}

export default function CommunityArchivePage({ navigate, view, journeyId, Brand, activities, activityName, onJourneyView, imports = [], openMovement = false }) {
  const allActivities = useMemo(() => activities.map(({ id }) => id), [activities]);
  const [archiveActivity, setArchiveActivity] = useState('all');
  const [archiveSearch, setArchiveSearch] = useState('');
  const [explorerActivities, setExplorerActivities] = useState(allActivities);
  const [explorerSearch, setExplorerSearch] = useState('');
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [basemapChoice, setBasemapChoice] = useState('original');
  const [visualization, setVisualization] = useState(openMovement ? 'movement' : 'map');
  useEffect(() => {
    if (openMovement) setVisualization('movement');
  }, [openMovement]);
  const [movementLayers, setMovementLayers] = useState(DEFAULT_MOVEMENT_LAYERS);
  const [movementSettings, setMovementSettings] = useState(DEFAULT_MOVEMENT_SETTINGS);
  const [movementSelection, setMovementSelection] = useState(null);
  const [movementSummary, setMovementSummary] = useState(null);
  const [archiveMovementActivities, setArchiveMovementActivities] = useState(allActivities);
  const [journeys, setJourneys] = useState([]);
  const [catalogStatus, setCatalogStatus] = useState('loading');
  const [momentData, setMomentData] = useState({ journeyId: null, status: 'idle', moments: [] });
  const selectedJourneyId = view === 'archive' ? null : (journeys.find((journey) => encodeURIComponent(journey.id) === journeyId)?.id || journeyId);
  const selectedJourney = journeys.find((journey) => journey.id === selectedJourneyId);
  useEffect(() => {
    if (selectedJourney) onJourneyView?.(selectedJourney);
  }, [onJourneyView, selectedJourney?.id, selectedJourney?.title, selectedJourney?.person, selectedJourney?.activity, selectedJourney?.isCaseStudy, selectedJourney?.preview]);
  const matchesSearch = (journey, search) => `${journey.person} ${journey.title}`.toLowerCase().includes(search.trim().toLowerCase());
  const archiveEntries = journeys.filter((journey) =>
    (archiveActivity === 'all' || journey.activity === archiveActivity) && matchesSearch(journey, archiveSearch))
    .sort((a, b) => Number(b.isCaseStudy) - Number(a.isCaseStudy));
  const explorerEntries = journeys.filter((journey) =>
    explorerActivities.includes(journey.activity) && matchesSearch(journey, explorerSearch));
  const selectedMoments = momentData.journeyId === selectedJourneyId ? momentData : { status: 'loading', moments: [] };
  const openJourney = (id, destination) => navigate(`/community/${destination}/${encodeURIComponent(id)}`);
  const importedRoutes = useMemo(() => view === 'detail' ? [] : imports.filter((entry) => entry.shared).map((entry) => ({ ...entry.shared, id: entry.id })), [view, imports]);
  const movementOn = visualization === 'movement';
  useEffect(() => {
    if (!movementOn) setMovementSelection(null);
  }, [movementOn]);
  const movementActivities = view === 'explorer' ? explorerActivities : archiveMovementActivities;
  const toggleMovementActivity = (id) => (view === 'explorer' ? setExplorerActivities : setArchiveMovementActivities)((current) =>
    current.includes(id) ? current.filter((activity) => activity !== id) : [...current, id]);
  const describeJourney = (id) => {
    const journey = journeys.find((entry) => entry.id === id);
    if (journey) return journey;
    const local = id.startsWith('local:') && imports.find((entry) => `local:${entry.id}` === id)?.shared;
    return local
      ? { id, title: local.name, person: 'This device', activity: local.activity }
      : { id, title: 'Unavailable journey', person: 'Unknown participant', activity: null };
  };
  const resetMovement = () => {
    setMovementLayers(DEFAULT_MOVEMENT_LAYERS);
    setMovementSettings(DEFAULT_MOVEMENT_SETTINGS);
    setMovementSelection(null);
  };
  const movementControls = (single) => (
    <MovementControls
      layers={movementLayers} settings={movementSettings} onLayers={setMovementLayers} onSettings={setMovementSettings}
      onReset={resetMovement} activities={activities} activityName={activityName} selectedActivities={movementActivities}
      onToggleActivity={toggleMovementActivity} summary={movementSummary} selection={movementSelection}
      describeJourney={describeJourney} onClearSelection={() => setMovementSelection(null)} single={single}
    />
  );

  return (
    <main className={`community-page community-page--${view}`}>
      {view !== 'explorer' && (
        <header className="community-header">
          <Brand onClick={(event) => { event.preventDefault(); navigate('/'); }} />
          {view !== 'archive' && <div className="community-title"><h1>Community Archive</h1><span>BLOOMINGTON, IN</span></div>}
          <button className="community-activity-link" onClick={() => navigate('/your-activity')}>YOUR ACTIVITY <Arrow /></button>
        </header>
      )}
      <div className={`archive-workspace archive-workspace--${view}${view === 'explorer' && !sidebarOpen ? ' is-collapsed' : ''}`}>
        {view === 'archive' && (
          <section className="archive-intro">
            <h1>Community Archive</h1>
          </section>
        )}
        <section className="archive-map-shell" aria-label={view === 'archive' ? 'Community Map' : undefined}>
          {view === 'archive' && (
            <div className="archive-map-heading">
              <p className="archive-kicker">01 / THE COMMUNITY ATLAS</p>
              <span>BLOOMINGTON, IN / ROUTES &amp; STORIES</span>
            </div>
          )}
          <div className={`archive-map-toolbar${view !== 'archive' ? ' archive-map-toolbar--floating' : ''}`}>
            <div className="archive-view-toggle" role="group" aria-label="Visualization mode">
              <button type="button" aria-pressed={visualization === 'map'} onClick={() => setVisualization('map')}>Map View</button>
              <button type="button" aria-pressed={visualization === 'movement'} onClick={() => setVisualization('movement')}>Movement View</button>
            </div>
            {visualization === 'movement' && <p>Bloomington reimagined through collective movement.</p>}
          </div>
          <div className={`archive-map-stage${view === 'archive' && movementOn ? ' archive-map-stage--with-controls' : ''}`}>
            {view === 'archive' && movementOn && (
              <aside className="explorer-sidebar" aria-label="Movement controls">
                <div className="explorer-scroll">
                  <p className="archive-kicker">THE COMMUNITY ATLAS</p><h2>Movement View</h2>
                  {movementControls(false)}
                </div>
              </aside>
            )}
            <div className={`community-map archive-map archive-map--${visualization}`} aria-label="Community route map">
              <MapErrorBoundary onError={() => setCatalogStatus('error')}>
                <Suspense fallback={<div className="arcgis-map-loading">Loading community map…</div>}>
                  <ArcGISCommunityMap
                    selectedActivities={view === 'explorer' ? explorerActivities : movementOn ? archiveMovementActivities : allActivities}
                    showPictures={view !== 'detail'}
                    showMapContext={view === 'detail'}
                    basemapChoice={basemapChoice}
                    movementView={movementOn}
                    movementLayers={movementLayers}
                    movementSettings={movementSettings}
                    movementSelection={movementSelection}
                    onMovementSelect={setMovementSelection}
                    onMovementSummary={setMovementSummary}
                    onBasemapChoice={setBasemapChoice}
                    selectedJourneyId={selectedJourneyId}
                    onJourneys={setJourneys}
                    onCatalogStatus={setCatalogStatus}
                    onMoments={setMomentData}
                    importedRoutes={importedRoutes}
                  />
                </Suspense>
              </MapErrorBoundary>
              {view === 'explorer' && !sidebarOpen && <button className="explorer-open" onClick={() => setSidebarOpen(true)} aria-label="Open explorer sidebar">☰ <span>Explore</span></button>}
            </div>
          </div>
          {view === 'archive' && (
            <div className="archive-map-footer">
              <div className="archive-map-legend" aria-label="Activity colors">
                {activities.map((activity) => <span key={activity.id}><i className={`archive-activity-color--${activity.id}`} />{activityName(activity.id)}</span>)}
              </div>
              <button className="archive-map-expand" onClick={() => { setSidebarOpen(true); navigate('/community/explorer'); }}>Explore Full Map <span><Arrow /></span></button>
            </div>
          )}
        </section>
        {view === 'archive' && (
          <section className="individual-journeys">
            <div className="individual-heading">
              <div>
                <p className="archive-kicker">02 / EXPLORE THE COLLECTION</p>
                <h2>Individual Journeys</h2>
                <p className="individual-heading-description">Original case studies and illustrative prototype contributions.</p>
              </div>
              <div className="archive-stat-group" role="group" aria-label="Journey counts by activity">
                {catalogStatus !== 'ready' && <p className="archive-stat-label">{catalogStatus === 'error' ? 'COUNTS UNAVAILABLE' : 'LOADING COUNTS'}</p>}
                <div className="archive-stats">
                  {activities.map((activity) => (
                    <div className="archive-stat" key={activity.id}>
                      <span className={`archive-stat-accent archive-activity-color--${activity.id}`} />
                      <strong>{catalogStatus === 'ready' ? journeys.filter((journey) => journey.activity === activity.id).length : '—'}</strong>
                      <span>{activityName(activity.id)} journeys</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
            <div className="archive-filter-bar">
              <label className="archive-search">Search journeys<input type="search" value={archiveSearch} onChange={(event) => setArchiveSearch(event.target.value)} placeholder="Person or journey…" /></label>
              <div className="archive-filter-buttons" aria-label="Filter journeys by activity">
                {['all', ...allActivities].map((id) => <button key={id} className={archiveActivity === id ? 'is-active' : ''} aria-pressed={archiveActivity === id} onClick={() => setArchiveActivity(id)}>{id === 'all' ? 'All' : activityName(id)}</button>)}
              </div>
            </div>
            {catalogStatus === 'loading' && <p>Loading journeys…</p>}
            {catalogStatus === 'error' && <p role="alert">The journey archive could not load.</p>}
            {catalogStatus === 'ready' && !archiveEntries.length && <p>No journeys match your search and filters.</p>}
            <div className="journey-grid">
              {imports.filter((entry) => entry.shared && (archiveActivity === 'all' || archiveActivity === entry.shared.activity) && entry.shared.name.toLowerCase().includes(archiveSearch.trim().toLowerCase())).map((entry) => (
                <button className="community-card atlas-journey-card local-community-card" key={entry.id} onClick={() => navigate(`/community/local/${entry.id}`)}>
                  <span className="community-card-copy"><span className="atlas-card-type">LOCALLY SIMULATED CONTRIBUTION</span><strong>{entry.shared.name}</strong><small>{activityName(entry.shared.activity)} · This device only</small></span>
                </button>
              ))}
              {archiveEntries.map((entry) => (
                <button className="community-card atlas-journey-card" key={entry.id} onClick={() => openJourney(entry.id, 'journey')}>
                  <RoutePreview journey={entry} />
                  <span className="community-card-copy">
                    <span className="atlas-card-type">{entry.isCaseStudy ? 'Original case study' : 'Illustrative prototype'}</span>
                    <strong>{entry.title}</strong>
                    <small>{entry.person} · {activityName(entry.activity)}</small>
                  </span>
                </button>
              ))}
            </div>
          </section>
        )}
        {view === 'explorer' && sidebarOpen && (
          <aside className="explorer-sidebar" aria-label="Community explorer">
            <div className="explorer-sidebar-header">
              <button className="journey-back" onClick={() => navigate('/community')}><Arrow direction="left" /> Back to Archive</button>
              <button className="explorer-collapse" onClick={() => setSidebarOpen(false)} aria-label="Collapse explorer sidebar"><Arrow direction="left" /></button>
            </div>
            <div className="explorer-scroll">
              {selectedJourneyId ? (
                <>
                  <button className="journey-back" onClick={() => navigate('/community/explorer')}><Arrow direction="left" /> All journeys</button>
                  {movementOn && movementControls(true)}
                  <JourneyInformation journey={selectedJourney} catalogStatus={catalogStatus} moments={selectedMoments} activityName={activityName}>
                    {selectedJourney && <button className="archive-text-link" onClick={() => openJourney(selectedJourney.id, 'journey')}>Open journey story <Arrow /></button>}
                  </JourneyInformation>
                </>
              ) : (
                <>
                  <p className="archive-kicker">THE COMMUNITY ATLAS</p><h2>{movementOn ? 'Movement View' : 'Explore the map'}</h2>
                  {movementOn && movementControls(false)}
                  {!movementOn && (
                    <>
                      <label className="explorer-label" htmlFor="community-basemap">MAP APPEARANCE</label>
                      <select id="community-basemap" value={basemapChoice} onChange={(event) => setBasemapChoice(event.target.value)}>
                        <option value="original">Original</option><option value="topographic">Topographic</option><option value="imagery">Imagery Hybrid</option>
                      </select>
                      <fieldset className="explorer-filters"><legend>ACTIVITY</legend>
                        {activities.map((activity) => <label key={activity.id}><input type="checkbox" checked={explorerActivities.includes(activity.id)} onChange={() => setExplorerActivities((current) => current.includes(activity.id) ? current.filter((id) => id !== activity.id) : [...current, activity.id])} /><i style={{ background: activity.color }} />{activityName(activity.id)}</label>)}
                      </fieldset>
                    </>
                  )}
                  <label className="explorer-label" htmlFor="explorer-search">SEARCH JOURNEYS</label>
                  <input id="explorer-search" type="search" value={explorerSearch} onChange={(event) => setExplorerSearch(event.target.value)} placeholder="Person or journey…" />
                  <p className="explorer-list-label">JOURNEYS / {explorerEntries.length}</p>
                  {catalogStatus === 'loading' && <p>Loading journeys…</p>}
                  {catalogStatus === 'error' && <p role="alert">The journey archive could not load.</p>}
                  {catalogStatus === 'ready' && !explorerEntries.length && <p>No journeys match your search and filters.</p>}
                  <div className="explorer-list">
                    {explorerEntries.map((journey) => <button key={journey.id} onClick={() => openJourney(journey.id, 'explorer')}><span className={`community-card-accent community-card-accent--${journey.activity}`} /><strong>{journey.title}</strong><small>{journey.person} · {activityName(journey.activity)}</small></button>)}
                  </div>
                </>
              )}
            </div>
          </aside>
        )}
        {view === 'detail' && (
          <aside className="journey-story-panel">
            <button className="journey-back" onClick={() => navigate('/community')}><Arrow direction="left" /> Back to Archive</button>
            {movementOn && movementControls(true)}
            <JourneyInformation journey={selectedJourney} catalogStatus={catalogStatus} moments={selectedMoments} activityName={activityName}>
              {selectedJourney && <button className="archive-text-link" onClick={() => { setSidebarOpen(true); openJourney(selectedJourney.id, 'explorer'); }}>View on Community Map <Arrow /></button>}
            </JourneyInformation>
          </aside>
        )}
      </div>
    </main>
  );
}

function JourneyInformation({ journey, catalogStatus, moments, activityName, children }) {
  if (!journey) return <p>{catalogStatus === 'loading' ? 'Loading journey…' : catalogStatus === 'error' ? 'The journey could not be loaded.' : 'Journey not found in the published map.'}</p>;
  return (
    <div className="journey-information">
      <p className="archive-kicker">{journey.isCaseStudy ? 'ORIGINAL CASE STUDY' : 'ILLUSTRATIVE PROTOTYPE CONTRIBUTION'}</p>
      <h2>{journey.title}</h2>
      <p className="journey-byline">{journey.person} · {activityName(journey.activity)}{journey.distance != null ? ` · ${journey.distance.toFixed(2)} mi` : ''}</p>
      {journey.geometryError && <p role="alert">Route geometry is unavailable; the map could not zoom to this journey.</p>}
      {children}
      {journey.isCaseStudy && <a className="archive-text-link" href={`#/${journey.activity}/story`}>View featured story <Arrow /></a>}
      <div className="journey-moments">
        <h3>Documented moments</h3>
        {moments.status === 'loading' && <p>Loading moments…</p>}
        {moments.status === 'error' && <p role="alert">Documented moments could not be loaded.</p>}
        {moments.status === 'ready' && !moments.moments.length && <p>No documented moments are available for this journey.</p>}
        {moments.moments.map((moment) => <article className="journey-moment" key={moment.id}>
          <p className="archive-kicker">MOMENT {moment.id}</p>
          {moment.images.map((image) => <img key={image.url} src={image.url} alt={image.name || `Photograph from ${journey.title}`} loading="lazy" />)}
          {moment.observations.map((observation) => <p key={observation}>{observation}</p>)}
        </article>)}
      </div>
    </div>
  );
}
