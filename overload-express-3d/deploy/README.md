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
