# Cycle Kit — 纯机械车架几何与 2D 骑手运动学模型

本文档记录 `src/features/fitting/domain/` 中最终落地的纯机械几何与人体逆运动学（IK）数学模型，所有符号、常量与方程均与生产代码 [fitting.ts](../src/features/fitting/domain/fitting.ts) 和 [configuration.ts](../src/features/fitting/domain/configuration.ts) 保持严格一致，便于后续开发新工具（如车架几何对比 `compare`）及核对物理不变量。

---

## 1. 坐标系与物理常量

- **坐标系**：二维右手直角坐标系，单位 **毫米（mm）**
  - 原点 `B = (0, 0)`：五通（Bottom Bracket）中心
  - `+x`：车身向前（指向前轮）
  - `+y`：竖直向上
- **全局物理常量**（定义于 `fitting.ts`）：

| 常量 | 数值 | 物理含义 |
| --- | ---: | --- |
| `WHEEL_RADIUS_MM` (`Rw`) | `340 mm` | 标准 700×28c 公路轮组外半径 |
| `HEADSET_LOWER_MM` (`K`) | `0 mm` | 下碗组堆高（全隐藏式碗组基准） |
| `TOP_TUBE_HEAD_OFFSET_MM` | `22 mm` | 上管接点沿头管轴自头管顶 `T` 向下的最大缩进 |
| `DOWN_TUBE_HEAD_OFFSET_MM` | `24 mm` | 下管接点沿头管轴自头管底 `HB` 向上的最大缩进 |

---

## 2. 为什么采用纯机械自底向上建模

早期模型把 `Stack` 和 `Reach` 当成独立可调滑块，在固定头管顶 `T = (Reach, Stack)` 的前提下单独调节头管长 `htLen`，会导致头管向下延伸、强行压缩隐含前叉并穿入前轮。

当前模型将 **`Stack`、`Reach`、`ETT`（水平等效上管）、`Actual Top Tube`、`Front Center`、`Wheelbase` 与 `Trail`** 全部改为**只读派生输出**；车架仅保留 9 项真实物理管材长度与角度作为输入：

| 组别 | 参数 | 范围 / 步进 | 默认值 | 物理定义 |
| --- | --- | --- | ---: | --- |
| 核心尺寸 | `frame.downTubeLen` | `520–700 mm / 0.1` | `600.6` | 下管长度（BB → `downTubeHead` 直线距） |
| 核心尺寸 | `frame.htLen` (`H`) | `90–220 mm / 1` | `120` | 头管长度（`T → HB`） |
| 核心尺寸 | `frame.seatTube` | `430–650 mm / 1` | `521` | 立管长度（BB → `seatTop`，C-T） |
| 角度与前叉 | `frame.forkLen` (`A`) | `350–430 mm / 0.1` | `370.9` | 前叉肩高 Axle-to-Crown（`forkCrown → front` 直线距） |
| 角度与前叉 | `frame.forkRake` (`f`) | `40–50 mm / 1` | `45` | 前叉偏移量（垂直于转向轴） |
| 角度与前叉 | `frame.hta` (`θ`) | `68–76° / 0.5` | `72.5` | 头管角（相对水平线） |
| 角度与前叉 | `frame.sta` (`α`) | `70–78° / 0.5` | `74.5` | 座管角（相对水平线） |
| 后三角 | `frame.cs` | `390–430 mm / 1` | `405` | 后下叉长度（BB → 后轴中心） |
| 后三角 | `frame.bbDrop` (`D`) | `60–90 mm / 1` | `70` | 五通下沉量（轮轴连线高于 BB 的距离） |

座舱高度合并为单一的 `cockpit.spacers`（`0–80 mm`，默认 `40 mm`），表示从头管顶 `T` 沿舵管轴到把立夹环中心的总抬高（覆盖不同厂商碗组盖、垫圈与把立夹环高度，不硬编码固定碗组盖厚度）。

---

## 3. 纯机械车架闭式求解（`solveMechanicalFrame`）

### 3.1 方向单位向量
- 转向轴向下单位向量：`u = (cos θ, −sin θ)`
- 前叉偏移前向垂直单位向量：`v = (sin θ, cos θ)`
- 立管向上向后单位向量：`seatDir = (−cos α, sin α)`

### 3.2 前部垂向链（独立于水平尺寸）
校验 `forkValid = (A > |f| + ε)`，计算沿转向轴的前叉轴向分量：

```text
axialFork   = sqrt(A² − f²)
forkCrown.y = D + axialFork · sin θ − f · cos θ
HB.y        = forkCrown.y + K · sin θ
T.y         = HB.y + H · sin θ
```

上下管在头管轴上的接点缩进量按短头管比例自适应封顶，确保任何正头管长度都有 `topOffset + downOffset < H`：

```text
topOffset   = min(22, 0.25 · H)
downOffset  = min(24, 0.28 · H)
downTubeHead.y = HB.y + downOffset · sin θ
```

### 3.3 下管水平闭合（唯一前向根）
校验 `downTubeValid = (downTubeLen > |downTubeHead.y| + ε)`，由五通 `(0, 0)` 到下管头管接点的定长约束直接求得唯一前向横坐标：

