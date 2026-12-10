export const DEFAULT_CONFIGURATION = {
  frame: {
    stack: 522,
    reach: 390,
    hta: 72.5,
    sta: 74.5,
    seatTube: 521,
    cs: 405,
    bbDrop: 70,
    htLen: 120,
    forkRake: 45,
  },
  saddle: {
    saddleLen: 180,
    setback: 25,
  },
  cockpit: {
    steerer: 30,
    spacers: 10,
    stemLen: 105,
    stemAng: -7,
    barReach: 80,
    barDrop: 125,
  },
  drivetrain: {
    crankLen: 172.5,
    crankAngle: 0,
  },
  rider: {
    torso: 560,
    torsoAng: 35,
    upperArm: 335,
    foreArm: 305,
    inseam: 820,
  },
};

export const FRAME_PRESETS = [
  {
    id: 'madrid-470', model: '马德里', size: '470',
    patch: { frame: { stack: 509.3, reach: 374.2, hta: 70, sta: 75.5, seatTube: 507, cs: 405, htLen: 110 }, cockpit: { stemLen: 75 } },
  },
  {
    id: 'madrid-490', model: '马德里', size: '490',
    patch: { frame: { stack: 518.4, reach: 381.1, hta: 71.5, sta: 75, seatTube: 516, cs: 405, htLen: 120 }, cockpit: { stemLen: 90 } },
  },
  {
    id: 'madrid-510', model: '马德里', size: '510',
    patch: { frame: { stack: 521.8, reach: 390.3, hta: 72.5, sta: 74.5, seatTube: 521, cs: 405, htLen: 120 }, cockpit: { stemLen: 105 } },
  },
  {
    id: 'madrid-530', model: '马德里', size: '530',
    patch: { frame: { stack: 542.5, reach: 389.3, hta: 73, sta: 73.5, seatTube: 542, cs: 405, htLen: 140 }, cockpit: { stemLen: 120 } },
  },
  {
    id: 'rc500-m', model: 'RC500', size: 'M',
    patch: { frame: { stack: 569, reach: 379, hta: 71.5, sta: 73.5, seatTube: 569, cs: 425, bbDrop: 70, htLen: 155 }, cockpit: { stemLen: 90 } },
  },
];

