import ActivitySymbol from './ActivitySymbol';
import Arrow from './Arrow';
import assets from './caseStudyAssets.json';
import './AboutPage.css';

const directory = [
  { number: '01', title: 'Explore a Journey', path: '/walking', icon: 'walking', description: 'Experience Bloomington through recorded walking, running, and cycling journeys, accompanied by interactive maps, photographs, and video.' },
  { number: '02', title: 'Discover the Archive', path: '/community', icon: 'archive', description: 'Explore individual journeys and the growing collection of personal perspectives throughout Bloomington.' },
  { number: '03', title: 'Movement View', path: '/community/explorer?view=movement', icon: 'movement', description: 'Reimagine Bloomington through collective movement, revealing shared corridors, movement density, and overlapping journeys.' },
  { number: '04', title: 'Trace', path: '/trace', icon: 'trace', description: 'Explore proposed Trace Marker locations and connect physical places to recorded journeys.', note: 'Demonstration locations are not confirmed installations.' },
  { number: '05', title: 'Connections', path: '/connections', icon: 'connections', description: 'Explore ways to connect the digital atlas with the Field Guide and external activity platforms.', note: 'Connections and synchronization are simulated.' },
  { number: '06', title: 'Import a Journey', path: '/import', icon: 'import', description: 'Contribute your own recorded movements and personal experiences to the atlas.', note: 'Imports and contributions stay on this device.' },
  { number: '07', title: 'My Activity', path: '/your-activity', icon: 'activity', description: 'Revisit previously explored journeys and view your personal collection.', note: 'Your activity is stored in this browser.' },
];

function routeArtwork() {
  const routes = ['walking', 'running', 'cycling'].map((activity) => ({
    activity,
    paths: assets.journeys[activity].route.geojson.features.flatMap(({ geometry }) => {
      if (geometry.type === 'LineString') return [geometry.coordinates];
      return geometry.type === 'MultiLineString' ? geometry.coordinates : [];
    }),
  }));
  const points = routes.flatMap((route) => route.paths.flat());
  const latitude = points.reduce((sum, point) => sum + point[1], 0) / points.length;
  const longitudeScale = Math.cos(latitude * Math.PI / 180);
  const xs = points.map(([longitude]) => longitude * longitudeScale);
  const ys = points.map(([, lat]) => lat);
  const xmin = Math.min(...xs);
  const xmax = Math.max(...xs);
  const ymin = Math.min(...ys);
  const ymax = Math.max(...ys);
  const scale = Math.min(520 / (xmax - xmin), 300 / (ymax - ymin));
  const offsetX = (620 - (xmax - xmin) * scale) / 2;
  const offsetY = (400 - (ymax - ymin) * scale) / 2;
  return routes.map(({ activity, paths }) => ({
    activity,
    paths: paths.map((path) => path.map(([longitude, lat], index) =>
      `${index ? 'L' : 'M'}${(offsetX + (longitude * longitudeScale - xmin) * scale).toFixed(1)} ${(offsetY + (ymax - lat) * scale).toFixed(1)}`).join(' ')),
  }));
}

const artwork = routeArtwork();

function DirectoryIcon({ icon }) {
  if (icon === 'walking') return <ActivitySymbol activity="walking" className="about-directory-symbol" />;
  const paths = {
    archive: <><path d="M4 8h20v16H4zM8 4h12M9 13h10M9 17h10" /></>,
    movement: <><path d="M3 19h8V9h7v10h7M3 12h5M21 7v7" /><circle cx="11" cy="19" r="2" /><circle cx="18" cy="9" r="2" /></>,
    connections: <><circle cx="7" cy="14" r="3" /><circle cx="21" cy="7" r="3" /><circle cx="21" cy="21" r="3" /><path d="M10 13l8-5M10 15l8 5" /></>,
    trace: <><circle cx="7" cy="19" r="3" /><circle cx="21" cy="7" r="3" /><path d="m9.5 17 9-8M12 7h6v6" /></>,
    import: <><path d="M14 4v14M9 9l5-5 5 5M5 19v5h18v-5" /></>,
    activity: <><circle cx="14" cy="14" r="10" /><path d="M14 8v6l4 3" /></>,
  };
  return <svg className="about-directory-symbol" viewBox="0 0 28 28" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true" focusable="false">{paths[icon]}</svg>;
}

