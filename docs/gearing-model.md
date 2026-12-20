# Cycle Kit — 齿比、轮组 ETRTO 与传动计算模型

本文档记录 `src/features/gearing/domain/` 中落地的纯 TypeScript 齿比领域模型，以及与之配套的 store 持久化、分享编解码与舞台渲染约定。所有公式、常量与边界均与生产代码 [wheels.ts](../src/features/gearing/domain/wheels.ts)、[drivetrains.ts](../src/features/gearing/domain/drivetrains.ts)、[calculator.ts](../src/features/gearing/domain/calculator.ts)、[share.ts](../src/features/gearing/domain/share.ts) 及 [useGearingStore.ts](../src/features/gearing/store/useGearingStore.ts) 保持严格一致。

---

## 1. 坐标系与单位约定

- 齿比领域层不依赖 React、DOM 或界面文案，可在测试与任意渲染端独立复用。
- 全部长度与速度输入采用公制基准：
  - **齿数**：整数，`T`（teeth）
  - **轮径 / 周长**：毫米 `mm`
  - **发展距离**：米 `m / crank rev`
  - **速度**：内部以 `km/h` 计算，界面按用户设置折算 `mph`
- 关键换算常量：

| 常量 | 数值 | 含义 |
| --- | ---: | --- |
| `KMH_PER_MPH` | `1.609344` | 1 mph = 1.609344 km/h |
| `MM_PER_INCH` | `25.4` | 1 inch = 25.4 mm |
| `CADENCE_BOUNDS` | `{ min: 40, max: 130 }` | 可达踏频范围（rpm） |
| `MAX_COMPARE_CADENCES` | `2` | 除主踏频外最多保留的对比踏频场景数 |
| `EFFECTIVE_GEAR_DEDUP_TOLERANCE` | `0.02` | 有效齿比去重相对容差（2%） |

---

## 2. ETRTO 轮组与轮胎模型（`wheels.ts`）

### 2.1 轮圈规格基准表（`RIM_STANDARDS`）

轮组按 ETRTO 胎圈座直径（BSD，Bead Seat Diameter）建模：

| `rimId` | BSD (`bsdMm`) | 默认胎宽 (`defaultTireMm`) | 常见胎宽 (`commonTiresMm`, mm) |
| --- | ---: | ---: | --- |
| `700c` | `622` | `28` | `23, 25, 28, 30, 32, 35, 38, 40, 45, 50, 54, 57, 60` |
| `650b` | `584` | `42` | `32, 38, 42, 47, 50, 54, 57, 60` |
| `26in` | `559` | `50` | `32, 38, 47, 50, 54, 57` |
| `20-451` | `451` | `28` | `23, 25, 28, 32, 35, 37` |
| `20-406` | `406` | `35` | `28, 32, 35, 40, 45, 50` |
| `16-349` | `349` | `35` | `32, 35, 37` |
| `16-305` | `305` | `40` | `35, 40, 47, 50` |

输入边界与默认参考轮组：

- `TIRE_WIDTH_BOUNDS = { min: 18, max: 75 }`（mm，取整后夹取）
- `CUSTOM_CIRCUMFERENCE_BOUNDS = { min: 900, max: 2600 }`（mm，取整后夹取）
- `DEFAULT_REFERENCE_WHEEL = { rimId: '700c', tireWidthMm: 28, customCircumferenceMm: null }`
- 参考轮组默认外径 `D = 622 + 2 × 28 = 678 mm`，周长 `C = π × 678 mm`。

### 2.2 名义外径与自定义周长覆盖

当 `customCircumferenceMm === null` 时，按 ETRTO 名义尺寸计算：

```text
outerDiameterMm = bsdMm + 2 × tireWidthMm
circumferenceMm = π × outerDiameterMm
etrtoLabel      = `${tireWidthMm}-${bsdMm}`     // 例如 28-622
isCustomCircumference = false
```

