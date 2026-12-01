import { useCallback, useState } from 'react';
import { CASE_STUDIES } from './journeys';
import ActivitySymbol from './ActivitySymbol';
import Arrow from './Arrow';
import { AuthorizationModal, FieldGuide, formatSync, PlatformPanel } from './ConnectionComponents';
import { CONNECTIONS_KEY, readConnectionState } from './connectionStorage';
import './ConnectionsPage.css';

const journeys = Object.entries(CASE_STUDIES).map(([id, journey]) => ({ id, ...journey }));
const platforms = [
  { id: 'strava', name: 'Strava', description: 'Bring recorded routes and journeys into your personal atlas.' },
  { id: 'garmin', name: 'Garmin Connect', description: 'Keep your recorded movements and places together.' },
];
const preferences = [
  { id: 'importJourneys', label: 'Automatically import new journeys', detail: 'A future connection could bring new recordings into your private collection.' },
  { id: 'guideToActivity', label: 'Sync Field Guide journeys to Your Activity', detail: 'A future Field Guide could add its journeys to your personal atlas.' },
  { id: 'archiveToGuide', label: 'Sync selected archive journeys to the Field Guide', detail: 'A future connection could keep your selected journeys available on the guide.' },
  { id: 'importPhotos', label: 'Automatically import photographs when available', detail: 'A future connection could include photographs with recorded journeys.' },
];

export default function ConnectionsPage({ Brand }) {
  const [storage] = useState(readConnectionState);
  const [data, setData] = useState(storage.data);
  const [error, setError] = useState(storage.error);
  const [authorization, setAuthorization] = useState(null);
  const cancelAuthorization = useCallback(() => setAuthorization(null), []);

  function commit(next) {
    if (storage.locked) return false;
    try {
      localStorage.setItem(CONNECTIONS_KEY, JSON.stringify(next));
      setData(next);
      setError('');
      return true;
    } catch (saveError) {
      console.error('Unable to save connection settings.', saveError);
      setError('Connection changes could not be saved in this browser. Please try again.');
      return false;
    }
  }
  function entry(message, activity = null, at = new Date().toISOString()) {
    return { id: crypto.randomUUID(), message, activity, at };
  }
  function updateGuide(changes, updates = []) {
    return commit({ ...data, guide: { ...data.guide, ...changes }, log: [...updates, ...data.log].slice(0, 50) });
  }
  function syncGuide() {
    const at = new Date().toISOString();
    const selected = journeys.filter((journey) => data.guide.selected.includes(journey.id));
    const updates = selected.length
      ? selected.map((journey) => entry(`${journey.title} transferred to Field Guide (simulated).`, journey.activity, at))
      : [entry('Field Guide synchronized with no journeys selected (simulated).', null, at)];
    updateGuide({ stored: selected.map((journey) => journey.id), lastSync: at }, updates);
  }
  function updatePlatform(id, changes, message) {
    const at = new Date().toISOString();
    return commit({ ...data, platforms: { ...data.platforms, [id]: { ...data.platforms[id], ...changes(at) } }, log: [entry(message, null, at), ...data.log].slice(0, 50) });
  }
  const activePlatform = platforms.find((platform) => platform.id === authorization);

  return <main className="connections-page">
    <header className="page-header connections-header"><Brand /><nav aria-label="Connections navigation"><a href="#/connections" aria-current="page">CONNECTIONS</a><a href="#/import">＋ IMPORT A JOURNEY</a><a href="#/your-activity">YOUR ACTIVITY <Arrow /></a></nav></header>
    <div className="connections-content">
      <div className="connections-intro"><p className="connection-kicker">YOUR CONNECTED ECOSYSTEM</p><h1>Stay connected.</h1><p>Bring your journeys together, wherever they begin.</p><span className="connection-prototype">PROTOTYPE / ALL CONNECTIONS &amp; SYNCS ARE SIMULATED</span></div>
      {error && !authorization && <p className="connection-error" role="alert">{error}</p>}
      <FieldGuide guide={data.guide} journeys={journeys} disabled={storage.locked}
        onConnect={() => updateGuide({ connected: true }, [entry('Field Guide connected (simulated).')])}
        onDisconnect={() => updateGuide({ connected: false }, [entry('Field Guide disconnected (simulated).')])}
        onToggle={(id) => updateGuide({ selected: data.guide.selected.includes(id) ? data.guide.selected.filter((item) => item !== id) : [...data.guide.selected, id] })}
        onSync={syncGuide} />

      <section className="connections-section" aria-labelledby="platforms-title">
        <div className="connection-section-heading"><div><p className="connection-kicker">02 / OTHER STARTING POINTS</p><h2 id="platforms-title">Connected platforms<span className="connection-period">.</span></h2></div><p>Follow a journey from its first recording to the atlas. These connections are concepts only.</p></div>
        <div className="platform-list">{platforms.map((platform) => <PlatformPanel key={platform.id} {...platform} platform={data.platforms[platform.id]} disabled={storage.locked}
          onConnect={() => setAuthorization(platform.id)}
          onDisconnect={() => updatePlatform(platform.id, () => ({ connected: false }), `${platform.name} disconnected (simulated).`)}
          onSync={() => updatePlatform(platform.id, (at) => ({ lastSync: at }), `${platform.name} synchronized (simulated; no journeys imported).`)} />)}</div>
      </section>

      <section className="connections-section preferences-section" aria-labelledby="preferences-title">
        <div className="connection-section-heading"><div><p className="connection-kicker">03 / MAKE IT YOURS</p><h2 id="preferences-title">Synchronization preferences<span className="connection-period">.</span></h2></div><p>Preferences are saved here as a concept; no automatic transfer or import takes place.</p></div>
        <div className="preference-list">{preferences.map((preference) => <label className="preference-row" key={preference.id}><span><strong>{preference.label}</strong><small>{preference.detail}</small></span><input type="checkbox" role="switch" checked={data.preferences[preference.id]} disabled={storage.locked} onChange={(event) => commit({ ...data, preferences: { ...data.preferences, [preference.id]: event.target.checked } })} /><span className="preference-switch" aria-hidden="true" /></label>)}</div>
        <p className="connection-privacy">Journeys would be private by default. Sharing remains a separate, intentional step in <a href="#/import">Import a Journey <Arrow /></a>.</p>
      </section>

      <section className="connections-section" aria-labelledby="sync-activity-title">
        <div className="connection-section-heading"><div><p className="connection-kicker">04 / A RECORD OF CONNECTION</p><h2 id="sync-activity-title">Recent synchronization activity<span className="connection-period">.</span></h2></div><p>Simulated activity stored only in this browser.</p></div>
        {data.log.length === 0 ? <p className="connection-empty">Your simulated connection and synchronization activity will appear here.</p> : <ol className="connection-log">{data.log.map((item) => <li key={item.id}><span className="connection-log-icon">{item.activity ? <ActivitySymbol activity={item.activity} className="connection-symbol" /> : <Arrow />}</span><span>{item.message}</span><time dateTime={item.at}>{formatSync(item.at)}</time></li>)}</ol>}
      </section>
    </div>
    <footer className="connections-footer"><span>AN ATLAS OF PERSONAL MOVEMENT</span><Brand /><span>BLOOMINGTON, IN · 39°09' N · 86°32' W</span></footer>
    {activePlatform && <AuthorizationModal name={activePlatform.name} error={error} disabled={storage.locked} onCancel={cancelAuthorization} onConfirm={() => {
      if (updatePlatform(activePlatform.id, () => ({ connected: true }), `${activePlatform.name} connected (simulated).`)) setAuthorization(null);
    }} />}
  </main>;
}
