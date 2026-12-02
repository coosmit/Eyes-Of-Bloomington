import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import './App.css';
import CityTicker from './community/CityTicker';
import Arrow from './community/Arrow';
import CommunityArchivePage, { MapErrorBoundary } from './community/CommunityArchivePage';
import { loadImports, saveImport } from './community/importStorage';

const ActivityJourneyArchive = lazy(() => import('./community/ActivityJourneyArchive'));
const ArcGISCommunityMap = lazy(() => import('./community/ArcGISCommunityMap'));
const StoryPage = lazy(() => import('./community/StoryPage'));
const YourActivityPage = lazy(() => import('./community/YourActivityPage'));
const ImportJourneyPage = lazy(() => import('./community/ImportJourneyPage'));
const LocalJourneyPage = lazy(() => import('./community/LocalJourneyPage'));
const ConnectionsPage = lazy(() => import('./community/ConnectionsPage'));
const AboutPage = lazy(() => import('./community/AboutPage'));
const TracePage = lazy(() => import('./community/TracePage'));
const TimestampCalibrationPage = import.meta.env.DEV
  ? lazy(() => import('./community/TimestampCalibrationPage'))
  : null;

const activities = [
  { id: 'walking', label: 'Walking', icon: '↗', number: '01', color: '#4E5894' },
  { id: 'running', label: 'Running', icon: '↗', number: '02', color: '#E76D6F' },
  { id: 'cycling', label: 'Cycling', icon: '↗', number: '03', color: '#F0D95E' },
];

const activityCopy = {
  walking: {
    eyebrow: 'ON FOOT, OFF SCRIPT',
    title: 'MEET TRACY',
    featuredPerson: 'Tracy',
    description: 'Slow down. Take the path you haven’t taken. Bloomington has a way of meeting you there.',
    storyTitle: "Tracy's Past",
    storyBy: 'A morning walk with Tracy',
    storyLocation: "Tracy's Past · 3.84 miles",
    activityLength: '3.84 miles',
    movingTime: '1:32:12',
    storyImage: '/Photos/Headshots/Walker.jpg',
    archiveTitle: 'The walk',
  },
  cycling: {
    eyebrow: 'TAKE THE SCENIC ROUTE',
    title: 'MEET DON',
    featuredPerson: 'Don',
    description: 'A familiar road, a new turn, the good kind of tired. Find your own rhythm around town.',
    storyTitle: 'My Beautiful Commute',
    storyBy: 'A ride with Don',
    storyLocation: 'My Beautiful Commute · 7.54 miles',
    activityLength: '7.54 miles',
    movingTime: '35:18',
    storyImage: '/Photos/Headshots/Cyclist.jpg',
    archiveTitle: 'The ride',
  },
  running: {
    eyebrow: 'FIND YOUR PACE',
    title: 'MEET OLIVER',
    featuredPerson: 'Oliver',
    description: 'Easy miles, hard miles, miles that turn into something else. They all count here.',
    storyTitle: "Runner's Circle",
    storyBy: 'A sunrise run with Oliver',
    storyLocation: "Runner's Circle · 2.33 miles",
    activityLength: '2.33 miles',
    movingTime: '26:49',
    storyImage: '/Photos/Headshots/Runner.jpg',
    archiveTitle: 'The run',
  },
};

const activityHistoryKey = 'eyes-of-bloomington:activity-history';
const journeyHistoryKey = 'eyes-of-bloomington:journey-history';

function readActivityHistory() {
  try {
    const saved = window.localStorage.getItem(activityHistoryKey);
    if (!saved) return { entries: [], error: '' };

    const parsed = JSON.parse(saved);
    if (!Array.isArray(parsed)) throw new Error('Saved activity history must be a list.');

    const validActivityIds = activities.map(({ id }) => id);
    const entries = parsed.filter((entry) =>
      entry
      && validActivityIds.includes(entry.id)
      && typeof entry.visitedAt === 'string'
      && !Number.isNaN(Date.parse(entry.visitedAt)),
    ).slice(0, 20);
    return { entries, error: '' };
  } catch (error) {
    console.error('Unable to load saved activity history.', error);
    return { entries: [], error: 'Saved activity could not be loaded from this browser.' };
  }
}

