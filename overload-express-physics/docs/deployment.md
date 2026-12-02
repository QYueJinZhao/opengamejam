# 发布与回退

[返回文档导航](index.md)

权威入口为 [remote-deploy.json](../deploy/remote-deploy.json) 与 [deploy.py](../deploy/deploy.py)。本项目以两个静态文件由 Nginx 托管，不运行项目专用的 Node 后端。

## 已配置目标

| 项目 | 值 |
| --- | --- |
| 主机 / SSH | `82.157.43.206`，root，22 |
| 公网入口 | [物理版](http://82.157.43.206/overload-express-physics/) |
| 应用根目录 | `/opt/overload-express-physics` |
| 当前版本 | `/opt/overload-express-physics/current` 软链接 |
| 版本目录 | `/opt/overload-express-physics/releases/<release>/web` |
| Nginx 叶配置 | `/etc/nginx/public-apps.d/overload-express-physics.conf` |
| 所属 server | `/etc/nginx/sites-enabled/public-apps-frontend` |
| 私钥路径 | `C:/UGit/MyCodex/config/txyFree.pem`，仅由 SSH 消费 |
| 固定主机公钥文件 | `C:/Users/ASUS/.ssh/known_hosts` |

脚本同时校验配置的固定目标，修改 JSON 并不会自动支持任意主机或目录。主机公钥采用 StrictHostKeyChecking=yes，不自动学习生产主机 key。文档不包含私钥内容。

现有服务器必须具备 Bash、SSH、Nginx、systemd、flock、tar、sha256sum 和 curl。父 server 必须包含 `include /etc/nginx/public-apps.d/*.conf;`，且 server_name 为已配置 IP。脚本不安装系统包，也不创建整套 Nginx server。

## 本地准备

发布必须从含本项目代码的正确 Git 工作区执行，当前项目应已提交且干净。脚本检查 HEAD、tracked 文件指纹、固定目标和 key/known_hosts 文件是否存在。

~~~powershell
$releaseOut = Join-Path $env:TEMP ("physics-release-" + [guid]::NewGuid().ToString("N"))
python deploy/deploy.py prepare --out $releaseOut
python deploy/deploy.py publish --out $releaseOut --dry-run
~~~

不要提前创建 releaseOut 目录；prepare 使用 exist_ok=False 防止覆盖旧候选。prepare 自动执行 npm test、npm run build，冻结 HEAD 与全部已跟踪项目文件，生成 web.tar 和 release.json。

预演只做本机源码、提交、目录清单和包哈希检查，不会连接 SSH，也不能证明远端 Nginx 或公网可用。未提交的文档修改同样会阻止准备或发布。

## 激活

已授权发布时执行：

~~~powershell
python deploy/deploy.py publish --out $releaseOut
~~~

脚本按下列顺序处理：

1. 复核本机 HEAD、源码指纹、包 SHA-256、两个成员名及成员内容。
2. 通过固定主机公钥的 SSH 检查父配置、Nginx 语法和服务状态。
3. 取得应用锁与 Nginx 叶配置锁，创建从未使用过的版本目录。
4. 从标准输入接收 tar，校验包和文件哈希，解包到 web。目录为 0755、文件为 0644。
5. 记录上一软链接目标、原叶配置状态及上一对文件哈希。
6. 原子替换 current，安装仅本项目使用的 location 配置，再 nginx -t / reload。
7. 以 5 秒为轮询截止窗口，单个请求最多 1 秒，要求同机 Nginx 返回的入口和脚本哈希同时匹配；边界处在途请求可能略超窗口。
8. 从发布机访问公网入口和 bundle，要求 HTTP 200 且 SHA-256 一致。
9. 再核对 current、叶配置、磁盘文件和 Nginx 状态，写 public-result.json。

缓存头为 no-store。成功不能仅由 HTTP 200、Nginx active 或目录上传完成推断，必须使用新候选的哈希和 current 身份。

## 文件与回执

~~~text
本机 releaseOut/
├── test.log
├── run-build.log
├── web.tar
├── release.json
├── remote.log
├── public-index.html
├── public-game.bundle.js
└── public-result.json

服务器 releases/<release>/
├── web.tar
├── previous                 # 4 行：旧目标、原路由是否存在、旧 index hash、旧 bundle hash
├── nginx.previous           # 仅原路由存在时
├── location.conf
├── index-probe.error / bundle-probe.error
└── web/
    ├── index.html
    └── game.bundle.js
~~~

release ID 使用 UTC 时间与源码提交前 12 位。阅读记录时注意时区：例如 `physics-20261201T204928Z-6e5418ff87dc` 的公网校验时间在北京时间是 2026-12-02 04:53:44。

## 自动回退

| 失败阶段 | 当前处理 |
| --- | --- |
| 本地测试、构建或包校验失败 | 不激活生产版本 |
| 远端候选阶段失败 | 保留失败候选供核查，尚未切换 current |
| 激活后 Nginx 或同机内容校验失败 | EXIT trap 恢复 previous 指向和原叶配置，校验恢复结果 |
| 公网校验或最终身份校验失败 | 本机调用 remote rollback，再抛出异常 |
| 首次发布失败，没有旧版本 | 移除此次 current 与本项目叶配置，验证 Nginx 和入口撤回 |
| 当前已被其他版本接管 | 回退拒绝覆盖不属于本候选的 current |

SSH 超时或连接中断可能使远端结果未知。应先读取 current 和文件哈希对账，再决定是否重试；不能仅凭本机异常断定已经回退。既有版本目录不允许覆盖或删除后复用。

## 手工回退与当前能力边界

CLI 目前只有 prepare / publish，没有独立 rollback 子命令。部署脚本内部的 remote("rollback", manifest, out) 能按服务器 previous 记录恢复，但手工使用属于生产操作，需要先确认目标版本和当前状态。

恢复步骤如下：

1. 找到需要撤回版本对应的本机 release.json、remote.log 和服务器 previous 记录。
2. 核对服务器 current 仍指向这个要撤回的候选；若已有后续版本，停止操作并重新确定目标。
3. 使用与该版本对应的部署实现及固定配置，执行其内部 rollback 操作；保留输出中的 ROLLBACK_VERIFIED 或实际失败信息。
4. 对照 previous 中旧文件哈希，复核软链接、同机 Nginx 和公网文件。
5. 记录恢复版本与原因，保留事故候选及必要日志。

当前没有一条已封装、可直接复制的手工回退 CLI，也没有历史版本自动轮换或磁盘清理命令。不要把上述步骤误写成已经实现的 rollback 参数或自动运维能力。

## 记录范围

历史示例见[发布记录](evidence/release-6e5418f.json)，仅证明该版本。本轮从干净已提交工作树prepare/publish，输出public-result.json是本次提交、活动版本与公网双哈希回执。
