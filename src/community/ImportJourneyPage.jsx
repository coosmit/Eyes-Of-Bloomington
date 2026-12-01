import { lazy, Suspense, useState } from 'react';
import { parseGPX } from './gpx';
import { nearestRoutePoint } from './importGeometry';
import JourneyMoments from './JourneyMoments';
import Arrow from './Arrow';
import ShareJourney from './ShareJourney';
import './ImportJourney.css';

const ImportMap = lazy(() => import('./ImportMap'));
export const IMPORT_COLORS = { walking: '#4E5894', running: '#E76D6F', cycling: '#E2D489' };

export default function ImportJourneyPage({ Brand, existing, onSave, loading, loadError, navigate }) {
  const [journey, setJourney] = useState(existing || null);
  const [step, setStep] = useState(existing ? 1 : 0);
  const [error, setError] = useState('');
  const [dragging, setDragging] = useState(false);
  const [placing, setPlacing] = useState(null);
  const [sharing, setSharing] = useState(false);
  const [busy, setBusy] = useState(false);

  async function upload(file) {
    if (!file) return;
    try {
      if (!file.name.toLowerCase().endsWith('.gpx')) throw new Error('Choose a GPX file (.gpx).');
      if (file.size > 20 * 1024 * 1024) throw new Error('Choose a GPX file smaller than 20 MB.');
      const parsed = parseGPX(await file.text());
      setJourney({ ...parsed, id: crypto.randomUUID(), file, markers: [], shared: null, name: file.name.replace(/\.gpx$/i, ''), description: '', activity: 'walking' });
      setStep(1);
      setError('');
    } catch (uploadError) {
      setError(uploadError.message || 'The GPX file could not be read.');
    }
  }
  function place(location) {
    if (!placing) return;
    const point = nearestRoutePoint(journey.paths, location);
    if (!point) { setError('A location could not be selected on this route.'); return; }
    const markers = placing === 'new'
      ? [...journey.markers, { id: crypto.randomUUID(), location: point, observation: '' }]
      : journey.markers.map((marker) => marker.id === placing ? { ...marker, location: point } : marker);
    setJourney({ ...journey, markers });
    setPlacing(null);
    setError('');
  }
  async function save(shared) {
    if (!journey.name.trim()) { setError('Please enter a journey name before saving.'); return; }
    setBusy(true);
    try {
      await onSave({ ...journey, name: journey.name.trim(), shared: shared === undefined ? journey.shared : shared });
      navigate('/your-activity');
    } catch (saveError) {
      console.error('Unable to save imported journey.', saveError);
      setError('The journey could not be saved on this device. Check browser storage and try again.');
      setBusy(false);
    }
  }

  return <main className="import-page">
    <header className="page-header"><Brand /><nav className="import-header-nav"><a href="#/connections">CONNECTIONS</a><a href="#/import" aria-current="page">＋ IMPORT A JOURNEY</a><a href="#/your-activity">YOUR ACTIVITY <Arrow /></a></nav></header>
    <div className="import-content">
      <ol className="import-steps" aria-label="Import progress">
        {['Import', 'Review', 'Personalize', 'Save & Share'].map((label, index) => <li key={label} className={index === step ? 'is-current' : ''} aria-current={index === step ? 'step' : undefined}><span>0{index + 1}</span> {label}</li>)}
      </ol>
      {loading ? <p>Loading your saved journey…</p> : loadError ? <p role="alert">{loadError}</p> : !journey ? <>
        <div className="import-intro"><p className="eyebrow">CONTRIBUTE YOUR PERSPECTIVE</p><h1>Every journey tells a story.</h1><p>Bring your own movements, memories, and experiences into the atlas.</p></div>
        <div className={`import-drop${dragging ? ' is-dragging' : ''}`} onDragOver={(event) => { event.preventDefault(); setDragging(true); }} onDragLeave={() => setDragging(false)} onDrop={(event) => { event.preventDefault(); setDragging(false); upload(event.dataTransfer.files[0]); }}>
          <span className="import-upload-icon" aria-hidden="true">↥</span><h2>Bring your journey here.</h2><p>Drag and drop a GPX file, or choose one from your device.</p>
          <label className="import-button">Browse Files<input type="file" accept=".gpx,application/gpx+xml" onChange={(event) => { upload(event.target.files[0]); event.target.value = ''; }} /></label>
          <small>GPX ROUTE FILES</small>
        </div>
        {error && <p className="import-error" role="alert">{error}</p>}
        <div className="import-services"><p className="eyebrow">OTHER WAYS TO IMPORT / CONCEPTS</p><div>{['Strava', 'Garmin Connect', 'Apple Health'].map((service) => <article key={service}><strong>{service}</strong><span>CONCEPT ONLY · NOT CONNECTED</span></article>)}</div></div>
      </> : sharing ? <ShareJourney journey={journey} color={IMPORT_COLORS[journey.activity]} onConfirm={save} onBack={() => setSharing(false)} busy={busy} /> : <>
        <div className="import-intro"><p className="eyebrow">{step === 1 ? '02 / REVIEW YOUR JOURNEY' : step === 2 ? '03 / PERSONALIZE' : '04 / SAVE & SHARE'}</p><h1>A route worth remembering.</h1><p>Make this entry your own. Your journey stays on this device.</p></div>
        <div className="import-editor"><section><div className="import-map-heading">YOUR ROUTE <span>FIELD NOTES, MAPPED</span></div><Suspense fallback={<div className="arcgis-map-loading">Loading map…</div>}><ImportMap paths={journey.paths} color={IMPORT_COLORS[journey.activity]} markers={journey.markers} onLocation={place} /></Suspense><p className="import-map-note">{placing ? 'Select a location on the map to place the marker on the nearest point of your route.' : 'Your route and placed memories appear here.'}</p></section>
          <section className="import-form"><h2>Journey information</h2>
            <label>Journey name<input value={journey.name} onChange={(event) => setJourney({ ...journey, name: event.target.value })} /></label>
            <label>Journey date<input type="date" value={journey.date} onChange={(event) => setJourney({ ...journey, date: event.target.value })} /></label>
            <label>Description <span>OPTIONAL</span><textarea value={journey.description} onChange={(event) => setJourney({ ...journey, description: event.target.value })} /></label>
            <fieldset><legend>Movement type</legend><div className="import-movement">{Object.entries(IMPORT_COLORS).map(([id, color]) => <label key={id}><input type="radio" name="movement" checked={journey.activity === id} onChange={() => setJourney({ ...journey, activity: id })} /><i className={`import-shape import-shape--${id}`} style={{ background: color }} />{id}</label>)}</div></fieldset>
            {step >= 2 && <JourneyMoments markers={journey.markers} onChange={(update) => setJourney((current) => ({ ...current, markers: typeof update === 'function' ? update(current.markers) : update }))} placing={placing} onPlace={setPlacing} />}
            {step === 3 && <div className="import-save"><p>Save privately on this device, or preview a simulated community contribution. Nothing is published online. Map services may receive requests for the area displayed.</p>{journey.shared && <p>Your existing local contribution remains unchanged until you confirm a new preview.</p>}<button className="import-button" type="button" disabled={busy || Boolean(loadError)} onClick={() => save()}>Save to My Activity</button><button className="import-outline-button" type="button" disabled={busy || Boolean(loadError)} onClick={() => { if (!journey.name.trim()) { setError('Please enter a journey name before sharing.'); return; } setSharing(true); setError(''); }}>Contribute to the Atlas</button></div>}
            <div className="import-actions">{step > 1 && <button className="import-outline-button" type="button" onClick={() => { setStep(step - 1); setPlacing(null); }}>Back</button>}{step < 3 && <button className="import-button" type="button" onClick={() => setStep(step + 1)}>Continue to {step === 1 ? 'personalize' : 'save & share'} <Arrow direction="right" /></button>}</div>
          </section></div>
        {error && <p className="import-error" role="alert">{error}</p>}
      </>}
      {sharing && error && <p className="import-error" role="alert">{error}</p>}
    </div>
  </main>;
}
