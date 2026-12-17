// Coordenadas tomadas de los símbolos impresos en las cartas. El primer punto
// corresponde al punto de inicio; los restantes siguen las flechas del dibujo.
export const SPELL_TRACES = [
  { card: 1, width: 376, height: 501, name: 'Alohomora', curve: true, points: [[205,210],[220,225],[230,250],[224,273],[204,290],[179,293],[155,280],[141,256],[145,230],[162,210],[185,204],[185,318]] },
  { card: 2, width: 375, height: 497, name: 'Expecto Patronus', curve: true, points: [[190,240],[166,235],[148,245],[158,222],[190,210],[216,222],[225,251],[215,277],[190,298],[175,305]] },
  { card: 3, width: 374, height: 500, name: 'Avada Kedavra', curve: true, points: [[176,205],[158,232],[151,257],[171,263],[198,253],[218,252],[220,279],[205,310],[192,319]] },
  { card: 4, width: 402, height: 508, name: 'Confundo', points: [[202,213],[229,253],[260,301],[202,301],[141,301]] },
  { card: 6, width: 403, height: 508, name: 'Imperio', points: [[230,320],[230,282],[188,282],[145,282],[188,229],[230,200],[230,257]] },
  { card: 7, width: 374, height: 497, name: 'Incendio', points: [[132,302],[158,254],[184,210],[211,257],[243,305]] },
  { card: 9, width: 373, height: 497, name: 'Crucio', points: [[209,205],[181,222],[151,240],[187,257],[151,277],[179,294],[155,309],[218,319]] },
  { card: 10, width: 376, height: 501, name: 'Morsmordre', curve: true, points: [[190,219],[164,228],[156,251],[172,274],[210,297],[212,316],[190,335],[162,337],[143,324],[149,300],[177,270],[222,246]] },
  { card: 11, width: 373, height: 498, name: 'Engorgio', curve: true, points: [[175,207],[150,221],[137,259],[148,294],[185,313],[217,297],[230,266],[220,233],[196,215],[175,207]] },
  { card: 12, width: 376, height: 501, name: 'Sectumsempra', points: [[123,301],[159,279],[193,258],[226,239],[252,221]] },
  { card: 15, width: 376, height: 501, name: 'Riddikulus', curve: true, points: [[110,263],[135,263],[145,280],[158,302],[185,309],[212,301],[225,274],[259,261]] }
];

export const CARD_SCALE = 1.3;
export const CARD_TOP = -165;
export function cardPoint([x, y], spell) {
  const scale = spell.scale || CARD_SCALE;
  return [160 + (x - (spell.contentWidth || spell.width) / 2) * scale, y * scale + (spell.top ?? CARD_TOP)];
}

export function tracePoints(controls, spacing = 9, curve = false) {
  const points = [controls[0]];
  for (let index = 0; index < controls.length - 1; index++) {
    const start = controls[index];
    const end = controls[index + 1];
    const previous = controls[Math.max(0, index - 1)];
    const following = controls[Math.min(controls.length - 1, index + 2)];
    const steps = Math.ceil(Math.hypot(end[0] - start[0], end[1] - start[1]) / spacing);
    for (let step = 1; step <= steps; step++) {
      const t = step / steps;
      if (!curve) { points.push([start[0] + (end[0] - start[0]) * t, start[1] + (end[1] - start[1]) * t]); continue; }
      const axis = coordinate => .5 * ((2 * start[coordinate]) + (-previous[coordinate] + end[coordinate]) * t
        + (2 * previous[coordinate] - 5 * start[coordinate] + 4 * end[coordinate] - following[coordinate]) * t * t
        + (-previous[coordinate] + 3 * start[coordinate] - 3 * end[coordinate] + following[coordinate]) * t * t * t);
      points.push([axis(0), axis(1)]);
    }
  }
  const even = [points[0]];
  for (let index = 1; index < points.length; index++) {
    const start = points[index - 1];
    const end = points[index];
    const steps = Math.ceil(Math.hypot(end[0] - start[0], end[1] - start[1]) / spacing);
    for (let step = 1; step <= steps; step++) even.push([
      start[0] + (end[0] - start[0]) * step / steps,
      start[1] + (end[1] - start[1]) * step / steps
    ]);
  }
  return even;
}
