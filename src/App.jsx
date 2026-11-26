import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import './App.css';
import CommunityArchivePage from './community/CommunityArchivePage';
import { discoverJourneys, WEB_MAP_ITEM_ID } from './community/journeys';

const ActivityJourneyArchive = lazy(() => import('./community/ActivityJourneyArchive'));
const StoryPage = lazy(() => import('./community/StoryPage'));
const TimestampCalibrationPage = import.meta.env.DEV
  ? lazy(() => import('./community/TimestampCalibrationPage'))
  : null;

const activities = [
  { id: 'walking', label: 'Walking', icon: '↗', number: '01', color: '#4E5894' },
  { id: 'running', label: 'Running', icon: '↗', number: '02', color: '#E76D6F' },
  { id: 'cycling', label: 'Biking', icon: '↗', number: '03', color: '#F0D95E' },
];

const splitFlapActivities = ['walking', 'running', 'cycling'];
const journeyFlapCount = 22;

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
    storyImage: 'photo-1472396961693-142e6e269027',
    archiveTitle: 'Footnotes',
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
    storyImage: 'photo-1517649763962-0c623066013b',
    archiveTitle: 'Spoke & word',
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
    storyImage: 'photo-1552674605-db6ffd4facb5',
    archiveTitle: 'The running log',
  },
};

const activityHistoryKey = 'eyes-of-bloomington:activity-history';

function photo(id, width = 900) {
  return `https://images.unsplash.com/${id}?auto=format&fit=crop&w=${width}&q=85`;
}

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

