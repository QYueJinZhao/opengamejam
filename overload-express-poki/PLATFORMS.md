# Overload Express — 多平台目录与发布规划 / Platform Layout

## 1. 仓库内的版本关系

| 目录 | 定位 | 平台 | 说明 |
| --- | --- | --- | --- |
| `overload-express-tt/` | 国内版 | 抖音小游戏 | 中文文案、`tt.*` SDK、10 关、复古铁道绘本风 |
| `overload-express-poki/` | **海外 Web 独占旗舰版（本目录）** | Poki（先投）→ 其他网页平台 | 中英文图标化界面、默认简体中文、18 关 3 世界、键鼠 + 触屏、一人一格人口 + 四角色 |

> Poki 要求 **Web 独占**：在 Poki 回复前/合约期内，**不要**把本目录的构建包上传到 CrazyGames / Playhop / itch.io 公开页。商务初筛仅使用 `dist-pitch/` 的 **Unlisted** 私密链接。

## 2. 推荐的多平台扩展目录（后续各平台定制版）

```text
overload-express-poki/
├─ src/
│  ├─ core/                 # 与平台无关的共享核心（physics / levels / render / audio / progress / director …）
│  └─ platform/
│     ├─ input_web.js       # 通用 Web 输入层（鼠标/键盘/触屏）
│     ├─ ui_poki.js         # Poki 版 UI（图标化、英文短标签）
│     ├─ poki_sdk.js        # PokiBridge：commercialBreak / rewardedBreak / gameplayStart|Stop
│     ├─ crazygames/        # (规划) CrazyGames SDK 适配 + 站点要求的 Logo/外链处理
│     ├─ playhop/           # (规划) Yandex Games SDK（RU/EN/TR 多语言、sitelock）
│     ├─ capacitor/         # (规划) App 壳：AdMob + 去广告内购 + GDPR(UMP)/ATT
│     └─ douyin/            # (规划) 如需回流 tt 版，经 core 同步而非复制
├─ locales/                 # (规划) en / ru / es / pt / ja …；UI 文案统一经 t('key') 取词
├─ build.mjs                # 构建入口，--pitch / (规划) --target=poki|crazygames|playhop|capacitor
├─ dist/                    # Poki 正式包（含官方 SDK v2）
├─ dist-pitch/              # Poki 商务初筛包（零外链、零第三方印记）
└─ PLATFORMS.md
```

原则：

1. **core 不得 import 任何 `platform/*`**；平台差异只通过 `platform/*` 适配器注入（广告、存档、分享、语言）。
2. 每个平台一个独立 `--target`，产物写入独立 `dist-<target>/`，严禁共用输出目录，避免串包。
3. 国内版 `overload-express-tt/src/` 与本目录 `src/core/` 同源（物理/关卡）。同步改动时优先改 core，再分别同步，避免两边平衡发散。
4. 所有出海包必须通过合规守卫测试（`npm test` 中的 *Poki Submission Compliance*）：0 中文字符、无他平台印记、体积 < 320KB。

## 3. Poki 商务初筛提交速查

1. `npm test`（全绿）→ `npm run build:pitch` 生成 `dist-pitch/`（`index.html` + `game.bundle.js`，零外部请求）。
2. 把 `dist-pitch/` 整体上传到 itch.io（**Unlisted**，不设密码，HTML5 嵌入）或 Vercel / GitHub Pages，得到可直接打开的 Playable Link。
3. 录 30~60 秒实机视频（YouTube Unlisted），截 3 张干净实机图。
4. 在 https://developers.poki.com/ 提交表单（Playable Link / Video / Screenshots / Fit Explanation，如实勾选未在其他网页平台发布）。
5. 收到 Poki 通知并签订测试流程后：`npm run build` 生成含官方 Poki SDK v2 的 `dist/`，按其文档完成 Playtest（Player Fit / Web Fit）。
6. 超过约 3 周无回复：再评估投 CrazyGames（届时才允许发布到其他网页平台）。
