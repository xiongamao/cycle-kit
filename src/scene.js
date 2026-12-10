export const VIEWBOX = { width: 1160, height: 820 };

let camera = { scale: 0.48, originX: 520, originY: 640 };
const sx = x => camera.originX + x * camera.scale;
const sy = y => camera.originY - y * camera.scale;
const fixed = value => Number(value).toFixed(1);
const format = (value, digits = 0) => Number(value).toFixed(digits).replace(/\.0$/, '');

function line(a, b, color, width = 2, dash = '', extra = '') {
  return `<line x1="${sx(a.x)}" y1="${sy(a.y)}" x2="${sx(b.x)}" y2="${sy(b.y)}" stroke="${color}" stroke-width="${width}" stroke-linecap="${dash ? 'butt' : 'round'}" ${dash ? `stroke-dasharray="${dash}"` : ''} ${extra}/>`;
}

function tube(a, b, widthA, widthB, color, body = false) {
  const ax = sx(a.x);
  const ay = sy(a.y);
  const bx = sx(b.x);
  const by = sy(b.y);
  const dx = bx - ax;
  const dy = by - ay;
  const length = Math.hypot(dx, dy) || 1;
  const nx = -dy / length;
  const ny = dx / length;
  const points = [
    [ax + nx * widthA / 2, ay + ny * widthA / 2],
    [bx + nx * widthB / 2, by + ny * widthB / 2],
    [bx - nx * widthB / 2, by - ny * widthB / 2],
    [ax - nx * widthA / 2, ay - ny * widthA / 2],
  ].map(q => `${q[0].toFixed(1)},${q[1].toFixed(1)}`).join(' ');
  return `<polygon points="${points}" fill="${color}" ${body ? 'stroke="#ffb38c" stroke-width="0.8" stroke-opacity="0.58"' : 'stroke="#153d64" stroke-width="0.7"'} />`
    + `<circle cx="${fixed(ax)}" cy="${fixed(ay)}" r="${widthA / 2}" fill="${color}"/>`
    + `<circle cx="${fixed(bx)}" cy="${fixed(by)}" r="${widthB / 2}" fill="${color}"/>`
    + `<line x1="${fixed(ax + nx * widthA * 0.2)}" y1="${fixed(ay + ny * widthA * 0.2)}" x2="${fixed(bx + nx * widthB * 0.2)}" y2="${fixed(by + ny * widthB * 0.2)}" stroke="${body ? '#ffd0b7' : '#d5ebff'}" stroke-width="${body ? 1 : 0.9}" stroke-opacity="${body ? 0.22 : 0.34}" stroke-linecap="round"/>`;
}

function bodySegment(a, b, widthA, widthB, color) {
  return tube(a, b, widthA, widthB, color, true);
}

function torsoSilhouette(hip, shoulder, color) {
  const hx = sx(hip.x);
  const hy = sy(hip.y);
  const qx = sx(shoulder.x);
  const qy = sy(shoulder.y);
  const dx = qx - hx;
  const dy = qy - hy;
  const length = Math.hypot(dx, dy) || 1;
  const nx = -dy / length;
  const ny = dx / length;
  const at = (along, side) => [hx + dx * along + nx * side, hy + dy * along + ny * side];
  const backHip = at(0, 9);
  const backWaist = at(0.46, 6.5);
  const backShoulder = at(1, 13.5);
  const shoulderCap = at(1.055, 3);
  const frontShoulder = at(1, -9.5);
  const frontWaist = at(0.46, -8);
  const frontHip = at(0, -9);
  const hipCap = at(-0.045, 0);
  const path = `M ${fixed(backHip[0])} ${fixed(backHip[1])} Q ${fixed(backWaist[0])} ${fixed(backWaist[1])} ${fixed(backShoulder[0])} ${fixed(backShoulder[1])} Q ${fixed(shoulderCap[0])} ${fixed(shoulderCap[1])} ${fixed(frontShoulder[0])} ${fixed(frontShoulder[1])} Q ${fixed(frontWaist[0])} ${fixed(frontWaist[1])} ${fixed(frontHip[0])} ${fixed(frontHip[1])} Q ${fixed(hipCap[0])} ${fixed(hipCap[1])} ${fixed(backHip[0])} ${fixed(backHip[1])} Z`;
  return `<path d="${path}" fill="${color}" stroke="#ffb38c" stroke-width="0.8" stroke-opacity="0.58"/>`
    + `<path d="M ${fixed(backHip[0])} ${fixed(backHip[1])} Q ${fixed(backWaist[0])} ${fixed(backWaist[1])} ${fixed(backShoulder[0])} ${fixed(backShoulder[1])}" fill="none" stroke="#ffd0b7" stroke-width="1.3" stroke-opacity="0.38" stroke-linecap="round"/>`;
}

