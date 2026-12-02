# 模块与对象架构

[返回文档导航](index.md)

本页在结构化重构基础上纳入GDD v1.1材料、调校与智能装货。本轮按GDD改变参数和几何，历史重构的默认值冻结不适用于新增需求。实施和验收清单见[重构记录](refactoring.md)。

## 入口与依赖

~~~text
index.html → main.js → GameApplication
                      ├── InputController → 命令 / 连续输入 / TuningController
                      ├── PhysicsWorld（兼容门面）
                      │   ├── BodyFactory
                      │   ├── Terrain
                      │   ├── VehicleAssembly
                      │   ├── CargoHold → CargoInventory / ElasticTether / PlacementSolver
                      │   ├── ContactTracker
                      │   └── RunSession → DeliveryRules
                      ├── Renderer（绘制门面）
                      │   ├── CameraRig
                      │   ├── SceneRenderer
                      │   ├── HudRenderer
                      │   └── EffectLayer
                      ├── SoundFX
                      └── FeedbackPresenter ← EventQueue

config.js → config/index.js → 分类配置 + 校验 / 克隆 / 深冻结
build.mjs → esbuild → dist/index.html + dist/game.bundle.js
~~~

所有模拟对象接收同一份配置的数据，各自拥有运行状态。配置不导入 Matter、DOM 或音频实现。应用组装对象，物理对象不引用应用或绘制对象。

## 职责与真实所有权

| 对象 / 入口 | 管理内容 |
| --- | --- |
| [配置入口](../src/config.js) / [组装](../src/config/index.js) | 分类数据、createGameConfig、validateGameConfig 和旧常量兼容导出 |
| [PhysicsWorld](../src/physics_world.js) | 创建对象、编辑重建、发车快照、兼容查询与一步推进 |
| [BodyFactory](../src/physics/body_factory.js) | 零件、轮子、接头和货物的物理几何及初始材质 |
| [Terrain](../src/physics/terrain.js) | 地面、冰面、动态桥、木箱、限高横梁及跷跷板软止挡 |
| [VehicleAssembly](../src/physics/vehicle.js) | 非轮部件、轮子、焊点、动力分配、悬挂蓄力和燃料 |
| [CargoInventory](../src/game/cargo_inventory.js) | 队列、当前位置、Hold、消费、库存快照与恢复 |
| [CargoHold](../src/physics/cargo_hold.js) | 货物实体、复合子块探针、投放、绑定和相对位置快照 |
| [ElasticTether](../src/physics/elastic_tether.js) | 每根绳的松弛、张力、断裂和两端施力 |
| [ContactTracker](../src/physics/contact_tracker.js) | Matter 碰撞监听、接地集合、木箱计数与碰撞事件 |
| [RunSession](../src/game/run_session.js) | 四个阶段、计时、空翻、倒扣、终点与残骸冲线 |
| [DeliveryRules](../src/game/delivery_rules.js) | 配额、车上范围、层高分、木箱/空翻奖励和星级 |
| [EventQueue](../src/core/event_queue.js) | 单次 drain 的事件缓冲；不负责播放或订阅管理 |
| [GameApplication](../src/app/game_application.js) | 输入动作、准入、切关、组装和 RAF 生命周期 |
| [InputController](../src/app/input_controller.js) | 配置键位、按下状态、手势和指针监听，dispose 时退订 |
| [FeedbackPresenter](../src/app/feedback_presenter.js) | 同一次事件到粒子、飘字和声音的映射 |
| [Renderer](../src/renderer.js) 及 [view 对象](presentation.md) | 坐标、相机、场景、HUD 命中区域和特效 |
| [SoundFX](../src/audio.js) | 程序音色、首手势解锁和连续声音节点 |

这里使用门面、组合、工厂、规则对象和 Presenter。没有单例状态容器、运行时原型混入或多层继承。四个阶段由 RunSession 集中管理。

## 启动与一帧

