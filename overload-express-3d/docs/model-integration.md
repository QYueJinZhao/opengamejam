# 浏览器渲染与历史模型

现行版使用程序化几何生成载具、乘客与赛道物件，启动和运行期间的 GLB 与 Draco 请求数为零。乘客挂点、位置、姿态和碰撞尺寸由游戏规则驱动。细节见 [GDD v3.0](GDD_v3.0.md)。

## v2 模型来源

旧模型与加载代码可以从 Git 提交 `a4be3629b7d57a690a2702f55274e02219beab27` 对应的项目目录取回。以下资源记录用于历史追溯。

| 历史资源 | 游戏内容 | 来源 |
| --- | --- | --- |
| `veh_escooter.glb`、`veh_moto.glb`、`veh_tuktuk.glb`、`veh_pickup.glb` | 四款主载具，独立转动车轮 | 项目 Tripo 源件，经既有「载具与街景加工-v1.0」拆轮 |
| `street_kit.glb` | 三款建筑、两种树、路灯、起终点、水果摊、纸箱和晾衣绳，共 11 件 | 既有同项目交付包，来源为 Meshy、Tripo 和本地建模，使用共用色卡 |
| `track_kit.glb` | 轿车、大巴、纸钞、氮气罐、时钟和五种穿戴挂件，共 10 件 | 既有 Tripo 与 Meshy 源件，经 Blender 减面、统一尺度入口与压缩 |
| `char_commuter.glb` | 候车、行人、搭车客与下车奔跑人群 | 既有 Tripo 通勤乘客，1780 三角面，保留 `anim_idle` 和 `anim_run` |
| `npc_sacred_cow.glb` | 四足神牛路障 | Meshy T2.5 + N1，任务 `01a23340-cf49-7615-bd7d-3735107390aa`，经 Blender 压缩后 1199 三角面 |

源件位于 `C:\Toolset\Assets\GLB\待入库\满载狂飙3D`。四足神牛使用 Codex 原生 ImageGen 参考图（实际模型版本无法核验），Meshy 实耗 15 积分。参考、源件与收据在 `Meshy-四足神牛`。运行版文件指纹见 [model-checksums.json](model-checksums.json)。生成与加工来源用于本地追溯，公开发行授权待按生成时的账号条款核对。

在项目目录运行 `npm test`、`npm run build`、`npm run smoke`。设置 `OE3D_QA_DIR` 可指定截图与报告目录。历史模型的加工入口为 [tools/prepare_models.py](../tools/prepare_models.py)，使用 Blender 5.2。
