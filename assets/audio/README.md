# 音频接入说明（BGM / 音效 / 剧情配音）

把做好的 `.mp3` / `.wav` / `.ogg` 文件放进对应目录，再在 `audio-config.json` 里填上相对路径，刷新页面即可生效（未配置的项目会自动用内置合成音兜底，不报错）。

## 1. 四首场景 BGM（推荐放入 `assets/audio/bgm/`）
在 `audio-config.json` 的 `"bgm"` 中填写：
- `"street": "bgm/street.mp3"` — 标题屏、账簿、终局报纸（冷清冬日胡同）
- `"shop": "bgm/shop.mp3"` — 衣庄对话、裁衣案、试身（暖灯匠心）
- `"tense": "bgm/tense.mp3"` — 第二章排练、势点拖拽（紧绷悬疑）
- `"stage": "bgm/stage.mp3"` — 登台演出（戏台高潮）

切换场景时会自动做 2.4 秒平滑淡入淡出；播放视频或暂停时会自动压低音量（`duckVolume`）。

## 2. 交互音效（推荐放入 `assets/audio/sfx/`）
在 `"sfx"` 中按需替换：
`tap`（点击）、`page`（翻页/展帖）、`stamp`（盖章/接单）、`gong`（开锣）、`drum`（鼓点）、`wood`（木鱼/拍板）、`silk`（甩绸）、`ok`（通过）、`fail`（返工）、`coin`（彩蛋）。

## 3. 剧情配音（推荐放入 `assets/audio/voice/`）
在 `"voice"` 中按台词内容（或 `"角色名:台词"`）映射语音文件，例如：
```json
"voice": {
  "阿喜:前门广和楼的急帖，酉时开锣，周师傅这身宋官衣还没改妥。": "voice/ch1_01.mp3"
}
```
播放配音时会自动压低 BGM，玩家点下一句会自动切停上一句，并同步受右上角静音按钮控制。
