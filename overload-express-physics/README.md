# 超载特快 · 真刚体物理版

`overload-express-physics` 是独立的网页运输物理原型：用 7×4 网格拼车，装载固定队列中的四格方块，再控制车轮、悬挂与火箭送货到站。技术栈为 JavaScript ES modules、Matter.js、Canvas 2D 和 Web Audio。

当前包含四种车体材料、四种轮胎与四种功能零件、三个预设、七种方块和四条赛道，加入铰链拖挂、跷跷板、悬索桥、冰面与火箭断桥。发布产物只有两个静态文件，没有业务后端或跨刷新存档。

**[完整项目文档](docs/index.md)** 以[独立GDD v1.1](docs/overload_express_physics_gdd.md)为需求，沿用结构化重构架构。本轮加入真实材料/轮胎、三向火箭、气球、六项调参与智能装货；其他版本的玩法、参数与测试结论需另行核对。

配置按目录、物理/规则、显示、音频和按键拆分，提供深只读默认值与独立覆盖。PhysicsWorld / Renderer 保留门面，实体、库存、结算、输入和反馈由各自对象管理。见[架构](docs/architecture.md)、[配置](docs/configuration.md)和[重构记录](docs/refactoring.md)。

## 本地启动

需要 Node.js、npm、Python 3；完整测试在 Windows 上还使用 Git Bash。具体版本和限制见[开发指南](docs/development.md)。

在本目录执行：

```powershell
npm ci
npm test
npm run build
python -m http.server 8000 --bind 127.0.0.1 --directory dist
```

打开 [本地入口](http://127.0.0.1:8000/)，结束时在该终端按 Ctrl+C。端口占用时使用空闲端口。当前 `npm run dev` 只提供源码静态服务，未解决 Matter.js 裸模块导入；请使用构建后的 `dist`。

## 主要操作

| 阶段 | 操作 |
| --- | --- |
| 放货 | 点击投放；`Q` 逆时针，`E / R`、右键、向下滚轮顺时针旋转；`C` 或 Hold 槽暂存 |
| 改车 | 左键安装、右键拆除；数字键按本关底栏顺序选择；首关不开改车 |
| 出发 | 达到投放数量后按空格或发车按钮；绑带按钮最多固定两块货物 |
| 驾驶 | `D / →` 正向驱动，`A / ←` 负向驱动；按住空格、`S / ↓` 蓄力，松开回弹；`Shift` 火箭 |
| 重来 | 行车或结果时 `R`，结果时空格，或重来按钮；恢复出发库存，返回编辑 |

A 可在低速时倒车。车辆回弹由真实约束长度变化产生，不是固定高度跳跃。完整阶段规则、Hold、重来与星级见[玩法与操作](docs/gameplay.md)。

靠近有效槽位会软吸附并显示绿边；彻底无空间会红框拒绝投放，保留当前块；蓄力时车身旁显示进度条。倒扣且贴地基本停稳连续 2 秒会自动判败；空中倒置不会触发这个判定。跷跷板在 ±25° 外提供弹簧软限位。

![方块装载与绑带界面](docs/assets/cargo-packing.png)

## 文档

| 主题 | 内容 |
| --- | --- |
| [玩法与操作](docs/gameplay.md) | 流程、按键、队列、Hold、绑带、结算与星级 |
| [模块与运行架构](docs/architecture.md) | 职责、主循环、数据所有权、状态、World 接口与事件 |
| [结构化重构](docs/refactoring.md) | 配置与对象设计、行为保持、实施和验收 |
| [物理实现](docs/physics.md) | 刚体、焊接、悬挂、驱动、火箭、绑带与动态地形 |
| [画面、界面与音频](docs/presentation.md) | 相机、绘制、HUD、命中区域、反馈与声音生命周期 |
| [配置与数据字典](docs/configuration.md) | 零件、预设、方块、关卡字段与音频参数 |
| [四关配置详解](docs/levels.md) | 队列、工具、机制坐标、地形函数与编辑约束 |
| [开发指南](docs/development.md) | 环境、构建、本地运行、模型示例与扩展入口 |
| [测试与验收](docs/testing.md) | 常设测试、历史浏览器检查、复测清单和证据范围 |
| [发布与回退](docs/deployment.md) | 候选包、SSH、Nginx、双文件哈希、回执与故障恢复 |
| [维护与已知边界](docs/maintenance.md) | 实现限制、排障与后续开发建议 |

## 验证与发布

当前常设验收为62项Node、2项部署回归、15项浏览器和四关自然参考运输，范围见[测试与验收](docs/testing.md)。四关合法布阵分别二星/二星/二星/三星到站。[GDD验收](docs/gdd-v1-acceptance.md)区分证据与限制；完整触控驾驶、全预设稳定性、刷新率独立和主观试听不在本轮结论内。

已配置的发布入口为[物理版](http://82.157.43.206/overload-express-physics/)，与其他版本使用独立目录和路由。开发与发布分别绑定实际源码、候选和公网双哈希，旧记录不证明当前线上状态。

发布从干净、已提交的工作区运行 `deploy/deploy.py prepare / publish`，私钥仅由 SSH 消费。可复制命令、就绪窗口、自动回退和当前没有独立 rollback CLI 的边界，统一见[发布与回退](docs/deployment.md)。


GDD入口：[设计快照](docs/overload_express_physics_gdd.md) · [实现对照](docs/gdd-v1-acceptance.md) · [四关参考解](scripts/route_acceptance.mjs)。npm run test:routes复现合法布阵的自然运输。
