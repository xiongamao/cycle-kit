// Pure fitting calculations. Coordinates are millimetres, with the BB at (0, 0),
// x pointing forwards and y pointing up. This module has no DOM dependencies.

const rad = degrees => degrees * Math.PI / 180;
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

function intersect(A, B, radiusA, radiusB, pick) {
  const dx = B.x - A.x;
  const dy = B.y - A.y;
  const distance = Math.hypot(dx, dy);
  if (distance > radiusA + radiusB || distance < Math.abs(radiusA - radiusB) || distance === 0) {
    return null;
  }

  const a = (radiusA ** 2 - radiusB ** 2 + distance ** 2) / (2 * distance);
  const h = Math.sqrt(Math.max(0, radiusA ** 2 - a ** 2));
  const baseX = A.x + a * dx / distance;
  const baseY = A.y + a * dy / distance;
  const perpendicularX = -dy / distance;
  const perpendicularY = dx / distance;
  const first = { x: baseX + h * perpendicularX, y: baseY + h * perpendicularY };
  const second = { x: baseX - h * perpendicularX, y: baseY - h * perpendicularY };
  return pick(first, second);
}

function angleAt(A, B, C) {
  const first = { x: A.x - B.x, y: A.y - B.y };
  const second = { x: C.x - B.x, y: C.y - B.y };
  const cosine = (first.x * second.x + first.y * second.y)
    / (Math.hypot(first.x, first.y) * Math.hypot(second.x, second.y));
  return Math.acos(clamp(cosine, -1, 1)) * 180 / Math.PI;
}

function calculateFrame(p) {
  const wheelRadius = 340;
  const headAngle = rad(p.hta);
  const seatAngle = rad(p.sta);
  const rear = {
    x: -Math.sqrt(Math.max(0, p.cs ** 2 - p.bbDrop ** 2)),
    y: p.bbDrop,
  };
  const headTop = { x: p.reach, y: p.stack };
  const headDirection = { x: Math.cos(headAngle), y: -Math.sin(headAngle) };
  const headBottom = {
    x: headTop.x + p.htLen * headDirection.x,
    y: headTop.y + p.htLen * headDirection.y,
  };
  const forkLengthToAxle = (p.stack - p.bbDrop + p.forkRake * Math.cos(headAngle)) / Math.sin(headAngle);
  const front = {
    x: p.reach + forkLengthToAxle * headDirection.x + p.forkRake * Math.sin(headAngle),
    y: p.bbDrop,
  };
  const groundY = p.bbDrop - wheelRadius;
  const steeringDistanceToGround = (p.stack - groundY) / Math.sin(headAngle);
  const steeringXAtGround = p.reach + steeringDistanceToGround * headDirection.x;
  const seatDirection = { x: -Math.cos(seatAngle), y: Math.sin(seatAngle) };
  const seatTop = {
    x: seatDirection.x * p.seatTube,
    y: seatDirection.y * p.seatTube,
  };
  const seatPostTop = {
    x: seatDirection.x * (p.seatTube + p.saddleLen),
    y: seatDirection.y * (p.seatTube + p.saddleLen),
  };
  const saddle = { x: seatPostTop.x - p.setback, y: seatPostTop.y };
  const hip = { x: saddle.x - 6, y: saddle.y - 6 };

  const cockpitRise = p.steerer + p.spacers;
  const steerTop = {
    x: headTop.x - cockpitRise * headDirection.x,
    y: headTop.y - cockpitRise * headDirection.y,
  };
  const stemBase = { ...steerTop };
  const stemPitch = (90 - p.hta) + p.stemAng;
  const stemAngle = rad(stemPitch);
  const bar = {
    x: stemBase.x + p.stemLen * Math.cos(stemAngle),
    y: stemBase.y + p.stemLen * Math.sin(stemAngle),
  };
  const hoods = { x: bar.x + p.barReach, y: bar.y + 8 };
  const drops = { x: bar.x + p.barReach * 0.92, y: bar.y - p.barDrop };

  const crankAngle = rad(p.crankAngle);
  const pedal = { x: p.crankLen * Math.cos(crankAngle), y: p.crankLen * Math.sin(crankAngle) };
  const foot = { x: pedal.x + 18, y: pedal.y + 26 };

  return {
    R: wheelRadius,
    B: { x: 0, y: 0 },
    rear,
    front,
    T: headTop,
    HB: headBottom,
    seatDir: seatDirection,
    seatTop,
    seatPostTop,
    saddle,
    hip,
    steerTop,
    stemBase,
    bar,
    hoods,
    drops,
    pedal,
    foot,
    groundY,
    stemPitch,
    wheelbase: front.x - rear.x,
    trail: steeringXAtGround - front.x,
  };
}