export const CONTROL_SECTIONS = [
  {
    id: 'frame', number: '01', label: '车架几何',
    description: '定义车架本体。拖动接触点不会改变这些尺寸。',
    controls: [
      { path: 'frame.stack', group: '核心尺寸', label: 'Stack 堆高', min: 470, max: 620, step: 0.1, unit: 'mm' },
      { path: 'frame.reach', group: '核心尺寸', label: 'Reach 前伸', min: 350, max: 430, step: 0.1, unit: 'mm' },
      { path: 'frame.seatTube', group: '核心尺寸', label: '立管长度', note: 'BB → 管顶', min: 430, max: 650, step: 1, unit: 'mm' },
      { path: 'frame.htLen', group: '核心尺寸', label: '头管长度', min: 100, max: 220, step: 1, unit: 'mm' },
      { path: 'frame.hta', group: '角度与前叉', label: '头管角', min: 68, max: 76, step: 0.5, unit: '°' },
      { path: 'frame.sta', group: '角度与前叉', label: '座管角', min: 70, max: 78, step: 0.5, unit: '°' },
      { path: 'frame.forkRake', group: '角度与前叉', label: '前叉 Offset', min: 40, max: 50, step: 1, unit: 'mm' },
      { path: 'frame.cs', group: '后三角', label: '后下叉', min: 390, max: 430, step: 1, unit: 'mm' },
      { path: 'frame.bbDrop', group: '后三角', label: 'BB 下沉', min: 60, max: 90, step: 1, unit: 'mm' },
    ],
  },
  {
    id: 'setup', number: '02', label: '装配设定',
    description: '调整座垫、座舱与曲柄，车架几何保持不动。',
    controls: [
      { path: 'saddle.saddleLen', group: '座垫位置', label: '座杆外露', note: '座垫高度', min: 80, max: 320, step: 1, unit: 'mm' },
      { path: 'saddle.setback', group: '座垫位置', label: '座垫前后位移', note: '前 − / 后 +', min: -40, max: 60, step: 1, unit: 'mm' },
      { path: 'cockpit.steerer', group: '把立与弯把', label: '舵管外露高度', min: 0, max: 60, step: 1, unit: 'mm' },
      { path: 'cockpit.spacers', group: '把立与弯把', label: '垫圈高度', min: 0, max: 40, step: 1, unit: 'mm' },
      { path: 'cockpit.stemLen', group: '把立与弯把', label: '把立长度', min: 70, max: 150, step: 1, unit: 'mm' },
      { path: 'cockpit.stemAng', group: '把立与弯把', label: '把立标称角', note: '上扬 + / 下压 −', min: -25, max: 25, step: 1, unit: '°' },
      { path: 'cockpit.barReach', group: '把立与弯把', label: '弯把 Reach', note: '至手变', min: 60, max: 100, step: 1, unit: 'mm' },
      { path: 'cockpit.barDrop', group: '把立与弯把', label: '弯把 Drop', note: '下把位', min: 110, max: 150, step: 1, unit: 'mm' },
      { path: 'drivetrain.crankLen', group: '踩踏', label: '曲柄长度', min: 150, max: 190, step: 0.5, unit: 'mm', options: [165, 170, 172.5, 175] },
      { path: 'drivetrain.crankAngle', group: '踩踏', label: '曲柄角度', min: 0, max: 360, step: 5, unit: '°' },
    ],
  },
  {
    id: 'rider', number: '03', label: '人体尺寸',
    description: '以简化二维模型观察姿态与接触点的可及性。',
    controls: [
      { path: 'rider.inseam', group: '下肢', label: '跨高', note: '髋 → 踝', min: 720, max: 960, step: 5, unit: 'mm' },
      { path: 'rider.torso', group: '躯干', label: '上身高', note: '髋 → 肩', min: 480, max: 640, step: 5, unit: 'mm' },
      { path: 'rider.torsoAng', group: '躯干', label: '躯干前倾角', note: '与水平线夹角', min: 25, max: 70, step: 1, unit: '°' },
      { path: 'rider.upperArm', group: '手臂', label: '上臂长', note: '肩 → 肘', min: 260, max: 380, step: 5, unit: 'mm' },
      { path: 'rider.foreArm', group: '手臂', label: '前臂长', note: '肘 → 腕', min: 220, max: 340, step: 5, unit: 'mm' },
    ],
  },
];

const CONTROLS = CONTROL_SECTIONS.flatMap(section => section.controls);

export function cloneConfiguration(configuration = DEFAULT_CONFIGURATION) {
  return Object.fromEntries(
    Object.entries(configuration).map(([group, values]) => [group, { ...values }]),
  );
}

export function createPresetConfiguration(id) {
  const preset = FRAME_PRESETS.find(item => item.id === id);
  const configuration = cloneConfiguration();
  if (!preset) return configuration;

  for (const [group, values] of Object.entries(preset.patch)) {
    Object.assign(configuration[group], values);
  }
  return configuration;
}

export function getParameter(configuration, path) {
  const [group, key] = path.split('.');
  return configuration[group][key];
}

export function setParameter(configuration, path, value) {
  const control = CONTROLS.find(item => item.path === path);
  if (!control || !Number.isFinite(value)) return;
  const [group, key] = path.split('.');
  const clamped = Math.min(control.max, Math.max(control.min, value));
  const precision = String(control.step).split('.')[1]?.length ?? 0;
  configuration[group][key] = Number(clamped.toFixed(precision));
}

export function getControl(path) {
  return CONTROLS.find(item => item.path === path);
}

export function formatParameter(value, step = 1) {
  return Number(value).toFixed(step < 1 ? 1 : 0).replace(/\.0$/, '');
}
