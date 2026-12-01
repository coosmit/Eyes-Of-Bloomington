import { SharedJourneyPreview } from './ShareJourney';
import Arrow from './Arrow';
import { IMPORT_COLORS } from './ImportJourneyPage';
import './ImportJourney.css';

export default function LocalJourneyPage({ entry, loading, error, Brand }) {
  return <main className="import-page">
    <header className="page-header"><Brand /><a href="#/community"><Arrow direction="left" /> COMMUNITY ARCHIVE</a></header>
    <div className="import-content">
      {loading ? <p>Loading contribution…</p> : error ? <p role="alert">{error}</p> : entry
        ? <><p>This contribution is simulated locally and is not publicly shared.</p><SharedJourneyPreview shared={entry.shared} color={IMPORT_COLORS[entry.shared.activity]} /></>
        : <p role="alert">This local contribution could not be found.</p>}
    </div>
  </main>;
}
