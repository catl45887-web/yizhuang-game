# ASSET_USAGE —— 素材使用清单

生成方式：扫描 `src/*.mjs` / `index.html` 的路径引用 + `assets/manifest.json` 分组比对。
凡标「未使用」的素材仍在包内（源交付物完整保留），但运行时不会被加载。

## 1. 实际使用

### 场景背景 `assets/bg/`（经 `manifest.backgrounds` → `bgPaths()`，`stage.scene(name)` 分层叠加）
| 素材 | 使用处 |
|---|---|
| street_00_base / street_30_fg_awning / street_31_fg_step | 标题页、账簿、卷首与结尾的街面（`scene('street')`） |
| shop_00_base / shop_10_beyond_window / shop_30_foreground_counter | 衣庄店内：接单、POV 裁衣案的窗外与前景柜台 |
| dusk_00_base / dusk_10_beyond_window | 第一章试身（抬臂/过门/转身/灯下）黄昏内景 |
| stage_00_base / stage_30_fg_curtain_left / stage_31_fg_curtain_right / stage_50_fg_audience | 两章登台演出与第二章台口场景 |
| backstage_00_base / backstage_10_beyond_door / backstage_31_fg_curtain / backstage_32_fg_trunk | **未使用**（试身改用 dusk 场景，后台层保留备用） |

### 完整角色立绘 `assets/sprite/`（`stage.sprite(name, path)`，含落地阴影与 cross-fade）
| 素材 | 使用处 |
|---|---|
| axi_enter / axi_order / axi_greet / axi_inspect / axi_clue / axi_success | 阿喜：入场、递单、打招呼、验看、发现彩蛋、交付成功 |
| song_stand / song_walk / song_hold / song_raise / song_side / song_turn | 周师傅：站立、走位、捧衣、抬手、侧身、转身（ch1 试身与演出） |
| dancer_stand / dancer_lift / dancer_raise / dancer_spin / dancer_turn / dancer_rest | 天女：ch2 排练站位与四拍演出换姿 |

### 分层角色部件 `assets/char/`（song/dancer/helper 的 00–09 部件）
**未使用**。v6 改用整幅 sprite 方案（单图 + 阴影），分层 Rig 仅在 `stage.mjs` 作为 `kind:'rig'` 后备路径保留（`src/rig.mjs`）。绘制 v6 裁衣案上「纸样墨线图」时的造型参照来自这批部件。

### 裁衣案 `assets/bench/bench.webp`
POV 第一/第二工作台整幅底图（1672×941），六处热区按实测坐标叠在其上（`src/bench.mjs`）。

### 势点舞台 `assets/stage4/beat1–4.webp`
- ch2 排练：`silk.mjs` 的四层丝路底图与角度分拍；
- ch2 演出：`stage.backdrop('stage4/beatN.webp')` 四拍换景；
- beat2 另用作终局报纸剧照（`sheet.mjs`）；beat3 用作衣谱卡牌「梅兰芳与天女散花」。

### 布样缩略 `assets/swatch/`（`data.mjs` OPTIONS 的 `swatch` 字段 → 抽屉 `.pick`）
全部 24 张在用：fabric×3、cut×3、wings(sleeve)×3、dye×3、fasten×3、stitch×3（ch1）；silk×3、tie×3、weight×3、turn×3（ch2）。
例外：`measure.webp`、`stitch_a.webp` **未使用**（旧版量尺/针脚样张，被 stitch_edge/dense/cloud 取代）。

### 道具 `assets/prop/`
| 素材 | 使用处 |
|---|---|
| order.webp | 第一章接单「急帖」道具图（`showOrder`） |
| catalog.webp | 案上小样簿（布样热区的覆盖卡） |
| hat_plate.webp | 衣谱卡牌「展角幞头」图版 |
| robe_met.webp | 衣谱卡牌「大都会藏戏衣」图版 |
| turn_beats.webp | **未使用**（势点分拍改用 stage4 实图；数据注释仍提及） |
| pov_stage.webp / paper.webp / news_head.webp / newspaper.webp | **未使用**（旧版 POV 台口图/纸纹/报头/报纸候选；报纸最终用 paper/ 的裁切版） |

### 报纸 `assets/paper/`
- `newspaper_cut.webp`：终局整版报纸（1199×1312，透明毛边版）。版面叠层坐标按扫描件框线实测：标题框 26.9%–61.1% × 24.7%–44.1%，照片框 26.9%–61.1% × 45.9%–63.7%。
- `newspaper_full.webp`：**未使用**（同源黑边版，`newspaper_cut` 由其抠边而来）。

### 视频 `assets/video/`
| 素材 | 使用处 |
|---|---|
| opening.webm + opening-poster.webp | 卷首必看视频（无跳过；ended 为唯一出口；poster 兜底） |
| ending_best / ending_normal / ending_accident.webm + ending-poster.webp | 三种评级结局视频 |
| bridge_15s.webm | **未使用**（v4 章间过渡片，v6 以账簿转场衔接） |

### 字体 `assets/font/title.woff`
朝华（Zhaohua）美术字：标题屏 `h1`、各章标题、报纸 headline、结算/账簿大字（`--title`）。正文一律宋体系统栈。

## 2. 运行时未加载但保留的素材
`char/`（47 张分层部件）、`bg/backstage_*`（4 张）、`hand/`（4 张）、`prop/pov_stage|paper|news_head|newspaper|turn_beats`、`paper/newspaper_full.webp`、`swatch/measure|stitch_a.webp`、`video/bridge_15s.webm`。
保留原因：源交付完整；分层部件是后续扩展（如真手部 POV、更多姿态）的直接素材；`newspaper_full` 是裁切版的原始出处。

## 3. 引用方式说明
- 图片统一经 `src/assets.mjs` 的 `load/preload`（含解码与失败登记），路径一律相对 `assets/`。
- 视频/海报经 `src/media.mjs` 的 `MEDIA` 常量。
- 案上热区坐标与覆盖卡见 `src/data.mjs` 的 `SPOTS`（归一化坐标 + `unionBox` 多物件合并）。
