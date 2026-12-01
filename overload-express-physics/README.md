# 超载特快 · 真刚体物理版

独立 Matter.js 原型，使用 7×4 网格拼装载具，包含七种车体零件、三个预设、六种积木货物与四条赛道。引擎驱动车轮，火箭消耗燃料施加推力，车体使用可断裂的焊接约束连接。

## 操作

在「拼装车体」中，左键点击网格安装零件，右键拆除；引擎为车轮提供动力。「堆放货物」用于点击投放积木，`Q / E` 或滚轮调整角度。顶部切换赛道与预设。

空格发车，`D / →` 加速，`A / ←` 刹车，`W / 空格` 跳跃，`Shift` 点燃火箭，`R` 重来。音频在首次按键或点击后解锁，包含引擎、火箭和碰撞反馈。

## 开发与验收

```powershell
npm ci
npm test
npm run build
```

`dist` 是静态发布目录，运行不需要外部脚本或业务 API。配置在 `src/config.js`，物理求解、显示和输入各自独立。

## 发布

访问地址为 `http://82.157.43.206/overload-express-physics/`，与 Poki 版本使用独立目录和路由。主机、密钥路径与发布路径见 `deploy/remote-deploy.json`，私钥仅由 SSH 消费。

提交本目录改动后执行以下步骤，使用本次独占的验收目录。

```powershell
python deploy/deploy.py prepare --out <任务目录>/release
python deploy/deploy.py publish --out <任务目录>/release --dry-run
python deploy/deploy.py publish --out <任务目录>/release
```

准备阶段运行测试与构建，冻结源码和产物指纹。发布阶段使用固定主机公钥校验，先验证候选包，再切换版本并检查 Nginx 与公网文件。失败时恢复前一版本和本项目路由；首次发布失败时撤回本项目入口。每次发布保留独立版本、前一状态和验收回执。

Nginx reload 后最多等待 5 秒，并要求入口和脚本的完整哈希同时匹配候选包。部署测试覆盖旧 worker 短暂返回 404 或旧内容后切换完成，以及内容始终不匹配时拒绝发布。
