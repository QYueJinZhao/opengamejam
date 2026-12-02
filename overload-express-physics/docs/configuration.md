# 配置与数据字典

[返回文档导航](index.md)

数据来源为 [配置出口](../src/config.js) 和 [分类配置组装](../src/config/index.js)。本轮保持原有目录及默认物理值，新增独立覆盖与校验。更新配置后同步核对本页与[关卡表](levels.md)。

## 配置边界

配置使用 ES modules，随构建编入 bundle；profile 是函数，当前没有外部 JSON 热加载。src/config.js 保留旧常量导出，新开发通过 GAME_CONFIG 或 createGameConfig 接收完整配置。

| 配置文件 | 根字段 | 消费对象 |
| --- | --- | --- |
| [catalog.js](../src/config/catalog.js) | grid、parts、partOrder、tetroCell、blocks、blockOrder | BodyFactory、VehicleAssembly、SceneRenderer、HudRenderer |
| [presets.js](../src/config/presets.js) | presets | PhysicsWorld、GameApplication |
| [tracks.js](../src/config/tracks.js) | tracks | Terrain、RunSession、GameApplication |
| [physics.js](../src/config/physics.js) | physics、vehicle、terrain、cargo、rules、timing | 模型组合对象与应用循环 |
| [presentation.js](../src/config/presentation.js) | view.canvas / theme / camera / effects / scene / hud / feedback | Renderer、view 对象、FeedbackPresenter |
| [audio.js](../src/config/audio.js) | audio | SoundFX |
| [controls.js](../src/config/controls.js) | controls | InputController、应用动作与键位提示 |
| [validation.js](../src/config/validation.js) | 克隆、合并、检查、冻结 | createGameConfig / validateGameConfig |

### 配置 API

- GAME_CONFIG：深冻结的默认配置，不能写入运行状态。
- createGameConfig(overrides)：创建独立配置，递归合并普通对象、整体替换数组，保留 profile 函数引用。
- controls.commands：允许增加键位，以 null 禁用原映射；连续输入用 drive / brake / charge / rocket 数组。
- validateGameConfig(fullConfig)：检查关键数值、形状和交叉引用；非法输入抛出 TypeError。稀疏数组、class 实例和不匹配类型不会进入运行对象。
- 旧 GRID / PARTS / PRESETS / BLOCKS / TRACKS / PHYSICS_TUNING / AUDIO_TUNING 都是默认值兼容出口，不能用它们修改已创建实例。

默认值覆盖不会污染调用方数组或另一个世界。配置没有复制函数闭包的外部状态；自定义 profile 应自行保持可复现。预检采样后，Terrain.groundY 在每次使用时继续检查有限数值。

### 常用调校路径

| 参数类别 | 路径 |
| --- | --- |
| 重力、求解迭代、步长上限 | physics.engine / physics.maxStep |
| 零件尺寸、材质、接头和车轮导向 | vehicle.body / wheel / joints |
| 蓄力与回弹 | vehicle.suspension |
| 距离驱动份额、空中调姿 | vehicle.drive |
| 地面采样、材质、桥和木箱 | terrain |
| 探针落点、绑带距离/刚度/断裂 | cargo |
| 层高分、配额、送达范围、倒扣和特殊冲线 | rules |
| 相机、色板、HUD 尺寸、特效寿命、蓄力显示 | view |
| 声音波形、滤波、包络和音量 | audio |
| 按键和旋转步长 | controls |

physics.baseFps 和 millisecondsPerSecond 是与 Matter 版本匹配的单位换算，不是加速游戏的手感旋钮。改变 timing.fixedStep 不会自动修复渲染帧率耦合。

terrain.slab.restitution 默认 0，保持旧实现的实际行为：旧代码构造时传 0.05，但 Matter 的 static 初始化将其重置为 0。现在显式在创建后应用配置，与地面摩擦系数的处理一致。

下面列出保持不变的默认目录和关键调校。完整字段可直接查看对应分类文件；局部几何公式与装饰坐标留在绘制算法中。

## 本轮物理调校

| 分组 | 字段 | 值 | 单位 / 作用 |
| --- | --- | --- | --- |
| overturn | minAngle | 120°（源码用弧度） | 绝对车体角度超过此值 |
| overturn | settledSeconds | 2 | 连续支撑、停稳的模拟秒数 |
| overturn | maxSpeed | 0.55 | 整车实际位置变化，px / 基准 1/60 秒 |
| overturn | maxAngularSpeed | 0.008 | 整体角度变化，rad / 基准 1/60 秒 |
| seesaw | limitAngle | 25°（源码用弧度） | 启用额外软止挡的角度 |
| seesaw | returnSpring | 1.4 | 基础回正系数，s^-2 |
| seesaw | damping | 0.8 | 基础角阻尼，s^-1 |
| seesaw | stopSpring | 130 | 越限后的额外恢复系数，s^-2 |
| seesaw | stopDamping | 18 | 越限且继续向外运动时的额外阻尼，s^-1 |

