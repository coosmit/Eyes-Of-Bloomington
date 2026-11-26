export default function RoutePreview({ journey }) {
  if (!journey.preview?.length) {
    return <span className={`route-preview route-preview--empty community-route--${journey.activity}`}>{journey.geometryError ? 'Preview unavailable' : 'Loading route…'}</span>;
  }
  return (
    <svg className={`route-preview community-route--${journey.activity}`} viewBox="0 0 200 120" aria-label={`Route preview for ${journey.title}`} role="img">
      {journey.preview.map((path, index) => <path key={index} d={path} />)}
    </svg>
  );
}