function readJourneyHistory() {
  try {
    const saved = window.localStorage.getItem(journeyHistoryKey);
    if (!saved) return { entries: [], error: '' };
    const entries = JSON.parse(saved);
    if (!Array.isArray(entries) || !entries.every((entry) => entry
      && typeof entry.path === 'string'
      && (/^\/community\/journey\/[^/]+$/.test(entry.path) || /^\/(walking|running|cycling)\/story$/.test(entry.path))
      && activities.some(({ id }) => id === entry.activity)
      && typeof entry.title === 'string' && typeof entry.person === 'string'
      && typeof entry.visitedAt === 'string' && !Number.isNaN(Date.parse(entry.visitedAt))
      && (entry.preview == null || (Array.isArray(entry.preview) && entry.preview.every((path) => typeof path === 'string')))
      && (entry.thumbnail == null || typeof entry.thumbnail === 'string'))) {
      throw new Error('Saved journey history is invalid.');
    }
    return { entries: entries.slice(0, 20), error: '' };
  } catch (error) {
    console.error('Unable to load saved journey history.', error);
    return { entries: [], error: 'Saved journeys could not be loaded from this browser.' };
  }
}

function App() {
  const [route, setRoute] = useState(() => window.location.hash.slice(1) || '/');
  const [activityHistory, setActivityHistory] = useState(readActivityHistory);
  const [journeyHistory, setJourneyHistory] = useState(readJourneyHistory);
  const [imports, setImports] = useState({ entries: [], loading: true, error: '' });

  useEffect(() => {
    let cancelled = false;
    loadImports().then((entries) => {
      if (!cancelled) setImports({ entries, loading: false, error: '' });
    }).catch((error) => {
      console.error('Unable to load imported journeys.', error);
      if (!cancelled) setImports({ entries: [], loading: false, error: 'Imported journeys could not be loaded from this browser. Saving is disabled to protect existing data.' });
    });
    return () => { cancelled = true; };
  }, []);

  const saveJourney = async (journey) => {
    if (imports.loading || imports.error) throw new Error('Imported journey storage is unavailable.');
    const saved = await saveImport(journey, imports.entries);
    setImports((current) => ({ ...current, entries: [saved, ...current.entries.filter((item) => item.id !== saved.id)] }));
  };

  useEffect(() => {
    const handleRoute = () => setRoute(window.location.hash.slice(1) || '/');
    window.addEventListener('hashchange', handleRoute);
    return () => window.removeEventListener('hashchange', handleRoute);
  }, []);

  const navigate = (next, { scroll = true } = {}) => {
    window.location.hash = next;
    if (scroll) window.scrollTo(0, 0);
  };

  const [routePath, routeQuery = ''] = route.split('?');
  const parts = routePath.split('/').filter(Boolean);
  const activityId = parts[0];
  const activity = activityCopy[parts[0]];

  const recordJourney = useCallback((entry) => {
    setJourneyHistory((current) => ({
      ...current,
      entries: [{ ...entry, visitedAt: new Date().toISOString() }, ...current.entries.filter((item) => item.path !== entry.path)].slice(0, 20),
    }));
  }, []);

  const recordCommunityJourney = useCallback((journey) => {
    const featured = activityCopy[journey.activity];
    if (!featured) {
      console.error(`Unknown activity for journey ${journey.id}.`);
      return;
    }
    recordJourney({
      path: `/community/journey/${encodeURIComponent(journey.id)}`,
      title: journey.title,
      person: journey.person,
      activity: journey.activity,
      thumbnail: journey.isCaseStudy ? featured.storyImage : null,
      preview: journey.preview || null,
    });
  }, [recordJourney]);

  useEffect(() => {
    if (!activityCopy[activityId]) return;
    const entry = { id: activityId, visitedAt: new Date().toISOString() };
    setActivityHistory((current) => ({
      ...current,
      entries: [entry, ...current.entries].slice(0, 20),
    }));
  }, [activityId]);

  useEffect(() => {
    if (!activity || parts[1] !== 'story') return;
    recordJourney({
      path: `/${activityId}/story`,
      title: activity.storyTitle,
      person: activity.featuredPerson,
      activity: activityId,
      thumbnail: activity.storyImage,
      preview: null,
    });
  }, [activity, activityId, route, recordJourney]);

  useEffect(() => {
    if (activityHistory.error) return;
    try {
      window.localStorage.setItem(activityHistoryKey, JSON.stringify(activityHistory.entries));
    } catch (error) {
      console.error('Unable to save activity history.', error);
      setActivityHistory((current) => ({
        ...current,
        error: 'Activity history could not be saved in this browser.',
      }));
    }
  }, [activityHistory]);

  useEffect(() => {
    if (journeyHistory.error) return;
    try {
      window.localStorage.setItem(journeyHistoryKey, JSON.stringify(journeyHistory.entries));
    } catch (error) {
      console.error('Unable to save journey history.', error);
      setJourneyHistory((current) => ({
        ...current,
        error: 'Journey history could not be saved in this browser.',
      }));
    }
  }, [journeyHistory]);

  if (route === '/internal/timestamp-calibration' && TimestampCalibrationPage) {
    return <Suspense fallback={<p>Loading calibration tool…</p>}><TimestampCalibrationPage /></Suspense>;
  }
  if (parts[0] === 'community' && parts[1] === 'local') {
    const entry = imports.entries.find((item) => item.id === parts[2] && item.shared);
    return <Suspense fallback={<p>Loading contribution…</p>}><LocalJourneyPage entry={entry} loading={imports.loading} error={imports.error} Brand={Brand} /></Suspense>;
  }
  if (parts[0] === 'community') {
    return <CommunityArchivePage navigate={navigate} view={parts[1] === 'explorer' ? 'explorer' : parts[1] === 'journey' ? 'detail' : 'archive'} journeyId={parts[2] || null} Brand={Brand} activities={activities} activityName={activityName} onJourneyView={recordCommunityJourney} imports={imports.entries} openMovement={new URLSearchParams(routeQuery).get('view') === 'movement'} />;
  }
  if (parts[0] === 'your-activity') {
    return (
      <Suspense fallback={<p>Loading your activity…</p>}>
        <YourActivityPage history={journeyHistory.entries} historyError={journeyHistory.error}
          activityHistory={activityHistory.entries} activityHistoryError={activityHistory.error}
          navigate={navigate} Brand={Brand} ActivityNav={ActivityNav} activities={activities} imports={imports.entries} importsError={imports.error} />
      </Suspense>
    );
  }
  if (parts[0] === 'import') {
    const entry = parts[1] ? imports.entries.find((item) => item.id === parts[1]) : null;
    const error = imports.error || (parts[1] && !imports.loading && !entry ? 'This imported journey could not be found on this device.' : '');
    if (parts[1] && imports.loading) return <p>Loading your saved journey…</p>;
    return <Suspense fallback={<p>Loading import…</p>}><ImportJourneyPage key={parts[1] || 'new'} Brand={Brand} existing={entry} loading={Boolean(parts[1] && imports.loading)} loadError={error} onSave={saveJourney} navigate={navigate} /></Suspense>;
  }
  if (parts[0] === 'connections') {
    return <Suspense fallback={<p>Loading connections…</p>}><ConnectionsPage Brand={Brand} /></Suspense>;
  }
  if (parts[0] === 'trace') {
    return <Suspense fallback={<p>Loading Trace…</p>}><TracePage markerId={parts[1]} navigate={navigate} header={<AtlasSiteHeader navigate={navigate} imports={imports.entries} current="trace" />} /></Suspense>;
  }
  if (parts[0] === 'about') {
    return <Suspense fallback={<p>Loading about…</p>}><AboutPage navigate={navigate} header={<AtlasSiteHeader navigate={navigate} imports={imports.entries} current="about" />} /></Suspense>;
  }
  if (parts[1] === 'story' && activity) {
    return <Suspense fallback={<p>Loading journey…</p>}><StoryPage key={parts[0]} id={parts[0]} activity={activity} activities={activities} Brand={Brand} onBack={() => navigate(`/${parts[0]}`)} /></Suspense>;
  }
  if (activity) {
    return <ActivityPage id={parts[0]} activity={activity} navigate={navigate} />;
  }
  return <HomePage navigate={navigate} imports={imports.entries} />;
}

