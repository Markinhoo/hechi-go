const distance = ([ax, ay], [bx, by]) => Math.hypot(ax - bx, ay - by);

function distanceToSegment(point, start, end) {
  const dx = end[0] - start[0];
  const dy = end[1] - start[1];
  const part = Math.max(0, Math.min(1,
    ((point[0] - start[0]) * dx + (point[1] - start[1]) * dy) / (dx * dx + dy * dy || 1)));
  return distance(point, [start[0] + part * dx, start[1] + part * dy]);
}

export function followSpellPath(points, progress, from, to) {
  if (!points.length || progress >= points.length - 1) return { progress, offRoute: false };
  const steps = Math.max(1, Math.ceil(distance(from, to) / 4));
  let current = progress;
  for (let step = 1; step <= steps; step++) {
    const position = [from[0] + (to[0] - from[0]) * step / steps,
      from[1] + (to[1] - from[1]) * step / steps];
    const next = points[current + 1];
    if (distance(position, next) <= 8.5) { current++; continue; }
    if (distanceToSegment(position, points[current], next) > 25) return { progress: current, offRoute: true };
  }
  return { progress: current, offRoute: false };
}