当用户输入实测周长（`customCircumferenceMm !== null`，夹取到 `[900, 2600] mm`）时，优先覆盖周长与外径：

```text
circumferenceMm = customCircumferenceMm
outerDiameterMm = circumferenceMm / π
etrtoLabel      = `${tireWidthMm}-${bsdMm}`     // 仍保留 ETRTO 元数据
isCustomCircumference = true
```

`sanitizeWheelConfig(input, fallback?)` 会校验 `rimId` 合法性、对有限数值取整并夹取到边界，非法值回落至 `fallback`（默认参考轮组）。当对象显式包含 `customCircumferenceMm` 字段时：有限数值取整并夹取到 `[900, 2600] mm`；显式 `null` 或任何非有限 / 非数字的无效值都会清除覆盖为 `null`，改用 ETRTO 名义公式 `bsdMm + 2 × tireWidthMm` 计算外径与周长（字段缺省时才沿用 `fallback.customCircumferenceMm`）。

---

## 3. 传动拓扑、边界与预设（`drivetrains.ts`）

### 3.1 输入边界

| 常量 | 范围 | 说明 |
| --- | --- | --- |
| `CHAINRING_BOUNDS` | `20–70 T` | 牙盘齿数，整数 |
| `COG_BOUNDS` | `9–60 T` | 飞轮齿数，整数 |
| `CASSETTE_SPEED_BOUNDS` | `1–15` | 飞轮片数（显式支持 13/14/15 速宽域 1×） |
| `compareCadencesRpm` | `40–130 rpm`，最多 `2` 个 | 主踏频之外的对比踏频场景，默认 `[60, 110]` |

### 3.2 牙盘与飞轮清洗规则

- `sanitizeChainrings(rings, mode)`：
  1. 过滤非有限数，取整并夹取到 `[20, 70]`；
  2. 去重并按降序排列（外侧大盘在前）；
  3. 目标长度固定为 `1x → 1`、`2x → 2`、`3x → 3`；
  4. 数量过多时截断保留最大齿数；数量不足时按固定模式模板 `{ '1x': [50], '2x': [50, 34], '3x': [50, 39, 30] }` 顺序补齐未占用的合法整数，保证严格降序、互不相同且永不抛错。
- `sanitizeCogs(cogs)`：
  1. 过滤非有限数，取整并夹取到 `[9, 60]`；
  2. 去重并按升序排列（小飞轮在前，对应高速/重齿比）；
  3. 超过 15 片时截断为 15 片；为空时回落到默认 12× `11-34`：`[11, 12, 13, 14, 15, 17, 19, 21, 24, 27, 30, 34]`。
- `parseCassetteText(input)`：支持逗号、空白、分号、斜杠分隔，要求整数 token；错误码优先顺序为 `EMPTY`、`INVALID_TOKEN`、`OUT_OF_RANGE`、`TOO_MANY_COGS`（去重后超过 15 片）。
- `sanitizeCompareCadences(input, fallback?)`：
  1. 若 `input` 为数组：保留有限数值，取整并夹取到 `[40, 130] rpm`，按首次出现顺序去重（**不重新排序**，保留显式槽位顺序），最多保留前 2 个；
  2. 空数组 `[]` 是合法值，表示不启用任何额外对比踏频；但非空数组若完全不含有限数值（如 `[null]`、`["bad"]`）不构成有效配置字段；
  3. 若 `input` 不是数组，则回落至 `fallback`（默认 `DEFAULT_GEARING_CONFIG.compareCadencesRpm = [60, 110]`）并按同一规则清洗；
  4. `splitCompareCadenceSlots(cadences)` 直接按数组位置返回 `[slot0 ?? null, slot1 ?? null]`，不再使用 85 rpm 阈值启发式。
