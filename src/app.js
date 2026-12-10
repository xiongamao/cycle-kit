import {
  CONTROL_SECTIONS,
  FRAME_PRESETS,
  cloneConfiguration,
  createPresetConfiguration,
  formatParameter,
  getControl,
  getParameter,
  setParameter,
} from './configuration.js';
import { calculateFit, crankAngleFromPoint, saddlePlacementFromPoint, torsoAngleFromPoint } from './fitting.js';
import { pointerToModel, renderScene } from './scene.js';

const elements = {
  preset: document.querySelector('#preset-select'),
  presetCount: document.querySelector('#preset-count'),
  controls: document.querySelector('#control-content'),
  scene: document.querySelector('#scene'),
  sceneTitle: document.querySelector('#scene-title'),
  sceneStack: document.querySelector('#scene-stack'),
  sceneReach: document.querySelector('#scene-reach'),
  wheelbase: document.querySelector('#scene-wheelbase'),
  trail: document.querySelector('#scene-trail'),
  stem: document.querySelector('#scene-stem'),
  metrics: document.querySelector('#metric-grid'),
  fitStatus: document.querySelector('#fit-status'),
  reset: document.querySelector('#reset-button'),
  export: document.querySelector('#export-button'),
  import: document.querySelector('#import-button'),
  importFile: document.querySelector('#import-file'),
  toast: document.querySelector('#toast'),
};

let configuration = cloneConfiguration();
let selectedPreset = 'custom';
let activeSection = 'frame';
let dragTarget = null;
let currentFit = null;
let toastTimer;

const pathId = path => path.replace('.', '-');
const formatMetric = (value, digits = 0) => Number(value).toFixed(digits);
const signedMetric = value => `${value >= 0 ? '+' : ''}${formatMetric(value)}`;

function showToast(message) {
  window.clearTimeout(toastTimer);
  elements.toast.textContent = message;
  elements.toast.classList.add('is-visible');
  toastTimer = window.setTimeout(() => elements.toast.classList.remove('is-visible'), 2600);
}

function buildPresetOptions() {
  for (const preset of FRAME_PRESETS) {
    const option = document.createElement('option');
    option.value = preset.id;
    option.textContent = `${preset.model} · ${preset.size}`;
    elements.preset.append(option);
  }
  elements.presetCount.textContent = String(FRAME_PRESETS.length).padStart(2, '0');
}

function controlMarkup(control) {
  const id = pathId(control.path);
  const value = getParameter(configuration, control.path);
  const decimals = control.step < 1 ? 1 : 0;
  const progress = (value - control.min) / (control.max - control.min) * 100;
  const note = control.note ? `<small>${control.note}</small>` : '';
  const options = control.options ? `<div class="option-list" aria-label="常用${control.label}规格">${control.options.map(option => `
    <button type="button" data-option-path="${control.path}" data-value="${option}" class="${option === value ? 'is-active' : ''}" aria-pressed="${option === value}">${formatParameter(option, control.step)}</button>
  `).join('')}</div>` : '';

  return `<div class="control-row">
    <div class="control-label">
      <label class="control-name" for="number-${id}">${control.label}${note}</label>
      <div class="number-field">
        <input id="number-${id}" type="number" data-number-path="${control.path}" min="${control.min}" max="${control.max}" step="${control.step}" value="${formatParameter(value, control.step)}" aria-label="${control.label}精确数值">
        <span>${control.unit}</span>
      </div>
    </div>
    <input class="control-range" id="range-${id}" type="range" data-range-path="${control.path}" min="${control.min}" max="${control.max}" step="${control.step}" value="${value}" aria-label="${control.label}" style="--range-progress:${progress}%" data-decimals="${decimals}">
    ${options}
  </div>`;
}

function renderControls() {
  const section = CONTROL_SECTIONS.find(item => item.id === activeSection);
  const groups = new Map();
  for (const control of section.controls) {
    if (!groups.has(control.group)) groups.set(control.group, []);
    groups.get(control.group).push(control);
  }

  elements.controls.setAttribute('aria-labelledby', `tab-${activeSection}`);
  elements.controls.innerHTML = `<div class="control-section-intro"><h2>${section.label}</h2><p>${section.description}</p></div>
    <div class="control-section-controls">${[...groups.entries()].map(([label, controls]) => `
      <section class="control-group" aria-labelledby="group-${activeSection}-${label}">
        <h3 class="control-group-title" id="group-${activeSection}-${label}">${label}</h3>
        ${controls.map(controlMarkup).join('')}
      </section>`).join('')}
    </div>`;

  elements.controls.querySelectorAll('[data-range-path]').forEach(input => {
    input.addEventListener('input', () => updateParameter(input.dataset.rangePath, Number(input.value)));
  });
  elements.controls.querySelectorAll('[data-number-path]').forEach(input => {
    input.addEventListener('input', () => {
      if (input.value === '') return;
      const value = Number(input.value);
      if (Number.isFinite(value)) updateParameter(input.dataset.numberPath, value, input);
    });
    input.addEventListener('change', () => syncControls());
  });
  elements.controls.querySelectorAll('[data-option-path]').forEach(button => {
    button.addEventListener('click', () => updateParameter(button.dataset.optionPath, Number(button.dataset.value)));
  });
}

