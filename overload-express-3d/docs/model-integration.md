# 浏览器模型接入

游戏启动时从本地构建加载 Draco GLB。缺失或损坏的资源使用现有程序化表现。载具继续由原有悬挂、侧倾、转向和乘客状态驱动，赛道物件沿用实体位置与碰撞判定。

| 运行资源 | 游戏内容 | 来源 |
| --- | --- | --- |
| `veh_escooter.glb`、`veh_moto.glb`、`veh_tuktuk.glb`、`veh_pickup.glb` | 四款主载具，独立转动车轮 | 项目 Tripo 源件，经既有「载具与街景加工-v1.0」拆轮 |
| `street_kit.glb` | 三款建筑、两种树、路灯、起终点、水果摊、纸箱和晾衣绳，共 11 件 | 既有同项目交付包，来源为 Meshy、Tripo 和本地建模，使用共用色卡 |
| `track_kit.glb` | 轿车、大巴、纸钞、氮气罐、时钟和五种穿戴挂件，共 10 件 | 既有 Tripo 与 Meshy 源件，经 Blender 减面、统一尺度入口与压缩 |
| `char_commuter.glb` | 候车、行人、搭车客与下车奔跑人群 | 既有 Tripo 通勤乘客，1780 三角面，保留 `anim_idle` 和 `anim_run` |
| `npc_sacred_cow.glb` | 四足神牛路障 | Meshy T2.5 + N1，任务 `01a23340-cf49-7615-bd7d-3735107390aa`，经 Blender 压缩后 1199 三角面 |

车上坐姿、扒挂、趴低和翻滚使用现有程序化身体动作，五种 GLB 挂件参与穿戴与甩飞。车身挂点沿用项目坐标，后续可从同名 `slot_*` Empty 读取。地面通勤者使用现有 78 骨骼资产共享采样姿态。神牛使用静态网格和轻摆效果。

源件位于 `C:\Toolset\Assets\GLB\待入库\满载狂飙3D`。四足神牛使用 Codex 原生 ImageGen 参考图（实际模型版本无法核验），Meshy 实耗 15 积分。参考、源件与收据在 `Meshy-四足神牛`。运行版文件指纹见 [model-checksums.json](model-checksums.json)。生成与加工来源用于本地追溯，公开发行授权待按生成时的账号条款核对。

在项目目录运行 `npm test`、`npm run build`、`npm run smoke`。设置 `OE3D_QA_DIR` 可指定截图与报告目录，保留既有验收文件。加工流程入口为 [tools/prepare_models.py](../tools/prepare_models.py)，使用 Blender 5.2。