function Brand({ light = false, onClick }) {
  return (
    <a className={`brand${light ? ' brand--light' : ''}`} href="#/" onClick={onClick}>
      <span className="brand-mark" aria-hidden="true">◎</span>
      <span>EYES OF<br />BLOOMINGTON</span>
    </a>
  );
}

function ActivityNav({ current, navigate }) {
  return (
    <nav className="activity-nav" aria-label="Choose an activity">
      {activities.map((activity) => (
        <a
          href={`#/${activity.id}`}
          key={activity.id}
          className={activity.id === current ? 'is-active' : ''}
          style={activity.id === current ? {
            '--active-activity-color': activity.color,
            '--active-text-color': activity.id === 'cycling' ? '#26332c' : '#fff',
          } : undefined}
          aria-current={activity.id === current ? 'page' : undefined}
          onClick={(event) => {
            event.preventDefault();
            navigate(`/${activity.id}`);
          }}
        >
          {activity.label}
        </a>
      ))}
    </nav>
  );
}

function createRandomRoutes() {
  const bottomRows = [500, 538, 576];
  const blueFromLeft = Math.random() > 0.5;
  const redFromLeft = Math.random() > 0.5;
  const yellowFromLeft = Math.random() > 0.5;

  return [
    {
      color: 'blue',
      duration: 14,
      delay: `${0.05 + Math.random() * 0.25}s`,
      dashOffset: `${1500 + Math.round(Math.random() * 300)}`,
      path: `M${blueFromLeft ? -180 : 1180} ${bottomRows[0]} L${blueFromLeft ? 1180 : -180} ${bottomRows[0]}`,
    },
    {
      color: 'red',
      duration: 14,
      delay: `${0.05 + Math.random() * 0.25}s`,
      dashOffset: `${1500 + Math.round(Math.random() * 300)}`,
      path: `M${redFromLeft ? -180 : 1180} ${bottomRows[1]} L${redFromLeft ? 1180 : -180} ${bottomRows[1]}`,
    },
    {
      color: 'yellow',
      duration: 14,
      delay: `${0.05 + Math.random() * 0.25}s`,
      dashOffset: `${1500 + Math.round(Math.random() * 300)}`,
      path: `M${yellowFromLeft ? -180 : 1180} ${bottomRows[2]} L${yellowFromLeft ? 1180 : -180} ${bottomRows[2]}`,
    },
  ];
}

