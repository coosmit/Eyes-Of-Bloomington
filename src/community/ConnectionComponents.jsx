import { useEffect, useRef, useState } from 'react';
import ActivitySymbol from './ActivitySymbol';
import Arrow from './Arrow';

export function formatSync(value) {
  return value ? new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value)) : 'Not yet synchronized';
}

export function ConnectionStatus({ connected }) {
  return <span className={`connection-status${connected ? ' is-connected' : ''}`}><i aria-hidden="true" />{connected ? 'SIMULATED CONNECTED' : 'NOT CONNECTED'}</span>;
}

export function BluetoothIcon() {
  return <svg className="connection-bluetooth" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M12 2v20l6-5-12-10m0 10L18 7l-6-5" /></svg>;
}

export function FieldGuideImage() {
  return <div className="guide-image-placeholder" role="img" aria-label="Field Guide device image placeholder, replace with device photography">
    <span className="guide-image-label">FIELD GUIDE / IMAGE PLACEHOLDER</span>
    <svg viewBox="0 0 380 400" aria-hidden="true">
      <path d="M36 335h308M75 354h230" fill="none" stroke="#babbb0" strokeWidth="1" />
      <rect x="100" y="27" width="180" height="294" rx="8" fill="#34302d" />
      <rect x="109" y="36" width="162" height="275" rx="4" fill="#e1dfd3" />
      <rect x="122" y="54" width="136" height="190" fill="#f3f0e7" stroke="#aaa99e" />
      <path d="M122 95h136M122 135h136M122 175h136M157 54v190M192 54v190M227 54v190" fill="none" stroke="#d3d3c9" />
      <path d="M134 222l28-38 25 6 22-50 37-24" fill="none" stroke="#4e5894" strokeWidth="5" />
      <circle cx="134" cy="222" r="6" fill="#4e5894" /><rect x="203" y="134" width="12" height="12" fill="#e76d6f" />
      <path d="M246 105l8 14h-16z" fill="#e2d489" />
      <circle cx="190" cy="277" r="14" fill="none" stroke="#777b72" />
    </svg>
    <span className="guide-image-caption">REPLACE WITH YOUR OWN DEVICE PHOTOGRAPHY <Arrow /></span>
  </div>;
}

export function JourneySelection({ journeys, selected, onToggle, disabled }) {
  return <fieldset className="connection-journey-selection">
    <legend>SELECT ARCHIVE JOURNEYS</legend>
    <p>Original case studies from the archive. Selection and transfer are simulated.</p>
    {journeys.map((journey) => <label key={journey.id}>
      <input type="checkbox" checked={selected.includes(journey.id)} disabled={disabled} onChange={() => onToggle(journey.id)} />
      <ActivitySymbol activity={journey.activity} className="connection-symbol" />
      <span><strong>{journey.title}</strong><small>{journey.person} · {journey.activity}</small></span>
    </label>)}
  </fieldset>;
}

export function FieldGuide({ guide, journeys, onConnect, onDisconnect, onToggle, onSync, disabled }) {
  const [pairing, setPairing] = useState('idle');
  const [selectedDevice, setSelectedDevice] = useState(false);
  const [managing, setManaging] = useState(false);
  useEffect(() => {
    if (pairing !== 'searching') return undefined;
    const timer = window.setTimeout(() => setPairing('discovered'), 900);
    return () => window.clearTimeout(timer);
  }, [pairing]);
  return <section className="connection-guide" aria-labelledby="field-guide-title">
    <div className="guide-copy">
      <p className="connection-kicker">01 / THE FIELD GUIDE <span>DEVICE 001</span></p>
      <h2 id="field-guide-title">Eyes of Bloomington<br />Field Guide<span className="connection-period">.</span></h2>
      <p className="guide-description">The Field Guide extends your exploration beyond the screen. Revisit journeys, discover shared perspectives, and bring your own experiences into the atlas.</p>
      <ConnectionStatus connected={guide.connected} />
      {!guide.connected && pairing === 'idle' && <div className="guide-actions"><button type="button" className="connection-button" disabled={disabled} onClick={() => { setSelectedDevice(false); setPairing('searching'); }}><BluetoothIcon /> Pair Field Guide</button></div>}
      {!guide.connected && pairing === 'searching' && <div className="guide-pairing" role="status"><p>Searching for nearby Field Guides… <small>SIMULATED</small></p><button type="button" className="connection-text-button" onClick={() => setPairing('idle')}>Cancel search</button></div>}
      {!guide.connected && pairing === 'discovered' && <div className="guide-pairing">
        <p role="status">Device discovered · simulated</p>
        <label className="guide-device-option"><input type="radio" name="field-guide-device" checked={selectedDevice} onChange={() => setSelectedDevice(true)} /><BluetoothIcon /><span><strong>Field Guide 001</strong><small>READY TO CONNECT</small></span></label>
        <div className="guide-actions"><button type="button" className="connection-button" disabled={!selectedDevice || disabled} onClick={() => { if (onConnect()) setPairing('idle'); }}>Connect selected device</button><button type="button" className="connection-text-button" onClick={() => setPairing('idle')}>Cancel</button></div>
      </div>}
      {guide.connected && <>
        <dl className="guide-facts"><div><dt>DEVICE NAME</dt><dd>Field Guide 001</dd></div><div><dt>LAST SYNCHRONIZED</dt><dd>{formatSync(guide.lastSync)}</dd></div><div><dt>STORED JOURNEYS</dt><dd>{guide.stored.length} {guide.stored.length === 1 ? 'journey' : 'journeys'} · simulated</dd></div></dl>
        {guide.stored.length > 0 && <ul className="guide-stored">{guide.stored.map((id) => {
          const journey = journeys.find((item) => item.id === id);
          return <li key={id}>{journey ? <><ActivitySymbol activity={journey.activity} className="connection-symbol" />{journey.title}</> : 'Unavailable archive journey'}</li>;
        })}</ul>}
        <div className="guide-actions"><button type="button" className="connection-button" disabled={disabled} onClick={onSync}>Sync journeys <Arrow /></button><button type="button" className="connection-button connection-button--outline" aria-expanded={managing} disabled={disabled} onClick={() => setManaging(!managing)}>Manage device</button><button type="button" className="connection-text-button" disabled={disabled} onClick={() => { if (onDisconnect()) setManaging(false); }}>Disconnect</button></div>
        {managing && <JourneySelection journeys={journeys} selected={guide.selected} onToggle={onToggle} disabled={disabled} />}
      </>}
    </div>
    <FieldGuideImage />
  </section>;
}