```text
downTubeHead.x = sqrt(downTubeLen² − downTubeHead.y²)
downTubeHead   = (downTubeHead.x, downTubeHead.y)
```

继而回推全部前部刚体关键点：

```text
HB          = downTubeHead + downOffset · u
forkCrown   = HB + K · u
T           = HB − H · u
topTubeHead = T + topOffset · u
front       = forkCrown + axialFork · u + f · v      // 恒满足 front.y = D
```

**关键物理特性**：
- 调整 `htLen` 时，`downTubeHead.y` 与 `downTubeHead.x` 均不变，因此 `HB`、`forkCrown`、`front`、`Wheelbase`、`Front Center` 与 `Trail` **100% 纹丝不动**，仅头管上端 `T` 沿转向轴向上向后自然延伸；
- 调整 `seatTube` 或 `sta` 仅改变立管与上管斜率，绝不牵连前轮位置。

### 3.4 后三角、座舱与传动
```text
rear        = (−sqrt(max(0, cs² − D²)), D)
groundY     = D − Rw

seatTop     = seatTube · seatDir
seatPostTop = (seatTube + saddleLen) · seatDir
saddle      = (seatPostTop.x − setback, seatPostTop.y)
hip         = (saddle.x − 6, saddle.y − 6)

steerTop    = T − spacers · u
stemBase    = steerTop
stemPitch   = (90° − θ) + stemAng
bar         = stemBase + stemLen · (cos stemPitch, sin stemPitch)
hoods       = (bar.x + barReach, bar.y + 8)
drops       = (bar.x + 0.92 · barReach, bar.y − barDrop)

pedal       = crankLen · (cos crankAngle, sin crankAngle)
footTarget  = (pedal.x + 18, pedal.y + 26)
```

### 3.5 派生几何读数与共享节点（`FrameJunctions`）
```text
Stack           = T.y
Reach           = T.x
ETT             = Reach + Stack / tan α
Actual Top Tube = |topTubeHead − seatTop|
Front Center    = hypot(front.x, front.y)     // BB 至前轴中心直线距（与 cs 同口径）
Wheelbase       = front.x − rear.x
Trail           = (Rw · cos θ − f) / sin θ
```

`fit.frame.junctions` 输出 15 个唯一权威坐标供 **Live 舞台 / Ghost 对比 / Hub 缩略图 / 干涉检测** 共享：
`T`、`HB`、`forkCrown`、`front`、`topTubeHead`、`topTubeSeat`、`downTubeHead`、`downTubeBB`、`seatTop`、`seatPostClamp`、`saddleRailDatum`、`seatStaySeat`、`rear`、`chainStayBB`、`chainStayRear`。

---

## 4. 穿胎干涉与几何合法性检测（`FrameClearance`）

对点 `W` 到闭线段 `P → Q` 的最短距离 `dSeg(W, P, Q)`：

```text
v = Q − P
t = clamp(((W − P) · v) / (v · v), 0, 1)
dSeg = |W − (P + t · v)|
```

模型输出 4 类核心合法性与间隙判定（全部基于真实共享节点）：
- **前叉与叉冠**：`forkValid = (A > |f|)`、`axialForkValid = forkValid ∧ (axialFork > 0)`、`crownBelowAxle = (forkCrown.y ≤ front.y)`、`crownClearance = |front − forkCrown| − Rw`；要求 `crownOK = axialForkValid ∧ ¬crownBelowAxle ∧ (crownClearance ≥ 0)`。
- **下管与前轮**：`downTubeClearance = dSeg(front, B, downTubeHead) − Rw`；要求 `downTubeOK = downTubeValid ∧ (downTubeClearance ≥ 0)`。
- **立管与后轮**：`rearSeatTubeClearance = dSeg(rear, B, seatTop) − Rw`；要求 `rearSeatTubeOK = (rearSeatTubeClearance ≥ 0)`。
- **后三角闭合**：`rearTriangleValid = (cs > |D|)`。
- **总判定**：`frameOK = crownOK ∧ downTubeOK ∧ rearSeatTubeOK ∧ rearTriangleValid`。

---

## 5. 2D 骑手逆运动学（IK）与拖拽反算

### 5.1 两连杆双边界可及性与连续分支
- **躯干与头部**：`shoulder = hip + torso · (cos torsoAng, sin torsoAng)`，`head = shoulder + (34, 150)`；头颈连接点固定在 `shoulder → head` 的 `82%` 处（`neckEndPoint`），保证各缩放比例下脖子自然接入头部轮廓且不穿心。
- **双边界三角不等式**：距离 `d` 需满足 `|L₁ − L₂| − 1e-6 ≤ d ≤ L₁ + L₂ + 1e-6`。
- **手臂 IK（连续顺时针分支）**：
  - 可及时选用两圆交点的**顺时针（CW，`second`）分支**，保证手变在肩部前后跨越垂直线时肘部连续过渡、绝不发生跨线跳变；
  - 区分 `armStatus = 'ok' | 'too-close' | 'too-far'`：过近时折叠到最小臂展 `|upperArm − foreArm|`，过远时伸展至最大臂展 `upperArm + foreArm`，零距离时按固定向下方向兜底，始终保持两段真实臂长；
  - 带符号双边界手臂余量：`armMargin = min(dSH − |upperArm − foreArm|, upperArm + foreArm − dSH)`。
