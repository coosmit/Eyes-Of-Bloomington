export function nearestRoutePoint(paths, location) {
  let best;
  let bestDistance = Infinity;
  const scale = Math.cos(location[1] * Math.PI / 180);
  paths.forEach((path) => path.forEach((point, index) => {
    if (!index) return;
    const previous = path[index - 1];
    const dx = (point[0] - previous[0]) * scale;
    const dy = point[1] - previous[1];
    const denominator = dx * dx + dy * dy;
    const t = denominator ? Math.max(0, Math.min(1, (((location[0] - previous[0]) * scale * dx) + (location[1] - previous[1]) * dy) / denominator)) : 0;
    const candidate = [previous[0] + (point[0] - previous[0]) * t, previous[1] + dy * t];
    const distance = ((candidate[0] - location[0]) * scale) ** 2 + (candidate[1] - location[1]) ** 2;
    if (distance < bestDistance) { bestDistance = distance; best = candidate; }
  }));
  return best;
}

export function trimRoute(paths, start, end) {
  let skipStart = start;
  let skipEnd = end;
  const trimmed = paths.map((path) => {
    const skip = Math.min(skipStart, path.length);
    skipStart -= skip;
    return path.slice(skip);
  });
  for (let index = trimmed.length - 1; index >= 0; index -= 1) {
    const skip = Math.min(skipEnd, trimmed[index].length);
    skipEnd -= skip;
    if (skip) trimmed[index] = trimmed[index].slice(0, -skip);
  }
  return trimmed.filter((path) => path.length >= 2 && path.some((point) => point[0] !== path[0][0] || point[1] !== path[0][1]));
}
