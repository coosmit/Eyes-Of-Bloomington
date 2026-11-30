import { lazy, Suspense, useState } from 'react';
import { trimRoute } from './importGeometry';
import { PhotoPreview } from './JourneyMoments';

const ImportMap = lazy(() => import('./ImportMap'));

export function SharedJourneyPreview({ shared, color }) {
  return <div className="share-preview">
    <p className="eyebrow">SIMULATED COMMUNITY ENTRY · THIS DEVICE ONLY</p>
    <h2>{shared.name}</h2>
    <p>{shared.date || 'Date not specified'} · {shared.activity}</p>
    {shared.description && <p>{shared.description}</p>}
    <Suspense fallback={<p>Loading map…</p>}><ImportMap paths={shared.paths} color={color} markers={shared.markers} /></Suspense>
    {shared.markers.map((marker) => <article className="share-moment" key={marker.id}>
      {marker.file && <PhotoPreview file={marker.file} name={marker.name} />}
      {marker.observation && <p>{marker.observation}</p>}
    </article>)}
  </div>;
}

export default function ShareJourney({ journey, color, onConfirm, onBack, busy }) {
  const [start, setStart] = useState(0);
  const [end, setEnd] = useState(0);
  const [confirmed, setConfirmed] = useState(false);
  const total = journey.paths.reduce((count, path) => count + path.length, 0);
  const paths = trimRoute(journey.paths, start, end);
  const trimmed = start > 0 || end > 0;
  const shared = { name: journey.name, date: journey.date, description: journey.description, activity: journey.activity, paths, markers: trimmed ? [] : journey.markers.filter((marker) => marker.location) };
  return <section className="share-panel">
    <h2>Preview your contribution</h2>
    <p>This is a simulation on this browser only; your contribution is not published online. Map services may receive requests for the area displayed. Untrimmed contributions include placed photographs, including their metadata; unplaced items are excluded.</p>
    <div className="share-trim">
      <h3>Hide sensitive endpoints</h3>
      <p>Remove recorded points from the start or end, then inspect the map. Point spacing varies; trimming does not guarantee privacy.</p>
      <label>Points to hide at start<input type="number" min="0" max={total} value={start} onChange={(event) => { setStart(Math.max(0, Math.min(total, Number.parseInt(event.target.value, 10) || 0))); setConfirmed(false); }} /></label>
      <label>Points to hide at end<input type="number" min="0" max={total} value={end} onChange={(event) => { setEnd(Math.max(0, Math.min(total, Number.parseInt(event.target.value, 10) || 0))); setConfirmed(false); }} /></label>
      {trimmed && <p>For privacy, photographs and memories are excluded from a trimmed contribution.</p>}
    </div>
    {!paths.length ? <p role="alert">Keep at least two points in one route segment to share.</p> : <SharedJourneyPreview shared={shared} color={color} />}
    <label className="share-confirm"><input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} /> I reviewed this preview and understand this is a local simulation, not public sharing.</label>
    <div className="import-actions"><button type="button" className="import-outline-button" onClick={onBack}>Back to editing</button><button type="button" className="import-button" disabled={!confirmed || !paths.length || busy} onClick={() => onConfirm(shared)}>Confirm local contribution</button></div>
  </section>;
}