function syncControls() {
  elements.controls.querySelectorAll('[data-range-path]').forEach(input => {
    const control = getControl(input.dataset.rangePath);
    const value = getParameter(configuration, input.dataset.rangePath);
    input.value = value;
    input.style.setProperty('--range-progress', `${(value - control.min) / (control.max - control.min) * 100}%`);
  });
  elements.controls.querySelectorAll('[data-number-path]').forEach(input => {
    if (input === document.activeElement && input.value !== '') return;
    const control = getControl(input.dataset.numberPath);
    input.value = formatParameter(getParameter(configuration, input.dataset.numberPath), control.step);
  });
  elements.controls.querySelectorAll('[data-option-path]').forEach(button => {
    const active = getParameter(configuration, button.dataset.optionPath) === Number(button.dataset.value);
    button.classList.toggle('is-active', active);
    button.setAttribute('aria-pressed', String(active));
  });
}

function markAsCustom() {
  selectedPreset = 'custom';
  elements.preset.value = 'custom';
}

function updateParameter(path, value, sourceInput) {
  setParameter(configuration, path, value);
  markAsCustom();
  renderFit();
  syncControls();
  if (sourceInput && Number(sourceInput.value) !== getParameter(configuration, path)) {
    sourceInput.value = formatParameter(getParameter(configuration, path), getControl(path).step);
  }
}

const icons = {
  check: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="m4 8 2.5 2.5L12 5"/></svg>',
  alert: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 2 14 13H2L8 2Z"/><path d="M8 6v3m0 2v.2"/></svg>',
  live: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8h10M8 3v10"/></svg>',
};

function metricCard({ index, label, value, unit, description, state = 'neutral', stateLabel = '实时' }) {
  return `<article class="metric-card is-${state}" data-index="${index}">
    <div class="metric-top"><span class="metric-label">${label}</span><span class="metric-state">${icons[state === 'critical' ? 'alert' : state === 'good' ? 'check' : 'live']}${stateLabel}</span></div>
    <div class="metric-value">${value}<small>${unit}</small></div>
    <p class="metric-description">${description}</p>
  </article>`;
}

function renderMetrics(fit) {
  const { metrics, rider } = fit;
  elements.metrics.innerHTML = [
    metricCard({ index: '01', label: '手变落差', value: formatMetric(metrics.saddleToHood), unit: 'mm', description: '座垫 − 手变 · 正值为座垫更高' }),
    metricCard({ index: '02', label: '躯干角', value: formatMetric(metrics.torsoAngle), unit: '°', description: '躯干与水平线夹角 · 越小越趴', state: rider.armOK ? 'good' : 'critical', stateLabel: rider.armOK ? '手臂可及' : '手臂不可及' }),
    metricCard({ index: '03', label: '膝角', value: formatMetric(metrics.kneeAngle), unit: '°', description: '当前曲柄角度下的膝关节夹角', state: rider.legOK ? 'good' : 'critical', stateLabel: rider.legOK ? '腿部可及' : '腿部不可及' }),
    metricCard({ index: '04', label: '手臂余量', value: signedMetric(metrics.armMargin), unit: 'mm', description: '上臂 + 前臂 − 肩到手变距离', state: rider.armOK ? 'good' : 'critical', stateLabel: rider.armOK ? '可触及' : '超出范围' }),
  ].join('');

  const reachable = rider.armOK && rider.legOK;
  elements.fitStatus.className = `fit-status ${reachable ? 'is-ready' : 'is-warning'}`;
  const problems = [!rider.armOK ? '手臂' : '', !rider.legOK ? '腿部' : ''].filter(Boolean).join('、');
  elements.fitStatus.innerHTML = `${reachable ? icons.check : icons.alert}<span>${reachable ? '接触点可及' : `${problems}超出可及范围`}</span>`;
}

function renderFit() {
  const fit = calculateFit(configuration);
  currentFit = fit;
  renderScene(elements.scene, fit);
  renderMetrics(fit);

  const preset = FRAME_PRESETS.find(item => item.id === selectedPreset);
  elements.sceneTitle.textContent = preset ? `${preset.model} · ${preset.size}` : '自定义设定';
  elements.sceneStack.innerHTML = `${formatParameter(configuration.frame.stack, 0.5)}<small> mm</small>`;
  elements.sceneReach.innerHTML = `${formatParameter(configuration.frame.reach, 0.5)}<small> mm</small>`;
  elements.wheelbase.textContent = `${formatMetric(fit.metrics.wheelbase)} mm`;
  elements.trail.textContent = `${formatMetric(fit.metrics.trail)} mm`;
  elements.stem.textContent = `${formatMetric(fit.metrics.stemPitch, 1)}°`;
}