这些参数只改变判败与跷跷板力矩，不设置角度硬墙。碰撞判定逐子块执行，不用缩小碰撞体来放行重叠。

## 网格

| 字段 | 当前值 | 含义 |
| --- | --- | --- |
| `cols` | 7 | 列数，c 从 0 开始 |
| `rows` | 4 | 行数，r 从上到下 |
| `cell` | 42 | 世界坐标格间距 |
| `originX` | 220 | 网格水平中心 |

格心公式见[物理实现](physics.md)。四格货物的单位间距为 `TETRO_CELL = 22`，与车体网格是两套尺寸。

## 五种零件

| ID | 名称 | kind | density | 接触参数 | weldStrength |
| --- | --- | --- | --- | --- | --- |
| `frame` | 车架 | `frame` | 0.0034 | friction=0.88 | 13.5 |
| `hinge` | 铰链 | `hinge` | 0.003 | friction=0.85 | 18 |
| `wheel` | 越野轮 | `wheel` | 0.0054 | grip=1.02 | 20 |
| `engine` | V8引擎 | `engine` | 0.0058 | friction=0.85 | 18 |
| `rocket` | 火箭 | `rocket` | 0.0032 | friction=0.82 | 14 |

| ID | color | trim |
| --- | --- | --- |
| `frame` | `#D97706` | `#FEF3C7` |
| `hinge` | `#A855F7` | `#F3E8FF` |
| `wheel` | `#22C55E` | `#BBF7D0` |
| `engine` | `#EF4444` | `#FECACA` |
| `rocket` | `#F97316` | `#FFEDD5` |

### 轮子、引擎与火箭专有字段

| 对象 | 字段 | 当前值 | 消费者 |
| --- | --- | --- | --- |
| wheel | `wheelR` | 22 | 轮子圆形刚体与绘制 |
| wheel | `suspLen` | 28 | 兼容保留的旧字段，当前未读取；实际 restLen 由安装几何计算 |
| wheel | `stiffness` | 0.28 | 主弹簧 |
| wheel | `damping` | 0.16 | 主弹簧 |
| wheel | `maxOmega` | 0.46 | 目标角速度 |
| wheel | `grip` | 1.02 | 轮体 friction |
| engine | `power` | 1.8 | 距离加权驱动力 |
| engine | `pitch` | 0.92 | 声音音高 |
| rocket | `thrust` | 0.05 | 每次运行步的推力幅值 |
| rocket | `fuel` | 4.5 | 初始燃料，按模拟秒扣减 |

wheel 的 weldStrength 不控制轮子约束断裂；车轮在 triggerCrash 时统一脱离。非轮部件间连接使用双方 weldStrength 的较小值。

## 三种预设

图例为 `F` 车架、`H` 铰链、`W` 轮子、`E` 引擎、`R` 火箭、`.` 空格。行从 r=0 到 r=3，列从 c=0 到 c=6。每项格记录为 `{c, r, partId}`。

### 0 · 基础小车 (starter)

共 8 格，其中 2 个轮子、6 个非轮部件。

~~~text
c → 0 1 2 3 4 5 6
0   . . . . . . .
1   . F . . F . .
2   . F F F E . .
3   . W . . W . .
~~~

### 1 · 双节拖挂 (articulated)

共 11 格，其中 3 个轮子、8 个非轮部件。

~~~text
c → 0 1 2 3 4 5 6
0   . . . . . . .
1   F . . . . F .
2   F F H F E F .
3   W . . W . W .
~~~

### 2 · 火箭越野 (rocket_rig)

共 9 格，其中 2 个轮子、7 个非轮部件。

~~~text
c → 0 1 2 3 4 5 6
0   . . . . . . .
1   . F . . F . .
2   R F F E F . .
3   . W . . W . .
~~~

## 七种方块

每项 cells 恰有四个单位坐标，用于复合刚体、预览和卡片。它们不是自动消行棋盘。

| ID | 名称 | cells | color | light |
| --- | --- | --- | --- | --- |
| `I` | I 条 | `[[-1.5,0],[-0.5,0],[0.5,0],[1.5,0]]` | `#06B6D4` | `#67E8F9` |
| `O` | O 块 | `[[-0.5,-0.5],[0.5,-0.5],[-0.5,0.5],[0.5,0.5]]` | `#FACC15` | `#FEF08A` |
| `T` | T 块 | `[[-1,0],[0,0],[1,0],[0,-1]]` | `#A855F7` | `#D8B4FE` |
| `L` | L 块 | `[[-1,0],[0,0],[1,0],[1,-1]]` | `#F97316` | `#FDBA74` |
| `J` | J 块 | `[[-1,0],[0,0],[1,0],[-1,-1]]` | `#3B82F6` | `#93C5FD` |
| `S` | S 块 | `[[0,0],[1,0],[-1,1],[0,1]]` | `#22C55E` | `#86EFAC` |
| `Z` | Z 块 | `[[-1,0],[0,0],[0,1],[1,1]]` | `#EF4444` | `#FCA5A5` |

