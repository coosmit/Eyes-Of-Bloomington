import { useEffect, useState } from 'react';
import { photoLocation } from './photoMetadata';

export function PhotoPreview({ file, name }) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    const next = URL.createObjectURL(file);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [file]);
  return url ? <img src={url} alt={name || 'Journey photograph'} /> : null;
}

export default function JourneyMoments({ markers, onChange, placing, onPlace }) {
  const [error, setError] = useState('');
  async function addPhotos(files) {
    try {
      const additions = await Promise.all(Array.from(files).map(async (file) => {
        if (!file.type.startsWith('image/')) throw new Error(`${file.name} is not an image.`);
        const location = await photoLocation(file);
        return { id: crypto.randomUUID(), file, name: file.name, location, observation: '' };
      }));
      onChange((current) => [...current, ...additions]);
      setError('');
    } catch (photoError) {
      console.error('Unable to import photographs.', photoError);
      setError('A photograph or its GPS metadata could not be read. Please try another image.');
    }
  }
  const update = (id, changes) => onChange((current) => current.map((marker) => marker.id === id ? { ...marker, ...changes } : marker));
  return <section className="import-moments">
    <h2>Photographs &amp; memories</h2>
    <p>Photographs with JPEG GPS metadata are placed automatically. For other photographs, choose “Place on map.”</p>
    <label className="import-outline-button">＋ Add photographs<input type="file" accept="image/*" multiple onChange={(event) => { addPhotos(event.target.files); event.target.value = ''; }} /></label>
    <button type="button" className="import-outline-button" onClick={() => onPlace('new')}>＋ Add a memory on the map</button>
    {placing && <p className="import-place-instruction" role="status">Select a location on the route map to {placing === 'new' ? 'add a memory' : 'place this marker'}. <button type="button" onClick={() => onPlace(null)}>Cancel</button></p>}
    {error && <p role="alert" className="import-error">{error}</p>}
    <p className="import-prompts">What caught your attention here? · What made you choose this route? · What makes this place familiar? · What might someone else overlook?</p>
    {markers.map((marker, index) => <article className="import-moment" key={marker.id}>
      {marker.file && <PhotoPreview file={marker.file} name={marker.name} />}
      <div><strong>{marker.file ? marker.name : `Memory ${index + 1}`}</strong>
        <p>{marker.location ? 'Location placed' : 'Not yet placed'}</p>
        <button type="button" onClick={() => onPlace(marker.id)}>{marker.location ? 'Reposition on map' : 'Place on map'}</button>
        <button type="button" onClick={() => onChange((current) => current.filter((item) => item.id !== marker.id))}>Remove</button>
        <label>Observation <span>OPTIONAL</span><textarea value={marker.observation} placeholder="What caught your attention here?" onChange={(event) => update(marker.id, { observation: event.target.value })} /></label>
      </div>
    </article>)}
  </section>;
}
