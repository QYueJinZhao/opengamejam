# 代码结构与配置

这次重构集中可调数据，拆开目录组装与运行规则，保留现有玩法数值、存档格式和导出入口。项目的工程职责是让后续载具、角色、关卡和界面修改有明确归属，并能用同种子回放发现行为变化。

## 配置归属

`src/config` 使用 ES modules，由构建器直接编入游戏包。修改后需要重新构建。这里导出数值、字符串、数组和数据对象；模块加载时只组装数据，不访问页面、音频设备、网络或存档。

| 配置文件 | 管理内容 |
| --- | --- |
| [physics.js](../src/config/physics.js) | 仿真步长、重力、驾驶曲线、控姿、跳跃、收缩、约束、落地响应和惯性反馈上限 |
| [vehicles.js](../src/config/vehicles.js) | 四种载具的尺寸、轮距、悬挂、惯量、跳跃和上客位置参数 |
| [characters.js](../src/config/characters.js) | 角色元数据、未缩放的身体尺寸、重量、抓握、解锁站点与初始卡组 |
| [campaign.js](../src/config/campaign.js) | 18 关站点目录、人口、评级线、收益、节拍表、机制偏移、金币配额和冲线延伸段 |
| [modes.js](../src/config/modes.js) | 每日与无尽的基础规则、增长曲线、招募人数、人口上限和生成避让距离 |
| [terrain.js](../src/config/terrain.js) | 轨道接缝、坡缘和跷跷板的公共参数 |
| [scoring.js](../src/config/scoring.js) | 层分、准点分、币种价值、邮袋、木箱、特技和站点奖励系数 |
| [progression.js](../src/config/progression.js) | 存档键、计分版本、历史评级曲线、重玩与每日奖励 |
| [cosmetics.js](../src/config/cosmetics.js) | 载具涂装、乘客外观及其解锁条件 |
| [ui.js](../src/config/ui.js) | 虚拟画布、视口适配、字体、语义颜色、面板尺寸和载具描述 |
| [scene.js](../src/config/scene.js) | 场景天空与环境主题色 |
| [feedback.js](../src/config/feedback.js) | 高光、拍照、冲击、慢镜、翻车与结算时序 |
| [audio.js](../src/config/audio.js) | 乐谱、静态音效分层配方、轮轨与空气声混音参数 |
| [controls.js](../src/config/controls.js) | 键盘物理键到驾驶动作的绑定 |

配置按领域维护。角色体型只有一份原始数据，缩放后的身体模型由 `core/characters.js` 生成；载具目录同时服务轮轨接触、抓握锚点与绘制。动态姿态、冷却计时、乘客位置和本局分数由运行实例持有。

长度使用游戏坐标中的 px，时间使用秒，速度使用 px/s，加速度使用 px/s²，角度使用弧度。音频频率使用 Hz，音效冷却使用 ms；UI 布局使用虚拟 px，视口代码负责映射到 CSS px。具体例外随字段在配置中注明。

## 模块依赖

配置层不反向引用 `core`、`platform` 或 `main.js`。核心模块读取配置并执行算法，平台模块读取显示配置并处理输入和界面，`main.js` 负责组装生命周期。

| 核心模块 | 职责 |
| --- | --- |
| `characters.js` | 从角色原始数据生成身体类型和尺寸辅助函数 |
| `roster.js` | 从角色定义派生卡组目录、查找表和解锁奖励 |
| `vehicles.js` | 载具选择、站点车型分配和抓握锚点生成 |
| `scoring.js` | 层分、国王加分和站点收益计算 |
| `campaign.js` | 将主线节拍展开为可行驶轨道与机制 |
| `modes.js` | 每日与无尽的确定性关卡生成 |
| `levels.js` | 组装公开关卡目录，集中兼容导出 |
| `physics.js` / `suspension.js` | 乘客、车辆状态推进和约束求解 |
| `terrain.js` / `coins.js` | 轨道采样、碰撞轮廓与资源生成 |
| `render.js` / `audio.js` | 绘制与音频合成、播放和运行反馈 |

`render.js` 与 UI 的计分展示直接依赖身体、锚点和计分模块，避免为读取目录或计算层分而引入 `World`。`physics.js` 继续承载 `World`；求解过程、碰撞条件、生成分支和绘制指令保留在相应算法模块中。

现有调用方可继续从 `core/levels.js` 获取关卡、卡组、模式生成器和外观，从 `core/physics.js` 获取既有物理导出，从 `core/vehicles.js` 获取车型，从 `platform/input_web.js` 获取按键表。新增代码应直接依赖提供该能力的模块。

## 后续开发入口

调整驾驶、跳跃或落地手感时，先修改 `config/physics.js` 的公共规则，车型差异放在 `config/vehicles.js`。接触、转动或约束算法的变更进入 `suspension.js` 或 `physics.js`，并用相同种子的原始输入回放对照。避免把单局状态写回导入的配置对象。

新增角色时，在 `config/characters.js` 同步填写元数据、角色定义和身体规格。`roster.js` 派生卡组和解锁信息，`characters.js` 生成缩放体型；已有角色 ID 同时用于存档和回放，调整名称时保持 ID 稳定。

编辑现有关卡时，在 `config/campaign.js` 修改站点记录、节拍与偏移。`TRACKS` 的每个字符由 `core/campaign.js` 展开为对应机制；需要新增机制时先增加展开规则、碰撞和显示处理，再配置节拍。修改站点数量时一并核对主题、金币配额和币种配比数组的长度与顺序。

每日与无尽的增长参数在 `config/modes.js`；新增随机分支进入 `core/modes.js`，保持既有随机数的消费顺序，避免同一天或同种子的关卡无意改变。生成结果需要写入或调整嵌套字段时，创建独立对象或数组。

界面公共尺寸与颜色在 `config/ui.js`，场景调色在 `config/scene.js`，演出时序在 `config/feedback.js`；页面的交互与排版逻辑保留在 `platform/ui_poki.js`。音效固定分层配方在 `config/audio.js`，随强度变化的合成与播放逻辑保留在 `core/audio.js`。

存档兼容数据在 `config/progression.js`。已经发布的历史评级曲线用于迁移，保持原值；新计分版本新增对应迁移规则。存档 ID、字段名和浏览器 API 属性需要在压缩构建中保持兼容。

## 构建与验证

[build.config.mjs](../build.config.mjs) 管理打包和内部属性压缩，[build.mjs](../build.mjs) 负责产物写入。属性压缩白名单只适用于封闭包内、可静态追踪的字段；加入外部数据或通过字符串读取字段时，需要核对压缩边界。`drawImage` 通过 `reserveProps` 保留。

在项目目录运行以下命令。

```powershell
npm test
npm run qa:experience
npm run qa:campaign
npm run qa:pitch -- --out <本次验收目录>
```

`npm test` 包含配置依赖、数据完整性、运行不回写模板、兼容导出和压缩边界检查，并构建正式包与 Pitch 包。逐关回放检查完整主线；浏览器脚本使用本次启动的独立 loopback 服务，覆盖键鼠、触控、菜单与打包后的运行行为。纯配置移动优先对比重构前后的目录、生成关卡、PCM 指纹和同种子回放。
