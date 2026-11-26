import { useEffect, useRef, useState } from 'react';
import Player from '@vimeo/player';
import ArcGISCommunityMap from './ArcGISCommunityMap';
import inventory from './caseStudyAssets.json';
import { exportCalibration, readCalibration, saveCalibration, validateInventory } from './calibrationData';
import './TimestampCalibrationPage.css';

function formatTime(seconds) {
  const hundredths = Math.round(seconds * 100);
  const minutes = Math.floor(hundredths / 6000);
  return `${minutes}:${((hundredths % 6000) / 100).toFixed(2).padStart(5, '0')}`;
}

function loadSaved() {
  try {
    validateInventory(inventory);
    return { assignments: readCalibration(window.localStorage, inventory), error: '' };
  } catch (error) {
    console.error('Unable to load timestamp calibration.', error);
    return { assignments: {}, error: `Calibration could not be loaded: ${error.message}. Saved data has not been overwritten.` };
  }
}

export default function TimestampCalibrationPage() {
  const [activity, setActivity] = useState('walking');
  const [selectedFilename, setSelectedFilename] = useState(null);
  const [saved, setSaved] = useState(loadSaved);
  const [playerState, setPlayerState] = useState({ activity: null, ready: false, duration: 0, time: 0, error: '' });
  const [mapStatus, setMapStatus] = useState('loading');
  const [mapMoments, setMapMoments] = useState({ journeyId: null, status: 'loading' });
  const [mapJourneys, setMapJourneys] = useState([]);
  const [actionError, setActionError] = useState('');
  const [busy, setBusy] = useState(false);
  const containerRef = useRef(null);
  const playerRef = useRef(null);
  const selectionRef = useRef({ activity, selectedFilename });
  selectionRef.current = { activity, selectedFilename };
  const journey = inventory.journeys[activity];
  const photos = [...journey.photos].sort((a, b) => a.capturedAtLocal.localeCompare(b.capturedAtLocal) || a.filename.localeCompare(b.filename));
  const selectedPhoto = photos.find((photo) => photo.filename === selectedFilename);
  const currentAssignments = saved.assignments[activity] || {};
  const verifiedCount = photos.filter((photo) => Number.isFinite(currentAssignments[photo.filename])).length;
  const allPhotos = Object.entries(inventory.journeys).flatMap(([id, study]) => study.photos.map((photo) => [id, photo]));
  const totalVerified = allPhotos.filter(([id, photo]) => Number.isFinite(saved.assignments[id]?.[photo.filename])).length;
  const playerReady = playerState.activity === activity && playerState.ready;
  const assignedTime = selectedPhoto ? currentAssignments[selectedPhoto.filename] : undefined;
  const selectedTime = assignedTime;
  const mapJourney = mapJourneys.find((entry) => entry.id === journey.route.layerId);

  useEffect(() => {
    let active = true;
    let player;
    setPlayerState({ activity, ready: false, duration: 0, time: 0, error: '' });
    try {
      player = new Player(containerRef.current, { url: journey.video.url, responsive: true });
      playerRef.current = player;
      player.on('timeupdate', ({ seconds }) => {
        if (active && Number.isFinite(seconds)) setPlayerState((state) => ({ ...state, time: seconds }));
      });
      Promise.all([player.ready(), player.getDuration()]).then(([, duration]) => {
        if (!Number.isFinite(duration) || duration <= 0) throw new Error('Vimeo did not return a valid duration.');
        if (active) setPlayerState({ activity, ready: true, duration, time: 0, error: '' });
      }).catch((error) => {
        console.error('Unable to load Vimeo player.', error);
        if (active) setPlayerState({ activity, ready: false, duration: 0, time: 0, error: 'The Vimeo video could not be loaded. Check its embedding permissions and connection.' });
      });
    } catch (error) {
      console.error('Unable to create Vimeo player.', error);
      setPlayerState({ activity, ready: false, duration: 0, time: 0, error: 'The Vimeo player could not be created.' });
    }
    return () => {
      active = false;
      if (playerRef.current === player) playerRef.current = null;
      if (player) player.destroy().catch((error) => console.error('Unable to destroy Vimeo player.', error));
    };
  }, [activity, journey.video.url]);

  const assignTime = async () => {
    const player = playerRef.current;
    if (!selectedPhoto || !playerReady || !player || saved.error || busy) return;
    const filename = selectedPhoto.filename;
    setBusy(true);
    setActionError('');
    try {
      const time = await player.getCurrentTime();
      if (selectionRef.current.activity !== activity || selectionRef.current.selectedFilename !== filename || playerRef.current !== player) {
        throw new Error('Selection changed before the timestamp was read. Please assign it again.');
      }
      if (!Number.isFinite(time) || time < 0 || time > playerState.duration) throw new Error('Vimeo returned an invalid playback timestamp.');
      const assignments = { ...saved.assignments, [activity]: { ...currentAssignments, [filename]: time } };
      saveCalibration(window.localStorage, inventory, assignments);
      setSaved({ assignments, error: '' });
    } catch (error) {
      console.error('Unable to assign timestamp.', error);
      setActionError(`Timestamp was not saved: ${error.message}`);
    } finally {
      setBusy(false);
    }
  };

  const seek = async () => {
    if (!playerReady || selectedTime == null || !playerRef.current) return;
    setActionError('');
    try {
      await playerRef.current.setCurrentTime(selectedTime);
    } catch (error) {
      console.error('Unable to seek Vimeo video.', error);
      setActionError('Unable to seek to this timestamp in the Vimeo video.');
    }
  };

  const download = () => {
    try {
      const dataset = exportCalibration(inventory, saved.assignments);
      const url = URL.createObjectURL(new Blob([JSON.stringify(dataset, null, 2)], { type: 'application/json' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = 'calibrated-journey-assets.json';
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 0);
      setActionError('');
    } catch (error) {
      console.error('Unable to export calibration.', error);
      setActionError(`Export failed: ${error.message}`);
    }
  };

  return (
    <main className="calibration">
      <header>
        <p>INTERNAL DATA PREPARATION</p>
        <h1>Journey timestamp calibration</h1>
        <p>Select a photograph, find its moment in the video, then assign the current playback time.</p>
      </header>
      {saved.error && <p role="alert">{saved.error}</p>}
      {actionError && <p role="alert">{actionError}</p>}
      <div className="calibration-toolbar">
        <label>Journey
          <select value={activity} onChange={(event) => {
            setActivity(event.target.value);
            setSelectedFilename(null);
            setActionError('');
          }}>
            <option value="walking">Walking — Tracy</option>
            <option value="running">Running — Oliver</option>
            <option value="cycling">Cycling — Don</option>
          </select>
        </label>
        <div>
          <p>Journey verified: {verifiedCount} / {photos.length}</p>
          <p>All journeys verified: {totalVerified} / {allPhotos.length}</p>
          <progress aria-label="All journeys verified" value={totalVerified} max={allPhotos.length} />
        </div>
        <button type="button" onClick={download} disabled={Boolean(saved.error) || totalVerified !== allPhotos.length}>
          Export completed JSON
        </button>
      </div>
      <div className="calibration-workspace">
        <section>
          <h2>Vimeo video</h2>
          <div className="calibration-video" key={activity} ref={containerRef} />
          {playerState.activity === activity && playerState.error && <p role="alert">{playerState.error}</p>}
          <p>Playback: {playerReady ? `${formatTime(playerState.time)} / ${formatTime(playerState.duration)}` : 'Loading video…'}</p>
          <div className="calibration-selection">
            <h3>Selected photograph</h3>
            {selectedPhoto ? (
              <>
                <p>{selectedPhoto.filename} · ArcGIS marker {selectedPhoto.markerObjectIds.join(', ')}</p>
                <p>{assignedTime != null ? `Verified: ${formatTime(assignedTime)}` : 'No timestamp assigned'}</p>
                <button type="button" onClick={seek} disabled={!playerReady || selectedTime == null}>Seek to verified time</button>
                <button type="button" onClick={assignTime} disabled={!playerReady || Boolean(saved.error) || busy}>
                  {assignedTime != null ? 'Revise with current time' : 'Assign current time'}
                </button>
              </>
            ) : <p>Select a photograph below.</p>}
          </div>
        </section>
        <section>
          <h2>Journey map and existing markers</h2>
          <div className="calibration-map">
            <ArcGISCommunityMap
              selectedActivities={[activity]}
              selectedJourneyId={journey.route.layerId}
              showPictures
              showMapContext={false}
              basemapChoice="original"
              onJourneys={setMapJourneys}
              onCatalogStatus={setMapStatus}
              onMoments={setMapMoments}
            />
          </div>
          {(mapStatus === 'error' || mapJourney?.geometryError || mapJourney?.photoAvailable === false
            || (mapMoments.journeyId === journey.route.layerId && mapMoments.status === 'error'))
            && <p role="alert">The journey map or its markers could not be loaded.</p>}
        </section>
      </div>
      <section>
        <h2>Photographs in capture order</h2>
        <div className="calibration-gallery">
          {photos.map((photo) => {
            const time = currentAssignments[photo.filename];
            return (
              <button type="button" key={photo.filename} aria-pressed={selectedFilename === photo.filename}
                onClick={() => { setSelectedFilename(photo.filename); setActionError(''); }}>
                <img src={photo.url} alt="" loading="lazy" />
                <strong>{photo.filename}</strong>
                <span>{photo.capturedAtLocal.replace('T', ' ')}</span>
                <span>{time != null ? `Verified ${formatTime(time)}` : 'Unverified'}</span>
              </button>
            );
          })}
        </div>
      </section>
    </main>
  );
}
