import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Player from '@vimeo/player';
import assets from './caseStudyAssets.json';

const ArcGISCommunityMap = lazy(() => import('./ArcGISCommunityMap'));

function formatTime(seconds) {
  const total = Math.floor(seconds);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

function photoAtTime(photos, seconds) {
  return [...photos].reverse().find((photo) => photo.videoTimeSeconds <= seconds);
}

export default function StoryPage({ id, activity, activities, Brand, onBack }) {
  const journey = assets.journeys[id];
  const photosByTime = useMemo(() => [...journey.photos].sort((a, b) => a.videoTimeSeconds - b.videoTimeSeconds), [journey]);
  const iframeRef = useRef(null);
  const playerRef = useRef(null);
  const photoListRef = useRef(null);
  const seekRequestRef = useRef(0);
  const seekingRef = useRef(false);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playerReady, setPlayerReady] = useState(false);
  const [playerError, setPlayerError] = useState('');
  const [mapStatus, setMapStatus] = useState('loading');
  const [mapJourneys, setMapJourneys] = useState([]);
  const [activeFilename, setActiveFilename] = useState(null);
  const activePhoto = journey.photos.find((photo) => photo.filename === activeFilename);
  const mapJourney = mapJourneys.find((item) => item.id === journey.route.layerId);
  const vimeoId = new URL(journey.video.url).pathname.split('/').filter(Boolean).pop();

  useEffect(() => {
    const list = photoListRef.current;
    const selected = list?.querySelector('[aria-pressed="true"]');
    if (!selected) return;
    const bounds = list.getBoundingClientRect();
    const item = selected.getBoundingClientRect();
    if (item.top < bounds.top) list.scrollTop -= bounds.top - item.top;
    else if (item.bottom > bounds.bottom) list.scrollTop += item.bottom - bounds.bottom;
    if (item.left < bounds.left) list.scrollLeft -= bounds.left - item.left;
    else if (item.right > bounds.right) list.scrollLeft += item.right - bounds.right;
  }, [activeFilename]);

  useEffect(() => {
    let active = true;
    let timedOut = false;
    const iframe = document.createElement('iframe');
    iframe.src = `https://player.vimeo.com/video/${vimeoId}?autoplay=1&muted=1&playsinline=1`;
    iframe.title = `Journey video: ${activity.storyTitle}`;
    iframe.allow = 'autoplay; fullscreen; picture-in-picture';
    iframe.setAttribute('allowfullscreen', '');
    iframeRef.current.appendChild(iframe);
    const player = new Player(iframe);
    playerRef.current = player;
    const updateTime = ({ seconds }) => {
      if (!active || seekingRef.current || !Number.isFinite(seconds)) return;
      setProgress(seconds);
      setActiveFilename(photoAtTime(photosByTime, seconds)?.filename || null);
    };
    player.on('timeupdate', updateTime);
    player.on('play', () => { if (active) setPlaying(true); });
    player.on('pause', () => { if (active) setPlaying(false); });
    player.on('ended', (event) => {
      if (active) {
        setPlaying(false);
        updateTime(event);
      }
    });
    player.on('error', (error) => {
      console.error('Vimeo player error.', error);
      if (active) setPlayerError('The journey video encountered an error.');
    });
    const timeout = window.setTimeout(() => {
      timedOut = true;
      if (active) setPlayerError('The journey video is taking too long to load. Check the connection and Vimeo embedding permissions.');
    }, 20000);
    Promise.all([player.ready(), player.getDuration()]).then(([, videoDuration]) => {
      if (!active) return;
      if (!Number.isFinite(videoDuration) || videoDuration <= 0
        || photosByTime.some((item) => item.videoTimeSeconds > videoDuration)) {
        throw new Error('Verified timestamps do not fit the Vimeo video duration.');
      }
      window.clearTimeout(timeout);
      setDuration(videoDuration);
      setPlayerReady(true);
      if (timedOut) setPlayerError('');
    }).catch((error) => {
      window.clearTimeout(timeout);
      console.error('Unable to load journey video.', error);
      if (active) setPlayerError('The journey video or its verified timestamps could not be loaded.');
    });
    return () => {
      active = false;
      window.clearTimeout(timeout);
      seekRequestRef.current += 1;
      playerRef.current = null;
      player.destroy().catch((error) => console.error('Unable to destroy journey player.', error));
    };
  }, [photosByTime, vimeoId, activity.storyTitle]);

  const seekTo = useCallback(async (seconds, filename = null) => {
    const player = playerRef.current;
    if (!player || !playerReady) {
      setPlayerError('The journey video is not ready yet.');
      return;
    }
    const request = ++seekRequestRef.current;
    seekingRef.current = true;
    try {
      const actual = await player.setCurrentTime(seconds);
      if (request !== seekRequestRef.current) return;
      setProgress(actual);
      const photo = filename
        ? journey.photos.find((item) => item.filename === filename)
        : photoAtTime(photosByTime, actual);
      setActiveFilename(photo?.filename || null);
      setPlayerError('');
    } catch (error) {
      if (request !== seekRequestRef.current) return;
      console.error('Unable to seek journey video.', error);
      setPlayerError('The video could not seek to the selected moment.');
    } finally {
      if (request === seekRequestRef.current) seekingRef.current = false;
    }
  }, [journey, photosByTime, playerReady]);

  const selectMarker = useCallback((markerId) => {
    const photo = journey.photos.find((item) => item.markerObjectIds.includes(markerId));
    if (!photo) {
      console.error(`No verified photograph is associated with marker ${markerId}.`);
      setPlayerError('This map marker has no verified video timestamp.');
      return;
    }
    seekTo(photo.videoTimeSeconds, photo.filename);
  }, [journey, seekTo]);

  const togglePlay = async () => {
    if (!playerRef.current || !playerReady) return;
    try {
      if (playing) await playerRef.current.pause();
      else await playerRef.current.play();
    } catch (error) {
      console.error('Unable to control journey video.', error);
      setPlayerError('The journey video could not be played or paused.');
    }
  };

  const activityColor = activities.find((item) => item.id === id)?.color || '#26332c';
  const progressPercent = duration > 0 ? Math.min(Math.max((progress / duration) * 100, 0), 100) : 0;

  return (
    <main className="story-page" style={{ '--activity-color': activityColor, '--activity-text-color': id === 'cycling' ? '#26332c' : '#fff' }}>
      <header className="story-header">
        <button className="back-link" onClick={onBack}><span aria-hidden="true">←</span> BACK TO STORIES</button>
        <Brand light onClick={onBack} />
        <span className="story-header-label">EYES OF BLOOMINGTON / {activity.storyLocation.split(' · ')[0].toUpperCase()}</span>
      </header>
      <section className="journey">
        <div ref={iframeRef} className="journey-video" />
        <aside className="journey-photo-list" aria-label={`${id} photo moments`}>
          <div className="journey-story-map" aria-label="Journey route and photo markers">
            <Suspense fallback={<div className="arcgis-map-loading">Loading journey map…</div>}>
              <ArcGISCommunityMap
                selectedActivities={[id]} selectedJourneyId={journey.route.layerId} showPictures
                showMapContext={false} basemapChoice="original" onJourneys={setMapJourneys}
                onCatalogStatus={setMapStatus} activeMarkerIds={activePhoto?.markerObjectIds}
                onMarkerSelect={selectMarker}
              />
            </Suspense>
          </div>
          {(mapStatus === 'error' || mapJourney?.photoAvailable === false || mapJourney?.geometryError)
            && <p role="alert">The journey map or its markers could not load.</p>}
          <div className="journey-photo-list-header"><span>PHOTO MOMENTS</span><span>{journey.photos.length}</span></div>
          <div className="journey-photo-list-scroll" ref={photoListRef}>
            {journey.photos.map((photo, index) => (
              <button key={photo.filename} className={`journey-photo-item${activeFilename === photo.filename ? ' is-selected' : ''}`}
                aria-pressed={activeFilename === photo.filename} disabled={!playerReady}
                onClick={() => seekTo(photo.videoTimeSeconds, photo.filename)}>
                <span className="journey-photo-marker" aria-hidden="true" />
                <img src={photo.url} alt="" loading="lazy" />
                <span className="journey-photo-copy">
                  <strong>{String(index + 1).padStart(2, '0')} · {formatTime(photo.videoTimeSeconds)}</strong>
                  <small>{photo.filename}</small>
                </span>
              </button>
            ))}
          </div>
        </aside>
        <div className="journey-bottom">
          <div className="timeline">
            <span className="timeline-base" />
            <span className="timeline-progress" style={{ width: `${progressPercent}%` }} />
            <span className="timeline-marker timeline-marker--static" style={{ left: '100%' }} aria-hidden="true"><span /></span>
            <input aria-label="Video progress" type="range" min="0" max={duration || 0} step="0.01"
              value={Math.min(progress, duration)} disabled={!playerReady}
              onChange={(event) => seekTo(Number(event.target.value))} />
          </div>
          <span className="control-time">{`${formatTime(progress)} / ${formatTime(duration)}`}</span>
          <button className={`control-play${playing ? ' is-paused' : ' is-playing'}`} onClick={togglePlay}
            disabled={!playerReady} aria-label={playing ? 'Pause video' : 'Play video'}>
            {playing ? <span className="pause-icon" aria-hidden="true"><i /><i /></span> : <span className="play-icon" aria-hidden="true" />}
          </button>
          {playerError && <p role="alert" className="journey-player-error">{playerError}</p>}
        </div>
      </section>
    </main>
  );
}
