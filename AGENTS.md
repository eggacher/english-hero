# English Hero

Pixel RPG for learning English grammar (primary → middle school). Pure HTML/JS, no build, no deps.

- Run: open `index.html` directly in a browser (works from `file://`). `?unlock=1` unlocks all zones/bosses.
- Content lives in `js/data.js` (LESSONS, PREP_ITEMS); maps/entities in `js/maps.js` (20x12 tiles).
- Question types: `choice` (default), `order` (word blocks, `x` = distractors), `spot` (find wrong word), `place` (preposition scene).
- Validate data after edits: `node scripts/validate-data.js [旧版本目录]`（行长 20、答案下标、可达性、题目 id 唯一；给旧目录时检查老题目 id 一个不少）。
- 区域：语法村 → 词法森林 / 句法城堡 / 时光神殿 / 星辰高塔（村子西门，需 `temple_boss`；初中进阶 8 课 + `tower_boss` 12 题）。新增区域要同时改 main.js 的 `INDOOR`/`THEME`、背包 `zones` 列表、sprites.js 的 `ITEM_ART`。
- **升级不丢存档**：存档只按 key 累加（`save.done[课程id]`、`save.mistakes[题目id]`）。不要改已有课程 id、不要改已有题目的 `q` 文本/`w` 单词（会让错题本里的旧记录失效）；要改题就新增一题。APK 升级必须用同一个 release 密钥签名、`versionCode` 递增，然后覆盖安装（不要先卸载）。
- Debug handle in browser console: `__EH.fight("noun")`, `__EH.enterZone("castle")`, `__EH.save()`, `__EH.profiles`.
- 怪物/NPC/道具图标：`js/sprites.js` 的 `monster(m)`（Boss 用 `m.sprite`: dragon/sorcerer/hourglass）、`itemIcon(id)`（LESSONS 的 card 图标 + PREP_ITEMS，16×16 SVG 路径）；NPC 造型在 `js/npcs.js`（`gear` 装备叠画、`people` 发型/衣着/装备组合、`forms` 独立剪影，按地点 id 或课程 id 取值）。
- 角色形象（`js/sprites.js` 的 `human(look)`）：`look.style` 选发型（short/spiky/bob/long/pony/bun，见 `HAIR_STYLES` 坐标表），`look.outfit` 选衣着（tee/dress，见 `OUTFITS` 整行覆盖），`h/c/p` 分别是发色/衣服/裤子颜色。
- 多玩家存档（`js/profiles.js`）：一台设备上每个玩家一份进度。
  - `english-hero-profiles-v1` 玩家列表，`english-hero-active-v1` 当前玩家，`english-hero-save-v1:<玩家id>` 每人的进度。
  - 旧的 `english-hero-save-v1` 首次运行自动迁移成「玩家 1」，原始数据备份在 `english-hero-save-v1-legacy-backup`。
  - 启动时先弹「谁在玩？」选人；HUD 的「玩家」按钮可随时切换/改名/删除/导入导出。
  - 新建玩家会随机生成形象（`randomAvatar()`：性别 → 发型/衣着范围，颜色全随机）；编辑面板的「🎲 换形象」重掷、「♂/♀」切性别。
  - 游戏内主角形象取自当前玩家的 avatar（main.js 的 `syncHero()`），所以每个孩子长得不一样。
- 错题本 / spaced review: question id = `lesson|type|q|words` (set in main.js QINDEX). First-try wrong answers go to `save.mistakes` (box 0). Review correct → next box; intervals 10min/1d/3d/7d/14d; passing box 4 → `save.mastered++`. Only review battles advance boxes; any first-try wrong resets to box 0.

## Android APK（平板用）

- `android/` 是极简 WebView 外壳（Java，无 Kotlin/Capacitor）；网页资源由 `scripts/sync-web.sh` 复制进 `android/app/src/main/assets/www`，改了网页要重新构建。
- 构建：`./scripts/build-apk.sh`（debug）或 `./scripts/build-apk.sh release` → 产物 `dist/english-hero-release.apk`。
  - 需要 JDK 17（脚本会用 `~/.gradle/jdks` 里的）和 `~/.gradle/wrapper/dists` 里的 Gradle；AGP 9.2.1 / compileSdk 36 / minSdk 24 / targetSdk 34。
  - release 签名密钥：`~/.android/english-hero-release.keystore`。
  - **口令不进仓库**：存在 macOS 钥匙串（`security find-generic-password -a english-hero -s english-hero-keystore -w`），也可用 `EH_KS_PASS=... ./scripts/build-apk.sh release` 临时覆盖；构建期间才写 `android/keystore.properties`，结束就删（非 macOS 回落到 `~/.android/english-hero-keystore.pass`）。
  - 密钥 + 口令要一起加密备份：丢了就再也无法覆盖升级（只能卸载重装、存档全丢）。
- 页面用 `WebViewAssetLoader` 从 `https://appassets.androidplatform.net/assets/www/index.html` 加载，保证 localStorage 有正常源、不会被当临时数据清掉。
- 网页与原生之间的约定：`window.EHNative`（`platform/toast/speak/exportText/importText/ttsReady`）、`window.EHBack()`（返回键，返回 true = 已处理）、`window.EH_IMPORT(text)`（原生选完存档文件回调）。
- **WebView 里没有 `speechSynthesis`**：朗读走原生系统 TTS（`EHNative.speak`），浏览器里才走 `speechSynthesis`。
- 布局：`main.js` 的 `fit()` 按 HUD + 方向键实际高度算 `--w`；`@media (pointer: coarse)` 放大方向键，矮屏（手机横屏）自动收小。
- 平板全屏模式：触屏 + 横屏 + `innerWidth >= 900` 时 `fit()` 给 `body` 加 `stage-full`——棋盘铺满整屏，方向键/A 键用 `position: fixed` 浮在画面下层（半透明）；`state.mode !== "walk"`（对话/答题/背包）时再加 `controls-hidden` 淡出，避免遮挡。
- 图标：`python3 scripts/make-icons.py` 用 `sprites.js` 的主角像素画生成各密度 PNG + 自适应图标前景。
- 调试：debug 包可用 `adb forward tcp:9444 localabstract:webview_devtools_remote:<pid>` + `chrome://inspect` 连进 WebView。
