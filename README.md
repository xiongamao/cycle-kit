# Cycle Kit — Precision Cycling Toolbox

一套本地优先的自行车几何与骑行姿态工具箱：以 **Fitting Studio** 为起点，逐步扩展车架几何对比、齿比速度与胎压计算。所有计算都在浏览器内完成，无需后端或账号。

## 技术栈

- **Vite 8** + **React 19** + **TypeScript**（strict 模式）
- **TanStack Router**：文件路由、`HashRouter`、`autoCodeSplitting`
- **Tailwind CSS v4**：`@theme` 设计令牌（暖石 × 深碳森林 × 酸性青柠）
- **Radix UI**：Slider、Tabs、Select、Switch、Tooltip、Collapsible 无障碍基元
- **Zustand**：Fitting 状态、撤销/重做、手势批处理、`persist` 本地持久化
- **i18next / react-i18next**：完整 `zh-CN` / `en` 双语，键结构严格对齐
- **Vitest** + **Testing Library** + **jsdom**：领域、状态、UI 与页面集成测试

## 本地运行

需要 Node.js `>= 22.12.0` 与 `pnpm`。

```sh
pnpm install
pnpm dev        # 启动 Vite 开发服务器（默认 http://localhost:5173/cycle-kit/#/）
pnpm typecheck  # 同时检查 tsconfig.json 与 tsconfig.node.json
pnpm test       # 运行 Vitest 测试
pnpm build      # 生成 dist/ 生产构建
pnpm preview    # 本地预览生产构建（默认 http://localhost:4173/cycle-kit/#/）
```

> `index.html` 通过 ES Modules 加载，请使用开发/预览服务器访问，不要直接双击打开。

## 目录概览

```text
index.html                 Vite HTML 入口（React 挂载点、Google Fonts）
public/favicon.svg         Cycle Kit 矢量图标
src/
  routes/                  TanStack Router 文件路由
    __root.tsx             AppShell：TooltipProvider + Header + main + Footer + Toaster
    index.tsx              Hub 首页路由
    fitting.tsx            Fitting Studio 路由（validateSearch 解析 ?cfg=）
  router.tsx               HashRouter 实例与 Register 类型注册
  routeTree.gen.ts         @tanstack/router-plugin 自动生成的路由树
  tools/registry.ts        多工具注册表（fitting 已上线；compare / gearing / tire-pressure 规划中）
  features/
    hub/                   Hub 首页、FeaturedToolCard、PlannedToolCard、MiniBikePreview
    fitting/
      domain/              纯计算领域层（零 DOM / React / UI 文案）
        types.ts           配置、控件、几何、相机、导出载荷类型
        configuration.ts   默认配置、5 个车架预设、23 个物理控件、v1→v2 迁移与夹取/格式化辅助函数
        fitting.ts         solveMechanicalFrame、FrameJunctions、calculateFit 与拖拽反算纯函数
        camera.ts          computeCamera（含机械接点与幽灵对比边界）与 pointerToModel
        share.ts           cycle-kit/fitting@2 JSON、v: 2 ?cfg= 编码/解码与 @1 无损迁移
      store/               Zustand store：撤销/重做、手势批处理、基准对比、持久化
      components/          ControlPanel、ParameterControl、FittingStage（stage/ 模块化 SVG 图层）、
                           MetricsStrip、ModelNotes、FittingToolbar
      FittingPage.tsx      Fitting Studio 页面组装与分享链接水合
  components/
    layout/                BrandMark、LanguageSwitcher、AppHeader、AppFooter
    ui/                    Button、Slider、Tabs、Select、Switch、Tooltip、Collapsible、Badge、Toaster
  i18n/
    index.ts               i18next 初始化、语言检测、localStorage 持久化、document.lang 同步
    types.ts               CustomTypeOptions 资源类型增强
    locales/zh-CN|en/      common / hub / fitting 字典
  lib/                     cn 类名合并、exportImage（SVG/PNG 导出）
  styles/globals.css       Tailwind v4 主题令牌、排版、焦点样式、减弱动效
```

## 领域计算 API

`src/features/fitting/domain/` 完全无 DOM、无 React 依赖，可直接用于测试、其他渲染器或未来工具：

```ts
import {
  calculateFit,
  cloneConfiguration,
  computeCamera,
  createPresetConfiguration,
  projectPoint,
} from '@/features/fitting/domain'

const configuration = createPresetConfiguration('madrid-510')
const fit = calculateFit(configuration)
// fit.frame   — 由实体管长与角度推导的车架坐标、FrameJunctions、轮组、座垫、车把、曲柄与间隙
// fit.rider   — 骑手关节坐标、角度与可及性（armOK / legOK）
// fit.metrics — 轴距、Trail、手变落差、膝角、手臂余量等读数

const camera = computeCamera(fit, null, { width: 1160, height: 820 })
const screenPoint = projectPoint(camera, fit.rider.head)
```

- 坐标单位为毫米，BB 为 `(0, 0)`，x 轴向前、y 轴向上。
- **纯机械车架模型**：可编辑车架输入为 9 个物理尺寸（`downTubeLen`、`forkLen` A2C、`htLen`、`seatTube`、`hta`、`sta`、`forkRake`、`cs`、`bbDrop`），座舱统一为 `cockpit.spacers` 总抬高；`Stack`、`Reach`、`ETT`、`Actual Top Tube`、`Front Center`、`Wheelbase`、`Trail` 全部为只读推导输出。
- 实时舞台、幽灵对比、预览与间隙检查共享同一套 `fit.frame.junctions`（`T`、`HB`、`forkCrown`、`front`、`topTubeHead`、`topTubeSeat`、`downTubeHead`、`downTubeBB`、`seatTop`、`seatPostClamp`、`saddleRailDatum`、`seatStaySeat`、`rear`、`chainStayBB`、`chainStayRear`）。
- `calculateFit` 不修改传入配置；`withParameter` 返回夹取并归整后的新配置。
- `computeCamera(fit, ghostFit?, viewBox?)` 为纯函数，边界包含车轮、机械接点与座舱/骑手包络，幽灵对比时自动扩展；`pointerToModel` 处理 `xMidYMid meet` letterbox 与折叠矩形。
- 拖拽反算：`saddlePlacementFromPoint`、`crankAngleFromPoint`、`torsoAngleFromPoint`。
- 配置分组：`frame`、`saddle`、`cockpit`、`drivetrain`、`rider`；5 个预设（马德里 470/490/510/530、RC500 M）共享同一套 23 个物理控件，并保持历史 Stack / Reach 在 0.1 mm 内。