1. main 只取得 Canvas、创建 GameApplication 并 start。
2. InputController 把离散按键变成命令，把按住状态变成 drive / charge / rocket。
3. 应用以配置的 fixedStep 调用 World；默认仍是每个绘制帧 1/60 秒。
4. World 先推进 Session 时钟，再更新车辆、绑带和结果；跷跷板力矩在 Engine.update 前施加。
5. Matter 的碰撞回调由 ContactTracker 消费，接地集合供下一步使用。
6. 应用更新连续声音，drain 一次 EventQueue，由 FeedbackPresenter 消费。
7. CameraRig 与 EffectLayer 更新，Renderer 依次绘制场景和 HUD。

应用每次 start 使用新的 generation。stop 使本代失效，取消自己的待执行 RAF、清除/退订输入、将连续声音目标设为零。模型、声音或绘制端口重入停止/重启后，旧回调不得继续输出或创建第二条 RAF 链。

当前仍没有物理时间累积器；改变 fixedStep 不等同于实现跨刷新率等速。这个边界在本轮保留。

## 重建和状态

| 操作 | 结果 |
| --- | --- |
| load(false) | 退订旧引擎碰撞监听，重新创建世界和领域对象，清除出发快照 |
| load(true) | 同样重建世界，再恢复货物相对位置、队列、当前位置和 Hold |
| setGridPart | 删除旧车体/轮子/约束，创建新 VehicleAssembly；货物保留，绑带解除并退款，接地引用切到新车体 |
| clearCargo | CargoHold 移除实体、重置库存与绑带，World 清除出发快照 |
| depart | World 保存库存与相对布局，车辆解除 static，Session 进入 running |
| 到站 / 判败 | RunSession 更新结果；车辆与货物仍继续物理模拟 |
| 切关 | 应用先选择关卡预设，再全新 load，重置 tab、预览角度和选中部件 |

配置由 Object.freeze 深冻结。Matter 刚体和实体数组没有被冻结，World 提供的实体引用沿用只读观察约定；修改玩法应经动作方法，物理内部和测试通过 Matter API 操作刚体。配置值与速度、燃料、应力、库存不会共享可变对象。

## 配置与扩展入口

~~~javascript
import { createGameConfig } from './src/config.js';
import { PhysicsWorld } from './src/physics_world.js';

const config = createGameConfig({ parts: { engine: { power: 0 } } });
const world = new PhysicsWorld(0, 0, { config });
world.depart();
~~~

World 的 options.rulesFactory 可提供 `(rulesConfig, track) => DeliveryRules` 兼容对象；默认构造 DeliveryRules。修改配额、奖励和车上范围通常只需配置，增加不同结算算法才需要新的规则对象。

## World 接口

带下划线的方法是实现细节。新增输入、工具或测试优先调用下列接口。