function handSilhouette(wrist, elbow, color) {
  const wx = sx(wrist.x);
  const wy = sy(wrist.y);
  const dx = wx - sx(elbow.x);
  const dy = wy - sy(elbow.y);
  const length = Math.hypot(dx, dy) || 1;
  const ux = dx / length;
  const uy = dy / length;
  const nx = -uy;
  const ny = ux;
  const at = (along, side) => `${fixed(wx + ux * along + nx * side)} ${fixed(wy + uy * along + ny * side)}`;
  const path = `M ${at(-5, 4)} L ${at(8, 4.5)} Q ${at(13, 4)} ${at(13, 0)} Q ${at(13, -4)} ${at(8, -4.5)} L ${at(1, -5)} Q ${at(-1, -10)} ${at(-5, -8)} L ${at(-6, -3)} Q ${at(-7, 1)} ${at(-5, 4)} Z`;
  return `<path class="rider-hand" d="${path}" fill="${color}" stroke="#ffb38c" stroke-width="0.8" stroke-opacity="0.7"/>`
    + `<path d="M ${at(-4, 4)} L ${at(-5, -4)}" fill="none" stroke="#ffd0b7" stroke-width="1" stroke-opacity="0.5"/>`;
}

function shoeSilhouette(ankle, pedal, color) {
  const ax = sx(ankle.x);
  const ay = sy(ankle.y);
  const px = sx(pedal.x);
  const py = sy(pedal.y);
  const path = `M ${fixed(ax - 4)} ${fixed(ay - 6)} Q ${fixed(ax - 12)} ${fixed(ay - 5)} ${fixed(px - 13)} ${fixed(py - 11)} L ${fixed(px - 15)} ${fixed(py - 5)} Q ${fixed(px - 8)} ${fixed(py - 3)} ${fixed(px + 3)} ${fixed(py - 4)} L ${fixed(px + 34)} ${fixed(py - 4)} Q ${fixed(px + 41)} ${fixed(py - 4)} ${fixed(px + 40)} ${fixed(py - 8)} Q ${fixed(px + 28)} ${fixed(py - 13)} ${fixed(ax + 7)} ${fixed(ay - 2)} L ${fixed(ax + 5)} ${fixed(ay - 7)} Z`;
  return `<path class="rider-shoe" d="${path}" fill="${color}" stroke="#ffb38c" stroke-width="0.9" stroke-opacity="0.72"/>`
    + `<path d="M ${fixed(px - 10)} ${fixed(py - 3)} L ${fixed(px + 34)} ${fixed(py - 3)}" fill="none" stroke="#ffd0b7" stroke-width="1.3" stroke-linecap="round" stroke-opacity="0.64"/>`;
}

function dot(p, color, radius = 5, extra = '') {
  return `<circle cx="${sx(p.x)}" cy="${sy(p.y)}" r="${radius}" fill="${color}" ${extra}/>`;
}

function text(p, value, color = '#9fb0a8', size = 12, anchor = 'start', extra = '') {
  return `<text class="scene-annotation" x="${sx(p.x)}" y="${sy(p.y)}" fill="${color}" font-size="${size}" text-anchor="${anchor}" font-family="inherit" ${extra}>${value}</text>`;
}

function screenText(x, y, value, color = '#9fb0a8', size = 12, anchor = 'start', extra = '') {
  return `<text class="scene-annotation" x="${x}" y="${y}" fill="${color}" font-size="${size}" text-anchor="${anchor}" font-family="inherit" ${extra}>${value}</text>`;
}