export function PlatformPanel({ id, name, description, platform, onConnect, onDisconnect, onSync, disabled }) {
  return <article className="platform-panel">
    <div className={`platform-wordmark platform-wordmark--${id}`} aria-label={`${name} wordmark`}>{id === 'strava' ? 'STRAVA' : <>GARMIN<span>▴</span></>}</div>
    <div className="platform-copy"><h3>{name}</h3><p>{description}</p></div>
    <div className="platform-connection"><ConnectionStatus connected={platform.connected} />{platform.connected && <small>LAST SYNC · {formatSync(platform.lastSync)}</small>}</div>
    <div className="platform-actions">{platform.connected
      ? <><button type="button" className="connection-button connection-button--outline" disabled={disabled} onClick={onSync}>Sync now</button><button type="button" className="connection-text-button" disabled={disabled} onClick={onDisconnect}>Disconnect</button></>
      : <button type="button" className="connection-button connection-button--outline" disabled={disabled} onClick={onConnect}>Connect <Arrow /></button>}</div>
  </article>;
}

export function AuthorizationModal({ name, onConfirm, onCancel, disabled, error }) {
  const dialogRef = useRef(null);
  useEffect(() => {
    const previous = document.activeElement;
    const dialog = dialogRef.current;
    dialog.querySelector('button').focus();
    const handleKey = (event) => {
      if (event.key === 'Escape') { event.preventDefault(); onCancel(); }
      if (event.key !== 'Tab') return;
      const buttons = Array.from(dialog.querySelectorAll('button:not(:disabled)'));
      if (event.shiftKey && document.activeElement === buttons[0]) { event.preventDefault(); buttons[buttons.length - 1].focus(); }
      else if (!event.shiftKey && document.activeElement === buttons[buttons.length - 1]) { event.preventDefault(); buttons[0].focus(); }
    };
    document.addEventListener('keydown', handleKey);
    return () => { document.removeEventListener('keydown', handleKey); previous?.focus(); };
  }, [onCancel]);
  return <div className="connection-modal-backdrop">
    <div className="connection-modal" role="dialog" aria-modal="true" aria-labelledby="authorization-title" aria-describedby="authorization-description" ref={dialogRef}>
      <p className="connection-kicker">PROTOTYPE / SIMULATED AUTHORIZATION</p>
      <h2 id="authorization-title">Connect {name}?</h2>
      <p id="authorization-description">Eyes of Bloomington would request permission to access your recorded activities and route information from {name}.</p>
      <p>No account will be accessed, no credentials are requested, and no data will be transferred. Imported journeys would remain private until you choose to contribute them separately.</p>
      {error && <p className="connection-error" role="alert">{error}</p>}
      <div className="connection-modal-actions"><button type="button" className="connection-button" disabled={disabled} onClick={onConfirm}>Confirm simulated authorization</button><button type="button" className="connection-button connection-button--outline" onClick={onCancel}>Cancel</button></div>
    </div>
  </div>;
}