| 接口 | 输入 / 返回 / 边界 |
| --- | --- |
| `new PhysicsWorld(trackIndex, presetIndex, options = {})` | 索引默认均为 0；options 可传 config 与 rulesFactory |
| `loadPreset(index, rebuild = true)` | 预设索引循环归一，替换蓝图 |
| `load(trackIndex, restoreCargo = false)` | 地图索引循环归一，重新建立引擎与世界 |
| `cellWorldPos(c, r)` | 网格格心对应的世界坐标 |
| `worldToCell(x, y)` | 最近格坐标；越界为 null |
| `setGridPart(c, r, id, orientation = 0)` | building 才可用；null 删除；返回是否成功 |
| `groundY(x) / inGap(x) / onIce(x)` | 关卡几何查询 |
| `vehicleCenter()` | 非轮部件几何平均中心、速度与角度；无部件时回退到轮子或默认点 |
| `computeCoM()` | 部件、轮子和货物的真实质量加权重心（static读_original） |
| `engineStats()` | power、count、pitch、activeEngines |
| `rocketFuelRatio()` | 剩余燃料比例；没有火箭时为 0 |
| `currentBlockId() / nextBlockIds(count = 2)` | 当前方块或 null；后续队列切片 |
| `holdCurrentBlock()` | building 中进行暂存/交换，成功返回 true |
| `currentBlockPlacement(x, y, angle = 0)` | building 中获取 {body,x,y,angle,valid}；无当前块或非有限输入返回 null；body 是仅供读取的复用探针 |
| `dropCurrentBlock(x, y, angle = 0)` | building 中投放合法、不重叠的方块并推进队列；拒绝时返回 null 且库存不变 |
| `spawnBlock(id, x, y, angle = 0)` | 低层建模接口，不推进队列，也不检查阶段 |
| `tieCargoToNearestFrame(body)` | 绑定到最近非轮部件，成功返回 tether，否则 null |
| `tieTopUntiedCargo()` | 选择最高的未绑货物后尝试绑定 |
| `tethersLeft()` | 剩余额度，最小为 0 |
| `clearCargo()` | building 中重置货物和库存 |
| `depart()` | 检查 building 与非轮部件存在；数量准入在 GameApplication.tryDepart |
| `computeStars(delivered) / computeScore()` | 星级与正常计分计算 |
| `aboardBlocks()` | 按车辆附近的位置范围筛选货物，不检查真实承载接触 |
| `grounded` | 只读 getter，基于接地 Set 是否非空 |
| `triggerCrash()` | 仅 running 转 crashed |
| `step(dt = 1 / 60, controls = {})` | controls 含 drive、charge、rocket，推进一次模拟 |
| `drainEvents()` | 返回事件数组副本，并清空内部队列 |

程序调用 `setGridPart` 不执行关卡工具解锁检查；GameApplication 的界面入口负责此条件。新增编辑入口需同时维护模型阶段与 UI 可选范围。Renderer、SoundFX 的接口与生命周期见[画面、界面与音频](presentation.md)。

## 事件协议

| 事件 | 主要字段 | 当前消费 |
| --- | --- | --- |
| blockPlace | blockId、x、y | GameApplication 投放操作直接播放音效，事件可供后续工具使用 |
| tetherAdd | x、y | 绑定操作直接反馈 |
| depart | parts、cargo | 可供流程记录 |
| springPop | power | 放置音色作为回弹反馈 |
| crateSmash | x、y | 木箱音效和 +8 飘字 |
| bridgeBonk | x、y、blockId | 限高碰撞反馈 |
| impact | strength、kind | 限频碰撞音效 |
| weldSnap | x、y | 火花、断焊音效与飘字 |
| tetherSnap | x、y | 红色火花、断裂音效与飘字 |
| noEngine | x、y | 动力不足提示 |
| flip360 | count、x、y | 空翻音效与飘字；模型累计次数参与计分 |
| arrived | score、aboard、stars | 到站音效；结果 UI 读取状态 |
| crash | x、y | 状态进入 crashed，界面读取模型 |
| flyingFinish | count、score、stars | 特殊冲线提示和音效 |

新增事件应先定义生产者和字段，再增加消费或测试。`drainEvents` 会清空队列，其他观察者需共享该次返回值，避免二次读取遗漏。


## GDD新增接口与所有权

- VehicleTuning持有六项覆盖；World.setVehicleTuning(key,value)、resetVehicleTuning()仅building可用，原地改Matter而不重建。
- World.vehicleMetrics()返回mass、加权x/y、起步thrustWeightRatio；tuningValues(key)给面板实际材质范围。
- World.setRocketDirection(c,r,angle)原地改向，partOrientations每格保存；重来保留，loadPreset重置。
- PlacementSolver只搜索候选，CargoHold保留库存/实体/绳；World负责阶段门控，探针不入世界。
- TuningController拥有捕获/焦点/模态键盘，TuningPanel只绘制并输出命中区。
- 接地用每轮接触对集合，一次collisionEnd不清另一面支撑。

默认预设目录用iron/wheel_rubber，frame/wheel只兼容旧调用。新需求见[配置](configuration.md)与[GDD验收](gdd-v1-acceptance.md)，不用旧4209项零差分证明本轮未改变行为。
