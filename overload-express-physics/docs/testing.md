# 测试与验收

[返回文档导航](index.md)

以[GDD v1.1](overload_express_physics_gdd.md)与[实现对照](gdd-v1-acceptance.md)为本轮基准；旧证据只属于原版本。

## 命令

~~~powershell
npm test
npm run build
npm run test:routes -- --out "$env:TEMP/physics-routes-result.json"
npm run test:browser -- --out "$env:TEMP/physics-browser-acceptance"
~~~

输出必须是未存在的新路径，避免覆盖原件。浏览器需requirements-dev.txt的Playwright/Chromium，仅启动并访问自己的127.0.0.1随机端口，finally关闭且拦截外部请求。夹具单独打包，生产不引用qaApplication。发布prepare必跑npm test与build。

## 常设规则

| 文件 | 项数 | 契约 |
| --- | ---: | --- |
| physics.test.mjs | 14 | 子块/凹口、重来/Hold、绑带退款、倒扣、止挡、动力、弹簧、火箭 |
| config.test.mjs | 8 | 覆盖、深只读、类型/范围/引用、稀疏数组与class拒绝 |
| contracts.test.mjs | 10 | 实际消费者、退订、配额/计分、队列、四关与到站窗口 |
| input.test.mjs | 2 | 改键、刹车优先和释放 |
| application.test.mjs | 9 | 准入、分类、滑块指针/键盘、方向、RAF |
| gdd.test.mjs | 11 | 材料/轮胎真实矩阵、六调参、质量、火箭倍率/方向、浮力、重来、双面车 |
| placement.test.mjs | 5 | 吸附、局部旋转、四档避让、堵塞拒绝、无辅助约束 |
| terrain.test.mjs | 2 | 精确断口与无高度突跳 |
| contacts.test.mjs | 1 | 同轮多接触，结束一个仍有支撑 |
| deploy_readiness.py | 2 | 本机双哈希就绪与错误内容拒绝 |

Node合计62，部署2；部署回归只用loopback，不连生产或制造SSH故障。顶点容差1e-9处理浮点舍入，不放宽碰撞、配额、断口或通关要求。

## 四关自然运输

[route_acceptance.mjs](../scripts/route_acceptance.mjs)用合法网格/目录/调参，真实投放和绑定后只用驾驶输入；发车后不移动物体、改重力或注入额外力。

| 关卡 | 装载 / 送达 | 星级 | 步数 | 模拟秒 |
| --- | --- | --- | ---: | ---: |
| S1 | 3 / 3 | ★★ | 527 | 8.78 |
| S2 | 4 / 4 | ★★ | 782 | 13.03 |
| S3 | 4 / 4 | ★★ | 711 | 11.85 |
| S4 | 5 / 5 | ★★★ | 1060 | 17.67 |

步长1/60、最多6000步，每关必须arrived且送达≥保底。布阵见[关卡](levels.md)；这是一套参考解，不是默认预设零操作通关证明。

## Chromium关键验收

固定15项：Hold/双向旋转；重叠红框禁放；蓄力/回弹/淡重心；Hold重来；改车退款；四关与连续音频；积木瞬态；零音量精确静音；改键/轮径/HUD命中/停启；材料/轮胎/方向/气球安装；六滑块/捕获/重置/键盘；四关开局运输；种子几何绿边/吸附音；844×390触点调参；触点装货发车。

默认矩阵由模型按GDD数字核对；夹具特意把rubber轮径覆写为30px，不将夹具截图当成默认26px。PNG和候选哈希绑定本轮回执。

## 历史与边界

保留[发布6e5418f](evidence/release-6e5418f.json)、[首次文档](evidence/documentation-check-2026-12-02.json)、[七项修复](evidence/seven-fixes-2026-12-02.json)、[重构](evidence/refactor-acceptance-2026-12-02.json)。旧4209项零差分不证明本轮有意改变的材料、微缝和地形。

本轮见[GDD回执](evidence/gdd-v1-acceptance-2026-12-02.json)。未覆盖所有布阵/预设/三星解稳定性、长压测、完整触控驾驶/竖屏、主观试听、完整浏览器矩阵和不同刷新率等速。