- 传动模式切换时的默认牙盘：`1x → [48]`、`2x → [50, 34]`、`3x → [48, 36, 26]`。
- 内置预设：15 个 1×、9 个 2×、4 个 3× 牙盘预设；37 组 7s–14s 飞轮预设（覆盖 7/8/9/10/11/12/13/14 速，含全部常见 8s/9s/10s/11s/12s 选项，每项均为严格递增整数且齿数个数与速度数一致）；11 组完整整车预设（默认 `road-compact-2x` = 2× `50/34`、`11-34 12s`、`700×28c`）。

### 3.3 几何飞轮生成算法（`generateGeometricCassette`）

给定目标片数 `speeds` 与端点 `minCog` / `maxCog`：

1. `minCog` / `maxCog` 若为有限数则取整并夹取到 `[9, 60]`；非有限值时分别回落默认值 `11` / `34`；若归一化后 `minCog > maxCog` 则交换；
2. 可用齿数上限为 `maxSpeeds = min(CASSETTE_SPEED_BOUNDS.max = 15, maxCog - minCog + 1)`；
3. `speeds` 若为有限数则取整并夹取到 `[CASSETTE_SPEED_BOUNDS.min = 1, maxSpeeds]`；非有限时回落为 `maxSpeeds`，结果记为 `k`；
4. 当 `k = 1`（含单速或 `minCog === maxCog` 等落入单档的情形）时直接返回单元素数组 `[minCog]`；
5. 否则理想的等比目标序列（相邻齿比比例恒定）：

```text
t_i = minCog × (maxCog / minCog)^(i / (k - 1))     // i = 0..k-1
```

6. 分配严格递增整数结果数组 `result`：
   - `result[0] = minCog`，`result[k-1] = maxCog`；
   - 对 `i = 1..k-2`：

```text
lowerBound = result[i - 1] + 1
upperBound = maxCog - (k - 1 - i)                 // 为后续齿数保留严格递增空间
result[i]  = min(upperBound, max(lowerBound, round(t_i)))
```

该算法保证输出长度精确为 `k`、全部为 `[9, 60]` 内整数、严格递增、首尾固定，且相邻间距尽量贴近等比级数。例如 `generateGeometricCassette(7, 11, 28)` 输出经典 `[11, 13, 15, 18, 21, 24, 28]`。

---

## 4. 齿比物理量与解析模型（`calculator.ts`）

### 4.1 单档物理量

设当前牙盘齿数 `R`、飞轮齿数 `c`、轮组外径 `D`（mm）、周长 `C`（mm）、踏频 `n`（rpm）、速度单位 `u ∈ { kmh, mph }`：

```text
ratio          = R / c
developmentM   = ratio × C / 1000                       // 每圈曲柄前进米数
gearInches     = ratio × D / 25.4                       // 轮径英寸 × 齿比
equivalentRatio = ratio × (C / C_reference)             // 折算到参考轮组的等效齿比
speedKmh       = developmentM × n × 0.06                 // m/rev × rev/min × 60 / 1000
speedMph       = speedKmh / KMH_PER_MPH
speedMinKmh    = developmentM × cadenceMinRpm × 0.06
speedMaxKmh    = developmentM × cadenceMaxRpm × 0.06
```

每个 `GearEntry` 同时输出 comfort 区间 `[speedMinKmh, speedMaxKmh]` 与对应 `mph` 值，以及 `id = "${ringIndex}-${cogIndex}"`（牙盘索引从外侧 → 内侧为 0..n-1，飞轮索引从最小齿 → 最大齿为 0..m-1）。

### 4.2 相邻档差与总范围

同一牙盘轨道内，以 `ratio` 为基准定义正百分比档差：

```text
stepPctToNextHarder = (ratio_{cog-1} / ratio_{cog} - 1) × 100   // 换到更小飞轮（更重档）
stepPctToNextEasier = (1 - ratio_{cog+1} / ratio_{cog}) × 100   // 换到更大飞轮（更轻档）
```

轨道两端无相邻档位时对应字段为 `null`。总齿比范围采用标准极值比：

```text
rangePct = (maxRatio / minRatio - 1) × 100
```

