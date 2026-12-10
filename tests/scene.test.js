import test from 'node:test';
import assert from 'node:assert/strict';
import { cloneConfiguration } from '../src/configuration.js';
import { calculateFit } from '../src/fitting.js';
import { renderScene, pointerToModel } from '../src/scene.js';

function riderHeadScreenY(configuration) {
  const svg = { innerHTML: '' };
  renderScene(svg, calculateFit(configuration));
  const head = svg.innerHTML.match(/<circle cx="([\d.-]+)" cy="([\d.-]+)" r="17" fill="url\(#riderGradient\)"/);
  assert.ok(head, 'the rider head should be rendered');
  return Number(head[2]);
}

test('near-upright rider head stays inside the scene', () => {
  const configuration = cloneConfiguration();
  configuration.rider.torsoAng = 70;
  const screenY = riderHeadScreenY(configuration);
  assert.ok(screenY >= 24 && screenY <= 796, `rider head y=${screenY} should remain inside the 820px scene`);
});

test('tallest allowed rider and saddle still fit the scene', () => {
  const configuration = cloneConfiguration();
  configuration.frame.seatTube = 650;
  configuration.frame.sta = 78;
  configuration.saddle.saddleLen = 320;
  configuration.rider.torso = 640;
  configuration.rider.torsoAng = 70;
  const screenY = riderHeadScreenY(configuration);
  assert.ok(screenY >= 24 && screenY <= 796, `tall rider head y=${screenY} should remain inside the scene`);
});

test('rider includes abstract hand and shoe silhouettes', () => {
  const svg = { innerHTML: '' };
  renderScene(svg, calculateFit(cloneConfiguration()));
  assert.match(svg.innerHTML, /<path class="rider-hand"/);
  assert.match(svg.innerHTML, /<path class="rider-shoe"/);
});

test('pointer conversion uses the same dynamic camera as the scene', () => {
  const configuration = cloneConfiguration();
  configuration.rider.torsoAng = 70;
  const fit = calculateFit(configuration);
  const svg = {
    innerHTML: '',
    getBoundingClientRect: () => ({ left: 20, top: 30, width: 580, height: 410 }),
  };
  renderScene(svg, fit);
  const head = svg.innerHTML.match(/<circle cx="([\d.-]+)" cy="([\d.-]+)" r="17" fill="url\(#riderGradient\)"/);
  assert.ok(head);
  const point = pointerToModel(svg, {
    clientX: 20 + Number(head[1]) / 2,
    clientY: 30 + Number(head[2]) / 2,
  });
  assert.ok(Math.abs(point.x - fit.rider.head.x) < 1e-8);
  assert.ok(Math.abs(point.y - fit.rider.head.y) < 1e-8);
});
