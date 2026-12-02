# 开发指南

[返回文档导航](index.md)

## 环境

已核对 Node.js 24.22.2、Python 3.12.7、matter-js 0.20.0、esbuild 0.24.2。esbuild 要求 Node >=18，项目没有引入新的运行依赖。

| 工具 | 用途 |
| --- | --- |
| Node / npm | ES modules、node:test、模型与 esbuild |
| Python 3 标准库 | 部署回归和静态服务 |
| Git Bash | Windows 的部署就绪回归，当前使用 C:/Program Files/Git/bin/bash.exe |
| Python Playwright 1.64.1 | 可选浏览器验收，版本见 requirements-dev.txt |

## 目录

~~~text
src/
├── main.js                 # 应用启动
├── config.js               # 兼容配置出口
├── physics_world.js        # 模型门面
├── renderer.js             # 绘制门面
├── audio.js                # 音频合成
├── config/                 # 目录、预设、关卡、调校、显示、声音、键位与校验
├── physics/                # 工厂、地形、车辆、货舱、绑带与碰撞
├── game/                   # 库存、结算规则与运行状态
├── app/                    # 应用、输入和反馈 Presenter
├── view/                   # 相机、场景、HUD 和特效
└── core/                   # 事件缓冲和键位显示
tests/                      # 模型、配置、文档契约、应用、输入和部署回归
scripts/browser_acceptance.py
scripts/browser_fixture.mjs  # 独立测试入口，生产构建不引用
deploy/                     # 发布配置和实现
docs/                       # 设计、实现和证据
dist/                       # 两个静态构建文件，Git 忽略
~~~

## 安装与本地运行

在本项目目录执行：

~~~powershell
npm ci
npm test
npm run build
python -m http.server 8000 --bind 127.0.0.1 --directory dist
~~~

打开 [本机入口](http://127.0.0.1:8000/)。最后一个命令保持前台，结束时在该终端按 Ctrl+C。端口占用时选空闲端口，不停止其他任务服务。

当前 dev 脚本仍只静态提供源码，未解决 Matter 裸模块导入；使用 dist。没有新增 watch / HMR。生产运行只需两个静态文件，不需要 Python、Node 或业务 API。

## 单独复现模型

~~~powershell
@'
import { PhysicsWorld } from './src/physics_world.js';
import { TRACKS } from './src/config.js';

const trackIndex = 1;
const world = new PhysicsWorld(trackIndex, TRACKS[trackIndex].presetIndex);
const center = world.vehicleCenter();
world.dropCurrentBlock(center.x, center.y - 120);
console.log(world.currentBlockId(), world.aboardBlocks().length);
'@ | node --input-type=module
~~~

输出 Z 和 1。只传 `new PhysicsWorld(3)` 仍用预设 0；应显式选择关卡的 presetIndex。

## 覆盖配置

默认 GAME_CONFIG 深只读。使用 createGameConfig 创建独立调校，再传给 World 或 GameApplication：

~~~powershell
@'
import { createGameConfig } from './src/config.js';
import { PhysicsWorld } from './src/physics_world.js';

const config = createGameConfig({
  parts: { engine: { power: 0 } },
  controls: { drive: ['KeyL'], brake: ['KeyJ'], commands: { KeyF: 'hold', KeyC: null } },
});
const world = new PhysicsWorld(0, 0, { config });
console.log(world.engineStats().power);
'@ | node --input-type=module
~~~

输出 0。配置覆盖是普通对象递归合并，数组整体替换；controls.commands 允许增加键位，以 null 禁用原命令。传入的数组和普通对象会克隆，profile 函数保留引用。稀疏数组、class 实例和不匹配的数据类型会拒绝。

GameApplication 接受 `{canvas, config, environment}`，统一把配置传给模型、画面、输入和声音；不要单独修改某个默认常量来尝试影响已创建的世界。

## 浏览器验收

首次准备可选工具：

~~~powershell
python -m pip install -r requirements-dev.txt
python -m playwright install chromium
~~~

在测试过的构建上执行：

~~~powershell
npm run build
npm run test:browser -- --out "$env:TEMP/physics-browser-acceptance"
~~~

out 必须是尚不存在的独占目录，重复运行换新目录，避免覆盖原始截图。省略 out 时脚本自己建立独占 Temp 目录。脚本仅连接自己的 127.0.0.1 随机端口，报告进程、地址、输出与服务退出状态。

正常页面验证发布候选；独立 fixture 验证自定义配置，不会编进 dist。覆盖范围见[测试与验收](testing.md)，脚本没有创建测试专用生产接口。

## 修改入口

| 修改内容 | 首要位置 |
| --- | --- |
| 零件、四格、预设、赛道 | config/materials.js、catalog.js、presets.js、tracks.js |
| 重力、动力、悬挂、材质、绑带与结算数值 | config/physics.js |
| UI、相机、色板、声画反馈 | config/presentation.js |
| 音色和包络 | config/audio.js |
| 控制映射 | config/controls.js |
| 刚体形状 | BodyFactory；同步 SceneRenderer 和图标 |
| 新的动力机制 | VehicleAssembly |
| 新地形机制 | Terrain 与 SceneRenderer |
| 新的结算算法 | DeliveryRules / rulesFactory |
| 新输入动作或页面流程 | InputController / GameApplication |
| 新反馈事件 | 生产对象、EventQueue、FeedbackPresenter |
| 发布 | deploy/，按部署文档单独授权执行 |

增加配置字段时要同时给默认值、实际消费者和校验；添加一次可观察的覆盖测试。不要把速度、燃料、库存等实例状态放入配置，也不要为局部几何公式的 0/1/0.5/π 创建无意义的配置项。


## GDD v1验收与扩展

npm run test:routes复现四关合法布阵自然运输，--out使用新文件路径保存布局与结果。npm run test:browser覆盖15项，包括真实调参、原生捕获和短横屏触点。具体结论见[测试](testing.md)。

材料改config/materials.js，六调参范围改config/tuning.js；材料本值和玩家实例覆盖分开，不能写回GAME_CONFIG。放置辅助只搜索候选，不给运行中货物加锁定或托举。四关参考解见[关卡](levels.md)，不代表全预设零操作可过。
