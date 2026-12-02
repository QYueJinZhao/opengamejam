# 画面、界面与音频

[返回文档导航](index.md)

[Renderer](../src/renderer.js) 是绘制门面，由 CameraRig、SceneRenderer、HudRenderer 和 EffectLayer 分工；[SoundFX](../src/audio.js) 合成声音，[GameApplication](../src/app/game_application.js) 和 FeedbackPresenter 连接输入与反馈。已加入GDD材料/轮胎辨识、气球、火箭方向、绿边吸附与六项调参。

## 资源与页面

页面仅有一个全屏 `canvas#stage`。没有框架组件、图片贴图、外部字体、音频文件、远程资源加载器或业务接口。字体使用系统字体链，包含 PingFang SC、Microsoft YaHei 与 sans-serif。UI 文案当前为中文，没有多语言目录。

零件、货物、路面、动态桥、粒子和背景均用 Canvas 几何绘制。可调色板、相机、HUD、特效与反馈在 config/presentation.js，零件/货物本色在 config/catalog.js；局部几何构造仍在 SceneRenderer。文档截图只用于说明，不参与构建。

浏览器需支持 ES modules、Canvas 2D（包括 roundRect）、Pointer Events 与 Web Audio。兼容性尚未形成完整浏览器矩阵。HTML 禁用页面缩放和选择，Canvas 的 touch-action 为 none。

## 世界坐标与屏幕坐标

设 W/H 为 Canvas 的 CSS 宽高，渲染顺序为：

~~~text
translate(W × 0.36, H × 0.64)
scale(zoom, zoom)
translate(-camX, -camY)
~~~

逆变换由 screenToWorld 实现：

~~~text
worldX = (screenX - W × 0.36) / zoom + camX
worldY = (screenY - H × 0.64) / zoom + camY
~~~

GameApplication 先减去 Canvas 的 boundingClientRect 左上角，再进行逆变换。HUD 命中区域使用 CSS 屏幕坐标，不进入相机变换。短横屏改车anchorY=0.42，其余0.64；逆变换使用同一当前anchor。DPR 上限为 2，只改变画布像素分辨率，不改变点击坐标或物理世界单位。

实际投放的 y 被限制到 `groundY(x) - 36` 以上；预览和落点统一由 World.currentBlockPlacement 处理限高、旋转、质心偏移与逐子块碰撞检查。重叠时虚影使用红色，不消耗当前块。

## 相机与绘制层

| 项目 | 当前行为 |
| --- | --- |
| 编辑横向目标 | GRID.originX + 40 |
| 行车横向目标 | center.x + clamp(center.vx × 16, -40, 200) |
| 纵向目标 | min(GROUND_BASE_Y - 75, center.y - 35) |
| 相机平滑 | x 系数 min(1, dt×7)，y 系数 min(1, dt×6) |
| 编辑缩放目标 | 1.12 |
| 行车缩放目标 | clamp(1 - abs(center.vx)×0.014, 0.74, 1.02) |
| 缩放平滑 | min(1, dt×4) |

背景渐变和远景先以屏幕坐标绘制。进入世界变换后依次绘制路面、动态地形、终点、限高横梁、木箱、编辑网格、车辆、货物、绑带、重心、行车蓄力条、预览与世界特效；退出变换后绘制 HUD。

货物直接使用复合子刚体 vertices，车辆读取当前刚体位置和角度。改形状时要同时检查物理几何、图标、预览与真实实体。约束应力色为：低于 0.38 绿色，0.38 起黄色，0.72 起红色。

## 界面与命中

| 区域 | 内容 |
| --- | --- |
| 顶栏 | 数量/保底、关卡；编辑时总质量/推重比，行车时进度、重来；高42，y=14 |
| 装货底栏 | 可选改车、Hold、当前块、旋转、绑带余量、清空、发车；主体高 58，y=H-78 |
| 改车底栏 | 两行：返回/车体/轮胎/功能/调参/方向；当前分类四项和发车 |
| 行车底部 | 驾驶与蓄力提示；有燃料时附加 Shift 提示，不是触控驾驶按钮 |
| 车身右侧 | 蓄力时显示 72×10 世界像素进度条与百分比，较高蓄力变黄，释放回弹变绿；空闲时隐藏 |
| 结果 | 400×220 居中面板、星数、送达或进度、重来、下一关 |

`HudRenderer._btn` 同时绘制按钮并登记 `{id,x,y,w,h}`。每帧 HudRenderer.render 清空并重建 hitboxes，GameApplication 从后往前命中，后绘制的按钮优先。

当前动作 ID 为 noop、next_track、retry、tab_build、tab_cargo、part_<id>、hold_block、rotate_block、tie_tether、clear_cargo、depart。next_preset 仍有处理分支，但当前 HUD 没有入口。

造车分类与双列调参已覆盖1280×720、844×390，仍无完整竖屏或安全区布局；按钮没有 DOM 语义、键盘焦点序列和可访问名称。后续布局修改需一起检查命中区域、阅读顺序和阶段准入，不能只改变绘制位置。

## 对象与 Renderer 接口