function updateCamera(fit) {
  const g = fit.frame;
  const r = fit.rider;
  // Include annotation room as well as the physical geometry. The outer viewBox
  // stays fixed, so upright riders change zoom—not the page layout.
  const minX = Math.min(g.rear.x - g.R, g.front.x - g.R, g.saddle.x - 70, r.hip.x);
  const maxX = Math.max(g.rear.x + g.R, g.front.x + g.R, g.hoods.x + 90, r.head.x + 60);
  const minY = Math.min(g.groundY - 50, g.pedal.y - 60);
  const maxY = Math.max(r.head.y + 70, g.T.y + 70, g.saddle.y + 70);
  const width = Math.max(1, maxX - minX);
  const height = Math.max(1, maxY - minY);
  const scale = Math.min(
    0.48,
    (VIEWBOX.width - 120) / width,
    (VIEWBOX.height - 80) / height,
  );
  camera = {
    scale,
    originX: VIEWBOX.width / 2 - (minX + maxX) / 2 * scale,
    originY: VIEWBOX.height / 2 + (minY + maxY) / 2 * scale,
  };
}

function wheel(p, radius) {
  const x = sx(p.x);
  const y = sy(p.y);
  const r = radius * camera.scale;
  let spokes = '';
  for (let index = 0; index < 20; index += 1) {
    const angle = index * Math.PI / 10;
    spokes += `<line x1="${fixed(x)}" y1="${fixed(y)}" x2="${fixed(x + r * 0.9 * Math.cos(angle))}" y2="${fixed(y + r * 0.9 * Math.sin(angle))}" stroke="${index % 2 ? '#71877e' : '#52675e'}" stroke-width="0.65" opacity="${index % 2 ? 0.58 : 0.72}"/>`;
  }
  return `<circle cx="${fixed(x)}" cy="${fixed(y)}" r="${fixed(r)}" fill="#121a17" fill-opacity="0.16" stroke="#080d0b" stroke-width="8"/>`
    + spokes
    + `<circle cx="${fixed(x)}" cy="${fixed(y)}" r="${fixed(r - 9)}" fill="none" stroke="#9aaea5" stroke-width="1.2" opacity="0.82"/>`
    + `<circle cx="${fixed(x)}" cy="${fixed(y)}" r="${fixed(r - 5)}" fill="none" stroke="#34483f" stroke-width="4"/>`
    + `<circle cx="${fixed(x)}" cy="${fixed(y)}" r="${fixed(r)}" fill="none" stroke="#647a70" stroke-width="3.5"/>`
    + `<circle cx="${fixed(x)}" cy="${fixed(y)}" r="${fixed(r + 0.8)}" fill="none" stroke="#b1c0b9" stroke-width="0.65" opacity="0.55"/>`
    + `<circle cx="${fixed(x)}" cy="${fixed(y)}" r="7.5" fill="#1a2923" stroke="#8ba198" stroke-width="1.2"/>`
    + `<circle cx="${fixed(x)}" cy="${fixed(y)}" r="3" fill="#d4e0da"/>`;
}

function dragHandle(p, id, label) {
  const x = fixed(sx(p.x));
  const y = fixed(sy(p.y));
  return `<g data-handle="${id}" class="drag-handle" aria-label="${label}">`
    + `<title>${label}</title>`
    + `<circle class="handle-hit" cx="${x}" cy="${y}" r="27" fill="transparent"/>`
    + `<circle cx="${x}" cy="${y}" r="21" fill="#c9f56a" opacity="0.14" class="handle-pulse"/>`
    + `<circle class="handle-dot" cx="${x}" cy="${y}" r="11" fill="#c9f56a" stroke="#121a17" stroke-width="3"/>`
    + `<path d="M ${x - 4} ${y} h 8 M ${x} ${y - 4} v 8" stroke="#172019" stroke-width="2" stroke-linecap="round" pointer-events="none"/>`
    + `</g>`;
}

