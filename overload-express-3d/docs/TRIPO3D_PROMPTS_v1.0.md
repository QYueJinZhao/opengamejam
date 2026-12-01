# 《满载狂飙 3D》Tripo3D 实操投喂手册（直接复制版）

> 本文档专为直接复制给 Tripo3D 设计。已严格锁死 **卡通低模风格（Stylized Low-Poly）**、**防翻车负向约束**、**动骨/静态归类**与**Blender极简后处理指引**。

---

## ⚡ 核心实操原则（必看，避免返工）

1. **唯一需要开 Auto-Rig（自动绑骨）的资产**：只有 **1 号统一角色（`char_commuter`）**。
   - 在 Tripo3D 开启 Auto-Rig，顺手套用/导出 `Idle`（站立待机）和 `Run`（奔跑）验证腋下与裆部无拉扯变形。
2. **所有载具（4 辆）、交通车（2 辆）、神牛（1 只）、场景建筑道具（14 件）**：**全部关闭 Auto-Rig，导出纯静态 `.glb`！**
   - 载具动画（转轮、避震下沉、侧倾翘轮）全部由代码物理驱动，绝不要在生成工具里烘焙动画。
3. **导出格式统一选择**：**`.glb`** + 开启 **Low-Poly / Smart Retopology**（面数预设 2k~5k，方便后续统一压缩）。

---

## 模块一：核心角色与可拆卸独立挂件（6件）

### 1. 统一标准通勤乘客（全场共用一套骨架）
- **文件命名建议**：`char_commuter.glb`
- **Tripo3D 设置**：**开启 Auto-Rig（自动绑骨）**，建议导出带 `Idle` / `Run` 动作。
- **英文 Prompt**：
```text
Stylized low-poly 3D game character of a cheerful everyday commuter man, 3.8-head chibi cartoon proportions, standing symmetrically in a clean A-pose with arms angled 35 degrees away from torso and legs slightly apart, simple rounded mitten hands with no individual fingers, wearing a bright sky-blue short-sleeve collared shirt, dark navy pants, and white sneakers, clean chunky geometric shapes, smooth matte flat colors, cute simplified face, no hat, no backpack, no pedestal or base, isolated on plain white background, game-ready silhouette
```

---

> **以下挂件全部：关闭 Auto-Rig，导出纯静态 `.glb`**（用于代码随机换装，掉落时独立飞出）

### 2. 安全帽挂件
- **文件命名建议**：`acc_helmet.glb`
- **英文 Prompt**：
```text
Stylized low-poly 3D game prop of a chunky bright yellow cartoon safety hard hat, clean simple geometric shape, smooth matte colors, hollow bottom to fit on a character head, no stand or base, isolated on plain white background
```

### 3. 草帽挂件
- **文件命名建议**：`acc_strawhat.glb`
- **英文 Prompt**：
```text
Stylized low-poly 3D game prop of a wide-brim woven straw sun hat with a bright red ribbon band, chunky simplified cartoon geometry, matte warm yellow colors, no fine frayed edges, isolated on plain white background
```

### 4. 鸭舌帽挂件
- **文件命名建议**：`acc_cap.glb`
- **英文 Prompt**：
```text
Stylized low-poly 3D game prop of a bright red and white cartoon baseball cap, chunky simplified low-poly silhouette, smooth matte colors, isolated on plain white background
```

### 5. 双肩通勤包
- **文件命名建议**：`acc_backpack.glb`
- **英文 Prompt**：
```text
Stylized low-poly 3D game prop of a cute chunky orange and teal commuter backpack with rounded corners and simple front pocket, flat back side to attach onto a character back, matte hand-painted cartoon colors, isolated on plain white background
```

### 6. 商务公文包
- **文件命名建议**：`acc_briefcase.glb`
- **英文 Prompt**：
```text
Stylized low-poly 3D game prop of a classic chunky brown leather office briefcase with a thick top handle and gold latches, simplified cartoon geometry, smooth matte colors, isolated on plain white background
```

---

## 模块二：四档主角载具（4件）

> **全部关闭 Auto-Rig，导出静态 `.glb`**！车身与车轮分离在 Blender 中 1 分钟即可处理。

### 7. S1 城市电驴
- **文件命名建议**：`veh_escooter.glb`
- **英文 Prompt**：
```text
Stylized low-poly 3D game asset of a cute chunky retro mint-green electric city moped scooter, empty vehicle with no driver and no passengers, wide flat front foot deck, long padded brown seat, sturdy rear metal grab rail, two thick cartoon wheels clearly separated from the body, round headlight, symmetrical facing straight forward, clean geometric shapes, smooth matte colors, no ground shadow or base, game-ready
```

### 8. S4 印度超载摩托
- **文件命名建议**：`veh_moto.glb`
- **英文 Prompt**：
```text
Stylized low-poly 3D game asset of a classic Indian commuter motorcycle, vibrant red fuel tank and black frame, empty vehicle with no driver, extra-long flat cushioned seat, wide side metal footpegs and rear cargo rack rails suitable for passengers to hold onto, two chunky tires clearly separated from fenders, round retro headlight, symmetrical facing straight forward, chunky stylized low-poly proportions, matte cartoon colors, no base
```

