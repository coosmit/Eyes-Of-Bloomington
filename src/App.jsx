import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import './App.css';

const ArcGISCommunityMap = lazy(() => import('./community/ArcGISCommunityMap'));

const activities = [
  { id: 'walking', label: 'Walking', icon: '↗', number: '01', color: '#4E5894' },
  { id: 'running', label: 'Running', icon: '↗', number: '02', color: '#E76D6F' },
  { id: 'cycling', label: 'Biking', icon: '↗', number: '03', color: '#F0D95E' },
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
    storyImage: 'photo-1472396961693-142e6e269027',
    videoUrl: '/Videos/Tracy%20Walk%20Journey.mp4',
    storyTime: 32,
    archiveTitle: 'Footnotes',
    archives: [
      ['A little more lake, a little less hurry', 'Maya Chen', 'Lake Monroe · 3.1 mi', 'photo-1470252649378-9c29740c9fa8', 'Apr 18'],
      ['My neighborhood, before the world wakes up', 'James W.', 'Prospect Hill · 1.8 mi', 'photo-1441974231531-c6227db76b6e', 'Apr 14'],
      ['The quiet side of campus', 'Olivia Rios', 'IU Campus · 2.2 mi', 'photo-1500534623283-312aade485b7', 'Apr 09'],
      ['A trail worth getting rained on for', 'Theo Martin', 'Griffy Lake · 4.5 mi', 'photo-1448375240586-882707db888b', 'Apr 02'],
    ],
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
    storyTime: 28,
    archiveTitle: 'Spoke & word',
    archives: [
      ['Gravel, golden hour, no destination', 'Riley Foster', 'Wapehani · 12.4 mi', 'photo-1511994298241-608e28f14fde', 'Apr 20'],
      ['Coffee by way of the creek', 'Priya Shah', 'B-Line Trail · 6.2 mi', 'photo-1541625602330-2277a4c46182', 'Apr 16'],
      ['The back roads to Beanblossom', 'Ethan Cole', 'West Bloomington · 15 mi', 'photo-1485965120184-e220f721d03e', 'Apr 08'],
      ['One more loop around the lake', 'Morgan Lee', 'Lake Monroe · 10.1 mi', 'photo-1507035895480-2b3156c31fc8', 'Apr 01'],
    ],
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
    storyTime: 35,
    archiveTitle: 'The running log',
    archives: [
      ['A loop for clearing your head', 'Jamie Park', 'Griffy Lake · 3.8 mi', 'photo-1552674605-db6ffd4facb5', 'Apr 19'],
      ['Campus, before the crowds', 'Chris Nguyen', 'IU Campus · 2.5 mi', 'photo-1502904550040-7534597429ae', 'Apr 12'],
      ['My first 10K (and definitely not last)', 'Devin Brooks', 'B-Line Trail · 6.2 mi', 'photo-1461896836934-ffe607ba8211', 'Apr 06'],
      ['Hill repeats with a view', 'Alex Morgan', 'Leonard Springs · 4.1 mi', 'photo-1464822759023-fed622ff2c3b', 'Mar 29'],
    ],
  },
};

const archiveDisplayMessages = [
  'NEW JOURNEY / WALKING',
  'MEMORY ADDED / DOWNTOWN',
  'NEW JOURNEY / CYCLING',
  'PERSPECTIVE OVERLAP / KIRKWOOD',
  'NEW JOURNEY / RUNNING',
  'MEMORY ADDED / CAMPUS',
];

const communityArchiveEntries = [
  { id: 'walking', title: "Tracy's Past", person: 'Tracy', distance: 3.84, location: 'Tracy’s walk', image: '/Photos/Tracy%20Walk/IMG_0463.JPG', description: 'A quiet Bloomington walk through familiar streets.' },
  { id: 'walking', title: 'Lake Monroe Morning', person: 'Maya Chen', distance: 3.1, location: 'Lake Monroe', image: 'https://images.unsplash.com/photo-1470252649378-9c29740c9fa8?auto=format&fit=crop&w=700&q=85', description: 'A little more lake, a little less hurry.' },
  { id: 'running', title: "Runner's Circle", person: 'Oliver', distance: 2.33, location: 'Runner’s route', image: 'https://images.unsplash.com/photo-1552674605-db6ffd4facb5?auto=format&fit=crop&w=700&q=85', description: 'Easy miles that turn into something else.' },
  { id: 'running', title: 'Hill repeats with a view', person: 'Alex Morgan', distance: 4.1, location: 'Leonard Springs', image: 'https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?auto=format&fit=crop&w=700&q=85', description: 'A hilly loop with a long view.' },
  { id: 'cycling', title: 'My Beautiful Commute', person: 'Don', distance: 7.54, location: 'My Beautiful Commute', image: 'https://images.unsplash.com/photo-1517649763962-0c623066013b?auto=format&fit=crop&w=700&q=85', description: 'A familiar road and the good kind of tired.' },
  { id: 'cycling', title: 'Coffee by way of the creek', person: 'Priya Shah', distance: 6.2, location: 'B-Line Trail', image: 'https://images.unsplash.com/photo-1541625602330-2277a4c46182?auto=format&fit=crop&w=700&q=85', description: 'Coffee, creek, and a quiet trail.' },
];

