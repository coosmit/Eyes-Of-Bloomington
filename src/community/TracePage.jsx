import { useMemo, useState } from 'react';
import ActivitySymbol from './ActivitySymbol';
import Arrow from './Arrow';
import { saveTraceDiscovery, readTraceDiscoveries } from './traceStorage';
import { traceMarkers, traceMarkerById } from './traceMarkers';
import TraceMap from './TraceMap';
import './TracePage.css';

const filters = [
  { id: 'all', label: 'All markers' },
  { id: 'walking', label: 'Walking' },
  { id: 'running', label: 'Running' },
  { id: 'cycling', label: 'Cycling' },
  { id: 'discovered', label: 'Discovered markers' },
];

const activityLabels = { walking: 'Walking', running: 'Running', cycling: 'Cycling' };

function openLink(event, path, navigate) {
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  navigate(path);
}

function TraceIllustration({ type }) {
  if (type === 'find') {
    return <svg viewBox="0 0 64 64" aria-hidden="true"><path d="M32 54s18-17 18-31a18 18 0 1 0-36 0c0 14 18 31 18 31Z" /><circle cx="32" cy="23" r="6" /><path d="M7 56h50M12 49h10m20 0h10" /></svg>;
  }
  if (type === 'tap') {
    return <svg viewBox="0 0 64 64" aria-hidden="true"><rect x="22" y="12" width="21" height="39" rx="4" /><path d="M27 17h11M30 45h5M47 22c5 4 5 10 0 14M52 17c9 7 9 18 0 25" /></svg>;
  }
  return <svg viewBox="0 0 64 64" aria-hidden="true"><path d="M8 49h48M14 43l9-13 9 7 17-22" /><circle cx="23" cy="30" r="3" /><circle cx="32" cy="37" r="3" /><circle cx="49" cy="15" r="3" /><path d="M43 15h6v6" /></svg>;
}