### 9. S7 突突三轮车（核心灵魂载具）
- **文件命名建议**：`veh_tuktuk.glb`
- **英文 Prompt**：
```text
Stylized low-poly 3D game asset of an iconic Indian auto-rickshaw tuk-tuk, bright yellow lower body and vibrant green roof canopy, empty vehicle with no driver and no passengers, wide open sides with visible metal vertical grab poles, sturdy flat roof rack on top, rear bumper step, three chunky wheels clearly separated from chassis, cute round front headlight, symmetrical facing straight forward, stylized low-poly cartoon proportions, smooth matte colors, no ground base
```

### 10. S13 敞篷皮卡
- **文件命名建议**：`veh_pickup.glb`
- **英文 Prompt**：
```text
Stylized low-poly 3D game asset of a chunky retro tropical open-bed pickup truck, warm orange body with white roof cab and colorful painted side stripe, empty vehicle with no driver, open rear cargo bed with sturdy metal side guard rails and roll bar suitable for people to hang onto, wide rear bumper step, four big chunky wheels clearly separated from wheel arches, symmetrical facing straight forward, stylized low-poly cartoon game asset, matte flat colors, no base
```

---

## 模块三：交通车辆与街头神牛（3件）

> **全部关闭 Auto-Rig，导出静态 `.glb`**。

### 11. 同向小轿车（交通慢车/变道车）
- **文件命名建议**：`traffic_sedan.glb`
- **英文 Prompt**：
```text
Stylized low-poly 3D game asset of a compact chunky retro city hatchback car in muted teal blue, empty car with opaque light-blue cartoon windows, distinct glowing amber turn signals and red taillights, four chunky wheels separated from body, simplified geometric shapes, smooth matte cartoon colors, symmetrical facing forward, no ground plane
```

### 12. 印度彩绘大巴（移动窄道障碍）
- **文件命名建议**：`traffic_bus.glb`
- **英文 Prompt**：
```text
Stylized low-poly 3D game asset of a tall boxy colorful Indian city bus, cream white and royal blue body with festive orange and yellow geometric decorative stripes, flat roof with simple luggage railing, big boxy silhouette, opaque stylized windows, distinct headlights and taillights, four chunky wheels, clean low-poly cartoon style, matte colors, symmetrical facing forward, no base
```

### 13. 街头神牛（不可撞软萌铁墙）
- **文件命名建议**：`npc_sacred_cow.glb`
- **说明**：无需骨骼，游戏里直接代码给轻微颠簸摇晃即有呆萌效果。
- **英文 Prompt**：
```text
Stylized low-poly 3D game character of a friendly chubby white Indian sacred cow standing calmly on all four legs, cute cartoon proportions, gentle curved horns, wearing a bright orange marigold flower garland around its neck, clean chunky geometric shapes, smooth matte colors, symmetrical standing pose facing forward, no pedestal or grass base
```

---

## 模块四：吃分与功能道具（3件）

> **全部关闭 Auto-Rig，导出静态 `.glb`**。

### 14. 车费大钞叠（基础吃分 & 外挂宽幅捞钱）
- **文件命名建议**：`item_fare_bill.glb`
- **英文 Prompt**：
```text
Stylized low-poly 3D game pickup item of a thick chunky stack of bright emerald-green paper cash bills wrapped with a shiny gold paper band, slightly curved dynamic cartoon silhouette, clean solid geometric shape, vibrant matte colors, no base
```

### 15. 氮气涡轮罐（3秒喷焰加速 + 全员防甩锁定）
- **文件命名建议**：`item_turbo_can.glb`
- **英文 Prompt**：
```text
Stylized low-poly 3D game pickup item of a chunky bright cyan-blue cartoon nitro turbo boost bottle with a bold yellow lightning bolt emblem on the front and a bright orange top nozzle cap, clean solid cylindrical cartoon silhouette, vibrant matte colors, no base
```

### 16. 悬浮减秒时钟（2层骑肩专属高空吃分，直接减结算耗时）
- **文件命名建议**：`item_time_bonus.glb`
- **英文 Prompt**：
```text
Stylized low-poly 3D game pickup item of a chunky bright golden cartoon stopwatch clock with a crisp white face, bold red timer hand, and two small stylized white cartoon wings on its sides, clean solid geometric silhouette with no fragile thin parts, vibrant matte colors, no base
```

---

## 模块五：街头场景与功能障碍（11件）

> **全部关闭 Auto-Rig，导出静态 `.glb`**。

### 17. 南亚骑楼小店 A
- **文件命名建议**：`bldg_shop_a.glb`
- **英文 Prompt**：
```text
Stylized low-poly 3D game building of a 2-story South Asian street corner shop, warm terracotta red stucco walls, red-and-white striped storefront awning, simple wooden shuttered windows, flat roof with a small blue water tank, chunky cartoon low-poly geometry, matte flat colors, flat bottom resting on ground, no base plate, isolated on white background
```

