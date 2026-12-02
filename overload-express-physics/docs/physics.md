# 物理实现

[返回文档导航](index.md)

本页解释 [PhysicsWorld 门面](../src/physics_world.js) 及其组合对象的默认规则。数值保持原值，配置见[数据字典](configuration.md)，类的所有权见[架构](architecture.md)，玩家输入与结算见[玩法](gameplay.md)。

## 坐标、单位与步长

- 世界坐标 x 向右、y 向下，地面基准为 `GROUND_BASE_Y = 470`。`groundY(x) = 470 + track.profile(x)`。
- 网格和绘制使用游戏像素坐标，角度使用弧度。业务计时和 step 参数使用秒，传给 Matter Engine.update 时乘以 1000。
- Matter.js 0.20.0 的 Body 速度按 `1000 / 60` 毫秒基准步归一。项目直接使用其速度和角速度值，不能把 `maxOmega = 0.46` 直接当成每秒 0.46 弧度。
- step 将传入 dt 上限截到 1/30；GameApplication 默认每个绘制帧固定传 1/60。物理迭代为 position 12、velocity 10、constraint 6，重力为 `{x:0, y:1.32, scale:0.001}`，来源为 config/physics.js。
- 实际墙钟速度会受刷新率影响。主循环算出的 dt 只用于显示效果，不是物理累积器。

建车后，车体和车轮设为 static，货物和动态地形仍由 Engine.update 推进。发车会把车体、轮子设回动态。

刚体/接头构造归 BodyFactory，车辆行为归 VehicleAssembly，动态赛道归 Terrain，货物与探针归 CargoHold，单根拉力归 ElasticTether，碰撞归 ContactTracker，运行结果归 RunSession / DeliveryRules。World 负责组装和原有查询接口，不复制第二套物理算法。

## 网格与部件

格心坐标由下式生成：

~~~text
startX = GRID.originX - (GRID.cols - 1) * GRID.cell / 2
baseY  = groundY(GRID.originX) - 62 - (GRID.rows - 1) * GRID.cell
x = startX + c * GRID.cell
y = baseY + r * GRID.cell
~~~

非轮零件为 `40×40` 圆角矩形，使用同车负碰撞组避免车体部件互相碰撞。相邻的右格、下格产生连接，避免重复建立同一对连接。

| 连接 | 当前实现 |
| --- | --- |
| 普通焊接 | 两条偏移锚点约束，stiffness 0.92 / damping 0.25 / length 0；再加中心约束 0.85 / 0.22 / length 42 |
| 涉及铰链的相邻连接 | 单条中心距离约束，0.96 / 0.14 / length 42，允许相对旋转 |
| 断焊 | 部件中心距偏离 42 超过 `min(weldStrengthA, weldStrengthB) × 0.55` 时移除其约束 |
| 应力显示 | `clamp(abs(distance - 42) / limit, 0, 1)` |

铰链当前没有角度上下限，也没有独立的角度约束。它是允许转角的距离连接模型。

## 车轮与悬挂

车轮优先连接上方非轮部件，再找下方、左、右，最后回退到第一个非轮部件。没有父部件时仍可建立轮体，但没有悬挂约束。

一个正常车轮包含：

1. 主弹簧，stiffness / damping 来自零件定义。
2. 左导向杆，stiffness 0.22、damping 0.25。
3. 右导向杆，参数同左侧。

轮心初始位于格心 y + 4。主弹簧 restLen 根据轮心到父部件中心的距离计算，最小 18。常见下挂轮为 46。`PARTS.wheel.suspLen = 28` 当前没有被该算法读取。

### 蓄力与回弹

接地且按住 charge 时，每秒增加 `3.8` 的 springCharge，最大 1。其他情况下每秒减少 `7`。释放时若接地且 charge >0.18，设置 0.14 秒 springRebound，并发 springPop 事件。

~~~text
回弹期间主弹簧目标长度 = restLen × 1.32
其他时候目标长度       = restLen × (1 - springCharge × 0.48)
~~~

这里修改的是主弹簧约束长度，两个导向杆仍保留建车时长度。没有直接给整车设置向上速度，也没有旧版的 triggerJump 接口。车辆能否离地还取决于接地、载重、形状和弹簧实际响应。

## 引擎到车轮的分配

running 时，距离 vehicleCenter 超过 280 的引擎不计入 activeEngines。每个未脱落车轮分别根据引擎位置计算：

~~~text
share      = Σ(engine.power / (1 + (distance / 115)^2))
driveShare = min(1.6, 0.35 + share × 0.65)
targetΩ    = drive × wheel.maxOmega × driveShare
gain       = min(0.28, 0.10 + share × 0.08)
nextΩ      = currentΩ + (targetΩ - currentΩ) × gain
~~~

drive 为 1、0、-1。引擎偏向某端时，那一端的车轮会获得更高份额。没有动力时不执行该驱动，且约每半个模拟秒产生 noEngine 提示。

此处调用 Body.setAngularVelocity 插值轮子角速度，不是严格的传动轴、功率或扭矩守恒模型。它也不沿焊接连接图判断引擎是否传到某个轮子。

有引擎并在空中按 A/D 时，还会给每个非轮部件增加方向性角速度调整，单次变化量为 `-drive × 0.0075`，结果限于 ±0.14。

## 火箭

每个火箭有独立 fuel。按住 rocket 且燃料 >0 时，每模拟秒扣除 1 单位，并在火箭中心施加：

~~~text
Fx = cos(body.angle) × part.thrust
Fy = sin(body.angle) × part.thrust
~~~

