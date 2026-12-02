# 配置与 GDD 数据字典

[返回文档导航](index.md)

当前需求为 [GDD v1.1](overload_express_physics_gdd.md)。[config/index.js](../src/config/index.js) 组装深冻结的 GAME_CONFIG；旧 src/config.js 保留兼容出口。createGameConfig(overrides) 提供独立覆盖，普通对象递归合并、数组整体替换；controls.commands 可用 null 禁用命令。

## 配置所有权

| 文件 | 字段 / 消费者 |
| --- | --- |
| config/materials.js | materials、tires、partGroups；BodyFactory、分类栏 |
| config/catalog.js | parts、grid、blocks 与顺序；实体、库存、画面 |
| config/presets.js / tracks.js | 三预设、四地图、队列、机制与平滑轮廓 |
| config/physics.js | physics、vehicle、terrain、cargo、rules、timing；领域对象 |
| config/tuning.js | tuning；VehicleTuning、面板、输入 |
| config/presentation.js | view；相机、HUD、面板、特效与色板 |
| config/audio.js / controls.js | audio / controls；SoundFX、InputController |
| config/validation.js | 克隆、密集数组、plain 数据、有限数/范围/引用校验 |

profile 是编译期函数，保留引用；自定义闭包应可复现，Terrain 每次使用继续检查有限高度。没有外部 JSON 热加载或跨刷新存档。

## 四种车体材料

| ID | 名称 | density | friction | restitution | strength |
| --- | --- | --- | --- | --- | --- |
| wood | 木头 | 0.0014 | 0.72 | 0.12 | 48 |
| stone | 石头 | 0.0046 | 0.95 | 0.02 | 68 |
| iron | 钢铁 | 0.0032 | 0.42 | 0.05 | 135 |
| rubber | 橡胶 | 0.0018 | 1.45 | 0.55 | 85 |

BodyFactory.resolvePart 从材料、轮胎与零件定义解析真实属性。材料帧只在 materials 定义物理值，部件专有值覆盖材料值。strength 按 GDD 保留数字，以 vehicle.joints.materialStrengthScale=0.10 映射到现有距离应变算法，再乘 breakRatio=0.55；这是原型单位，不冒充实测牛顿。货物没有材料或 RPG 属性。

## 四种轮胎

| tireId | wheelR | grip | stiffness | damping | restitution | maxOmega |
| --- | --- | --- | --- | --- | --- | --- |
| wood | 22 | 0.65 | 0.42 | 0.18 | 0.08 | 0.42 |
| stone | 27 | 0.92 | 0.5 | 0.18 | 0.01 | 0.24 |
| rubber | 26 | 1.18 | 0.16 | 0.18 | 0.28 | 0.34 |
| spiked | 23 | 1.65 | 0.36 | 0.18 | 0.04 | 0.28 |

零件 ID 为 wheel_wood、wheel_stone、wheel_rubber、wheel_spiked；密度取材质，spiked 用 iron。maxOmega 是 Matter 基准帧角速度，非 rad/s。接触摩擦仍受 Matter 求解约束，不以名称保证任何冰面零打滑。

可选 12 零件：4 材料、4 轮胎、hinge / engine / rocket / balloon。旧 frame / wheel 目录项兼容旧调用，不出现在分类栏；新预设使用 iron / wheel_rubber。火箭局部推力角 0 / -π/2 / π；气球 radius=18、density=0.00015、lift=0.018，对动态实体持续向上施力。没有隐形风压。

## 六项调参

| key | 面板 | 范围 | 中性参考值 | 生效方式 |
| --- | --- | --- | --- | --- |
| gripScale | 轮胎抓地 | 0.30–2.00 | 1.00 | 倍率 |
| stiffness | 弹簧刚度 | 0.08–0.60 | 0.26 | 材质值，拖动后绝对覆盖 |
| damping | 悬架阻尼 | 0.02–0.45 | 0.18 | 材质值，拖动后绝对覆盖 |
| restitution | 车体 / 轮弹性 | 0.00–0.75 | 0.08 | 材质值，拖动后绝对覆盖 |
| enginePower | 引擎推力 | 0.50–2.50 | 1.00 | 倍率 |
| rocketThrust | 火箭推力 | 0.50–2.50 | 1.00 | 倍率 |

材质模式保留混装差异，显示当前实际值或范围。刚度/阻尼/弹性被手动调整后，绝对值立即写入真实 Matter 主弹簧/刚体；恢复默认清除覆盖，回到各材料本值。面板参考值不会强制把所有轮胎初始化成一种弹簧。抓地、引擎、火箭倍率从1.00×开始。

调参只允许 building，不改 GAME_CONFIG，不重建车辆或解除绑带。static 同步修改 _original 恢复字段，发车仍保留；重来保留调校与每格方向，载入新预设清空。

总质量与 CoM 使用真实部件、轮子、货物质量，static 从 _original 读取。起步推重比依据轮体惯量、最大轮速目标/响应与火箭矢量估算起步力，再除以质量×重力；不是把目录 power 当牛顿，也不保证接触面必传递全部力。

## 装货与保留规则

- TETRO_CELL=22、seam=1.2，子块20.8×20.8；吸附距离<18，搜索4/8/14/22px、8方向。
- preview/drop 共用逐子块检测，辅助仅 building；运行中无吸附约束。
- 绿边#16A34A，非法#EF4444缓闪；吸附音640→800Hz、0.035s、音量0.025、间隔120ms。
- 网格7×4、cell=42、originX=220。七种货物 density=0.0022、friction=0.86、restitution=0.04、score=10。
- 四关保底3/4/4/4，每关两条绑带。基础时间换算60fps/1000ms不是任意加速旋钮。

## 覆盖示例

~~~javascript
import { createGameConfig } from './src/config.js';
const config = createGameConfig({
  materials: { wood: { density: 0.0016 } },
  tires: { rubber: { wheelR: 30 } },
  parts: { engine: { power: 0 } },
});
~~~
