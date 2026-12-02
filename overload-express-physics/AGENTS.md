# 真刚体物理原型

本目录独立维护 Matter.js 二维刚体原型。工程职责是保持网格造车、固定四格队列/Hold、智能磁吸、绑带、悬挂、动态赛道与结算可启动、可操控，并让配置、状态所有权与验证可核验。当前为四种车体材料、四种轮胎与四种功能零件、三个预设、七种方块和四关，不套用其他项目的十八关乘客规则。

项目职责与判断重点：本轮开发以 [GDD v1 系列当前 v1.1](docs/overload_express_physics_gdd.md) 为需求基准，[玩法](docs/gameplay.md) 和 [物理](docs/physics.md) 记录实现边界，[架构](docs/architecture.md) 定义所有权。材料、调校和装货行为按 GDD 更新；之前结构化重构的默认值冻结只适用于其历史版本。配置必须有实际消费者，运行状态由领域对象持有，跨对象经接口和事件协作。

配置在 src/config/，src/config.js 保留兼容出口。PhysicsWorld 和 Renderer 是门面；physics/ 与 game/ 管理实体、库存、规则和阶段；app/ 管理输入、应用生命周期和反馈；view/ 管理绘制职责。完整资料从[文档导航](docs/index.md)进入。

使用 npm test 和 npm run build；涉及输入或显示时使用 npm run test:browser，范围见[测试文档](docs/testing.md)。音频自动验收只证明信号、包络和解锁，主观听感需试玩。浏览器仅使用本任务独占 loopback 服务，日志与截图放任务独占目录，收尾遵循全局 project-qa-lifecycle。

发布只处理本项目，配置在 deploy/remote-deploy.json，步骤见[发布与回退](docs/deployment.md)。已有未提交修改必须保护；配置、接口或玩法变化同步更新文档，历史验收继续绑定原源码版本，不当作当前通过证据。
