# 真刚体物理原型

本目录独立维护 Matter.js 二维刚体原型。工程职责是保证网格拼装载具、货物与赛道可启动、可操控，并让物理来源、构建与发布可核验。当前包含三个拼装预设、七种车体零件、六种货物和四条赛道。发布只处理本目录，不合入其他项目的未提交修改。

玩法参数与赛道见 `src/config.js`，状态推进见 `src/physics_world.js`，显示、输入和音频分别由 `renderer.js`、`main.js` 和 `audio.js` 负责。当前验收范围是原型功能与部署完整性；音频自动检查覆盖解锁和播放状态，听感由试玩确认。

使用 `npm test` 和 `npm run build` 验证。发布参数由 `deploy/remote-deploy.json` 管理，步骤见 [README](README.md)。浏览器验收只使用本次启动的 loopback 服务；日志与截图写入任务独占目录。QA 收尾遵循全局 `project-qa-lifecycle`。