function calculateRider(frame, p) {
  const hip = frame.hip;
  const handTarget = frame.hoods;
  const foot = frame.foot;
  const torsoAngle = rad(p.torsoAng);
  const shoulder = {
    x: hip.x + p.torso * Math.cos(torsoAngle),
    y: hip.y + p.torso * Math.sin(torsoAngle),
  };
  const head = { x: shoulder.x + 34, y: shoulder.y + 150 };

  const shoulderToHand = Math.hypot(handTarget.x - shoulder.x, handTarget.y - shoulder.y);
  const armLength = p.upperArm + p.foreArm;
  const armOK = shoulderToHand <= armLength + 1e-6;
  const elbow = armOK
    ? intersect(shoulder, handTarget, p.upperArm, p.foreArm, (first, second) => first.y < second.y ? first : second)
    : {
        x: shoulder.x + (handTarget.x - shoulder.x) * p.upperArm / shoulderToHand,
        y: shoulder.y + (handTarget.y - shoulder.y) * p.upperArm / shoulderToHand,
      };
  const hand = armOK ? handTarget : {
    x: shoulder.x + (handTarget.x - shoulder.x) * armLength / shoulderToHand,
    y: shoulder.y + (handTarget.y - shoulder.y) * armLength / shoulderToHand,
  };

  const thigh = p.inseam * 0.5;
  const shin = p.inseam * 0.5;
  const hipToFoot = Math.hypot(foot.x - hip.x, foot.y - hip.y);
  const legOK = hipToFoot <= thigh + shin + 1e-6;
  const knee = legOK
    ? intersect(hip, foot, thigh, shin, (first, second) => first.x > second.x ? first : second)
    : {
        x: hip.x + thigh * (foot.x - hip.x) / hipToFoot,
        y: hip.y + thigh * (foot.y - hip.y) / hipToFoot,
      };

  return {
    hip,
    shoulder,
    elbow,
    hand,
    handTarget,
    knee,
    foot,
    head,
    dSH: shoulderToHand,
    dLeg: hipToFoot,
    armOK,
    legOK,
    torsoAng: p.torsoAng,
    kneeAng: angleAt(hip, knee, foot),
    elbowAng: angleAt(shoulder, elbow, hand),
  };
}

/**
 * Calculate the complete fitting snapshot from one configuration.
 * Configuration groups: frame, saddle, cockpit, drivetrain and rider.
 * The returned points can be rendered by SVG, Canvas or another adapter.
 */
export function calculateFit(configuration) {
  const p = {
    ...configuration.frame,
    ...configuration.saddle,
    ...configuration.cockpit,
    ...configuration.drivetrain,
    ...configuration.rider,
  };
  const frame = calculateFrame(p);
  const rider = calculateRider(frame, p);

  return {
    frame,
    rider,
    metrics: {
      wheelbase: frame.wheelbase,
      trail: frame.trail,
      saddleToHood: frame.saddle.y - frame.hoods.y,
      stemPitch: frame.stemPitch,
      torsoAngle: rider.torsoAng,
      kneeAngle: rider.kneeAng,
      armMargin: p.upperArm + p.foreArm - rider.dSH,
      shoulderToHood: rider.dSH,
    },
  };
}

/** Inverse of the saddle assembly calculation, before applying control limits. */
export function saddlePlacementFromPoint(configuration, point) {
  const seatAngle = rad(configuration.frame.sta);
  const saddleLen = point.y / Math.sin(seatAngle) - configuration.frame.seatTube;
  const setback = -(configuration.frame.seatTube + saddleLen) * Math.cos(seatAngle) - point.x;
  return { saddleLen, setback };
}

/** Return the torso angle around the hip, before applying control limits. */
export function torsoAngleFromPoint(hip, point) {
  return Math.atan2(point.y - hip.y, point.x - hip.x) * 180 / Math.PI;
}

/** Return a crank angle in degrees, normalised to the same five-degree steps as the UI. */
export function crankAngleFromPoint(point) {
  const angle = Math.atan2(point.y, point.x) * 180 / Math.PI;
  return Math.round(((angle % 360 + 360) % 360) / 5) * 5 % 360;
}