当前 thrust 为 0.05，初始燃料 4.5。推力方向跟随火箭部件角度。重来或重建车体会按配置重新建立燃料状态。

## 四格货物

每种货物由四个 `21.4×21.4` 子矩形建立，再通过 Body.create(parts) 形成复合刚体。parts 数量包含父体，因此正常为 5。位置和角度设置在父体上，碰撞回调先读取 parent，再处理 cargoMeta。

Renderer 按真实子刚体 vertices 绘制，保留四格形状的凹口；碰撞不是一个包围矩形。实际预览同样使用子刚体顶点，小图标按 config 的 cells 绘制。

投放前复用一个不入世界的探针，逐个对子矩形执行 Query.collides，目标为整个世界的实体。Query 只自动分解目标复合体，直接查询探针 parent 会误用其凸包。虚影与投放共用 currentBlockPlacement，使用真实子块顶点，包含旋转和质心偏移。拒绝不推进队列、不创建事件或实际货物；低层 spawnBlock 保留给快照恢复等受控调用。

## 可视化重心与车辆中心

| 方法 | 定义 | 使用 |
| --- | --- | --- |
| vehicleCenter | 非轮部件的几何平均；无部件时用轮子，再回退到默认点 | 相机、范围判断、动力距离、分数高度基准 |
| computeCoM | 非轮部件按 `density × 42²` 估计质量，叠加所有货物的实际质量 | 编辑时重心标记；行车时淡色显示 |

可视化重心不包含轮子，也不只包含“车上范围内”的货物；它不替代 Matter 对各个刚体的真实质量与受力计算。

## 弹性绑带

绑定选择最高的未绑货物，再寻找最近非轮部件。距离超过 220 则失败，不消耗额度，也不会改绑下一块。初始长度为 `max(24, distance × 1.02)`，弹性系数 k=0.00032。

~~~text
distance <= restLen       → 不施力，应力为 0
over = distance - restLen
over > restLen × 1.15      → 断裂
其他                      → 两端施加大小 over × k、方向相反的拉力
~~~

因此断裂距离是 restLen 的 2.15 倍以上。绑带不是 Matter Constraint，而是 running 步内显式施加的单向弹性拉力，没有单独的速度阻尼项。断裂后保留记录并消耗额度；编辑重建清除旧引用并退款。

## 地面与动态结构

| 对象 | 几何与主要参数 |
| --- | --- |
| 普通地面 | 每 46 px 采样，静态厚板高 60，长度额外 +3 避免接缝 |
| 缺口 | 地面板中点严格落在 from / to 之间时跳过该板 |
| 普通摩擦 | friction 0.96，frictionStatic 1.3，在 static 创建后设置 |
| 冰面 | 同样地面几何，friction 0.05，frictionStatic 0.06 |
| 跷跷板 | 厚 18 动态板，中心固定点约束 stiffness 1、length 0 |
| 悬索桥 | n 个动态板，宽 span/n -2、高 14；首尾固定，中间相邻连接 |
| 悬索桥约束 | 首尾 stiffness 0.95 / damping 0.2 / length 0；相邻 0.92 / 0.22 / length 2 |
| 低桥 | 静态厚 30 横梁，下沿相对当地地面高度由 clearance 决定 |
| 木箱 | 42×42 动态矩形，车体或车轮首次接触后标记 smashed 并加分，仍保留刚体 |

地面生成从 x=-320 延伸到 finishX+900。按中点裁切意味着实际缺口边缘可能与配置坐标相差一个采样步以内，不能仅用配置长度证明可跳过。

跷跷板在每个阶段的 Engine.update 之前施加角度弹簧和阻尼力矩。±25° 内只有轻微回正与阻尼，超出后增加软止挡恢复力和向外运动阻尼。角加速度按 rad/s² 计算，再用 `torque = inertia × angularAccel / 1e6` 转成 Matter 的毫秒积分单位；不直接设置角度。参数见 PHYSICS_TUNING.seesaw，冲击下允许短暂越限。

## 接触、结束与顺序

接地仅识别轮子与 label 为 terrain 或 terrain_ice 的接触。动态桥板使用 terrain 标签，也能参与该判断。当前用轮子标签 Set 增删，没有按碰撞对累计计数。

木箱加分无需冲击速度门槛。货物与 bridge 第一次碰撞设置 bonked。相对速度 >2.4 的相关碰撞产生 impact 反馈。

“车上”当前使用下列范围，不检测货物是否真实承载在车体上：

~~~text
abs(block.x - center.x) < 240
center.y - 420 < block.y < center.y + 95
~~~

step 在引擎更新前检查当前部件位置：任意非轮部件越线即到站；全部非轮部件 y>730 即掉坑失败。贴地倒扣停稳也会判败，空翻使用首个部件角速度累计、阈值 5.2，并在重新接地时结算次数。

倒扣使用 vehicleCenter 的圆均值角度，绝对值超过 120° 后，要求非轮部件与 terrain / terrain_ice / bridge 存在活跃接触，且实际整车位置、角度变化连续 2 秒低于配置阈值。采用前后姿态差，按 dt 归一到 1/60 秒；约束修正后的原始 Body.velocity 可能仍有抖动，不能可靠代表车身停稳。轮子自转、铰链局部摆动不作为整体运动，移动、转正或离地则清零计时。

每个阶段最后仍调用 Engine.update，结果状态不是全局暂停。分数、送达数和星数在进入 arrived 时冻结，界面上的当前车上数量可能继续变化。

界面的“甩飞米”采用 `round(abs(cargo.x - vehicleCenter.x) / 14)` 近似显示，并只在货物 y 大于 center.y - 40 时更新；它不是以国际单位制测得的距离。