function CartographicHero() {
  return (
    <div className="atlas-hero-map" aria-label="Bloomington movement routes">
      {/* Horizontal lines removed - diagonal bands now in hero::after */}
    </div>
  );
}

function ActivityCard({ activity, navigate }) {
  return (
    <button
      className={`atlas-activity-card atlas-activity-card--${activity.id}`}
      onClick={() => navigate(`/${activity.id}`)}
      aria-label={`Explore ${activity.label}`}
    >
      <span className="atlas-card-stripe" />
      <span className="atlas-card-number">{activity.number}</span>
      <span className="atlas-card-arrow"><Arrow /></span>
      <div className="atlas-card-copy">
        <h3>{activity.label}</h3>
      </div>
      <span className="atlas-card-shape" aria-hidden="true">
        <svg viewBox="0 0 100 100" fill={activity.color}>
          {activity.id === 'walking' && <circle cx="50" cy="50" r="44" />}
          {activity.id === 'running' && <rect x="6" y="6" width="88" height="88" rx="14" />}
          {activity.id === 'cycling' && <path d="M43 12 Q50 0 57 12 L92 74 Q98 86 85 86 H15 Q2 86 8 74 Z" />}
        </svg>
      </span>
    </button>
  );
}

const featuredLocations = activities.map(({ id }) => ({
  id,
  title: activityCopy[id].storyTitle,
  person: activityCopy[id].featuredPerson,
  distance: activityCopy[id].activityLength,
  movingTime: activityCopy[id].movingTime,
}));

function HomePage({ navigate, imports }) {
  return (
    <main className="home atlas-home">
      <AtlasSiteHeader navigate={navigate} imports={imports} />
      <section className="atlas-hero">
        <div className="atlas-hero-copy">
          <p className="atlas-kicker">AN ATLAS OF PERSONAL MOVEMENT</p>
          <h1>One city.<br />Many perspectives.</h1>
          <p className="atlas-hero-description">Explore Bloomington through the movements, memories, and experiences of others.</p>
        </div>
        <CartographicHero />
      </section>
      <section className="atlas-activities">
        <p className="atlas-section-label">01 / CHOOSE YOUR PACE</p>
        <div className="atlas-activity-grid">
          {activities.map((activity) => (
            <ActivityCard key={activity.id} activity={activity} navigate={navigate} />
          ))}
        </div>
      </section>
    </main>
  );
}

function AtlasSiteHeader({ navigate, imports, current }) {
  const [showIntroGlow, setShowIntroGlow] = useState(false);

  useEffect(() => {
    try {
      const key = 'eyes-of-bloomington:start-here-glow';
      if (!window.sessionStorage.getItem(key)) {
        window.sessionStorage.setItem(key, 'seen');
        setShowIntroGlow(true);
      }
    } catch (error) {
      console.warn('Unable to remember the Start Here introduction for this session.', error);
    }
  }, []);

  return (
    <div className="atlas-site-header">
      <header className="home-header atlas-header">
        <Brand onClick={current ? undefined : (event) => event.preventDefault()} />
        <p className="atlas-location"><span className="eyebrow-dot" /> BLOOMINGTON, IN · 39°09' N · 86°32' W</p>
        <nav className="atlas-nav" aria-label="Primary navigation">
          <a className={showIntroGlow ? 'atlas-start-glow' : undefined} href="#/about" aria-current={current === 'about' ? 'page' : undefined}>START HERE</a>
          <a href="#/community">ARCHIVE</a>
          <a href="#/trace" aria-current={current === 'trace' ? 'page' : undefined}>TRACE</a>
          <a className="atlas-connections-link" href="#/connections">CONNECTIONS</a>
          <a className="atlas-import-link" href="#/import"><span aria-hidden="true">＋</span> IMPORT A JOURNEY</a>
          <a className="atlas-activity-link" href="#/your-activity">YOUR ACTIVITY <Arrow /></a>
        </nav>
      </header>
      <CityTicker featured={featuredLocations} navigate={navigate} imports={imports} />
    </div>
  );
}

