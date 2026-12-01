import { useEffect, useRef } from 'react';
import { MOVEMENT_LAYER_OPTIONS } from './movementSettings';
import './MovementControls.css';

const percent = (value) => `${Math.round(value * 100)}%`;

function LayerRow({ option, checked, intensity, onToggle, onIntensity }) {
  return (
    <div className="movement-layer-row">
      <label>
        <input type="checkbox" checked={checked} onChange={onToggle} />
        <span><strong>{option.label}</strong><small>{option.description}</small></span>
      </label>
      {checked && (
        <label className="movement-intensity">
          <span>Intensity</span>
          <input type="range" min="0.25" max="1.5" step="0.05" value={intensity} aria-label={`${option.label} intensity`}
            onChange={(event) => onIntensity(Number(event.target.value))} />
          <output>{percent(intensity)}</output>
        </label>
      )}
    </div>
  );
}

function SelectionDetails({ selection, describeJourney, activities, activityName, highlightedId, onHighlight, onClear }) {
  const journeys = selection.journeyIds.map(describeJourney);
  const counts = activities.map((activity) => ({ ...activity, count: journeys.filter((journey) => journey.activity === activity.id).length })).filter((activity) => activity.count);
  const convergence = selection.type === 'convergence';
  const ref = useRef(null);
  useEffect(() => { ref.current?.scrollIntoView?.({ block: 'nearest' }); }, [selection.key]);
  return (
    <section ref={ref} className="movement-selection" aria-label={convergence ? 'Selected convergence' : 'Selected corridor'}>
      <div className="movement-selection-heading">
        <p className="archive-kicker">{convergence ? 'CONVERGENCE' : 'SHARED CORRIDOR'} / {journeys.length} JOURNEYS</p>
        <button type="button" onClick={onClear} aria-label="Clear selection">×</button>
      </div>
      <p className="movement-selection-mix">
        {counts.map((activity) => <span key={activity.id}><i style={{ background: activity.color }} />{activity.count} {activityName(activity.id).toLowerCase()}</span>)}
      </p>
      <ul className="movement-journeys">
        {journeys.map((journey) => (
          <li key={journey.id}>
            <i style={{ background: activities.find((activity) => activity.id === journey.activity)?.color }} />
            <span><strong>{journey.title}</strong><small>{journey.person} · {journey.activity ? activityName(journey.activity) : 'Activity unknown'}</small></span>
            <button type="button" aria-pressed={highlightedId === journey.id} aria-label={`Highlight ${journey.title}`}
              onClick={() => onHighlight(highlightedId === journey.id ? null : journey.id)}>
              {highlightedId === journey.id ? 'Highlighted' : 'Highlight'}
            </button>
          </li>
        ))}
      </ul>
      {convergence && (
        <div className="movement-memories">
          <h3>Nearby recorded memories</h3>
          {selection.memories?.status === 'loading' && <p>Looking for memories…</p>}
          {selection.memories?.status === 'error' && <p role="alert">Nearby memories could not be loaded.</p>}
          {selection.memories?.status === 'ready' && !selection.memories.items.length && <p>No recorded memories near this place.</p>}
          {selection.memories?.items.map((memory) => (
            <article key={`${memory.journeyId}:${memory.id}`}>
              <p className="archive-kicker">{describeJourney(memory.journeyId).title}</p>
              {memory.images.map((image) => <img key={image.url} src={image.url} alt={image.name || 'Recorded memory'} loading="lazy" />)}
              {memory.observations.map((observation) => <p key={observation}>{observation}</p>)}
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

export default function MovementControls({
  layers, settings, onLayers, onSettings, onReset, activities, activityName, selectedActivities, onToggleActivity,
  summary, selection, describeJourney, onClearSelection, single = false,
}) {
  const setLayer = (id) => onLayers((current) => ({ ...current, [id]: !current[id] }));
  const setIntensity = (id, value) => onSettings((current) => ({ ...current, intensity: { ...current.intensity, [id]: value } }));
  const highlight = (id) => onSettings((current) => ({ ...current, highlightedJourneyId: id }));
  const options = single ? MOVEMENT_LAYER_OPTIONS.filter(({ id }) => id === 'traces' || id === 'density') : MOVEMENT_LAYER_OPTIONS;
  const maxOverlap = Math.max(2, summary?.maxOverlap || 2);
  const overlap = Math.min(settings.minOverlap, maxOverlap);
  const highlightable = [...new Set([...(summary?.sharedJourneyIds || []), settings.highlightedJourneyId].filter(Boolean))].map(describeJourney);
  return (
    <div className="movement-controls">
      {selection && !single && (
        <SelectionDetails selection={selection} describeJourney={describeJourney} activities={activities} activityName={activityName}
          highlightedId={settings.highlightedJourneyId} onHighlight={highlight} onClear={onClearSelection} />
      )}
      <fieldset className="movement-layer-controls">
        <legend>Movement layers</legend>
        {options.map((option) => (
          <LayerRow key={option.id} option={option} checked={layers[option.id]} intensity={settings.intensity[option.id]}
            onToggle={() => setLayer(option.id)} onIntensity={(value) => setIntensity(option.id, value)} />
        ))}
      </fieldset>
      {!single && (
        <>
          <fieldset className="explorer-filters movement-activity-filters"><legend>ACTIVITY</legend>
            {activities.map((activity) => (
              <label key={activity.id}>
                <input type="checkbox" checked={selectedActivities.includes(activity.id)} onChange={() => onToggleActivity(activity.id)} />
                <i style={{ background: activity.color }} />{activityName(activity.id)}
              </label>
            ))}
          </fieldset>
          <div className="movement-threshold">
            <label className="explorer-label" htmlFor="movement-overlap">MINIMUM JOURNEY OVERLAP</label>
            <div className="movement-threshold-input">
              <input id="movement-overlap" type="range" min="1" max={maxOverlap} step="1" value={overlap}
                onChange={(event) => onSettings((current) => ({ ...current, minOverlap: Number(event.target.value) }))} />
              <output htmlFor="movement-overlap">{overlap <= 1 ? 'Any' : `${overlap}+ journeys`}</output>
            </div>
            <p>Applies to density, corridors and convergence.</p>
          </div>
          <label className="explorer-label" htmlFor="movement-highlight">HIGHLIGHT A JOURNEY</label>
          <select id="movement-highlight" value={settings.highlightedJourneyId || ''} onChange={(event) => highlight(event.target.value || null)}>
            <option value="">None</option>
            {highlightable.map((journey) => <option key={journey.id} value={journey.id}>{journey.title} · {journey.person}</option>)}
          </select>
          {summary && (
            <p className="movement-summary" role="status">
              {summary.journeyCount} {summary.journeyCount === 1 ? 'journey' : 'journeys'}
              {layers.convergence ? ` · ${summary.nodeCount} convergence ${summary.nodeCount === 1 ? 'node' : 'nodes'} at this zoom` : ''}
            </p>
          )}
        </>
      )}
      {single && <p className="movement-summary">Shared corridors and convergence compare several journeys. Open the community map to see them.</p>}
      <button type="button" className="movement-reset" onClick={onReset}>Reset layers</button>
      {!single && <div className="movement-legend" aria-label="Movement legend">
        <span><i className="movement-legend-node" />Convergence node · size shows journeys</span>
      </div>}
      {!single && <p className="movement-method">Routes are resampled every 10 m. Journeys within 16 m of each other overlap; a journey counts once however often it repeats a place.</p>}
    </div>
  );
}
