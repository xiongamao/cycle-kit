# AGENTS.md — Cycle Kit 工程与协作指南

本文件面向在 `cycle-kit` 仓库中协作的开发者与 AI Coding Agents，约定本项目的**核心架构边界、分支与 PR 工作流、通用审阅协作规范及本地验证门禁**。

---

## 1. 项目核心架构约束

1. **纯机械车架领域层（`src/features/fitting/domain/`）**
   - 完整闭式几何方程、节点定义、IK 规则与 `v1 → v2` 迁移公式见 [docs/geometry-model.md](docs/geometry-model.md)。
   - 领域层严禁引入 React、DOM 或界面文案依赖，必须保持纯 TypeScript 计算。
   - 坐标系规范：五通 BB 为原点 `(0, 0)`，单位毫米（mm），`+x` 向前，`+y` 向上。
   - **禁止把 `Stack`、`Reach` 或 `ETT` 重新做成可编辑滑块**：车架可编辑输入固定为 9 项物理管材与角度（`downTubeLen`、`forkLen`、`htLen`、`seatTube`、`hta`、`sta`、`forkRake`、`cs`、`bbDrop`）；`Stack`、`Reach`、`ETT`、`Actual Top Tube`、`Front Center`、`Wheelbase`、`Trail` 均为只读派生输出。
   - **单一物理节点源（`fit.frame.junctions`）**：主舞台（`FrameLayer`）、幽灵对比（`GhostComparisonLayer`）、Hub 缩略图（`MiniBikePreview`）与穿胎干涉检测必须共享同一套 `FrameJunctions`，禁止在渲染层各自硬编码管材连接偏移。
   - **物理尺寸按毫米缩放**：车架管径、车轮外径/胎厚/轮圈、牙盘/飞轮/链条外公切线与人体轮廓须按 `mm * camera.scale` 缩放；仅交互手柄、文字标注与细高光保留屏幕单位。
2. **数据格式与向下兼容**
   - 导出统一使用 `cycle-kit/fitting@2` JSON 与带 `v: 2` 标记的 `?cfg=` 链接。
   - 任何涉及配置字段的改动都必须保持对历史 `@1` JSON、未带 `v` 标记的旧 `?cfg=` 链接（含仅修改重叠字段如 `cockpit.spacers` 的情况）及旧版 `localStorage` 的无损迁移，并补充回归测试。
3. **双语与无障碍规范**
   - 所有界面文案必须同步维护 `src/i18n/locales/zh-CN/` 与 `src/i18n/locales/en/`，确保 `src/i18n/__tests__/i18n.test.ts` 键结构 100% 对齐。
   - 保持暖石 × 深碳森林 × 技术钴蓝 × 陶土橙 × 酸性青柠视觉体系；动态数字使用 `tabular-nums`，正文字号不低于 `11px`；滑块 thumb 等交互控件须具备可访问名称；全局快捷键须忽略输入框与 IME 组合输入（`isComposing` / `keyCode === 229`）。
4. **纯静态部署兼容**
   - 本项目通过 GitHub Actions 部署至 GitHub Pages（`HashRouter` + `VITE_BASE_PATH` 默认 `/cycle-kit/`），严禁引入强依赖服务端运行时的 SSR 特性。

---

## 2. 分支、Worktree 与 PR 工作流

1. **`main` 分支保护与 PR 协作**
   - `main` 为干净的发布分支；发布 GitHub Pages 通过 [.github/workflows/deploy.yml](.github/workflows/deploy.yml) 在 Actions 页面手动触发（`workflow_dispatch`），不随每次提交自动构建。
   - 所有新功能、新工具（如 `compare` / `gearing` / `tire-pressure`）或较大重构，均应在独立功能分支或独立 worktree 中开发，并通过 **Pull Request** 合并回 `main`。
   - PR 合并后及时删除已合并的本地与远端旧分支及临时 worktree，保持仓库整洁。
2. **开新分支 / Worktree 前先核对基线**
   - 创建新分支或新 worktree 改动代码前，先确认其起点为最新 `main`（`git rev-parse HEAD` 与 `main` 一致），避免从滞后提交分叉导致后续合并冲突或重复返工。
3. **分段原子提交（Small Atomic Commits）**
   - 较大改造按职责拆分为 **3–5 个独立可编译、可测试、可审阅** 的小步提交（例如：领域层数学模型 → 配置/迁移/Store → 渲染与 UI → 边界扫描与文档）。
   - 使用清晰的 Conventional Commits 信息（`feat(fitting): ...`、`fix(fitting): ...`、`docs: ...`、`ci: ...`）。
   - 保持「先完成自测与审阅，再落盘提交」的节奏，避免把跨阶段改动扎堆塞进单个巨型提交。

---

## 3. Agent 协作与代码审阅原则

1. **职责边界清晰**
   - **调研与代码审阅阶段保持只读**：执行架构分析或代码 Review 时不得顺手修改工作区文件，确保 `git status` 原样不变。
   - **编码实现按自包含步骤推进**：每一步聚焦单一清晰目标，附带对应单元测试与回归测试，验证全绿后再进入下一步。
2. **审阅聚焦真实缺陷**
   - 审阅重点放在**几何数学不变量、状态竞态、数据迁移兼容、无障碍与响应式布局溢出**等真实问题，避免用个人风格偏好或属于后续步骤的议题阻塞当前提交。
   - 遇到复杂几何推导或边界耦合（如逆运动学连续性、极值包络）时，优先产出闭式数学解与量化测试样例，再落地实现。
3. **收尾清理**
   - 任务结束后停止临时启动的本地开发/预览服务并清理临时文件，确保工作区与分支状态干净。

---

## 4. 本地验证门禁与跨平台注意点

### 每次 Commit / PR 前必跑检查
```bash
pnpm typecheck   # 同时校验 tsconfig.json 与 tsconfig.node.json，必须 0 错
pnpm test        # 运行 Vitest 全量单测与集成测试，必须全绿
pnpm build       # 验证生产包构建无报错
```

### 常见注意点
1. **`src/routeTree.gen.ts` 换行符脏 diff**
   - 运行 `vite dev` 或 `vite build` 时，`@tanstack/router-plugin` 在 Windows 等环境下可能会仅重写 `src/routeTree.gen.ts` 的换行符导致无实质改动的修改。
   - **规范**：只要未增删或修改 `src/routes/` 下的路由文件，提交/合并前用 `git checkout -- src/routeTree.gen.ts` 还原；仅在路由结构确实变更时一并提交。
2. **Node / pnpm 版本与 CI 对齐**
   - 锁定的 `jsdom@31.3.0` 要求 `Node ^22.22.2 || ^24.15.0 || >=26.0.0`，CI（`.github/workflows/deploy.yml`）固定使用 **Node 24 + pnpm 12**。本地与 CI 均推荐使用 `pnpm install --frozen-lockfile`。
3. **视觉与布局验收**
   - 涉及舞台、工具栏或面板的样式改动，须在桌面端与移动端窄屏下同步核对 `zh-CN` / `en` 双语排版，确保无横向溢出（`scrollWidth === clientWidth`）且 SVG 导出与实时视图一致。