function App() {
  const [route, setRoute] = useState(() => window.location.hash.slice(1) || '/');
  const [activityHistory, setActivityHistory] = useState(readActivityHistory);

  useEffect(() => {
    const handleRoute = () => setRoute(window.location.hash.slice(1) || '/');
    window.addEventListener('hashchange', handleRoute);
    return () => window.removeEventListener('hashchange', handleRoute);
  }, []);

  const navigate = (next) => {
    window.location.hash = next;
    window.scrollTo(0, 0);
  };

  const parts = route.split('/').filter(Boolean);
  const activityId = parts[0];
  const activity = activityCopy[parts[0]];

  useEffect(() => {
    if (!activityCopy[activityId]) return;
    const entry = { id: activityId, visitedAt: new Date().toISOString() };
    setActivityHistory((current) => ({
      ...current,
      entries: [entry, ...current.entries].slice(0, 20),
    }));
  }, [activityId]);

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

  if (route === '/internal/timestamp-calibration' && TimestampCalibrationPage) {
    return <Suspense fallback={<p>Loading calibration tool…</p>}><TimestampCalibrationPage /></Suspense>;
  }
  if (parts[0] === 'community') {
    return <CommunityArchivePage navigate={navigate} view={parts[1] === 'explorer' ? 'explorer' : parts[1] === 'journey' ? 'detail' : 'archive'} journeyId={parts[2] || null} Brand={Brand} activities={activities} activityName={activityName} />;
  }
  if (parts[0] === 'your-activity') {
    return (
      <YourActivityPage
        history={activityHistory.entries}
        historyError={activityHistory.error}
        navigate={navigate}
      />
    );
  }
  if (parts[1] === 'story' && activity) {
    return <Suspense fallback={<p>Loading journey…</p>}><StoryPage key={parts[0]} id={parts[0]} activity={activity} activities={activities} Brand={Brand} onBack={() => navigate(`/${parts[0]}`)} /></Suspense>;
  }
  if (activity) {
    return <ActivityPage id={parts[0]} activity={activity} navigate={navigate} />;
  }
  return <HomePage navigate={navigate} />;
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

function SplitFlapArchive({ navigate }) {
  const [journeys, setJourneys] = useState([]);
  const [status, setStatus] = useState('loading');
  const [rows, setRows] = useState([]);
  const [paused, setPaused] = useState(false);
  const rowsRef = useRef(rows);
  rowsRef.current = rows;
  const contributorFlapCount = Math.max(
    12,
    ...journeys.map(({ person }) => person.toUpperCase().length + 2),
  );
  const titleFlapCount = Math.max(
    journeyFlapCount,
    ...journeys.map(({ title }) => title.toUpperCase().length),
  );

  useEffect(() => {
    let cancelled = false;
    const loadJourneys = async () => {
      try {
        const { default: WebMap } = await import('@arcgis/core/WebMap');
        if (cancelled) return;
        const map = new WebMap({ portalItem: { id: WEB_MAP_ITEM_ID } });
        await map.load();
        const entries = discoverJourneys(map.layers);
        if (cancelled) return;
        setJourneys(entries);
        setRows(splitFlapActivities.map((activityId) => {
          const choices = entries.filter((entry) => entry.activity === activityId);
          return {
            activity: activityId,
            journey: choices.length ? choices[Math.floor(Math.random() * choices.length)] : null,
            flipKey: 0,
          };
        }));
        setStatus('ready');
      } catch (error) {
        console.error('Unable to load journeys for the homepage display.', error);
        if (!cancelled) setStatus('error');
      }
    };
    loadJourneys();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (paused || status !== 'ready') return undefined;
    const timers = new Set();
    const updateRow = (activityId) => {
      const currentRow = rowsRef.current.find((row) => row.activity === activityId);
      if (!currentRow) return;
      const choices = journeys.filter((journey) => journey.activity === activityId);
      if (choices.length < 2) return;
      const alternatives = choices.filter((journey) => journey.id !== currentRow.journey?.id);
      const next = alternatives[Math.floor(Math.random() * alternatives.length)];
      setRows((current) => current.map((row) => row.activity === activityId
        ? { ...row, journey: next, flipKey: row.flipKey + 1 }
        : row));
    };
    splitFlapActivities.forEach((activityId, index) => {
      const schedule = (delay) => {
        const timeout = window.setTimeout(() => {
          timers.delete(timeout);
          updateRow(activityId);
          schedule(9000);
        }, delay);
        timers.add(timeout);
      };
      schedule(9000 + index * 1800);
    });
    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, [journeys, paused, status]);

  return (
    <div
      className="archive-flap-board"
      role="group"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      aria-label="Rotating archive journeys"
    >
      <div className="archive-flap-grid">
        <div className="archive-flap-headings" aria-hidden="true">
          <span>ACTIVITY</span>
          <span>CONTRIBUTOR</span>
          <span>JOURNEY</span>
        </div>
        {splitFlapActivities.map((activityId) => {
          const activity = activities.find((item) => item.id === activityId);
          const row = rows.find((item) => item.activity === activityId);
          const journey = row?.journey;
          const renderTrack = (value, column, cellCount) => (
            <span className={`archive-flap-track-window archive-flap-track-window--${column}`} aria-hidden="true">
              <span
                className={`archive-flap-track archive-flap-track--${column}`}
                key={`${journey?.id ?? 'empty'}-${row?.flipKey ?? 0}-${column}`}
                style={{ '--flap-cell-count': cellCount }}
              >
                {Array.from((value || '').toUpperCase().padEnd(cellCount, ' ').slice(0, cellCount))
                  .map((character, index) => (
                    <span
                      className="archive-flap-tile"
                      key={`${index}-${character}`}
                      style={{ '--flap-delay': `${index * 38}ms` }}
                    >
                      <span className="archive-flap-glyph">{character}</span>
                      <span className="archive-flap-upper" aria-hidden="true" />
                      <span className="archive-flap-lower" aria-hidden="true" />
                    </span>
                  ))}
              </span>
            </span>
          );
          return (
            <button
              type="button"
              className="archive-flap-row"
              key={activity.id}
              style={{ '--row-color': activity.color }}
              onClick={() => navigate('/community')}
              aria-label={journey
                ? `${activityName(activity.id)} journey from the archive: ${journey.person}, ${journey.title}`
                : status === 'error'
                  ? `${activityName(activity.id)} archive journeys unavailable`
                  : `${activityName(activity.id)} archive journeys loading`}
            >
              <span className="archive-flap-activity"><i aria-hidden="true" />{activityName(activity.id)}</span>
              {renderTrack(journey?.person, 'contributor', contributorFlapCount)}
              {renderTrack(journey?.title, 'journey', titleFlapCount)}
            </button>
          );
        })}
      </div>
      <span
        className="archive-flap-status"
        role={status === 'error' ? 'alert' : 'status'}
        aria-live="polite"
      >
        {status === 'error' ? 'Archive unavailable' : status === 'loading' ? 'Loading archive entries' : ''}
      </span>
    </div>
  );
}

function CartographicHero() {
  return (
    <div className="atlas-hero-map" aria-label="Bloomington movement routes">
      {/* Horizontal lines removed - diagonal bands now in hero::after */}
    </div>
  );
}

function ActivityCard({ activity, navigate }) {
  const images = {
    walking: '/Photos/Tracy%20Walk/Pictures_for_buttons/Walking_button.png',
    running: '/Photos/Tracy%20Walk/Pictures_for_buttons/running_button.png',
    cycling: '/Photos/Tracy%20Walk/Pictures_for_buttons/cycling_button.png',
  };

  return (
    <button
      className={`atlas-activity-card atlas-activity-card--${activity.id}`}
      onClick={() => navigate(`/${activity.id}`)}
      aria-label={`Explore ${activity.label}`}
    >
      <span className="atlas-card-stripe" />
      <span className="atlas-card-number">{activity.number}</span>
      <span className="atlas-card-arrow" aria-hidden="true">↗</span>
      <div className="atlas-card-copy">
        <h3>{activity.label}</h3>
      </div>
      <div className="atlas-card-image">
        <img src={images[activity.id]} alt="" />
      </div>
    </button>
  );
}

function HomeArchiveSection({ navigate }) {
  return (
    <section className="atlas-archive-section">
      <div className="atlas-archive-inner">
        <div className="atlas-archive-intro">
          <p>LIVE ARCHIVE</p>
          <span>Rotating journeys</span>
        </div>
        <SplitFlapArchive navigate={navigate} />
        <a
          className="atlas-archive-link"
          href="#/community"
          onClick={(event) => {
            event.preventDefault();
            navigate('/community');
          }}
        >
          Explore Archive <span aria-hidden="true">→</span>
        </a>
      </div>
    </section>
  );
}

function HomePage({ navigate }) {
  return (
    <main className="home atlas-home">
      <div className="atlas-site-header">
        <header className="home-header atlas-header">
          <Brand onClick={(event) => event.preventDefault()} />
          <p className="atlas-location"><span className="eyebrow-dot" /> BLOOMINGTON, IN · 39°09' N · 86°32' W</p>
          <nav className="atlas-nav" aria-label="Primary navigation">
            <a href="#/community">ARCHIVE</a>
            <a href="#/">ABOUT</a>
            <a className="atlas-activity-link" href="#/your-activity">YOUR ACTIVITY <span aria-hidden="true">↗</span></a>
          </nav>
        </header>
        <HomeArchiveSection navigate={navigate} />
      </div>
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

function activityName(activity) {
  return { walking: 'Walking', running: 'Running', cycling: 'Cycling' }[activity] || 'Activity unknown';
}

function YourActivityPage({ history, historyError, navigate }) {
  return (
    <main className="activity-page personal-page">
      <header className="page-header">
        <Brand />
        <ActivityNav current={null} navigate={navigate} />
        <a className="submit-link" href="#/your-activity" aria-current="page">YOUR ACTIVITY</a>
      </header>
      <section className="activity-intro personal-intro">
        <p className="eyebrow"><span className="eyebrow-dot" /> YOUR JOURNEYS · SAVED ON THIS DEVICE</p>
        <h1>Your activity</h1>
        <p>Your recently explored journeys and the Bloomington map. No GPS tracking.</p>
      </section>
      <section className="personal-content">
        <div className="personal-history">
          <div className="personal-section-heading">
            <span className="eyebrow">YOUR MAPS & ACTIVITIES</span>
            <h2>Recently explored</h2>
          </div>
          {historyError && <p className="history-error" role="alert">{historyError}</p>}
          {history.length === 0 ? (
            <div className="personal-empty">
              <p>Your journeys will show up here when you explore an activity.</p>
              <div className="personal-start-links">
                {activities.map((item) => (
                  <button
                    key={item.id}
                    style={{
                      '--choice-color': item.color,
                      '--choice-text-color': item.id === 'cycling' ? '#26332c' : '#fff',
                    }}
                    onClick={() => navigate(`/${item.id}`)}
                  >
                    {item.label} <span aria-hidden="true">↗</span>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <ol className="personal-history-list">
              {history.map((entry, index) => {
                const item = activities.find(({ id }) => id === entry.id);
                const story = activityCopy[entry.id];
                return (
                  <li key={`${entry.visitedAt}-${index}`}>
                    <a href={`#/${entry.id}`} onClick={(event) => {
                      event.preventDefault();
                      navigate(`/${entry.id}`);
                    }}>
                      <span
                        className="personal-route-number"
                        style={{
                          backgroundColor: item.color,
                          color: item.id === 'cycling' ? '#26332c' : '#fff',
                        }}
                      >
                        {item.number}
                      </span>
                      <span className="personal-route-copy">
                        <span className="personal-route-date">
                          {new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(entry.visitedAt))}
                        </span>
                        <strong>{item.label}</strong>
                        <span>{story.storyLocation}</span>
                      </span>
                      <span className="personal-route-title">{story.storyTitle}</span>
                      <span className="personal-route-arrow" aria-hidden="true">↗</span>
                    </a>
                  </li>
                );
              })}
            </ol>
          )}
        </div>
        <aside className="personal-map">
          <div className="personal-section-heading">
            <span className="eyebrow">BLOOMINGTON, IN</span>
            <h2>Your map</h2>
          </div>
          <BloomingtonMap />
        </aside>
      </section>
      <footer className="page-footer">
        <span>MADE OF HERE, FOR HERE.</span>
        <Brand />
        <span>39°09' N &nbsp; 86°32' W</span>
      </footer>
    </main>
  );
}

function ActivityPage({ id, activity, navigate }) {
  const [query, setQuery] = useState('');
  const activityDetails = activities.find((item) => item.id === id);
  const activityLabel = activityDetails.label;

  return (
    <main className="activity-page">
      <header className="page-header">
        <Brand />
        <ActivityNav current={id} navigate={navigate} />
        <a className="submit-link" href="mailto:hello@eyesofbloomington.com?subject=Share%20a%20story">SHARE A STORY <span>↗</span></a>
      </header>
      <section className="featured-section">
        <div className="section-heading">
          <span className="eyebrow">THE FEATURED STORY</span>
          <span className="section-index">VOL. 01 — {id.toUpperCase()}</span>
        </div>
        <div className="featured-card" style={{ '--featured-color': activityDetails.color }}>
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
              VIEW FEATURED PAGE <span aria-hidden="true">↗</span>
            </button>
          </div>
          <img
            className="featured-photo"
            src={photo(activity.storyImage, 800)}
            alt={`Scenic image for ${activity.featuredPerson}'s ${activityLabel.toLowerCase()} story`}
          />
        </div>
      </section>
      <section className="archive-section">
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
          <BloomingtonMap />
        </div>
      </section>
      <footer className="page-footer">
        <span>THE GOOD STUFF IS RIGHT HERE.</span>
        <Brand />
        <span>39°09' N &nbsp; 86°32' W</span>
      </footer>
    </main>
  );
}

function BloomingtonMap() {
  return (
    <aside className="map-panel" aria-label="Map of Bloomington, Indiana, with activity locations">
      <div className="map-topline">
        <span>FIELD NOTES, MAPPED</span>
        <span>39°09' N · 86°32' W</span>
      </div>
      <div className="map-art">
        <svg viewBox="0 0 480 340" role="img" aria-label="Illustrated map showing Griffy Lake, Indiana University, and the B-Line Trail">
          <path className="map-water" d="M37 0c-5 42 17 51 9 84s-1 48 22 65 19 39 5 66 8 46 27 62-4 40-3 63h-97V0z" />
          <path className="map-park" d="M143 13l82-2 34 48-20 37-54-12-54 21-25-47zM317 216l89-22 49 34-22 78-97 15-46-50z" />
          <path className="map-park" d="M161 145l38-14 40 33-10 38-42 9-37-28z" />
          <g className="map-roads">
            <path d="M84 21l355 290M103 327L392 19M55 150l402 19M129 10l21 330M298 0l-51 340M75 248l371-92M186 8l86 329M433 40L93 303" />
            <path d="M91 96l331 145M122 201l278-168M73 287l300-251M48 182l369 97" />
          </g>
          <g className="map-trail"><path d="M75 254c50-46 97 0 136-35s76-18 96 10 69 14 114-41" /></g>
          <g className="map-labels">
            <text x="284" y="185">DOWNTOWN</text>
            <text x="188" y="183">IU CAMPUS</text>
            <text x="57" y="125" transform="rotate(-74 57 125)">GRIFFY LAKE</text>
            <text x="332" y="276">B-LINE TRAIL</text>
            <text x="120" y="66">W. 17TH ST</text>
          </g>
          <g className="map-pin" transform="translate(201 159)">
            <circle r="13" /><circle r="4" />
          </g>
          <g className="map-pin map-pin--second" transform="translate(341 231)">
            <circle r="13" /><circle r="4" />
          </g>
          <g className="map-pin map-pin--third" transform="translate(109 243)">
            <circle r="13" /><circle r="4" />
          </g>
          <g className="map-compass" transform="translate(441 45)">
            <text x="0" y="-8">N</text><path d="M0 0l-5 12 5-3 5 3z" />
          </g>
        </svg>
      </div>
      <div className="map-legend"><span><i /> COMMUNITY STORIES</span><span>+ OPEN MAP</span></div>
    </aside>
  );
}

export default App;
