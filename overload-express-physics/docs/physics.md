# 物理实现

[返回文档导航](index.md)

当前依据[GDD v1.1](overload_express_physics_gdd.md)。World是门面，BodyFactory / VehicleAssembly / CargoHold / Terrain / ContactTracker / RunSession各拥有实体与状态。

## 单位与时间

x向右、y向下，地面470；造车网格42px、四格单位22px、角度弧度。step秒转Engine.update毫秒。重力{x:0,y:1.32,scale:0.001}，求解迭代12/10/6。默认每个绘制帧推进1/60秒、dt上限1/30；没有累积器，不宣称跨刷新率等速。Matter速度按1000/60毫秒基准归一。

## 材料与几何

非轮部件40×40，气球半径18真实圆体；四轮体参数见[矩阵](configuration.md)。同车负碰撞组，货物各有四个20.8×20.8子块、间距22；凹口为空，不增加RPG属性。

编辑时车体/轮体static，货物和动态地形仍模拟。质量与CoM包括实际部件、轮子、货物，static用_original质量；密度影响质量/惯量，不伪造重物重力更大。

## 约束与调校

普通邻格用两条偏移约束+中心约束，铰链用单轴距离连接。材料strength×0.10映射到距离应变单位，再乘breakRatio=0.55；不是实测力。轮子找上下左右父件或首个非轮部件；主restLen来自几何（最小18），导杆偏移18、刚度0.22、阻尼0.25。

接地蓄力每秒+3.8，松开每秒-7；超过0.18释放触发0.14秒回弹，目标restLen×1.32，否则×(1-charge×0.48)。没有直接指定起跳vy。

VehicleTuning立即修改主弹簧stiffness/damping、轮胎friction和车体/轮体restitution，并同步static恢复字段；未调项保持材料本值。调参不重建、不退款绑绳。

## 动力与浮力

引擎按每轮距离分配份额：Σ(power×enginePower/(1+(d/115)^2))，份额与gain受配置上限约束，Body.setAngularVelocity逼近轮速。它是伺服模型，不是传动轴功率守恒；空中A/D仍有角速度调姿。

火箭Body.applyForce方向为body.angle+mountAngle（0/-π/2/π），大小thrust×rocketThrust，每秒消耗1燃料，最后不足一步按比例施力。气球对动态body持续施加向上lift，包括崩坏后实体；没有隐藏风压。

起步推重比按真实轮惯量、目标轮速和gain估等效起步力，加可用火箭矢量，再除以质量×重力；实际牵引受接触、打滑和形变限制。

## 放置求解

PlacementSolver复用不入世界的探针，先试局部22px软吸附（<18px），再合法原位，否则4/8/14/22px、八方向依序搜索。Query.collides以四个真实source子块逐个查询，避免parent凸包填死凹口。

返回最终坐标/角度、valid、assist=free/snap/nudge/blocked、offset；preview/drop同源，不改库存、事件和世界。running时拒绝放置与预览，无隐式辅助约束。

## 地形与接触

46px样本再按精确断口拆分，竖直端面四边形避免隐形缺口及斜坡厚度伸入断口。跷跷板、桥、木箱仍是真实刚体；冰面friction=0.05。profile连续过渡，保留机制区间与终点。

每轮以接触对集合计接地，一个接触结束不能删掉其他支撑。重载退订旧监听，改车清旧引用；脱落轮不令车辆接地。跷跷板±25°外是弹簧/阻尼软止挡，不硬锁角。

倒扣需真实支撑、倒置且停稳2秒；空翻与双面轮支撑不按角度独立判败。结果与绑带见[玩法](gameplay.md)，自然运输与限制见[验收](gdd-v1-acceptance.md)。
