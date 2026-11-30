export function parseGPX(text) {
  const document = new DOMParser().parseFromString(text, 'application/xml');
  if (document.querySelector('parsererror') || document.documentElement.localName !== 'gpx') {
    throw new Error('This is not a valid GPX file.');
  }
  const children = (element, name) => Array.from(element.children).filter((child) => child.localName === name);
  const paths = [];
  let date = '';
  const readPoints = (points) => {
    const path = points.map((point) => {
      const lat = point.getAttribute('lat');
      const lon = point.getAttribute('lon');
      const latitude = Number(lat);
      const longitude = Number(lon);
      if (lat === null || lon === null || !lat.trim() || !lon.trim() || !Number.isFinite(latitude)
        || !Number.isFinite(longitude) || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) {
        throw new Error('The GPX file contains an invalid route coordinate.');
      }
      const time = children(point, 'time')[0]?.textContent?.trim();
      if (!date && time && !Number.isNaN(Date.parse(time))) date = new Date(time).toISOString().slice(0, 10);
      return [longitude, latitude];
    });
    if (path.length >= 2) paths.push(path);
  };
  children(document.documentElement, 'trk').forEach((track) => {
    children(track, 'trkseg').forEach((segment) => readPoints(children(segment, 'trkpt')));
  });
  children(document.documentElement, 'rte').forEach((route) => readPoints(children(route, 'rtept')));
  if (!paths.length || !paths.some((path) => path.some((point) => point[0] !== path[0][0] || point[1] !== path[0][1]))) {
    throw new Error('The GPX file must contain a route or track with at least two distinct points.');
  }
  if (!date) {
    const time = children(children(document.documentElement, 'metadata')[0] || document.documentElement, 'time')[0]?.textContent?.trim();
    if (time && !Number.isNaN(Date.parse(time))) date = new Date(time).toISOString().slice(0, 10);
  }
  return { paths, date };
}