const activityHistoryKey = 'eyes-of-bloomington:activity-history';

const walkerPhotoNames = [
  'IMG_0463.JPG', 'IMG_0464.JPG', 'IMG_0465.JPG', 'IMG_0466.JPG',
  'IMG_0467.JPG', 'IMG_0468.JPG', 'IMG_0469.JPG', 'IMG_0470.JPG',
  'IMG_0472.JPG', 'IMG_0473.JPG', 'IMG_0474.JPG', 'IMG_0475.JPG',
  'IMG_0477.JPG', 'IMG_0478.JPG', 'IMG_0479.JPG', 'IMG_0480.jpg',
  'IMG_0481.jpg', 'IMG_0483.JPG', 'IMG_0484.JPG', 'IMG_0485.JPG',
  'IMG_0486.JPG', 'IMG_0487.JPG', 'IMG_0488.JPG', 'IMG_0489.JPG',
  'IMG_0490.JPG', 'IMG_0491.JPG', 'IMG_0495.JPG', 'IMG_0496.JPG',
  'IMG_0497.JPG', 'IMG_0498.JPG', 'IMG_0499.JPG', 'IMG_0500.JPG',
  'IMG_0501.JPG', 'IMG_0502.JPG', 'IMG_0503.JPG', 'IMG_0504.JPG',
];

const walkingCaptureSeconds = {
  'IMG_0463.JPG': 0,
  'IMG_0464.JPG': 10,
  'IMG_0465.JPG': 278,
  'IMG_0466.JPG': 578,
  'IMG_0467.JPG': 676,
  'IMG_0468.JPG': 966,
  'IMG_0469.JPG': 1045,
  'IMG_0470.JPG': 1105,
  'IMG_0472.JPG': 1178,
  'IMG_0473.JPG': 1400,
  'IMG_0474.JPG': 1516,
  'IMG_0475.JPG': 1750,
  'IMG_0477.JPG': 1994,
  'IMG_0478.JPG': 2103,
  'IMG_0479.JPG': 2151,
  'IMG_0483.JPG': 2256,
  'IMG_0484.JPG': 2331,
  'IMG_0485.JPG': 2615,
  'IMG_0486.JPG': 2813,
  'IMG_0487.JPG': 2876,
  'IMG_0488.JPG': 2920,
  'IMG_0489.JPG': 3029,
  'IMG_0490.JPG': 3210,
  'IMG_0491.JPG': 3259,
  'IMG_0495.JPG': 3706,
  'IMG_0496.JPG': 3894,
  'IMG_0497.JPG': 3900,
  'IMG_0498.JPG': 4126,
  'IMG_0499.JPG': 4288,
  'IMG_0500.JPG': 4359,
  'IMG_0501.JPG': 4415,
  'IMG_0502.JPG': 4533,
  'IMG_0503.JPG': 4703,
  'IMG_0504.JPG': 4778,
};
const walkingCaptureMinimum = 0;
const walkingCaptureMaximum = 4778;
const walkingVideoDuration = 421.803;

const moments = walkerPhotoNames.map((filename, index) => {
  const fallbackRatio = index / (walkerPhotoNames.length - 1);
  const captureSeconds = walkingCaptureSeconds[filename];
  const atRatio = captureSeconds == null
    ? fallbackRatio
    : (captureSeconds - walkingCaptureMinimum) / (walkingCaptureMaximum - walkingCaptureMinimum);
  const photoNumber = String(index + 1).padStart(2, '0');
  return {
    at: atRatio,
    atRatio,
    time: '0:00',
    title: `Tracy's walk · Photo ${photoNumber}`,
    detail: `Walker photograph ${filename}`,
    description: 'A moment from Tracy’s Bloomington walking journey.',
    image: `/Photos/Tracy%20Walk/${encodeURIComponent(filename)}`,
  };
});

function photo(id, width = 900) {
  return `https://images.unsplash.com/${id}?auto=format&fit=crop&w=${width}&q=85`;
}

function formatVideoTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const totalSeconds = Math.floor(seconds);
  const minutes = Math.floor(totalSeconds / 60);
  const remainingSeconds = String(totalSeconds % 60).padStart(2, '0');
  return `${minutes}:${remainingSeconds}`;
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

  if (parts[0] === 'community') {
    return <CommunityArchivePage navigate={navigate} />;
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
    return <StoryPage key={parts[0]} id={parts[0]} activity={activity} onBack={() => navigate(`/${parts[0]}`)} />;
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
  const [messageIndex, setMessageIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [flipKey, setFlipKey] = useState(0);

  useEffect(() => {
    if (paused) return undefined;
    const interval = window.setInterval(() => {
      setMessageIndex((current) => (current + 1) % archiveDisplayMessages.length);
      setFlipKey((current) => current + 1);
    }, 8000);
    return () => window.clearInterval(interval);
  }, [paused]);

  const message = archiveDisplayMessages[messageIndex];
  const tileCount = 30;
  const paddedText = message.padEnd(tileCount, ' ');

  return (
    <button
      type="button"
      className="archive-flap"
      onClick={() => navigate('/community')}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      aria-label={`From the archive: ${message}`}
    >
      <div className="archive-flap-track" key={flipKey}>
        {paddedText.split('').map((character, index) => (
          <span
            className="archive-flap-tile"
            key={`${index}-${character}`}
            style={{ '--flap-delay': `${index * 38}ms` }}
          >
            <span className="archive-flap-glyph">{character === ' ' ? '\u00a0' : character}</span>
            <span className="archive-flap-upper" aria-hidden="true" />
            <span className="archive-flap-lower" aria-hidden="true" />
          </span>
        ))}
      </div>
    </button>
  );
}

function CartographicHero() {
  return (
    <div className="atlas-hero-map" aria-label="Bloomington movement routes">
      <svg viewBox="0 0 620 360" role="img" aria-hidden="true" preserveAspectRatio="xMaxYMid meet">
        <path className="atlas-route atlas-route--walking" d="M620 90H220" />
        <path className="atlas-route atlas-route--running" d="M620 180H220" />
        <path className="atlas-route atlas-route--cycling" d="M620 270H220" />
      </svg>
    </div>
  );
}

function ActivityCard({ activity, navigate }) {
  const images = {
    walking: '/Photos/Tracy%20Walk/Pictures_for_buttons/Walking_button',
    running: '/Photos/Tracy%20Walk/Pictures_for_buttons/running_button',
    cycling: '/Photos/Tracy%20Walk/Pictures_for_buttons/cycling_button',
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
          <p>Perspective Overlap</p>
          <span>From the Archive</span>
          <div className="atlas-archive-indicators" aria-hidden="true">
            {activities.map((activity) => (
              <span key={activity.id} style={{ backgroundColor: activity.color }} />
            ))}
          </div>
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
      <header className="home-header atlas-header">
        <Brand onClick={(event) => event.preventDefault()} />
        <p className="atlas-location"><span className="eyebrow-dot" /> BLOOMINGTON, IN · 39°09' N · 86°32' W</p>
        <nav className="atlas-nav" aria-label="Primary navigation">
          <a href="#/community">ARCHIVE</a>
          <a href="#/">ABOUT</a>
          <a className="atlas-activity-link" href="#/your-activity">YOUR ACTIVITY <span aria-hidden="true">↗</span></a>
        </nav>
      </header>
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
      <HomeArchiveSection navigate={navigate} />
    </main>
  );
}

function CommunityArchivePage({ navigate }) {
  const [selectedActivities, setSelectedActivities] = useState(['walking', 'running', 'cycling']);
  const [distanceFilter, setDistanceFilter] = useState('all');
  const [showPictures, setShowPictures] = useState(true);
  const [basemapChoice, setBasemapChoice] = useState('original');
  const [search, setSearch] = useState('');

  const filteredEntries = communityArchiveEntries.filter((entry) => {
    const activityMatches = selectedActivities.includes(entry.id);
    const distanceMatches = distanceFilter === 'all'
      || (distanceFilter === 'short' && entry.distance < 4)
      || (distanceFilter === 'medium' && entry.distance >= 4 && entry.distance < 7)
      || (distanceFilter === 'long' && entry.distance >= 7);
    const searchMatches = `${entry.title} ${entry.person} ${entry.location} ${entry.description}`
      .toLowerCase().includes(search.toLowerCase());
    return activityMatches && distanceMatches && searchMatches;
  });

  return (
    <main className="community-page">
      <header className="community-header">
        <Brand onClick={(event) => { event.preventDefault(); navigate('/'); }} />
        <div className="community-title">
          <h1>Community Archive</h1>
          <span>BLOOMINGTON, IN</span>
        </div>
        <button className="community-activity-link" onClick={() => navigate('/your-activity')}>YOUR ACTIVITY <span aria-hidden="true">↗</span></button>
      </header>
      <div className="community-layout">
        <aside className="community-controls">
          <div className="community-basemap-control">
            <label htmlFor="community-basemap">MAP APPEARANCE</label>
            <select id="community-basemap" value={basemapChoice} onChange={(event) => setBasemapChoice(event.target.value)}>
              <option value="original">Original</option>
              <option value="topographic">Topographic</option>
              <option value="imagery">Imagery Hybrid</option>
            </select>
          </div>
          <label className="community-search">
            <span>SEARCH</span>
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Place, person, route..." />
          </label>
          <fieldset>
            <legend>ACTIVITY</legend>
            {['all', 'walking', 'running', 'cycling'].map((id) => (
              <button
                key={id}
                className={id === 'all' ? (selectedActivities.length === 3 ? 'is-active' : '') : (selectedActivities.includes(id) ? 'is-active' : '')}
                style={id !== 'all' && selectedActivities.includes(id) ? {
                  '--filter-active': id === 'walking' ? '#4E5894' : id === 'running' ? '#E76D6F' : '#E2D489',
                  '--filter-text': id === 'cycling' ? '#26332c' : '#fff',
                } : undefined}
                onClick={() => {
                  if (id === 'all') {
                    setSelectedActivities(['walking', 'running', 'cycling']);
                  } else {
                    setSelectedActivities((current) => current.includes(id)
                      ? current.filter((activity) => activity !== id)
                      : [...current, id]);
                  }
                }}
              >
                {id === 'all' ? 'All' : id}
              </button>
            ))}
          </fieldset>
          <fieldset>
            <legend>DISTANCE</legend>
            {['all', 'short', 'medium', 'long'].map((id) => (
              <button key={id} className={distanceFilter === id ? 'is-active' : ''} onClick={() => setDistanceFilter(id)}>
                {id === 'all' ? 'All' : id === 'short' ? 'Under 4 mi' : id === 'medium' ? '4–7 mi' : '7+ mi'}
              </button>
            ))}
          </fieldset>
          <label className="community-picture-toggle">
            <span>PHOTOS</span>
            <input type="checkbox" checked={showPictures} onChange={(event) => setShowPictures(event.target.checked)} />
          </label>
        </aside>
        <section className="community-map-section">
          <div className="community-map" aria-label="Community route map">
            <Suspense fallback={<div className="arcgis-map-loading">Loading community map…</div>}>
              <ArcGISCommunityMap
                selectedActivities={selectedActivities}
                showPictures={showPictures}
                basemapChoice={basemapChoice}
                onBasemapChoice={setBasemapChoice}
              />
            </Suspense>
          </div>
          <div className="community-results">
            {filteredEntries.map((entry) => (
              <article className="community-card" key={`${entry.title}-${entry.person}`}>
                {showPictures && <img src={entry.image} alt="" />}
                <div>
                  <span className={`community-card-accent community-card-accent--${entry.id}`} />
                  <strong>{entry.title}</strong>
                  <small>{entry.person} · {entry.location} · {entry.distance} mi</small>
                </div>
              </article>
            ))}
          </div>
        </section>
      </div>
    </main>
  );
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
  const visibleArchives = useMemo(() => activity.archives.filter((item) =>
    item.slice(0, 3).join(' ').toLowerCase().includes(query.toLowerCase()),
  ), [activity, query]);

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
            {visibleArchives.length > 0 ? visibleArchives.map((item, index) => (
              <article className="archive-card" key={item[0]}>
                <span className="archive-number">0{index + 1}</span>
                <img src={photo(item[3], 500)} alt="" />
                <div className="archive-card-copy">
                  <h3>{item[0]}</h3>
                  <p>{item[1]} <span>·</span> {item[2]}</p>
                </div>
                <span className="archive-date">{item[4]}</span>
                <span className="archive-card-arrow" aria-hidden="true">↗</span>
              </article>
            )) : (
              <p className="empty-search">No stories match that search. Try another place or name.</p>
            )}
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

function StoryPage({ id, activity, onBack }) {
  const videoRef = useRef(null);
  const [playing, setPlaying] = useState(true);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(activity.storyTime || 0);
  const [selectedMoment, setSelectedMoment] = useState(null);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return undefined;
    const updateProgress = () => setProgress(video.currentTime);
    video.addEventListener('timeupdate', updateProgress);
    return () => video.removeEventListener('timeupdate', updateProgress);
  }, []);

  const updateDuration = (video) => {
    if (Number.isFinite(video.duration) && video.duration > 0) {
      setDuration(video.duration);
    }
  };

  const progressPercent = duration > 0
    ? Math.min(Math.max((progress / duration) * 100, 0), 100)
    : 0;

  const togglePlay = async () => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      try {
        await video.play();
        setPlaying(true);
        setSelectedMoment(null);
      } catch {
        setPlaying(false);
      }
    } else {
      video.pause();
      setPlaying(false);
    }
  };

  const showMoment = (moment) => {
    const video = videoRef.current;
    const seekTime = moment.atRatio * (duration > 0 ? duration : walkingVideoDuration);
    if (video) {
      video.pause();
      video.currentTime = seekTime;
    }
    setProgress(seekTime);
    setPlaying(false);
    setSelectedMoment(moment);
  };

  const closeMoment = async () => {
    setSelectedMoment(null);
    const video = videoRef.current;
    if (video && video.paused) {
      try {
        await video.play();
        setPlaying(true);
      } catch {
        setPlaying(false);
      }
    }
  };

  const activityColor = activities.find((item) => item.id === id)?.color || '#26332c';
  const activityTextColor = id === 'cycling' ? '#26332c' : '#fff';

  return (
    <main
      className="story-page"
      style={{
        '--activity-color': activityColor,
        '--activity-text-color': activityTextColor,
      }}
    >
      <header className="story-header">
        <button className="back-link" onClick={onBack}><span aria-hidden="true">←</span> BACK TO STORIES</button>
        <Brand light onClick={onBack} />
        <span className="story-header-label">EYES OF BLOOMINGTON / {activity.storyLocation.split(' · ')[0].toUpperCase()}</span>
      </header>
      <section className="journey">
        <video
          ref={videoRef}
          className="journey-video"
          src={activity.videoUrl || 'https://videos.pexels.com/video-files/3195394/3195394-hd_1920_1080_25fps.mp4'}
          poster={photo(activity.storyImage, 1920)}
          autoPlay
          muted
          playsInline
          onClick={togglePlay}
          onLoadedMetadata={(event) => {
            event.currentTarget.playbackRate = 1.5;
            updateDuration(event.currentTarget);
          }}
          onDurationChange={(event) => updateDuration(event.currentTarget)}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          aria-label={`Journey video: ${activity.storyTitle}`}
        />
        {!playing && (
          <button className="journey-play" onClick={togglePlay} aria-label="Play journey video">
            <span className="play-icon" aria-hidden="true" />
          </button>
        )}
        <aside className="journey-photo-list" aria-label="Walking photo moments">
          <div className="journey-photo-list-header">
            <span>PHOTO MOMENTS</span>
            <span>{moments.length}</span>
          </div>
          <div className="journey-photo-list-scroll">
            {moments.map((moment, index) => {
              const seekTime = moment.atRatio * (duration > 0 ? duration : walkingVideoDuration);
              const positionedMoment = { ...moment, at: seekTime, time: formatVideoTime(seekTime) };
              return (
                <button
                  key={moment.atRatio}
                  className={`journey-photo-item${selectedMoment?.at === seekTime ? ' is-selected' : ''}`}
                  onClick={() => showMoment(positionedMoment)}
                >
                  <span className="journey-photo-marker" aria-hidden="true" />
                  <img src={moment.image} alt="" />
                  <span className="journey-photo-copy">
                    <strong>{String(index + 1).padStart(2, '0')} · {positionedMoment.time}</strong>
                    <small>{moment.detail}</small>
                  </span>
                </button>
              );
            })}
          </div>
        </aside>
        <div className="journey-bottom">
          <div
            className="timeline"
          >
            <span className="timeline-base" />
            <span className="timeline-progress" style={{ width: `${progressPercent}%` }} />
            <span className="timeline-marker timeline-marker--static" style={{ left: '100%' }} aria-hidden="true"><span /></span>
          </div>
          <span className="control-time">{`${formatVideoTime(progress)} / ${formatVideoTime(duration)}`}</span>
          <button className={`control-play${playing ? ' is-paused' : ' is-playing'}`} onClick={togglePlay} aria-label={playing ? 'Pause video' : 'Play video'}>
            {playing ? <span className="pause-icon" aria-hidden="true"><i /><i /></span> : <span className="play-icon" aria-hidden="true" />}
          </button>
        </div>
      </section>
    </main>
  );
}

export default App;
