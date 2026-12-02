# 发布到共享 Nginx 站点

生产路由和服务器身份见 [remote-deploy.json](remote-deploy.json)。项目为静态站点，发布时 Vite 显式使用 `/overload-express-3d/` 作为资源路径。服务器先校验压缩包和每个文件的 SHA-256，再切换项目目录内的 `current` 链接。首次发布在共享站点的 `public-apps.d` 增加项目专用配置。后续发布复用已验证一致的配置。

在项目根运行以下命令。将环境变量 `OE3D_SSH_KEY` 设为已授权的本机 SSH 私钥路径。

```powershell
npm ci
pwsh -NoProfile -File deploy/deploy.ps1 -SshKeyPath $env:OE3D_SSH_KEY -DryRun
$env:OE3D_BASE = '/overload-express-3d/'
$env:OE3D_QA_DIR = 'qa/deploy'
npm run smoke
pwsh -NoProfile -File deploy/deploy.ps1 -SshKeyPath $env:OE3D_SSH_KEY
```

正式发布基于已提交的文件。激活后，服务器通过回环地址校验每个文件，发布机再通过公开 URL 比对 SHA-256。验收失败会恢复上次发布。首次发布失败会移除本项目新增的路由。公开的 `release.json` 记录当前部署对应的 Git 提交。

首次启用裸 IP HTTPS 时，为正式发布命令加上 `-EnableIpHttps`。脚本先用 Certbot 的 ACME 测试环境验证 HTTP-01，再申请 Let's Encrypt 短期 IP 证书。证书状态位于游戏发布目录之外的 `tls/` 子目录。游戏使用专用 443 配置和续期定时器，启用时核对现有域名站点的证书指纹。正常发布通过 HTTPS 校验文件，并用默认设置的 Chrome、Edge（以本机安装为准）打开原 HTTP 链接，验证目标提交、首关装车交互和发车后的阵型。

服务器上的 `overload-express-3d-tls-renew.timer` 每六小时检查续期。可用 `systemctl list-timers overload-express-3d-tls-renew.timer` 查看下次执行时间，用 `journalctl -u overload-express-3d-tls-renew.service` 查看检查结果。