export default function TracePage({ header, navigate, markerId }) {
  const [discoveries, setDiscoveries] = useState(readTraceDiscoveries);
  const [filter, setFilter] = useState('all');
  const [mapStatus, setMapStatus] = useState('loading');
  const [discoveryError, setDiscoveryError] = useState('');
  const [copyMessage, setCopyMessage] = useState('');
  const selectedMarker = markerId ? traceMarkerById[markerId] : null;
  const filteredMarkers = useMemo(() => traceMarkers.filter((marker) => {
    if (filter === 'discovered') return discoveries.ids.includes(marker.id);
    return filter === 'all' || marker.activity === filter;
  }), [discoveries.ids, filter]);
  const availableCount = traceMarkers.filter((marker) => marker.status === 'installed').length;
  const invalidMarkerId = Boolean(markerId && !selectedMarker);
  const selectMarker = (id) => navigate(`/trace/${id}`, { scroll: false });

  function discoverMarker() {
    try {
      setDiscoveries({ ids: saveTraceDiscovery(selectedMarker.id, discoveries.ids), error: '' });
      setDiscoveryError('');
    } catch (error) {
      console.error('Unable to save Trace discovery.', error);
      setDiscoveryError('This discovery could not be saved in this browser.');
    }
  }

  async function copyMarkerUrl(marker) {
    const url = `${window.location.origin}${window.location.pathname}#/trace/${marker.id}`;
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard access is unavailable.');
      await navigator.clipboard.writeText(url);
      setCopyMessage('Marker URL copied.');
    } catch (error) {
      console.error('Unable to copy the Trace Marker URL.', error);
      setCopyMessage('Could not copy the URL. Select and copy the link above.');
    }
  }

  return <main className="trace-page">
    {header}
    <section className="trace-intro" aria-labelledby="trace-title">
      <div className="trace-intro-copy">
        <p className="trace-kicker">01 / THE PHYSICAL ATLAS</p>
        <h1 id="trace-title">FOLLOW A TRACE.</h1>
        <p>Explore Bloomington through the journeys of others. Find a Trace Marker and tap with a smartphone or Field Guide to connect a place to a new perspective.</p>
      </div>
      <div className="trace-intro-index" aria-hidden="true"><span>TRACE</span><strong>IN / OUT</strong><span>39°09' N · 86°32' W</span></div>
    </section>

    <section className="trace-network trace-section" aria-labelledby="trace-network-title">
      <div className="trace-section-heading">
        <div><p className="trace-kicker">02 / THE TRACE NETWORK</p><h2 id="trace-network-title">A city of entry points<span>.</span></h2></div>
        <p>All locations are proposed demonstrations. No placards are confirmed installed or active.</p>
      </div>
      <div className="trace-stat-strip" aria-label="Trace Marker statistics">
        <div><strong>{traceMarkers.length}</strong><span>REGISTERED MARKERS</span></div>
        <div><strong>{availableCount}</strong><span>CURRENTLY AVAILABLE</span></div>
        <div><strong>{discoveries.ids.length}</strong><span>PERSONALLY DISCOVERED</span></div>
      </div>
      <div className="trace-filter-row">
        <div className="trace-filters" role="group" aria-label="Filter Trace Markers">
          {filters.map((item) => <button type="button" key={item.id} aria-pressed={filter === item.id} onClick={() => setFilter(item.id)}>
            {item.id !== 'all' && item.id !== 'discovered' && <ActivitySymbol activity={item.id} className="trace-filter-symbol" />}
            {item.label}
          </button>)}
        </div>
        <span className="trace-filter-count">{filteredMarkers.length} / {traceMarkers.length} SHOWN</span>
      </div>
      <div className="trace-map-layout">
        <div className="trace-map-frame">
          <div className="trace-map-heading"><span>BLOOMINGTON, INDIANA</span><span>PROPOSED SITES · NOT INSTALLED</span></div>
          <div className="trace-map-stage">
            <TraceMap markers={filteredMarkers} selectedMarkerId={selectedMarker?.id} onSelect={selectMarker} onStatus={setMapStatus} />
            {mapStatus === 'loading' && <div className="trace-map-message">Loading the Trace network…</div>}
            {mapStatus === 'error' && <div className="trace-map-message trace-map-message--error" role="alert">The Trace map could not load. The marker directory remains available below.</div>}
          </div>
          <div className="trace-map-legend" aria-label="Marker activity legend">
            {['walking', 'running', 'cycling'].map((activity) => <span key={activity}><ActivitySymbol activity={activity} className="trace-legend-symbol" />{activityLabels[activity]}</span>)}
            <span className="trace-proposed-key">PROPOSED SITE</span>
          </div>
        </div>
        <aside className="trace-marker-panel" aria-live="polite" aria-label="Trace Marker details">
          {invalidMarkerId ? <div className="trace-marker-empty" role="alert"><p className="trace-kicker">UNKNOWN MARKER</p><h3>{markerId}</h3><p>This Trace Marker is not registered in the current demonstration network.</p><a href="#/trace" onClick={(event) => openLink(event, '/trace', navigate)}>Return to the network <Arrow /></a></div>
            : selectedMarker ? <>
              <p className="trace-kicker">SELECTED MARKER / {selectedMarker.status === 'proposed' ? 'PROPOSED' : 'INSTALLED'}</p>
              <div className="trace-marker-title"><span className={`trace-marker-pulse trace-marker-pulse--${selectedMarker.activity}`}><ActivitySymbol activity={selectedMarker.activity} className="trace-detail-symbol" /></span><h3>{selectedMarker.id}</h3></div>
              <p className="trace-marker-location">{selectedMarker.location}</p>
              <dl className="trace-marker-facts">
                <div><dt>ASSOCIATED JOURNEY</dt><dd>{selectedMarker.journeyTitle} <span>· {selectedMarker.person}</span></dd></div>
                <div><dt>ACTIVITY</dt><dd><ActivitySymbol activity={selectedMarker.activity} className="trace-detail-symbol" />{activityLabels[selectedMarker.activity]}</dd></div>
                <div><dt>INSTALLATION STATUS</dt><dd>{selectedMarker.status === 'proposed' ? 'Proposed demonstration location · not installed' : 'Installed'}</dd></div>
                <div><dt>YOUR DISCOVERY</dt><dd>{discoveries.ids.includes(selectedMarker.id) ? 'Saved to your collection · self-reported' : 'Not yet in your collection'}</dd></div>
              </dl>
              <figure className="trace-marker-photo">
                <img src={selectedMarker.photo} alt={`${selectedMarker.person}, whose journey is connected to ${selectedMarker.id}`} />
                <figcaption>ASSOCIATED JOURNEY / {selectedMarker.person}</figcaption>
              </figure>
              <a className="trace-journey-link" href={`#${selectedMarker.journeyPath}`} onClick={(event) => openLink(event, selectedMarker.journeyPath, navigate)}>Explore {selectedMarker.person}'s journey <Arrow /></a>
              <div className="trace-nfc-link"><span>NFC / MARKER URL</span><code>{`${window.location.origin}${window.location.pathname}#/trace/${selectedMarker.id}`}</code><button type="button" onClick={() => copyMarkerUrl(selectedMarker)}>Copy marker URL</button><small>Opening this link does not verify physical proximity to a marker.</small>{copyMessage && <small role="status">{copyMessage}</small>}</div>
              <button type="button" className="trace-discover-button" disabled={discoveries.ids.includes(selectedMarker.id) || Boolean(discoveries.error)} onClick={discoverMarker}>
                {discoveries.ids.includes(selectedMarker.id) ? 'Saved to My Activity' : 'Save discovery to My Activity'}
              </button>
              {(discoveries.error || discoveryError) && <p className="trace-error" role="alert">{discoveryError || discoveries.error}</p>}
            </> : <div className="trace-marker-empty"><p className="trace-kicker">SELECT A NUMBERED MARKER</p><h3>Find a point<br />of connection.</h3><p>Select a marker to explore its location and journey.</p></div>}
        </aside>
      </div>
      <div className="trace-directory">
        <div className="trace-directory-heading"><p className="trace-kicker">MARKER REGISTER</p><span>SELECT A MARKER TO OPEN ITS DETAIL</span></div>
        {filteredMarkers.length ? <ol>{filteredMarkers.map((marker) => <li key={marker.id}>
          <button type="button" className={selectedMarker?.id === marker.id ? 'is-selected' : ''} onClick={() => selectMarker(marker.id)}>
            <span className={`trace-register-mark trace-register-mark--${marker.activity}`}><ActivitySymbol activity={marker.activity} className="trace-directory-symbol" /></span>
            <strong>{marker.id}</strong><span>{marker.location}</span><small>{discoveries.ids.includes(marker.id) ? 'DISCOVERED' : 'PROPOSED'}</small><Arrow />
          </button>
        </li>)}</ol> : <p className="trace-no-markers">No markers match this filter. Save a discovery to see it in this collection.</p>}
      </div>
    </section>

    <section className="trace-how trace-section" aria-labelledby="trace-how-title">
      <div className="trace-section-heading">
        <div><p className="trace-kicker">03 / HOW IT WORKS</p><h2 id="trace-how-title">A small gesture.<br />A different point of view<span>.</span></h2></div>
        <p>Connect a place to a recorded journey.</p>
      </div>
      <ol className="trace-stages">
        {[
          { number: '01', title: 'FIND', type: 'find', description: 'Locate a Trace Marker on the map.' },
          { number: '02', title: 'TAP', type: 'tap', description: 'Hold an NFC-compatible smartphone or Field Guide near the placard.' },
          { number: '03', title: 'EXPLORE', type: 'explore', description: 'Open the journey and see the city differently.' },
        ].map((stage) => <li key={stage.number}>
          <div className="trace-stage-art"><span>{stage.number}</span><TraceIllustration type={stage.type} /></div>
          <h3>{stage.title}</h3><p>{stage.description}</p>
        </li>)}
      </ol>
      <div className="trace-methods">
        <div><p className="trace-kicker">TWO WAYS IN</p><p><strong>Smartphone</strong><span>Opens the associated digital journey.</span></p></div>
        <div><p className="trace-kicker">FIELD GUIDE</p><p><strong>Physical companion</strong><span>Recognizes the marker and activates its corresponding stored route when supported by the device firmware.</span></p></div>
      </div>
      <p className="trace-discovery-note">Discoveries are self-reported and saved in this browser. Opening a URL cannot verify a visit or NFC tap.</p>
    </section>
    <footer className="trace-footer"><span>AN ATLAS OF PERSONAL MOVEMENT</span><a href="#/connections">FIELD GUIDE / CONNECTIONS <Arrow /></a><span>BLOOMINGTON, IN · 39°09' N · 86°32' W</span></footer>
  </main>;
}