| 公共字段 | 值 |
| --- | --- |
| `density` | 0.0022 |
| `friction` | 0.86 |
| `restitution` | 0.04 |
| `score` | 10 |

这些公共值在当前七种方块中相同。BLOCK_ORDER 用于目录排序；实际发块顺序由 TRACKS.queue 决定。light 字段用于内部高光色。

## 关卡字段契约

新增关卡应显式给出核心字段。createGameConfig 校验核心字段、引用和有限数值，Terrain 在使用 profile 时继续检查返回值；动态机制的几何可解性仍需关卡测试，不由配置预检证明。

| 字段 | 类型 / 默认 | 使用说明 |
| --- | --- | --- |
| `id / name` | 字符串 | 标识与顶栏名称 |
| `sky` | 两个颜色 | Renderer 直接建立渐变，需要有效颜色 |
| `finishX` | 正数 | 终点、生成范围和进度 |
| `profile` | 函数 (x) => yOffset | 必须返回有限数 |
| `presetIndex` | 有效预设索引，必填 | GameApplication 切关先载入；直接构造 World 时仍需显式传预设索引 |
| `allowBuild` | 布尔，必填 | 是否显示和接受改车入口 |
| `unlockedParts` | 非空 PARTS ID 数组，必填 | GameApplication 读取第一项并限制工具范围 |
| `queue` | BLOCKS ID 数组，必填 | 长度不少于 minQuota，库存按此顺序初始化 |
| `minQuota` | 正整数，必填 | 发车、HUD 和星级共同使用；不依赖旧 fallback |
| `maxTethers` | 非负整数，必填 | 0 可关闭额度 |
| `gaps / iceZones` | 数组，缺省 [] | 每项 from/to |
| `seesaws` | 数组，缺省 [] | 每项 x、len |
| `ropeBridges` | 数组，缺省 [] | 每项 from/to、可选 planks（缺省 9） |
| `bridges` | 数组，缺省 [] | 每项 x、w、clearance |
| `crates` | x 坐标数组，缺省 [] | 木箱位置 |
| `night` | 布尔 | 场景外观 |

完整四关参数与 profile 函数见[关卡表](levels.md)。

## 算法和显示参数位置

| 调整内容 | 实际位置 |
| --- | --- |
| 重力、迭代、断焊、蓄力、动力、绑带、送达范围 | config/physics.js；各领域对象消费 |
| DPR、相机、HUD、字体与颜色 | config/presentation.js；view 对象消费 |
| 连续声和音效包络 | config/audio.js；SoundFX 消费 |
| 按键、指针、准入和模式切换 | config/controls.js、InputController 与 GameApplication |
| 发布目标、本机路径 | remote-deploy.json；deploy.py 中还有固定目标 guard |

### 音频参数

| 声道 | 当前算法 / 参数 |
| --- | --- |
| 引擎 | sawtooth → lowpass → gain；频率 (46 + wheelRpm×135)×pitch；低通 220 + wheelRpm×520 |
| 引擎音量 | 运行且有引擎时 0.045 + min(0.055, wheelRpm×0.09)，否则目标 0 |
| 火箭 | 1 秒随机噪声循环 → 420Hz bandpass，Q=0.6；运行且 firing 时目标 gain=0.14 |
| 撞击 | 间隔至少 55ms；音量 min(0.16, 0.03 + strength×0.014) |
| 四格积木撞击 | triangle 440→220Hz，0.055s，撞击音量×0.55；叠加 sine 880→660Hz、0.016s、撞击音量×0.12 的短瞬态 |
| 放置 / 回弹 | sine 420→580Hz，0.06s，音量 0.09 |
| 断裂 | sawtooth 520→120Hz，0.13s，音量 0.16 |
| 木箱 | square 210→70Hz，0.11s，音量 0.14 |
| 提示 | triangle 587→880Hz，0.16s，音量 0.13 |

积木音色由 AUDIO_TUNING.blockImpact 配置频率、时长与音量倍率。非积木使用 135→55Hz、0.08s 的 triangle 撞击声。旧货物音色分支已移除。muted 是内部状态，当前没有设置界面、主音量总线或限幅器。

## 快速查询

~~~powershell
node --input-type=module -e "import { PARTS, PRESETS, TRACKS } from './src/config.js'; console.table(Object.values(PARTS)); console.table(PRESETS.map(p=>({id:p.id,cells:p.cells.length}))); console.table(TRACKS.map(t=>({id:t.id,finishX:t.finishX,minQuota:t.minQuota})));"

~~~