- **腿部 IK（分离 `footTarget` 与可达 `foot`）**：
  - `thigh = shin = 0.5 · inseam`；可及时采用两圆交点的**逆时针（CCW，`first`）前屈分支**；
  - 不可及时将实际踝部 `foot` 截断在最大腿长 `inseam` 处，保持大腿与小腿真实长度绝不拉长，记录 `footGap = dLeg − inseam` 并将 `targetKneeAng` 置为 `null`（UI 显示 `—`）；
  - **整圈踩踏可及余量闭式解**：`maxLegTargetDistance = |hip − (18, 26)| + crankLen`，`fullCycleLegMargin = inseam − maxLegTargetDistance`。

### 5.2 拖拽反算与稳定性
- **座垫反算（`saddlePlacementFromPoint`）**：先解并夹取 `saddleLen = clamp(y / sin α − seatTube)`，再用**夹取后的 `saddleLen`** 反算 `setback = clamp(−(seatTube + saddleLen) · cos α − x)`，避免拉到座杆上限时产生水平漂移。
- **躯干角反算（`torsoAngleFromPoint`）**：距髋部 `< 10 mm` 死区保持原角；超出 `[25°, 70°]` 时按圆周最短角距离投影至端点，消除跨越 `±180°` 分支割线的跳变。
- **曲柄角反算（`crankAngleFromPoint`）**：距 BB `< 10 mm` 死区保持原角；按 `5°` 量化并规范到 `0..355°`。

---

## 6. 物理毫米缩放与 SVG 渲染约定（`stageGeometry.ts`）

- 车架管径、车轮胎壁/轮圈、牙盘/飞轮/链条与人体剪影均定义在物理毫米常量 `PHYSICAL_DIMS` 中，按 `mm * camera.scale` 投影；文字标注、手柄与高光描边保持屏幕单位。
- **轮胎贴地与辐条接圈**：轮胎外缘半径严格为 `outerR = Rw · scale`，胎壁描边向内绘制（中心半径 `outerR − tireStroke / 2`）确保精准贴合 `groundY`；所有辐条终点精确落于轮圈内缘 `rimInnerR`。
- **链条外公切线**：在飞轮半径 `rA = 22 mm` 与大盘半径 `rB = 47 mm` 间求解精确外公切线 `n · (B − A) = rA − rB`（`|n| = 1`）；驱动层拆分为后置链条/飞轮与前景牙盘/随曲柄旋转的 5 爪曲柄臂，保证曲柄始终位于车架前景。

---

## 7. `v1 → v2` 无损迁移与内置预设基准

### 7.1 旧版 `Stack / Reach / Steerer` 反推公式（`tryLegacyFrameToMechanical`）
```text
headTopToAxleAxis = (stack − D + f · cos θ) / sin θ
axialFork         = headTopToAxleAxis − H − K
forkLen           = hypot(axialFork, f)

HB                = (reach + H · cos θ, stack − H · sin θ)
downTubeHead      = HB − downOffset · u
downTubeLen       = hypot(downTubeHead.x, downTubeHead.y)

spacers_v2        = steerer_v1 + spacers_v1
```
若输入含非有限值（`NaN / Infinity`）、奇异角度或无解，回落至安全有限默认值并标记 `forkBackSolveValid` / `downTubeBackSolveValid`。分享链接导出时在 `?cfg=` JSON 中写入 `v: 2`，未带 `v` 标记且不含 v2 专有键的历史链接一律按 v1 默认值叠加迁移。

### 7.2 内置配置基准表（派生 Stack / Reach 与历史表偏差 ≤ 0.1 mm）

| 配置 | `forkLen` | `downTubeLen` | `htLen` | `hta` | `sta` | `seatTube` | `cs` | 派生 Stack | 派生 Reach | 派生 ETT |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Default | 370.9 | 600.6 | 120 | 72.5° | 74.5° | 521 | 405 | 522.0 | 390.0 | 534.8 |
| Madrid 470 | 376.6 | 588.6 | 110 | 70.0° | 75.5° | 507 | 405 | 509.3 | 374.2 | 505.9 |
| Madrid 490 | 370.6 | 593.3 | 120 | 71.5° | 75.0° | 516 | 405 | 518.4 | 381.1 | 520.0 |
| Madrid 510 | 370.7 | 600.7 | 120 | 72.5° | 74.5° | 521 | 405 | 521.8 | 390.3 | 535.0 |
| Madrid 530 | 370.6 | 604.5 | 140 | 73.0° | 73.5° | 542 | 405 | 542.5 | 389.3 | 550.0 |
| RC500 M | 388.9 | 612.1 | 155 | 71.5° | 73.5° | 569 | 425 | 569.0 | 379.0 | 547.5 |