### 4.3 汇总读数（`GearingSummary`）

- `totalGears`：所有档位总数。
- `usableGearCount`：`!crossChain` 的可用档位数。
- `min/maxRatio`、`min/maxDevelopmentM`、`min/maxGearInches`、`min/maxEquivalentRatio`：全档位极值。
- `minSpeedKmh / maxSpeedKmh`、`minSpeedMph / maxSpeedMph`：舒适踏频区间速度包络（`min(speedMin) → max(speedMax)`）。
- `maxAdjacentStepPct / avgAdjacentStepPct`：所有牙盘轨道内相邻飞轮档差的极值与均值（单飞轮或单档时为 0）。
- `easiestGear / hardestGear`：最小 / 最大发展距离对应档位（最小/最大齿比）。

### 4.4 交叉链规则（`isCrossChain`）

```text
if mode == '1x' or cogCount < 5: return false
extremeCount = (cogCount >= 9) ? 2 : 1
ringCount    = (mode == '3x') ? 3 : (mode == '2x') ? 2 : 1

if ringIndex == 0:                 // 最外侧大盘
  return cogIndex >= cogCount - extremeCount
if ringIndex == ringCount - 1:     // 最内侧小盘
  return cogIndex < extremeCount
return false                       // 三盘中间盘永不标记
```

- 5–8 速飞轮：两端各 1 片极端飞轮视为交叉链；
- 9 速及以上飞轮（含 12/13/14/15 速）：两端各 2 片极端飞轮视为交叉链；
- 1× 系统与少于 5 片的飞轮永不标记交叉链。

### 4.5 有效齿比贪心去重（2% 容差）

1. 取全部非交叉链可用档位，按 `developmentM` 升序排序；
2. 贪心保留第一个档位作为 `lastKept`；
3. 遍历后续档位 `d`：仅当 `(d - lastKept) / lastKept > 0.02` 时计入有效档位并更新 `lastKept`，否则视为与已保留档位重复（例如不同牙盘/飞轮组合产生近似相同发展距离）；
4. 输出 `effectiveGearCount`，反映真实可感知的独立档位数。

### 4.6 多踏频对比场景（`GearingResult.compareCadences`）

- `GearingConfiguration.compareCadencesRpm` 保存 0–2 个额外参考踏频，默认 `[60, 110]`（与默认主踏频 `90 rpm` 组成 Climb `60` / Cruise `90` / Sprint `110` 三场景）。
- 速度辅助函数：`speedAtCadenceKmh(developmentM, cadenceRpm) = developmentM × cadenceRpm × 0.06`。
- `calculateGearing` 为每个**不等于主踏频 `config.cadenceRpm`** 的对比踏频生成 `GearingCadenceScenario`：
  - 若 `compareCadencesRpm` 中存在与主 `cadenceRpm` 相同的值，该场景在 `GearingResult.compareCadences` 中被去重过滤，避免在同一踏频重复绘制；
  - 每个场景包含 `{ cadenceRpm, minSpeedKmh, maxSpeedKmh, minSpeedMph, maxSpeedMph }`，其中速度极值由全档位最小/最大发展距离乘以该对比踏频得到（`km/h` 与 `km/h ÷ 1.609344`）；
  - 输出保持 `compareCadencesRpm` 的显式槽位顺序（不重新排序），最多 2 项；当 `compareCadencesRpm = []` 时输出空数组。
- 舞台速度轴边界（`computeSpeedAxisBounds`）同时覆盖 `result.compareCadences` 的最小/最大速度，确保对比标记不会超出绘图区。统一颜色辅助函数 `compareCadenceColorFor(slotIndex)` 定义：槽位 0 为暖琥珀 `#f5b942`，其余（槽位 1）为天青 `#56d4ff`。`GearingControlPanel`、`GearingStage` 遥测条、`CurvesView` 与 `SpectrumView` 全部通过 `config.compareCadencesRpm.indexOf(scenario.cadenceRpm)` 使用同一槽位索引，因此即使只启用单个 `110 rpm`（索引 0）也在所有视图中一致显示为琥珀色。