export default function AboutPage({ header, navigate }) {
  const follow = (event, path) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    navigate(path);
  };
  return (
    <main className="about-page">
      {header}
      <section className="about-intro" aria-labelledby="about-title">
        <div className="about-intro-copy">
          <p className="about-kicker">01 / AN EXPLORATION OF PLACE</p>
          <h1 id="about-title">ONE CITY.<br />MANY PERSPECTIVES.</h1>
          <p>An evolving atlas of movement, memory, and personal experience.</p>
        </div>
        <div className="about-route-art" aria-hidden="true">
          <div className="about-art-top"><span>FIELD NOTES / BLOOMINGTON</span><span>39°09' N · 86°32' W</span></div>
          <svg viewBox="0 0 620 400" focusable="false">
            {artwork.map(({ activity, paths }) => paths.map((path, index) => (
              <path className={`about-art-route about-art-route--${activity}`} key={`${activity}-${index}`} d={path} pathLength="1" />
            )))}
          </svg>
          <div className="about-art-bottom">
            <span>THREE JOURNEYS / ONE CITY</span>
            <div>{['walking', 'running', 'cycling'].map((activity) => <ActivitySymbol key={activity} activity={activity} className="about-art-symbol" />)}</div>
          </div>
        </div>
      </section>

      <section className="about-project about-section" aria-labelledby="about-project-title">
        <div className="about-section-heading"><p className="about-kicker">02 / THE PROJECT</p><h2 id="about-project-title">A city is more<br />than a map<span>.</span></h2></div>
        <div className="about-project-copy">
          <p>Eyes of Bloomington is an exploration of how movement, memory, and personal experience shape our understanding of place.</p>
          <p>Through a series of participant-led journeys, the project investigates how different people experience the same city. Recorded routes, photographs, and observations reveal alternative perspectives of Bloomington, extending beyond the limitations of a conventional map.</p>
          <p>The digital atlas expands upon this investigation, inviting visitors to explore the journeys of others, discover connections between individual experiences, and contribute their own understanding of the city.</p>
        </div>
      </section>

      <section className="about-explore about-section" aria-labelledby="about-explore-title">
        <div className="about-explore-heading"><div><p className="about-kicker">03 / A GUIDE TO THE ATLAS</p><h2 id="about-explore-title">How to explore<span>.</span></h2></div><p>Choose a starting point.<br />Find your own way through.</p></div>
        <div className="about-directory">
          {directory.map((entry) => (
            <a className="about-directory-row" key={entry.number} href={`#${entry.path}`} onClick={(event) => follow(event, entry.path)}>
              <span className="about-directory-number">{entry.number} /</span>
              <DirectoryIcon icon={entry.icon} />
              <span className="about-directory-title">{entry.title}</span>
              <span className="about-directory-description">{entry.description}{entry.note && <small>{entry.note}</small>}</span>
              <span className="about-directory-arrow"><Arrow /></span>
            </a>
          ))}
        </div>
      </section>

      <section className="about-closing" aria-labelledby="about-closing-title">
        <div className="about-closing-inner">
          <p className="about-kicker">04 / YOUR PERSPECTIVE</p>
          <h2 id="about-closing-title">HOW DO YOU SEE<br />BLOOMINGTON?</h2>
          <p>Every journey contributes another perspective. The atlas grows with each individual experience.</p>
          <div className="about-actions"><a href="#/community" onClick={(event) => follow(event, '/community')}>Explore the Archive <Arrow /></a><a href="#/import" onClick={(event) => follow(event, '/import')}>Add Your Journey <Arrow /></a></div>
        </div>
      </section>
      <footer className="about-footer"><strong>Eyes of Bloomington</strong><span>Designed and researched by Cooper Smith</span><span>Indiana University — 2026</span></footer>
    </main>
  );
}