function activityName(activity) {
  return { walking: 'Walking', running: 'Running', cycling: 'Cycling' }[activity] || 'Activity unknown';
}

function ActivityPage({ id, activity, navigate }) {
  const [query, setQuery] = useState('');
  const selectedActivities = useMemo(() => [id], [id]);
  const activityDetails = activities.find((item) => item.id === id);
  const activityLabel = activityDetails.label;

  return (
    <main className="activity-page">
      <header className="page-header">
        <Brand />
        <ActivityNav current={id} navigate={navigate} />
        <a className="submit-link" href="mailto:hello@eyesofbloomington.com?subject=Share%20a%20story">SHARE A STORY <span><Arrow /></span></a>
      </header>
      <section className="featured-section" style={{ '--featured-color': activityDetails.color }}>
        <div className="section-heading">
          <span className="eyebrow">THE FEATURED STORY</span>
          <span className="section-index">VOL. 01 — {id.toUpperCase()}</span>
        </div>
        <div className="featured-card">
          <div className="featured-copy">
            <h2 className="featured-title">{activity.storyTitle}</h2>
            <p className="featured-meta">{activity.storyBy}</p>
            <dl className="featured-facts">
              <div><dt>ACTIVITY</dt><dd>{activityLabel}</dd></div>
              <div><dt>DISTANCE</dt><dd>{activity.activityLength}</dd></div>
              {activity.movingTime && <div><dt>MOVING TIME</dt><dd>{activity.movingTime}</dd></div>}
              <div className="featured-fact--route"><dt>ROUTE</dt><dd>{activity.storyLocation.split(' · ')[0]}</dd></div>
            </dl>
            <button className="featured-cta" onClick={() => navigate(`/${id}/story`)}>
              VIEW FEATURED PAGE <Arrow />
            </button>
          </div>
          <img
            className="featured-photo"
            src={activity.storyImage}
            alt={`Portrait of ${activity.featuredPerson}`}
          />
        </div>
      </section>
      <section className="archive-section" style={{ '--featured-color': activityDetails.color }}>
        <div className="archive-heading">
          <div>
            <span className="eyebrow">FROM THE COMMUNITY</span>
            <h2>{activity.archiveTitle}<span className="heading-period">.</span></h2>
          </div>
          <label className="search-box">
            <span className="search-icon" aria-hidden="true">⌕</span>
            <input
              aria-label="Search stories"
              type="search"
              placeholder="Find a place, a person..."
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
            <span className="search-shortcut">↵</span>
          </label>
        </div>
        <div className="archive-layout">
          <div className="archive-list" aria-live="polite">
            <Suspense fallback={<p>Loading journeys…</p>}>
              <ActivityJourneyArchive activity={id} query={query} navigate={navigate} />
            </Suspense>
          </div>
          <aside className="map-panel" aria-label={`${activityLabel} community route map`}>
            <div className="map-topline">
              <span>FIELD NOTES, MAPPED</span>
              <span>39°09' N · 86°32' W</span>
            </div>
            <div className="map-art activity-archive-map">
              <MapErrorBoundary onError={ignoreMapData}>
                <Suspense fallback={<div className="arcgis-map-loading">Loading community map…</div>}>
                  <ArcGISCommunityMap selectedActivities={selectedActivities} showPictures basemapChoice="original"
                    onJourneys={ignoreMapData} onCatalogStatus={ignoreMapData} />
                </Suspense>
              </MapErrorBoundary>
            </div>
            <div className="map-legend">
              <span><i style={{ background: activityDetails.color }} /> {activityLabel.toUpperCase()} STORIES</span>
              <span>COMMUNITY ARCHIVE</span>
            </div>
          </aside>
        </div>
      </section>
      <footer className="page-footer">
        <span>Walk, run, cycle. Do it in Bloomington.</span>
        <Brand />
        <span>39°09' N &nbsp; 86°32' W</span>
      </footer>
    </main>
  );
}

function ignoreMapData() {}

export default App;