/** Render a fitting snapshot into the supplied SVG element. */
export function renderScene(svg, fit) {
  updateCamera(fit);
  const g = fit.frame;
  const r = fit.rider;
  const frameColor = 'url(#frameGradient)';
  const riderColor = 'url(#riderGradient)';
  const reference = '#3a4c45';
  const secondary = '#91a69d';
  const ink = '#edf4f0';
  const accent = '#c9f56a';

  let scene = `<title>自行车几何与骑手姿态</title>
    <desc>蓝色车架、橙色骑手和绿色可拖动接触点。所有数值也可以在参数面板中调整。</desc>
    <defs>
      <linearGradient id="frameGradient" gradientUnits="userSpaceOnUse" x1="330" y1="180" x2="850" y2="700">
        <stop offset="0" stop-color="#78baff"/><stop offset="0.5" stop-color="#338ced"/><stop offset="1" stop-color="#2370cd"/>
      </linearGradient>
      <linearGradient id="riderGradient" gradientUnits="userSpaceOnUse" x1="540" y1="100" x2="780" y2="680">
        <stop offset="0" stop-color="#ffc5a8"/><stop offset="0.35" stop-color="#ed8050"/><stop offset="0.7" stop-color="#e76624"/><stop offset="1" stop-color="#b94318"/>
      </linearGradient>
      <linearGradient id="saddleGradient" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#829aa4"/><stop offset="0.35" stop-color="#405760"/><stop offset="1" stop-color="#17272c"/>
      </linearGradient>
      <radialGradient id="contactShadow">
        <stop offset="0" stop-color="#020604" stop-opacity="0.62"/><stop offset="1" stop-color="#020604" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="stageHalo" cx="55%" cy="42%" r="62%">
        <stop offset="0" stop-color="#294238" stop-opacity="0.48"/><stop offset="1" stop-color="#121a17" stop-opacity="0"/>
      </radialGradient>
      <pattern id="stageGrid" width="40" height="40" patternUnits="userSpaceOnUse">
        <path d="M 40 0 L 0 0 0 40" fill="none" stroke="#26372f" stroke-width="0.7" opacity="0.58"/>
      </pattern>
      <filter id="softGlow" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="7"/></filter>
      <filter id="frameShadow" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="0" dy="5" stdDeviation="5" flood-color="#050907" flood-opacity="0.45"/></filter>
    </defs>
    <rect width="1160" height="820" fill="url(#stageHalo)"/>
    <rect width="1160" height="820" fill="url(#stageGrid)"/>`;

  // Ground and fitting reference projections. The grid itself stays solid and recessive.
  scene += line({ x: -570, y: g.groundY }, { x: 820, y: g.groundY }, '#50675e', 1.2);
  scene += line({ x: 0, y: g.groundY }, { x: 0, y: 760 }, reference, 1, '3 6', 'opacity="0.65"');
  scene += line({ x: -520, y: 0 }, { x: 820, y: 0 }, reference, 1, '3 6', 'opacity="0.65"');

  scene += `<ellipse cx="${fixed(sx(g.rear.x))}" cy="${fixed(sy(g.groundY) + 5)}" rx="${fixed(g.R * camera.scale * 0.82)}" ry="12" fill="url(#contactShadow)"/>`;
  scene += `<ellipse cx="${fixed(sx(g.front.x))}" cy="${fixed(sy(g.groundY) + 5)}" rx="${fixed(g.R * camera.scale * 0.82)}" ry="12" fill="url(#contactShadow)"/>`;
  scene += wheel(g.rear, g.R);
  scene += wheel(g.front, g.R);

  // Quiet drivetrain details sit behind the main frame tubes.
  scene += line({ x: g.rear.x, y: g.rear.y + 22 }, { x: 0, y: 42 }, '#7c8e85', 1.3, '', 'opacity="0.62"');
  scene += line({ x: g.rear.x, y: g.rear.y - 22 }, { x: 0, y: -42 }, '#7c8e85', 1.3, '', 'opacity="0.62"');
  scene += dot(g.rear, '#17231f', 8, 'stroke="#8ba198" stroke-width="1"');

  // Frame and fork.
  const seatTop = g.seatTop;
  const topEnd = { x: g.T.x - 14, y: g.T.y - 6 };
  const downEnd = { x: g.HB.x + 3, y: g.HB.y + 4 };
  scene += '<g filter="url(#frameShadow)">';
  scene += tube(g.B, g.rear, 12, 9, frameColor);
  scene += tube(seatTop, g.rear, 10, 8, frameColor);
  scene += tube(g.B, seatTop, 16, 12, frameColor);
  scene += tube(g.B, downEnd, 15, 20, frameColor);
  scene += tube(seatTop, topEnd, 11, 13, frameColor);
  scene += tube(g.T, g.HB, 19, 19, frameColor);
  scene += tube(g.HB, g.front, 12, 8, frameColor);
  scene += `<circle cx="${fixed(sx(g.HB.x))}" cy="${fixed(sy(g.HB.y))}" r="7" fill="#338ced"/>`;
  scene += tube(g.T, g.steerTop, 8, 8, frameColor);
  scene += tube(g.stemBase, g.bar, 10, 9, frameColor);
  scene += dot(g.stemBase, '#8ac2fc', 4, 'stroke="#121a17" stroke-width="2"');
  scene += '</g>';

  const stemMid = { x: (g.stemBase.x + g.bar.x) / 2, y: (g.stemBase.y + g.bar.y) / 2 };
  scene += text(stemMid, `${format(g.stemPitch, 1)}°`, secondary, 10, 'middle', 'paint-order="stroke" stroke="#121a17" stroke-width="3"');

  // Handlebar, hoods and drops.
  const barX = sx(g.bar.x);
  const barY = sy(g.bar.y);
  const hoodX = sx(g.hoods.x);
  const hoodY = sy(g.hoods.y);
  const dropX = sx(g.drops.x);
  const dropY = sy(g.drops.y);
  scene += `<path d="M ${fixed(barX)} ${fixed(barY)} L ${fixed(hoodX - 12)} ${fixed(barY)} Q ${fixed(hoodX)} ${fixed(barY)} ${fixed(hoodX)} ${fixed(hoodY)}" fill="none" stroke="#153d64" stroke-width="7" stroke-linecap="round"/>`;
  scene += `<path d="M ${fixed(barX)} ${fixed(barY)} L ${fixed(hoodX - 12)} ${fixed(barY)} Q ${fixed(hoodX)} ${fixed(barY)} ${fixed(hoodX)} ${fixed(hoodY)}" fill="none" stroke="#78baff" stroke-width="4" stroke-linecap="round"/>`;
  scene += `<path d="M ${fixed(hoodX)} ${fixed(hoodY)} C ${fixed(hoodX + 26)} ${fixed(hoodY + 22)} ${fixed(dropX + 30)} ${fixed(dropY - 24)} ${fixed(dropX)} ${fixed(dropY)}" fill="none" stroke="#153d64" stroke-width="7" stroke-linecap="round"/>`;
  scene += `<path d="M ${fixed(hoodX)} ${fixed(hoodY)} C ${fixed(hoodX + 26)} ${fixed(hoodY + 22)} ${fixed(dropX + 30)} ${fixed(dropY - 24)} ${fixed(dropX)} ${fixed(dropY)}" fill="none" stroke="#68aef6" stroke-width="4.2" stroke-linecap="round"/>`;
  scene += `<path d="M ${fixed(dropX)} ${fixed(dropY)} L ${fixed(dropX - 26)} ${fixed(dropY + 6)}" fill="none" stroke="#68aef6" stroke-width="4" stroke-linecap="round"/>`;
  scene += `<path d="M ${fixed(hoodX - 3)} ${fixed(hoodY - 4)} Q ${fixed(hoodX + 5)} ${fixed(hoodY - 8)} ${fixed(hoodX + 11)} ${fixed(hoodY - 1)} L ${fixed(hoodX + 17)} ${fixed(hoodY + 17)} Q ${fixed(hoodX + 17)} ${fixed(hoodY + 23)} ${fixed(hoodX + 12)} ${fixed(hoodY + 24)} L ${fixed(hoodX + 7)} ${fixed(hoodY + 22)} Q ${fixed(hoodX + 10)} ${fixed(hoodY + 12)} ${fixed(hoodX + 3)} ${fixed(hoodY + 6)} Q ${fixed(hoodX - 4)} ${fixed(hoodY + 3)} ${fixed(hoodX - 3)} ${fixed(hoodY - 4)} Z" fill="url(#frameGradient)" stroke="#c7e3fc" stroke-width="0.7"/>`;

  // Saddle and seatpost.
  const saddleX = sx(g.saddle.x);
  const saddleY = sy(g.saddle.y);
  scene += line(seatTop, g.seatPostTop, '#9ab0a7', 3);
  scene += line(g.seatPostTop, g.saddle, '#9ab0a7', 2.5);
  scene += `<path d="M ${fixed(saddleX - 44)} ${fixed(saddleY - 2)} Q ${fixed(saddleX - 46)} ${fixed(saddleY + 4)} ${fixed(saddleX - 33)} ${fixed(saddleY + 5)} L ${fixed(saddleX + 7)} ${fixed(saddleY + 2)} Q ${fixed(saddleX + 17)} ${fixed(saddleY + 1)} ${fixed(saddleX + 16)} ${fixed(saddleY - 2)} Q ${fixed(saddleX)} ${fixed(saddleY - 7)} ${fixed(saddleX - 44)} ${fixed(saddleY - 2)} Z" fill="url(#saddleGradient)" stroke="#8ba2ab" stroke-width="0.8"/>`;
  scene += `<path d="M ${fixed(saddleX - 39)} ${fixed(saddleY - 1)} Q ${fixed(saddleX - 9)} ${fixed(saddleY - 5)} ${fixed(saddleX + 11)} ${fixed(saddleY - 2)}" fill="none" stroke="#d5e2e7" stroke-width="0.9" stroke-opacity="0.62" stroke-linecap="round"/>`;

  // Chainring, crank and pedal.
  const bbX = sx(0);
  const bbY = sy(0);
  const chainringRadius = 47 * camera.scale;
  scene += `<circle cx="${fixed(bbX)}" cy="${fixed(bbY)}" r="${fixed(chainringRadius)}" fill="#121a17" stroke="#153d64" stroke-width="4"/>`;
  scene += `<circle cx="${fixed(bbX)}" cy="${fixed(bbY)}" r="${fixed(chainringRadius)}" fill="none" stroke="#8ac2fc" stroke-width="1.4"/>`;
  scene += `<circle cx="${fixed(bbX)}" cy="${fixed(bbY)}" r="${fixed(42 * camera.scale)}" fill="none" stroke="#338ced" stroke-width="2.5" stroke-dasharray="2 2.5"/>`;
  scene += `<circle cx="${fixed(bbX)}" cy="${fixed(bbY)}" r="${fixed(29 * camera.scale)}" fill="none" stroke="#338ced" stroke-width="3.5"/>`;
  for (let index = 0; index < 5; index += 1) {
    const angle = index * Math.PI * 2 / 5 - Math.PI / 2;
    scene += `<circle cx="${fixed(bbX + Math.cos(angle) * 18 * camera.scale)}" cy="${fixed(bbY + Math.sin(angle) * 18 * camera.scale)}" r="1.4" fill="#c4e2ff"/>`;
  }
  scene += tube(g.B, g.pedal, 8, 6, frameColor);
  scene += `<rect x="${sx(g.pedal.x) - 10}" y="${sy(g.pedal.y) - 3.5}" width="20" height="7" fill="#24372f" stroke="#b7c8c0" stroke-width="0.8" rx="2"/>`;
  scene += `<path d="M ${fixed(sx(g.pedal.x) - 7)} ${fixed(sy(g.pedal.y) - 1)} h 14" stroke="#71877e" stroke-width="1"/>`;

  // Rider: a restrained ghost silhouette—soft light, tapered limbs, no realistic facial detail.
  const neck = {
    x: r.shoulder.x + (r.head.x - r.shoulder.x) * 0.45,
    y: r.shoulder.y + (r.head.y - r.shoulder.y) * 0.45,
  };
  const glowLimbs = [
    [r.hip, r.shoulder, 23], [r.shoulder, r.elbow, 17], [r.elbow, r.hand, 15],
    [r.hip, r.knee, 26], [r.knee, r.foot, 21], [r.shoulder, neck, 12],
  ];
  scene += '<g filter="url(#softGlow)" opacity="0.2">';
  glowLimbs.forEach(([a, b, width]) => { scene += line(a, b, '#ff8b52', width); });
  scene += dot(r.head, '#ff8b52', 23);
  scene += '</g><g opacity="0.62">';
  scene += bodySegment(r.hip, r.knee, 15, 10.5, riderColor);
  scene += bodySegment(r.knee, r.foot, 10.5, 7, riderColor);
  scene += shoeSilhouette(r.foot, g.pedal, riderColor);
  scene += torsoSilhouette(r.hip, r.shoulder, riderColor);
  scene += bodySegment(r.shoulder, neck, 7, 8, riderColor);
  scene += bodySegment(r.shoulder, r.elbow, 9, 7, riderColor);
  scene += bodySegment(r.elbow, r.hand, 7, 5.5, riderColor);
  scene += handSilhouette(r.hand, r.elbow, riderColor);
  scene += dot(r.head, riderColor, 17, 'fill-opacity="0.55" stroke="#ffc4a5" stroke-width="1.2" stroke-opacity="0.85"');
  scene += `<path d="M ${fixed(sx(r.head.x) - 18)} ${fixed(sy(r.head.y) - 2)} Q ${fixed(sx(r.head.x) - 15)} ${fixed(sy(r.head.y) - 21)} ${fixed(sx(r.head.x) + 2)} ${fixed(sy(r.head.y) - 23)} Q ${fixed(sx(r.head.x) + 17)} ${fixed(sy(r.head.y) - 22)} ${fixed(sx(r.head.x) + 21)} ${fixed(sy(r.head.y) - 8)}" fill="none" stroke="#ffd0b7" stroke-width="2.7" stroke-linecap="round" opacity="0.82"/>`;
  scene += '</g>';
  [[r.hip, 4], [r.elbow, 3.5], [r.knee, 4]].forEach(([joint, radius]) => {
    scene += dot(joint, '#ffd0b7', radius, 'stroke="#121a17" stroke-width="1.5" opacity="0.85"');
  });

  scene += dot(g.hoods, accent, 5, 'stroke="#121a17" stroke-width="2"');
  scene += dragHandle(g.saddle, 'saddle', '拖动座垫以调整高度和前后位置');
  scene += dragHandle(g.pedal, 'pedal', '拖动脚踏以调整曲柄角度');
  scene += dragHandle(r.shoulder, 'torso', '拖动肩部以调整躯干前倾角');

  // Sparse direct labels keep identity readable without relying on colour alone.
  scene += text({ x: g.rear.x, y: g.groundY - 30 }, '后轴', secondary, 11, 'middle');
  scene += text({ x: g.front.x, y: g.groundY - 30 }, '前轴', secondary, 11, 'middle');
  scene += text({ x: 0, y: -34 }, 'BB', secondary, 11, 'middle');
  scene += text({ x: r.head.x, y: r.head.y + 38 }, `躯干 ${format(r.torsoAng)}°`, ink, 12, 'middle', 'paint-order="stroke" stroke="#121a17" stroke-width="4"');
  scene += text({ x: r.knee.x, y: r.knee.y - 27 }, `膝 ${format(r.kneeAng)}°`, ink, 12, 'middle', 'paint-order="stroke" stroke="#121a17" stroke-width="4"');

  scene += screenText(sx(g.hoods.x), sy(g.hoods.y) - 25, '手变 · 算定', ink, 11, 'middle', 'paint-order="stroke" stroke="#121a17" stroke-width="4"');
  scene += screenText(sx(g.saddle.x), sy(g.saddle.y) - 30, '座垫 · 拖动', accent, 11, 'middle', 'font-weight="700" paint-order="stroke" stroke="#121a17" stroke-width="4"');
  scene += screenText(sx(g.pedal.x), sy(g.pedal.y) + 34, '脚踏 · 拖动', accent, 11, 'middle', 'font-weight="700" paint-order="stroke" stroke="#121a17" stroke-width="4"');
  scene += screenText(sx(r.shoulder.x) + 25, sy(r.shoulder.y) - 23, '躯干 · 拖动', accent, 11, 'start', 'font-weight="700" paint-order="stroke" stroke="#121a17" stroke-width="4"');

  if (!r.armOK) {
    scene += screenText(sx(g.hoods.x), sy(g.hoods.y) + 49, '⚠ 手臂够不到车把', '#ff8d8d', 12, 'middle', 'font-weight="650" paint-order="stroke" stroke="#121a17" stroke-width="4"');
  }
  if (!r.legOK) {
    scene += screenText(sx(g.foot.x), sy(g.foot.y) + 55, '⚠ 腿够不到踏板', '#ff8d8d', 12, 'middle', 'font-weight="650" paint-order="stroke" stroke="#121a17" stroke-width="4"');
  }

  svg.innerHTML = scene;
}

/** Convert a pointer event in the SVG back into the fitting coordinate system. */
export function pointerToModel(svg, event) {
  const rect = svg.getBoundingClientRect();
  const viewX = (event.clientX - rect.left) / rect.width * VIEWBOX.width;
  const viewY = (event.clientY - rect.top) / rect.height * VIEWBOX.height;
  return {
    x: (viewX - camera.originX) / camera.scale,
    y: (camera.originY - viewY) / camera.scale,
  };
}