| 对象 | 状态与职责 |
| --- | --- |
| [CameraRig](../src/view/camera.js) | x / y / zoom、跟随与逆变换 |
| [SceneRenderer](../src/view/scene_renderer.js) | 背景、地形、车辆、货物、探针、重心与蓄力条 |
| [HudRenderer](../src/view/hud_renderer.js) | 界面布局与同源 hitboxes |
| [EffectLayer](../src/view/effect_layer.js) | 飘字/火花数组、寿命与绘制 |

配置通过 GameApplication 同时传给绘制和模型。HUD 尺寸和点击区域由同一个按钮方法生成，键位提示从 controls 映射派生。独立测试入口验证了改键、轮径和 HUD 尺寸，不依赖生产测试钩子。

| 接口 | 作用 |
| --- | --- |
| `new Renderer(canvas, {config, environment} = {})` | 取得 2D context，组装相机、场景、HUD 与特效对象 |
| `screenToWorld(sx, sy)` | CSS 屏幕坐标转世界坐标 |
| `updateFx(dt, world)` | 相机、缩放、飘字与火花的更新 |
| `render(world, uiState)` | 同步分辨率、重建按钮命中区并绘制全帧 |
| `addPop(x,y,text,color,size)` | 世界飘字，存活 1.3 秒，向上移动 |
| `addSparks(x,y,color,count)` | 随机火花，存活 0.45 秒 |

相机和特效消费显示 dt，物理仍由 GameApplication 每绘制帧推进固定步长。两者的时间边界见[架构](architecture.md)与[已知边界](maintenance.md)。

行车重心准星的 alpha 为 0.28，编辑时保持原有清晰度。奶油糊屏数组、更新与绘制、addCreamSplat 和 cakeSplat 消费已删除。

![行车蓄力条与淡色重心提示](assets/charge-indicator.png)

## 声音生命周期与接口

InputController 收到首次 keydown 或 pointerdown 后，由应用调用 unlock。没有 AudioContext 时创建；已有且 suspended 时尝试 resume。重来不新建 SoundFX，页面生命周期内复用节点，目前没有 dispose / close 接口。

| 接口 | 作用 |
| --- | --- |
| `unlock()` | 用户手势中初始化或恢复音频 |
| `updateContinuous(running,wheelRpm,enginePitch,hasEngine,rocketFiring)` | 按当前状态平滑更新引擎和火箭声音 |
| `tone(freq,dur,type,vol,endFreq)` | 指数音高/音量包络的短音 |
| `impact(strength,kind)` | 有 55ms 限频的材质撞击声 |
| `place() / weldSnap() / crateSmash() / chime()` | 放置/回弹、断裂、木箱与提示 |

应用的 wheelRpm 是所有 wheelEntries 角速度绝对值的平均数，名称不是实测每分钟转数。引擎声只在 running 且有引擎时发声；火箭声取 running 与 rocketFiring。频率、滤波和音量见[参数表](configuration.md)。

七种积木默认共用短促的 triangle 主体和低音量 sine 瞬态，波形、滤波、包络与音量在 config/audio.js；已删除 fridge / ball / cake 分支。音量为 0 时跳过振荡器，避免指数包络末端重新出现微弱声音。浏览器 OfflineAudioContext 验证了有限信号、峰值与衰减到静音，主观听感仍需试玩确认。

放块、旋转、Hold、绑带等操作直接调用 place。模拟事件由 FeedbackPresenter 通过同一次 drainEvents 映射：springPop 使用 place，weldSnap/tetherSnap 使用断裂声，crateSmash 使用木箱声，arrived/flip360/flyingFinish 使用提示声，impact/bridgeBonk 使用撞击声。事件本身不播放声音。GameApplication.stop 退订输入、取消自己的 RAF，并将引擎和火箭目标音量设为 0；generation 阻止旧帧重新开启声音。

火箭使用随机噪声缓冲；粒子也使用 Math.random，因此声画不是完全可复现的种子录制。当前没有主音量总线、限幅器或可操作的静音设置。自动验收只证明解锁、状态与信号有效，不能代替试听。

## 修改后的关键核对

1. 缩放、DPR 或相机改变后，核对真实投放、编辑格心、HUD 点击和预览使用一致坐标。
2. 每个阶段和每关分别查看工具范围、数量准入、信息层级及底栏溢出。
3. 音频先用手势解锁，确认重来和切关不会重复叠加连续节点，再核对静止、行车、离地、火箭与结果状态。
4. 试听音量、尖锐度和连续声音疲劳；信号存在或有限数值不足以证明音效品质。


## GDD调参与新部件

桌面右侧单列六滑块，短横屏双列；44px目标、实时值/材质范围、恢复默认。Tab/方向/Home/End/Esc及焦点环；打开时Space不发车。pointerup/cancel/lostcapture、blur、关闭、stop释放，第二触点不能偷走拖动。

TuningPanel最后绘制，模态盾拦截底层输入。材质按钮按实际背景亮度选深/浅字。木纹、石裂、金属铆钉、橡胶纹与轮型可辨识；气球对应圆形刚体，火箭箭头/喷口跟随mountAngle。合法虚影绿边，非法缓闪；吸附音由应用进入变化触发，限频120ms。

![GDD调参](assets/gdd-tuning-desktop.png)