## Fitting Studio 功能

- **实时建模**：Precision Control Panel 调整 23 个物理参数并实时显示推导几何读数，声明式 React SVG 舞台（`FittingStage` + `stage/` 分层）实时联动车架、骑手与读数。
- **直接拖拽**：拖动座垫、脚踏、肩部手柄更新姿态；拖拽期间冻结相机避免视口跳动，整段手势合并为一条撤销记录。
- **图层开关**：舞台左上角切换网格、骑手、标注；不可及时的红警示与拖拽实时读数以响应式 HTML 浮层呈现。
- **Ghost Compare**：工具栏固定当前姿态为基准，舞台叠加半透明虚线基准车架/骑手/曲柄，KPI 与顶部遥测显示 `Δ` 差异；再次点击清除基准。
- **撤销/重做**：工具栏按钮或 `Ctrl/Cmd+Z`、`Ctrl/Cmd+Shift+Z`、`Ctrl+Y`（输入框内与 IME 组合输入时自动让行）。
- **本地持久化**：配置、当前预设、分栏、基准与图层偏好保存在 `localStorage`（`version: 2`），旧版 v1 状态在重载时自动迁移并重新对齐预设。

## 配置、分享与导出

### `cycle-kit/fitting@2` JSON

导出/导入使用带格式标识的 JSON，导入支持完整或部分配置（缺失字段回落默认值，越界值夹取）：

```json
{
  "format": "cycle-kit/fitting@2",
  "configuration": {
    "frame": {
      "forkLen": 370.9,
      "forkRake": 45,
      "htLen": 120,
      "hta": 72.5,
      "downTubeLen": 600.6,
      "seatTube": 521,
      "sta": 74.5,
      "cs": 405,
      "bbDrop": 70
    },
    "cockpit": { "spacers": 40 },
    "rider": { "torsoAng": 35 }
  }
}
```

```ts
import { parseConfigurationJson, serializeConfigurationJson } from '@/features/fitting/domain'

const json = serializeConfigurationJson(configuration)
const result = parseConfigurationJson(json)
// result.ok === true  → { configuration, importedCount }
// result.ok === false → { errorCode: 'INVALID_JSON' | 'NO_VALID_PARAMETERS' }
```

旧的 `cycle-kit/fitting@1` JSON（可编辑 `stack` / `reach` / `cockpit.steerer`）会被自动迁移：`tryLegacyFrameToMechanical` 反推 `forkLen` / `downTubeLen`，并把 `steerer + spacers` 合并为统一 `cockpit.spacers`。`serializeFittingJson` / `parseFittingJson` 保留为兼容别名。

### URL 分享（`?cfg=`）

分享链接只编码相对默认值有变化的参数，并用 `v: 2` 标记格式（紧凑 JSON → UTF-8 base64url）：

```text
https://<host>/<base>/#/fitting?cfg=<base64url>
```

示例：`#/fitting?cfg=eyJ2IjoyLCJmcmFtZS5odExlbiI6MTUwfQ`（`{"v":2,"frame.htLen":150}`）。页面挂载并水合后会以 `replace` 导航移除 `cfg` 参数，因此之后的编辑不会在刷新时被旧链接覆盖；无效链接会显示本地化提示并保留当前配置。未带 `v` 的旧版链接会按 v1 扁平键与旧默认值迁移，未知版本返回 `null`。

```ts
import { decodeConfigFromQuery, encodeConfigToQuery } from '@/features/fitting/domain'

const encoded = encodeConfigToQuery(configuration)
const decoded = decodeConfigFromQuery(encoded) // BikeConfiguration | null
```

### 图像导出

- **SVG**：`exportSvgFile(svg, filename)` 克隆舞台 SVG，固定 `1160×820`、注入 `#111916` 背景、内嵌字体与 `tabular-nums` 样式，并将响应式标注强制显示后下载。
- **PNG**：`exportPngFile(svg, filename, scale = 2)` 通过 2x HiDPI 画布（`2320×1640`）以 `#111916` 背景栅格化并清理 object URL；失败时安全返回 `false`。

## 测试与构建

```sh
pnpm test
pnpm typecheck
pnpm build
```

测试覆盖：纯领域计算（拟合、相机、分享编解码）、Zustand store（批处理、撤销/重做、水合）、ControlPanel / FittingStage / FittingPage 组件与集成流程、Hub 页面、i18n 双语键结构对齐、SVG 导出工具。

## 部署说明

`vite.config.ts` 默认将基础路径设为 `/cycle-kit/`，可通过环境变量 `VITE_BASE_PATH` 覆盖：

```ts
base: process.env.VITE_BASE_PATH ?? '/cycle-kit/'
```

项目使用 TanStack Router `HashRouter`（`createHashHistory`），构建产物 `dist/` 为纯静态文件，放在 GitHub Pages 或任意子路径静态托管即可工作，无需服务器重写规则。目前尚未添加 GitHub Actions 部署工作流。