---

## 5. 目标速度反查与排序优先级（`solveTargetSpeed`）

给定目标速度 `v_target`（按 `speedUnit` 换算为 `targetSpeedKmh`）：

```text
requiredCadenceRpm = targetSpeedKmh / (developmentM × 0.06)
cadenceDeltaRpm    = requiredCadenceRpm - config.cadenceRpm
inComfortBand      = cadenceMinRpm <= requiredCadenceRpm <= cadenceMaxRpm
reachable          = 40 <= requiredCadenceRpm <= 130
```

候选档位按严格优先级排序（越靠前越优先）：

1. **`inComfortBand = true` 优先**（落在用户舒适踏频区间内）；
2. **`reachable = true` 优先**（可达踏频 `[40, 130] rpm`）；
3. **`!crossChain` 优先**（避免交叉链）；
4. **`|cadenceDeltaRpm|` 最小优先**（所需踏频最接近当前目标踏频）；
5. 稳定兜底：`ringIndex` 升序、`cogIndex` 升序。

返回 `{ targetSpeedKmh, bestMatch, matches }`；`matches` 包含全部档位的 `{ gear, requiredCadenceRpm, cadenceDeltaRpm, inComfortBand, reachable }` 并按上述规则排序。非有限或 `<= 0` 的目标速度返回 `null`。舞台与矩阵仅在 `bestMatch.reachable === true` 时高亮推荐档位；当且仅当没有任何档位可达时显示超出踏频范围提示。

---

## 6. A/B 对比差异（`compareGearingResults`）

`compareGearingResults(current, baseline)` 输出相对基线的带符号差值（`current - baseline`）：

```text
deltas.rangePct            = current.summary.rangePct - baseline.summary.rangePct
deltas.min/maxSpeedKmh     = current - baseline（speedKmh 包络）
deltas.min/maxSpeedMph     = current - baseline（speedMph 包络）
deltas.min/maxDevelopmentM = current - baseline
deltas.min/maxEquivalentRatio = current - baseline
deltas.effectiveGearCount  = current - baseline
deltas.maxAdjacentStepPct  = current - baseline
```

并输出共享坐标轴边界，供频谱图/曲线图在同一坐标比例下绘制 A/B：

```text
sharedAxis = {
  minSpeedKmh: min(current, baseline),
  maxSpeedKmh: max(current, baseline),
  minDevelopmentM: min(current, baseline),
  maxDevelopmentM: max(current, baseline)
}
```

> 注意：KPI 卡片的“当前踏频速度跨度”展示的是 `config.cadenceRpm` 下的名义速度，其对比差值直接按两条结果的名义档位速度计算，而非舒适踏频包络极值。

---

## 7. 分享编解码（`share.ts`）

### 7.1 JSON 格式 `cycle-kit/gearing@1`

`serializeGearingJson(config, exportedAt?)` 输出格式化 JSON（2 空格缩进 + 末尾换行）：

```json
{
  "format": "cycle-kit/gearing@1",
  "exportedAt": "2026-01-02T03:04:05.000Z",
  "configuration": {
    "drivetrainMode": "2x",
    "chainrings": [50, 34],
    "cogs": [11, 12, 13, 14, 15, 17, 19, 21, 24, 27, 30, 34],
    "wheel": { "rimId": "700c", "tireWidthMm": 28, "customCircumferenceMm": null },
    "referenceWheel": { "rimId": "700c", "tireWidthMm": 28, "customCircumferenceMm": null },
    "cadenceRpm": 90,
    "cadenceMinRpm": 80,
    "cadenceMaxRpm": 100,
    "compareCadencesRpm": [60, 110],
    "speedUnit": "kmh",
    "dimCrossChain": true
  }
}
```

`parseGearingJson(raw)` 行为：