### 18. 南亚阳台公寓 B
- **文件命名建议**：`bldg_shop_b.glb`
- **英文 Prompt**：
```text
Stylized low-poly 3D game building of a 3-story tropical city apartment building, warm sandy yellow walls with pastel mint-green balconies and simple blocky window frames, colorful shop signboards on ground floor, stylized low-poly cartoon architecture, clean geometric shapes, smooth matte colors, flat bottom, no base plate
```

### 19. 杂货铺骑楼 C
- **文件命名建议**：`bldg_shop_c.glb`
- **英文 Prompt**：
```text
Stylized low-poly 3D game building of a 2-story vibrant peacock-blue and cream street grocery shop, bright orange awning canopy, small decorative parapet wall on roof, chunky stylized low-poly proportions, smooth matte cartoon colors, flat bottom, no base plate
```

### 20. 低模椰子树
- **文件命名建议**：`prop_palm_tree.glb`
- **英文 Prompt**：
```text
Stylized low-poly 3D game prop of a tropical palm tree, slightly curved chunky warm brown segmented trunk, thick solid geometric green palm fronds (no thin alpha leaves), three small round brown coconuts under the crown, clean cartoon silhouette, matte colors, flat bottom, no grass patch
```

### 21. 低模圆蓬行道树
- **文件命名建议**：`prop_shade_tree.glb`
- **英文 Prompt**：
```text
Stylized low-poly 3D game prop of a vibrant green tropical street shade tree, chunky faceted puffy foliage clusters in two shades of bright green, simple thick brown trunk, cartoon low-poly game asset, smooth matte colors, flat bottom, no grass base
```

### 22. 街头复古路灯杆
- **文件命名建议**：`prop_lamp_pole.glb`
- **英文 Prompt**：
```text
Stylized low-poly 3D game prop of a chunky vintage city street lamp pole, dark slate-gray thick metal post with a warm glowing yellow lantern head and a short side crossbar arm, clean sturdy low-poly geometry with no thin fragile wires, matte colors, flat bottom, no base
```

### 23. 街头水果摊（可撞碎障碍）
- **文件命名建议**：`prop_fruit_stall.glb`
- **英文 Prompt**：
```text
Stylized low-poly 3D game prop of a vibrant street market fruit stall, simple wooden cart table topped with chunky green watermelons, bright yellow banana bunches, and orange mangoes, covered by a cheerful red-and-yellow striped umbrella canopy, clean low-poly cartoon shapes, matte colors, no base plate
```

### 24. 纸箱堆（可撞碎障碍）
- **文件命名建议**：`prop_cardboard_stack.glb`
- **英文 Prompt**：
```text
Stylized low-poly 3D game prop of a neat stacked pile of 4 chunky tan cardboard shipping boxes with simple packing tape strips, stylized low-poly cartoon shapes, matte colors, flat bottom, no base
```

### 25. 跨街彩旗 / 晾衣绳拱架（2层骑肩限高提示障碍）
- **文件命名建议**：`prop_clothesline.glb`
- **英文 Prompt**：
```text
Stylized low-poly 3D game prop of a festive overhead street arch made of two sturdy side wooden poles with a thick horizontal crossbar banner holding colorful triangular festival bunting flags and hanging cartoon shirts, wide clear opening underneath for vehicles to pass through, chunky low-poly geometry, bright matte colors, no ground base
```

### 26. 起点候车站台棚
- **文件命名建议**：`prop_station_start.glb`
- **英文 Prompt**：
```text
Stylized low-poly 3D game prop of a cheerful small city bus stop shelter, bright teal metal pillars supporting a slanted yellow corrugated roof, simple wooden bench underneath, retro round station sign pole on the side, chunky cartoon low-poly geometry, matte colors, flat bottom, no base
```

### 27. 终点彩门拱门
- **文件命名建议**：`prop_gate_finish.glb`
- **英文 Prompt**：
```text
Stylized low-poly 3D game prop of a celebratory racing finish line archway gate, chunky red-and-white checkered top banner supported by two bright blue pillars with festive yellow pennants on top, wide open center passage for trucks, clean cartoon low-poly style, matte colors, no base
```

---

## 🛠️ 生成完毕后的快速处理（Blender 3步走）

1. **角色模型（`char_commuter.glb`）**：
   - 检查骨骼层级，确认手指骨已被简并（若有细小手指骨直接在 Blender 里一键合并至手腕骨，避免矩阵开销）；
   - 检查 `Idle` / `Run` 动作是否正常播放，无骨骼翻转。
2. **载具模型（4 辆）**：
   - 选中车轮按 `P` -> `Separate by Selection` 分离为独立子网格，并重命名为 `wheel_f / wheel_r`（两轮）或 `wheel_fl / fr / rl / rr`（三/四轮）；
   - 将车轮的 Origin（原点）设为 Geometry Center（几何中心），以便代码驱动绕轴旋转。
3. **场景道具合并**：
   - 将模块五的 11 件道具放进同一工程，共用一张调色板材质，导出为单文件 `street_kit.glb`（勾选 Draco 压缩），供 Three.js `InstancedMesh` 一键合批加载。
