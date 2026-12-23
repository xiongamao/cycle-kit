<div align="center">

# Cycle Kit

**精密自行车几何与骑行姿态工具箱**

一套本地优先、纯前端运行的自行车几何与骑行姿态工具箱 —— 连接真实车架机械几何、2D 人体运动学与实时视觉反馈。

[English](./README.md) · **简体中文**

[![Deploy to GitHub Pages](https://github.com/xiongamao/cycle-kit/actions/workflows/deploy.yml/badge.svg)](https://github.com/xiongamao/cycle-kit/actions/workflows/deploy.yml)
![React 19](https://img.shields.io/badge/React-19-149eca?logo=react&logoColor=white)
![Vite 8](https://img.shields.io/badge/Vite-8-646cff?logo=vite&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-Strict-3178c6?logo=typescript&logoColor=white)
![Tailwind CSS v4](https://img.shields.io/badge/Tailwind_CSS-v4-06b6d4?logo=tailwindcss&logoColor=white)
[![License: MIT](https://img.shields.io/badge/License-MIT-22c55e.svg)](./LICENSE)

**[在线体验 Live Demo](https://xiongamao.github.io/cycle-kit/)** · **[进入 Fitting Studio](https://xiongamao.github.io/cycle-kit/#/fitting)** · **[进入齿比与速度](https://xiongamao.github.io/cycle-kit/#/gearing)**

</div>

---

## 为什么做 Cycle Kit？

很多几何计算器把 `Stack` 和 `Reach` 当成独立滑块，结果调大头管长度时会把前叉压缩穿进前轮；或者缺少人体关节运动学联动，很难直观判断一台车架换尺码、换把立、加减垫圈后真实骑行姿态会如何变化。

**Cycle Kit** 从机械几何第一性原理出发，在浏览器内提供零后端、毫秒级响应的交互式工程视图，帮助车友和组装玩家在买车、换配件或微调姿态前把几何变化“看清楚”。

---

## 工具矩阵

| 编号 | 工具 | 状态 | 说明 |
| :---: | --- | :---: | --- |
| `01` | **Fitting Studio** | 已上线 | 纯物理车架几何建模、2D 骑手逆运动学（IK）姿态模拟、幽灵基准对比与工程图导出 |
| `02` | **Frame Compare** | 规划中 | 多车架几何叠图与核心尺寸差异对照 |
| `03` | **[齿比与速度](docs/gearing-model.md)** | 已上线 | ETRTO 轮组模型、1×/2×/3× 传动、自定义飞轮、速度谱/踏频曲线/爬坡换算三视图舞台、W/kg 体能分级爬坡换算与五列速查表、KPI 读数、交互式齿比矩阵与目标速度反查 |
| `04` | **Tire Pressure** | 规划中 | 基于体重、胎宽与路况的胎压建议 |

---

## 核心特性（Fitting Studio）

- **纯物理机械车架建模**
  以 9 项实体管材与角度参数（下管长、前叉肩高 A2C、头管长、立管长、头管角、座管角、前叉 Offset、后下叉、BB 下沉）自底向上求解整车几何；`Stack`、`Reach`、`ETT`（水平等效上管）、`Actual Top Tube`、`Front Center`、`Wheelbase` 与 `Trail` 全部实时只读推导，修改头管长度时叉冠与前轮稳固不动。
- **共享物理节点与干涉告警**
  主舞台、幽灵对比与 Hub 预览全部共享同一套物理 `FrameJunctions`，按真实毫米比例绘制轮胎外径、辐条、链条外公切线、前景牙盘曲柄与上/下管真实接点；自动检测叉冠、下管与立管穿胎以及不可闭合几何，并即时提示。
- **人体 2D 逆运动学（IK）与直接拖拽**
  实时计算躯干角、膝角、手变落差、双边界手臂余量与整周踩踏可达性；支持在画布上直接拖动**座垫、肩部与脚踏**，拖拽期间自动锁定相机不跳动，并支持完整的撤销 / 重做（`Ctrl/Cmd + Z`）。
- **幽灵对比（Ghost Compare）**
  一键固定当前车架与姿态为基准，在画布叠加虚线轮廓，并在顶部遥测与 KPI 卡片同步显示 `Δ` 差异，方便直观对比不同尺码或配件方案。
- **内置车型预设与零后端分享**
  内置 5 组公路车预设（Madrid 470 / 490 / 510 / 530、RC500 M）；支持压缩 URL 链接分享（`?cfg=`）、JSON 配置文件导入/导出（`cycle-kit/fitting@2`，自动无损迁移旧版 `@1` 数据），以及高清 **SVG / 2× PNG** 工程图导出。
- **双语与本地持久化**
  完整支持 **简体中文 / English** 一键切换，所有配置与视图偏好自动保存在浏览器本地，无需账号或服务端。

## 核心特性（Gearing & Speed · 齿比与速度）

- **ETRTO 轮组与轮胎模型**
  内置 7 种 BSD 规格（`700c`、`650b`、`26in`、`20-451`、`20-406`、`16-349`、`16-305`），按名义外径与周长推导，也支持实测周长覆盖；等效参考轮组让不同轮径的齿比可以直接对照。
- **1× / 2× / 3× 传动与自定义飞轮**
  内置 11 套整车预设、按速别分组的 37 套 7–14 速飞轮预设。自定义飞轮支持 1–15 速、逐片编辑、重复齿数保护、文本快贴与等比生成。
- **深碳森林三视图舞台与交互矩阵**
  动态高度速度谱支持线性与对数刻度，配合 1160×500 踏频曲线、1160×500 坡度–踏频爬坡视图和零抖动三带检视条查看整套与单档读数。支持固定基准 B 对比、4 张实时 KPI 卡片、矩阵爬坡踏频着色与目标速度反查。
- **零功率门槛爬坡换算**
  只需选择坡度（`4% / 7% / 10% / 14%` 场景或 `0–25%`）与对齐 Coggan 推重比 / Alpe d'Huez 8% 基准的四档体能分级（`2.1 / 2.7 / 3.8 / 5.8 W/kg`，实时显示 8% 参考时速），即可换算预估爬坡时速、最轻档体感、闭式极限坡度（Martin 1998 功率平衡模型）与飞轮/小盘升级建议；折叠区保留平路速度估算、直接瓦特、体重、路面与曲柄微调，支持无功率 A/B 相对省力对比以及具备边界感知精度的五列常见坡度速查表。
- **分享链接、JSON 与自适应导出**
  `?cfg=` 紧凑差异链接（`v: 1`）、`cycle-kit/gearing@1` JSON 导入导出、本地持久化，以及按 SVG `viewBox` 尺寸输出的 SVG / 2× PNG 舞台图。
- **齿比与速度文档**
  简洁与详情模式的操作流程见 [需求与交互设计](docs/gearing-prd.md)，计算公式、反查排序、分享编解码与持久化契约见 [齿比与轮组模型](docs/gearing-model.md)。

---

## 快速开始

环境要求：**Node.js `>= 22.12.0`**（推荐 Node 24）与 **pnpm**。

```bash
# 安装依赖
pnpm install

# 启动本地开发服务器 → http://localhost:5173/cycle-kit/
pnpm dev
```

常用命令：

```bash
pnpm typecheck   # TypeScript 严格类型检查（应用 + 构建配置）
pnpm test        # 运行 Vitest 单元与集成测试（29 个测试文件 / 443 项用例）
pnpm build       # 构建生产静态产物至 dist/
pnpm preview     # 预览生产构建 → http://localhost:4173/cycle-kit/
```

---

## 技术栈

| 领域 | 选型 |
| --- | --- |
| 框架与构建 | Vite 8 · React 19 · TypeScript (Strict) |
| 路由 | TanStack Router（文件路由 · `HashRouter` · 自动代码分割） |
| 样式与组件 | Tailwind CSS v4 · Radix UI Primitives · Lucide Icons |
| 状态管理 | Zustand（历史栈 · 手势批处理 · 本地持久化与版本迁移） |
| 国际化 | i18next · react-i18next（`zh-CN` / `en` 全量键对齐校验） |
| 测试 | Vitest · React Testing Library · jsdom |

---

## 项目结构

```text
src/
├── routes/                  # TanStack Router 文件路由（Hub 首页 / Fitting Studio / Gearing）
├── tools/registry.ts        # 多工具注册表，便于持续扩展新工具
├── features/
│   ├── hub/                 # 工具箱首页与实时矢量缩略图预览
│   ├── fitting/
│   │   ├── domain/          # 纯数学计算引擎（零 React / DOM 依赖，支持独立复用）
│   │   ├── store/           # Zustand 状态管理、撤销重做、基准对比与 v1→v2 迁移
│   │   └── components/      # 控制面板、分层 SVG 舞台、KPI 读数与工具栏
│   └── gearing/             # ETRTO/传动领域层、store、双视图舞台、矩阵与页面视图
├── components/              # 通用布局（AppShell）与 Radix 无障碍基础组件
├── i18n/                    # 双语初始化、类型增强与 zh-CN / en 词典
└── lib/                     # 通用工具与 SVG / 2x PNG 离线导出
```

核心数学层 `src/features/fitting/domain/` 完全独立于 UI（坐标系以五通 BB 为原点 `(0, 0)`，单位毫米，x 向前、y 向上），可直接复用于测试或其他渲染端：

```ts
import { calculateFit, createPresetConfiguration } from '@/features/fitting/domain'

const config = createPresetConfiguration('madrid-510')
const fit = calculateFit(config)
// fit.frame   → 派生 Stack / Reach / ETT / Front Center / Wheelbase / Trail、FrameJunctions 与穿胎校验
// fit.rider   → 骑手关节坐标、膝角/肘角与手臂/腿部可及状态
// fit.metrics → 面板 KPI 与整周踩踏余量
```

---

## 部署（GitHub Pages）

项目已内置 [.github/workflows/deploy.yml](.github/workflows/deploy.yml)，采用 GitHub Actions 按需手动触发构建并部署纯静态产物（无需维护 `gh-pages` 分支，也不会在每次提交时自动构建）：

1. 在 GitHub 仓库打开 **Settings → Pages**；
2. 将 **Build and deployment → Source** 设为 **GitHub Actions**；
3. 需要发布时，在 **Actions → Deploy to GitHub Pages → Run workflow** 手动触发，流水线会自动执行类型检查、测试、构建并上线至 `https://<username>.github.io/cycle-kit/`。

> 如需部署到其他子路径或自定义域名，构建时通过环境变量覆盖基础路径即可：`VITE_BASE_PATH=/ pnpm build`。

---

## 免责声明

Fitting Studio 采用二维简化机械与人体运动学模型，适用于车架几何对比、配件变更预演和相对姿态参考，不能替代线下专业 Bike Fit 评估。

---

## 开源协议

本项目基于 [MIT License](./LICENSE) 开源 © 2026 XiongAmao。