- 非法 JSON / 空文本 → `{ ok: false, errorCode: 'INVALID_JSON' }`
- 含 `format` 且不等于 `cycle-kit/gearing@1` → `{ ok: false, errorCode: 'UNSUPPORTED_FORMAT' }`
- 同时支持完整载荷 `{ format, configuration }` 与裸配置对象；若候选中不存在任何有效可识别字段 → `{ ok: false, errorCode: 'NO_VALID_PARAMETERS' }`
- 合法时通过 `normalizeGearingConfig` 清洗（夹取边界、补齐牙盘、去重排序飞轮、清理轮组、规范踏频与对比踏频）并返回 `{ ok: true, configuration }`。
- `compareCadencesRpm` 计入有效可识别字段：空数组 `[]` 有效，但非空且无任何有限数值的数组（如 `[null]`、`["bad"]`、`[NaN]`）不计为有效字段（仅含该字段时返回 `NO_VALID_PARAMETERS`）；旧版载荷省略该字段时会通过默认配置回填为 `[60, 110]`。

### 7.2 紧凑查询参数 `?cfg=`（`v: 1` 差异编码）

`encodeGearingToQuery(config)` 以 `DEFAULT_GEARING_CONFIG` 为基准生成紧凑 JSON：

```json
{ "v": 1, "drivetrainMode": "1x", "chainrings": [48], "cogs": [10, 11, ...] }
```

- 仅包含与默认值不同的标量字段；
- 数组字段 `chainrings` / `cogs` / `compareCadencesRpm`、嵌套对象 `wheel` / `referenceWheel` 仅在整体不同时整段写入；默认 `[60, 110]` 不写入差异载荷，空数组 `[]`、单值 `[60]`、双值 `[65, 105]` 均可完整往返；
- 默认配置编码结果为 `base64url(JSON.stringify({ "v": 1 }))`；
- 解码旧版 `v: 1` 载荷时若缺少 `compareCadencesRpm`，自动回落默认 `[60, 110]`。

`decodeGearingFromQuery(encoded)` 对 `base64url` 做严格校验与 UTF-8 解码，拒绝非法字符、长度异常、非法 UTF-8、非对象、`v !== 1` 或外来 `format`，否则在默认配置之上归一化还原完整 `GearingConfiguration`。

---

## 8. Zustand 持久化与交互状态契约（`cycle-kit-gearing-v1`）

### 8.1 持久化字段

Store 使用 Zustand `persist` 中间件，持久化键固定为 **`cycle-kit-gearing-v1`**，`version: 1`。`partialize` 仅写入：

```ts
{
  configuration: GearingConfiguration
  selectedPresetId: BikePresetId | 'custom'
  baseline: { configuration, presetId, pinnedAt } | null
}
```

明确排除瞬时/交互状态：`past`、`future`、`batchStart`、`batchOwner`、`selectedGearId`、`hoveredGearId`。

### 8.2 防御性 rehydrate 与基准校验

`merge` 阶段对持久化数据重新归一化：

- `configuration` 经 `normalizeGearingConfig` 清洗（包含 `compareCadencesRpm`；旧版持久化配置缺失该字段时回填默认 `[60, 110]`；保留显式槽位顺序）；
- `selectedPresetId` 由 `matchBikePresetId(configuration)` 重新推导（无法匹配则 `'custom'`）；
- `baseline` 需存在配置对象且至少包含一个有效可识别字段，否则丢弃为 `null`（仅含 `{ compareCadencesRpm: [null] }` 等无效非空数组的 baseline 会被丢弃，空数组 `[]` 则视为有效字段）；有效时归一化配置、重新推导 `presetId` 并保留/补齐 `pinnedAt`；
- 历史栈、批处理与选中/悬停状态在 rehydrate 后一律重置为空。

### 8.3 历史、批处理与拓扑变更时的档位选择重映射

