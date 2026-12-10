# Cycle Kit — Fitting Studio

一个无运行时依赖的自行车几何 × 人体姿态交互页面。原始单文件版本保留在 `archive/bike-geometry-fitter.html`。

## 运行

需要 Node.js 18 或更高版本，无需安装依赖：

```sh
npm run dev
```

打开 <http://127.0.0.1:4173>。不要直接双击 `index.html`，浏览器对 `file://` 下的 ES Modules 有限制。

## 测试

```sh
npm test
```

测试使用 Node.js 内置测试运行器，覆盖车架几何、座垫与曲柄调整、人体可及性、拖拽反算和车型预设。

## 文件结构

```text
index.html                 页面语义结构
src/
  app.js                   状态、表单、拖拽、导入导出
  configuration.js         默认配置、控件元数据、车型预设
  fitting.js               纯计算模块，无 DOM 依赖
  scene.js                 SVG 场景渲染与指针坐标转换
  styles.css               工作台视觉与响应式布局
tests/fitting.test.js      计算模块测试
scripts/dev-server.mjs     本地静态服务器
```

## 计算模块 interface

```js
import { calculateFit } from './src/fitting.js';

const fit = calculateFit(configuration);
// fit.frame   — 车架、接触点和轮组坐标
// fit.rider   — 骑手关节坐标、角度和可及性
// fit.metrics — 轴距、Trail、手变落差、手臂余量等读数
```

坐标单位为毫米，BB 为 `(0, 0)`，x 轴向前、y 轴向上。`calculateFit` 不修改传入配置，也不访问 DOM，因此可以直接用于测试、其他渲染器或未来的配置对比。

完整配置按以下组组织：

```js
{
  frame: { stack, reach, hta, sta, seatTube, cs, bbDrop, htLen, forkRake },
  saddle: { saddleLen, setback },
  cockpit: { steerer, spacers, stemLen, stemAng, barReach, barDrop },
  drivetrain: { crankLen, crankAngle },
  rider: { torso, torsoAng, upperArm, foreArm, inseam }
}
```

`saddlePlacementFromPoint`、`crankAngleFromPoint` 和 `torsoAngleFromPoint` 是图上拖拽的纯计算反向转换。SVG 场景会根据轮组、座垫和骑手头部范围自动缩放与居中，同时保持外层画布尺寸不变。

## 配置与后续扩展

页面支持导出、导入 JSON。导入文件可以包含完整配置；缺少的参数使用默认值，超出控件范围的数值会被限制在现有范围内。

```json
{
  "format": "cycle-kit/fitting@1",
  "configuration": {
    "frame": { "stack": 522, "reach": 390 }
  }
}
```

未来可以在配置中增加轮组、套件、制动等组，并为它们添加独立的 SVG 图层或计算模块。单盘/双盘、手变品牌、碟刹/圈刹的具体规格与规则目前尚未建模。