function selectSection(id, focus = false) {
  activeSection = id;
  document.querySelectorAll('[data-section]').forEach(button => {
    const active = button.dataset.section === id;
    button.setAttribute('aria-selected', String(active));
    button.tabIndex = active ? 0 : -1;
    if (active && focus) button.focus();
  });
  renderControls();
}

function exportConfiguration() {
  const payload = {
    format: 'cycle-kit/fitting@1',
    configuration,
  };
  const blob = new Blob([`${JSON.stringify(payload, null, 2)}\n`], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `cycle-kit-${selectedPreset}.json`;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
  showToast('配置已导出为 JSON');
}

function normaliseImportedConfiguration(source) {
  const next = cloneConfiguration();
  let importedValues = 0;
  for (const section of CONTROL_SECTIONS) {
    for (const control of section.controls) {
      const [group, key] = control.path.split('.');
      const value = source?.[group]?.[key];
      if (typeof value === 'number' && Number.isFinite(value)) {
        setParameter(next, control.path, value);
        importedValues += 1;
      }
    }
  }
  if (importedValues === 0) throw new Error('文件中没有可识别的 fitting 参数');
  return next;
}

async function importConfiguration(file) {
  try {
    const parsed = JSON.parse(await file.text());
    configuration = normaliseImportedConfiguration(parsed.configuration ?? parsed);
    selectedPreset = 'custom';
    elements.preset.value = 'custom';
    renderControls();
    renderFit();
    showToast('配置已导入，未包含的参数使用默认值');
  } catch (error) {
    showToast(`导入失败：${error.message}`);
  } finally {
    elements.importFile.value = '';
  }
}

elements.preset.addEventListener('change', () => {
  selectedPreset = elements.preset.value;
  if (selectedPreset !== 'custom') configuration = createPresetConfiguration(selectedPreset);
  renderControls();
  renderFit();
});

document.querySelectorAll('[data-section]').forEach(button => {
  button.addEventListener('click', () => selectSection(button.dataset.section));
  button.addEventListener('keydown', event => {
    const tabs = [...document.querySelectorAll('[data-section]')];
    const current = tabs.indexOf(button);
    let next = null;
    if (event.key === 'ArrowRight') next = (current + 1) % tabs.length;
    if (event.key === 'ArrowLeft') next = (current - 1 + tabs.length) % tabs.length;
    if (event.key === 'Home') next = 0;
    if (event.key === 'End') next = tabs.length - 1;
    if (next !== null) {
      event.preventDefault();
      selectSection(tabs[next].dataset.section, true);
    }
  });
});

elements.scene.addEventListener('pointerdown', event => {
  const handle = event.target.closest?.('[data-handle]');
  if (!handle) return;
  dragTarget = handle.dataset.handle;
  elements.scene.setPointerCapture(event.pointerId);
  event.preventDefault();
});

elements.scene.addEventListener('pointermove', event => {
  if (!dragTarget) return;
  const point = pointerToModel(elements.scene, event);
  if (dragTarget === 'saddle') {
    const placement = saddlePlacementFromPoint(configuration, point);
    setParameter(configuration, 'saddle.saddleLen', placement.saddleLen);
    setParameter(configuration, 'saddle.setback', placement.setback);
  } else if (dragTarget === 'pedal') {
    setParameter(configuration, 'drivetrain.crankAngle', crankAngleFromPoint(point));
  } else if (dragTarget === 'torso') {
    setParameter(configuration, 'rider.torsoAng', torsoAngleFromPoint(currentFit.frame.hip, point));
  }
  markAsCustom();
  renderFit();
  syncControls();
});

for (const eventName of ['pointerup', 'pointercancel']) {
  elements.scene.addEventListener(eventName, event => {
    dragTarget = null;
    if (elements.scene.hasPointerCapture(event.pointerId)) elements.scene.releasePointerCapture(event.pointerId);
  });
}

elements.reset.addEventListener('click', () => {
  configuration = cloneConfiguration();
  selectedPreset = 'custom';
  elements.preset.value = 'custom';
  renderControls();
  renderFit();
  showToast('已恢复默认参数');
});
elements.export.addEventListener('click', exportConfiguration);
elements.import.addEventListener('click', () => elements.importFile.click());
elements.importFile.addEventListener('change', () => {
  const [file] = elements.importFile.files;
  if (file) importConfiguration(file);
});

buildPresetOptions();
renderControls();
renderFit();
