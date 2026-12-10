import test from 'node:test';
import assert from 'node:assert/strict';
import { cloneConfiguration, createPresetConfiguration, FRAME_PRESETS, setParameter } from '../src/configuration.js';
import { calculateFit, crankAngleFromPoint, saddlePlacementFromPoint, torsoAngleFromPoint } from '../src/fitting.js';

const closeTo = (actual, expected, epsilon = 1e-8) => {
  assert.ok(Math.abs(actual - expected) < epsilon, `${actual} should be close to ${expected}`);
};

test('default configuration produces the expected frame anchors and a finite rider', () => {
  const fit = calculateFit(cloneConfiguration());
  assert.deepEqual(fit.frame.B, { x: 0, y: 0 });
  assert.deepEqual(fit.frame.T, { x: 390, y: 522 });
  assert.equal(fit.frame.rear.y, 70);
  assert.equal(fit.frame.front.y, 70);
  closeTo(fit.frame.rear.x, -Math.sqrt(405 ** 2 - 70 ** 2));
  closeTo(Math.hypot(fit.frame.seatPostTop.x, fit.frame.seatPostTop.y), 521 + 180);
  for (const joint of ['hip', 'shoulder', 'elbow', 'hand', 'knee', 'foot', 'head']) {
    assert.ok(Number.isFinite(fit.rider[joint].x), `${joint}.x should be finite`);
    assert.ok(Number.isFinite(fit.rider[joint].y), `${joint}.y should be finite`);
  }
});

test('seatpost exposure moves the saddle without changing frame geometry', () => {
  const beforeConfiguration = cloneConfiguration();
  const afterConfiguration = cloneConfiguration();
  afterConfiguration.saddle.saddleLen += 20;
  const before = calculateFit(beforeConfiguration);
  const after = calculateFit(afterConfiguration);

  assert.deepEqual(after.frame.T, before.frame.T);
  assert.deepEqual(after.frame.HB, before.frame.HB);
  assert.deepEqual(after.frame.seatTop, before.frame.seatTop);
  assert.deepEqual(after.frame.front, before.frame.front);
  assert.equal(after.metrics.wheelbase, before.metrics.wheelbase);
  closeTo(Math.hypot(
    after.frame.seatPostTop.x - before.frame.seatPostTop.x,
    after.frame.seatPostTop.y - before.frame.seatPostTop.y,
  ), 20);
});

test('positive setback moves the saddle backwards without changing its height', () => {
  const configuration = cloneConfiguration();
  const before = calculateFit(configuration);
  configuration.saddle.setback += 10;
  const after = calculateFit(configuration);
  closeTo(after.frame.saddle.x, before.frame.saddle.x - 10);
  assert.equal(after.frame.saddle.y, before.frame.saddle.y);
});

test('crank rotation preserves crank length and leaves the frame fixed', () => {
  const configuration = cloneConfiguration();
  const before = calculateFit(configuration);
  configuration.drivetrain.crankAngle = 90;
  const after = calculateFit(configuration);
  closeTo(after.frame.pedal.x, 0);
  closeTo(after.frame.pedal.y, configuration.drivetrain.crankLen);
  closeTo(Math.hypot(after.frame.pedal.x, after.frame.pedal.y), configuration.drivetrain.crankLen);
  assert.deepEqual(after.frame.T, before.frame.T);
  assert.deepEqual(after.frame.saddle, before.frame.saddle);
});

test('arm reach and arm margin report the same reachability state', () => {
  const configuration = cloneConfiguration();
  configuration.frame.reach = 430;
  configuration.cockpit.stemLen = 150;
  configuration.cockpit.barReach = 100;
  configuration.rider.torsoAng = 70;
  configuration.rider.upperArm = 260;
  configuration.rider.foreArm = 220;
  const fit = calculateFit(configuration);
  assert.equal(fit.rider.armOK, false);
  assert.ok(fit.metrics.armMargin < 0);
  assert.notDeepEqual(fit.rider.hand, fit.rider.handTarget);
});

test('leg reach warning appears when the pedal is beyond inseam length', () => {
  const configuration = cloneConfiguration();
  configuration.rider.inseam = 720;
  const fit = calculateFit(configuration);
  assert.equal(fit.rider.legOK, false);
  assert.ok(fit.rider.dLeg > configuration.rider.inseam);
});

test('saddle inverse calculation recovers saddle assembly parameters', () => {
  const configuration = cloneConfiguration();
  const fit = calculateFit(configuration);
  const placement = saddlePlacementFromPoint(configuration, fit.frame.saddle);
  closeTo(placement.saddleLen, configuration.saddle.saddleLen);
  closeTo(placement.setback, configuration.saddle.setback);
});

test('crank inverse calculation normalises angles and five-degree steps', () => {
  assert.equal(crankAngleFromPoint({ x: 1, y: 0 }), 0);
  assert.equal(crankAngleFromPoint({ x: -1, y: 0 }), 180);
  assert.equal(crankAngleFromPoint({ x: 0, y: -1 }), 270);
  assert.equal(crankAngleFromPoint({ x: -0.1, y: -1 }), 265);
});

test('torso inverse calculation recovers the shoulder angle around the hip', () => {
  for (const angle of [35, 70]) {
    const configuration = cloneConfiguration();
    configuration.rider.torsoAng = angle;
    const fit = calculateFit(configuration);
    closeTo(torsoAngleFromPoint(fit.rider.hip, fit.rider.shoulder), angle);
  }
});

test('calculation does not mutate the configuration', () => {
  const configuration = cloneConfiguration();
  const snapshot = structuredClone(configuration);
  calculateFit(configuration);
  assert.deepEqual(configuration, snapshot);
});

test('all presets produce finite geometry and independent configurations', () => {
  for (const preset of FRAME_PRESETS) {
    const configuration = createPresetConfiguration(preset.id);
    const fit = calculateFit(configuration);
    assert.ok(Number.isFinite(fit.metrics.wheelbase), preset.id);
    assert.ok(Number.isFinite(fit.metrics.trail), preset.id);
    assert.ok(Number.isFinite(fit.rider.kneeAng), preset.id);
    assert.equal(configuration.frame.stack, preset.patch.frame.stack);
  }

  const first = createPresetConfiguration('madrid-470');
  const second = createPresetConfiguration('madrid-470');
  first.frame.stack = 600;
  assert.notEqual(second.frame.stack, 600);
});

test('parameter updates clamp values and remove floating-point step noise', () => {
  const configuration = cloneConfiguration();
  setParameter(configuration, 'frame.stack', 560.7000122070312);
  assert.equal(configuration.frame.stack, 560.7);
  setParameter(configuration, 'frame.stack', 999);
  assert.equal(configuration.frame.stack, 620);
  setParameter(configuration, 'frame.stack', -10);
  assert.equal(configuration.frame.stack, 470);
});