- 所有非批处理修改仅在配置真正变化时压入单条历史（上限 `MAX_HISTORY = 50`），并清空 `future`；支持 owner-aware `beginBatch / commitBatch / cancelBatch` 合并连续拖拽。
- `loadConfiguration(config, { recordHistory: false })`（用于分享链接 / URL 恢复）不压入历史，但即使载入配置与当前配置完全相同，也会清空陈旧的重做栈 `future`；配置实际变化时仅在 `recordHistory !== false` 时压入快照并清空 `future`。
- 当配置变化修改了 `chainrings` 或 `cogs` 时：
  - 始终清空 `hoveredGearId`；
  - 若 `selectedGearId` 已设置，则从旧配置解析其 `(ringTeeth, cogTeeth)` 组合；若新配置仍存在同一齿数组合，则重映射到新的 `${newRingIndex}-${newCogIndex}`，否则清空为 `null`；
  - 覆盖 `applyBikePreset`、`setDrivetrainMode`、`setChainrings`、`setChainringAt`、`applyCassettePreset`、`setCogs`、`addCog`、`removeCogAt`、`updateCogAt`（重复齿数时为无操作，不缩减片数）、`generateCassette`、`loadConfiguration`、`undo`、`redo`、`reset` 与 `cancelBatch`。
- 仅修改 `wheel`、`referenceWheel`、`cadence*`（含 `compareCadencesRpm`）、`speedUnit` 或 `dimCrossChain` 时，`selectedGearId` 保持不变。
- 对比踏频操作 `setCompareCadences`、`toggleCompareCadence`、`setCompareCadenceSlot` 均纳入撤销/重做历史；`applyBikePreset` 会保留现有 `compareCadencesRpm`；持久化 `partialize` 将 `compareCadencesRpm` 作为 `configuration` 字段一并写入 `cycle-kit-gearing-v1`。
- `setCompareCadenceSlot(slotIndex: 0 | 1, rpm | null)`：`rpm = null` 时移除该槽位（若存在）；`rpm` 为有限值时取整夹取到 `[40, 130]`，若该值已存在于另一槽位则作为**无操作**拒绝（不改动槽位、不记历史，输入框回退到保留值），否则按显式槽位顺序写入而不重新排序；空数组启用槽位 0（例如 95）得到 `[95]` 且保持槽位 0。

---

## 9. 舞台与导出约定（摘要）

- 深度碳森林双视图舞台采用动态高度 `viewBox="0 0 1160 ${stageHeight}"`：`SpectrumView` 按牙盘轨道绘制舒适踏频速度带、当前踏频节点、错行齿数标签与激活档位的对比踏频标记（无悬浮文字，使用顶部速度轴垂线、轴基线圆点与水平虚线茎连接空心标记），高度按 `computeSpectrumHeight(trackCount, baselineTrackCount)` 紧凑计算（1×/2×/3× 与基准 B 独立计算，最小 240）；`CurvesView` 使用固定分析高度 `500`（`1160 × 500`），在踏频 `40–130 rpm` 与速度 `0..maxSpeed` 平面绘制各档射线、基准 B 速度包络与对比踏频虚线光标/交点，顶部活跃踏频胶囊单行水平打包并保持高于数据区（偏移时用短引导线连回原始光标 X）。所有装饰层（速度带/文字）`pointer-events: none`，交互命中由上层紧凑节点圆负责；键盘焦点与指针 hover 独立显示。
- 轨道配色：外侧盘片钴蓝 `#338ced`，中间盘片青柠 `#c9f56a`，内侧盘片陶土橙 `#e76624`，单盘复用钴蓝，基准 B 使用雾石板 `#93a89f`。
- `exportPngFile` / `exportSvgFile` 解析目标 SVG 的 `viewBox`（有效正宽高时采用其宽高，否则回落 `1160 × 820`）作为导出尺寸、背景 `<rect>` 与 2× PNG 画布尺寸，同时保留 `data-export-exclude` / `data-export-only` 清理与内嵌字体样式。
