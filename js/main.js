(() => {
  const T = 16, COLS = 20, ROWS = 12;
  const cv = document.getElementById("screen"), ctx = cv.getContext("2d");
  ctx.imageSmoothingEnabled = false;
  const UNLOCK = new URLSearchParams(location.search).has("unlock");
  // ---------------- 存档（多玩家） ----------------
  // 每个玩家一份进度，见 js/profiles.js
  const fresh = () => Profiles.fresh();
  let save = Profiles.load();
  const persist = () => Profiles.saveActive(save);

  const state = { zone: "village", mode: "walk", t: 0 };
  const player = { tx: 9, ty: 6, fx: 9, fy: 6, dir: "down", moving: false, prog: 0 };
  // 主角形象 = 当前玩家的随机形象（见 js/profiles.js）
  const DEFAULT_HERO = { h: "#3b2412", c: "#d94848", p: "#2b3a67", style: "short", outfit: "tee" };
  let HERO = { ...DEFAULT_HERO };
  const syncHero = () => {
    const a = (Profiles.active() || {}).avatar;
    HERO = a ? { ...a } : { ...DEFAULT_HERO };
  };
  const zone = () => ZONES[state.zone];
  const tileAt = (x, y) => (zone().map[y] || "")[x] || "T";
  const entityAt = (x, y) => zone().entities.find((e) => e.x === x && e.y === y);
  const zoneLessons = (z) => Object.keys(LESSONS).filter((k) => LESSONS[k].zone === z && !LESSONS[k].boss);
  // ---------------- 错题本（间隔复习） ----------------
  // 莱特纳盒子：答错进 0 号盒；复习答对升一盒，间隔变长；通过最后一盒即“已掌握”
  const MIN = 60e3, DAY = 864e5;
  const INTERVALS = [10 * MIN, 1 * DAY, 3 * DAY, 7 * DAY, 14 * DAY];
  const QINDEX = {};
  for (const [lid, L] of Object.entries(LESSONS)) (L.qs || []).forEach((q) => {
    q._id = [lid, q.t || "choice", q.q, (q.w || []).join(" ")].join("|");
    q._lesson = lid;
    QINDEX[q._id] = q;
  });
  const mistakeList = () => Object.entries(save.mistakes).filter(([id]) => QINDEX[id]);
  const dueList = () => mistakeList().filter(([, m]) => m.due <= Date.now()).sort((a, b) => a[1].due - b[1].due);
  function recordAnswer(q, ok, first, picked, review) {
    if (!first || !q._id) return;
    const m = save.mistakes[q._id], now = Date.now();
    if (!ok) save.mistakes[q._id] = { box: 0, due: now + INTERVALS[0], wrong: ((m && m.wrong) || 0) + 1, picked: picked || "", last: now };
    else if (review && m) {
      m.box++;
      if (m.box >= INTERVALS.length) { delete save.mistakes[q._id]; save.mastered = (save.mastered || 0) + 1; }
      else m.due = now + INTERVALS[m.box];
    }
    persist(); hud();
  }
  function relTime(ts) {
    const d = ts - Date.now();
    if (d <= 0) return "现在就能复习";
    if (d < 60 * MIN) return `${Math.ceil(d / MIN)} 分钟后`;
    if (d < DAY) return `${Math.ceil(d / (60 * MIN))} 小时后`;
    return `${Math.round(d / DAY)} 天后`;
  }
  const REVIEW_MON = { title: "复习", m: { n: "遗忘幽灵", c: "#b39ddb", say: "它想偷走你学过的知识！把它们一个个答对，赶跑它！" } };
  function startReview() {
    const due = dueList();
    if (!due.length) {
      const all = mistakeList().sort((a, b) => a[1].due - b[1].due);
      return dialog(all.length
        ? ["现在没有需要复习的错题。", `下一道错题会在【${relTime(all[0][1].due)}】回来找你。隔一段时间再复习，记得更牢！`]
        : ["你的错题本是空的！", "闯关时答错的题会自动记到这里，过一段时间我会提醒你回来复习。"], { speaker: "复习精灵 Echo" });
    }
    const qs = due.slice(0, 10).map(([id]) => QINDEX[id]);
    let pass = 0, fail = 0;
    state.mode = "battle"; held.length = 0;
    Battle.start({ lesson: REVIEW_MON, qs, noHearts: true, review: true,
      onAnswer: (q, ok, first, picked) => { if (first) ok ? pass++ : fail++; recordAnswer(q, ok, first, picked, true); },
      onEnd: () => {
        state.mode = "walk";
        const lines = [`复习了 ${qs.length} 道题：一次答对 ${pass} 道，还需要加油 ${fail} 道。`];
        if (pass) lines.push("答对的题会隔更长的时间再来考你。连续通过 5 次复习，就算真正掌握啦！");
        if (fail) lines.push("答错的题回到第一格，10 分钟后再来复习一次吧。");
        const left = dueList().length;
        if (left) lines.push(`还有 ${left} 道题等着复习，可以再来一轮！`);
        lines.push(`已经彻底掌握的题：${save.mastered || 0} 道。`);
        dialog(lines, { speaker: "复习精灵 Echo" });
      } });
  }
  const portalOpen = (e) => UNLOCK || !e.need || !!save.done[e.need];

  function blocked(x, y) {
    if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return true;
    const e = entityAt(x, y);
    if (e) return e.type === "obstacle" ? !save.obstacles[e.id] : true;
    return "TWh#c".includes(tileAt(x, y));
  }

  // ---------------- 地图绘制 ----------------
  const THEME = {
    village: { g: "#6abe4f", g2: "#58a83f", path: "#d8b878", path2: "#c4a262", water: "#3b7dd8" },
    forest: { g: "#4f9e43", g2: "#408a36", path: "#c9a86a", path2: "#b39257", water: "#3a74c9" },
    castle: { g: "#b8b0a0", g2: "#a69e8e", path: "#a3262f", path2: "#d4a73a", wall: "#6d6d7a", wall2: "#55555f", water: "#3b7dd8" },
    temple: { g: "#3e3466", g2: "#463b73", path: "#6c4fc0", path2: "#a48cf0", wall: "#2a2148", wall2: "#1d1736", water: "#5a3fb0" },
    tower: { g: "#1c2a4a", g2: "#22325a", path: "#2f4f8f", path2: "#ffd54f", wall: "#121b33", wall2: "#0b1224", water: "#3949ab" },
  };
  const INDOOR = ["castle", "temple", "tower"];
  const hash = (x, y, i) => { let n = x * 374761393 + y * 668265263 + i * 2147483647; n = (n ^ (n >> 13)) * 1274126177; return (n ^ (n >> 16)) >>> 0; };
  const R = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); };

  function ground(px, py, tx, ty, th) {
    if (INDOOR.includes(state.zone)) {
      R(px, py, T, T, (tx + ty) % 2 ? th.g : th.g2);
      R(px, py, T, 1, "rgba(0,0,0,.08)"); R(px, py, 1, T, "rgba(0,0,0,.08)");
      if (state.zone === "temple" && hash(tx, ty, 9) % 5 === 0) R(px + (hash(tx, ty, 1) % 12) + 2, py + (hash(tx, ty, 2) % 12) + 2, 1, 1, "#a48cf0");
      if (state.zone === "tower" && hash(tx, ty, 9) % 4 === 0 && (Math.floor(state.t * 2) + hash(tx, ty, 3)) % 5) R(px + (hash(tx, ty, 1) % 12) + 2, py + (hash(tx, ty, 2) % 12) + 2, 1, 1, "#fff8c4");
      return;
    }
    R(px, py, T, T, th.g);
    for (let i = 0; i < 3; i++) { const n = hash(tx, ty, i); R(px + (n % 14) + 1, py + ((n >> 5) % 14) + 1, 1, 2, th.g2); }
  }

  function drawTile(ch, tx, ty) {
    const th = THEME[zone().theme], px = tx * T, py = ty * T, t = state.t;
    switch (ch) {
      case "=":
        if (INDOOR.includes(state.zone)) {
          R(px, py, T, T, th.path);
          const L = tileAt(tx - 1, ty) !== "=", Rr = tileAt(tx + 1, ty) !== "=";
          if (L) R(px + 1, py, 1, T, th.path2);
          if (Rr) R(px + T - 2, py, 1, T, th.path2);
          if ((state.zone === "temple" || state.zone === "tower") && (ty + Math.floor(t * 3)) % 4 === 0) R(px + 7, py + 7, 2, 2, th.path2);
        } else {
          R(px, py, T, T, th.path);
          for (let i = 0; i < 3; i++) { const n = hash(tx, ty, i + 5); R(px + (n % 14) + 1, py + ((n >> 5) % 14) + 1, 2, 1, th.path2); }
        }
        break;
      case "T":
        ground(px, py, tx, ty, th);
        R(px + 6, py + 10, 4, 6, "#6b4423");
        R(px + 2, py + 2, 12, 9, "#1f5e25"); R(px + 3, py + 1, 10, 11, "#1f5e25"); R(px + 1, py + 3, 14, 6, "#1f5e25");
        R(px + 3, py + 2, 10, 8, "#2f7d32"); R(px + 2, py + 4, 12, 4, "#2f7d32");
        R(px + 4, py + 3, 4, 2, "#4caf50"); R(px + 5, py + 5, 2, 1, "#4caf50");
        break;
      case "W": {
        R(px, py, T, T, th.water);
        const o = Math.floor(t * 4 + tx * 3) % 8;
        R(px + o, py + 4, 5, 1, "rgba(255,255,255,.45)"); R(px + ((o + 6) % 12), py + 11, 4, 1, "rgba(255,255,255,.35)");
        break;
      }
      case "h": {
        const top = tileAt(tx, ty - 1) !== "h", bottom = tileAt(tx, ty + 1) !== "h", left = tileAt(tx - 1, ty) !== "h";
        if (top) { R(px, py, T, T, "#b5473a"); for (let y = 3; y < T; y += 4) R(px, py + y, T, 1, "#8e3329"); R(px, py + T - 2, T, 2, "#6e261e"); }
        else { R(px, py, T, T, "#e8d4a8"); R(px, py + T - 1, T, 1, "#a68c5e");
          if (bottom && left) { R(px + 5, py + 4, 7, 12, "#6b4423"); R(px + 10, py + 10, 1, 1, "#ffd54f"); }
          else { R(px + 4, py + 4, 8, 7, "#5aa0d8"); R(px + 7, py + 4, 1, 7, "#e8d4a8"); R(px + 4, py + 7, 8, 1, "#e8d4a8"); } }
        break;
      }
      case "#":
        R(px, py, T, T, th.wall || "#6d6d7a");
        for (let y = 0; y < T; y += 4) { R(px, py + y, T, 1, th.wall2 || "#55555f"); R(px + ((y / 4) % 2 ? 4 : 11), py + y, 1, 4, th.wall2 || "#55555f"); }
        break;
      case "c":
        ground(px, py, tx, ty, th);
        R(px + 3, py + 13, 10, 3, "#8f8778"); R(px + 4, py + 1, 8, 13, "#e3dccb"); R(px + 4, py + 1, 2, 13, "#f6f1e4");
        R(px + 10, py + 1, 2, 13, "#b9b09d"); R(px + 3, py, 10, 2, "#cfc6b2");
        break;
      case "f":
        ground(px, py, tx, ty, th);
        R(px + 4, py + 5, 2, 2, "#ff5d8f"); R(px + 10, py + 9, 2, 2, "#ffd54f"); R(px + 7, py + 12, 2, 2, "#ffffff");
        R(px + 4, py + 7, 1, 2, "#2f7d32"); R(px + 10, py + 11, 1, 2, "#2f7d32");
        break;
      default: ground(px, py, tx, ty, th);
    }
  }

  // ---------------- 实体绘制 ----------------
  function drawEntity(e) {
    const px = e.x * T, py = e.y * T, t = state.t;
    const shadow = () => { ctx.fillStyle = "rgba(0,0,0,.25)"; ctx.fillRect(px + 3, py + 14, 10, 2); };
    if (e.type === "portal") {
      const open = portalOpen(e);
      for (let i = 0; i < 4; i++) {
        const s = 14 - i * 3, hue = open ? (t * 120 + i * 40) % 360 : 0;
        ctx.fillStyle = open ? `hsl(${hue},80%,${55 + i * 8}%)` : ["#555", "#666", "#777", "#888"][i];
        ctx.fillRect(px + (T - s) / 2, py + (T - s) / 2, s, s);
      }
      if (!open) { R(px + 5, py + 7, 6, 5, "#ffd54f"); R(px + 6, py + 4, 4, 1, "#ffd54f"); R(px + 6, py + 4, 1, 3, "#ffd54f"); R(px + 9, py + 4, 1, 3, "#ffd54f"); }
      return;
    }
    if (e.type === "obstacle") {
      const cleared = save.obstacles[e.id];
      if (e.kind === "fence" && !cleared) {
        R(px + 1, py + 3, 3, 13, "#8d5a2b"); R(px + 12, py + 3, 3, 13, "#8d5a2b");
        R(px, py + 6, T, 3, "#a86f3a"); R(px, py + 11, T, 3, "#a86f3a"); R(px, py + 6, T, 1, "#c98b4a");
      }
      if (e.kind === "bridge") {
        if (cleared) { for (let x = 0; x < T; x += 4) { R(px + x, py + 2, 3, 12, "#a86f3a"); R(px + x, py + 2, 3, 1, "#c98b4a"); } R(px, py + 1, T, 1, "#5e3a18"); R(px, py + 14, T, 1, "#5e3a18"); }
        else { R(px + 2, py + 5 + Math.round(Math.sin(t * 3)), 4, 3, "#a86f3a"); R(px + 10, py + 9 + Math.round(Math.sin(t * 3 + 1)), 4, 3, "#a86f3a"); }
      }
      if (e.kind === "cave") {
        if (cleared) { R(px + 2, py + 2, 12, 14, "#2b2b2b"); R(px + 2, py, 12, 3, "#6d6d6d"); }
        else { R(px + 1, py + 2, 14, 14, "#7d7d86"); R(px + 2, py + 1, 12, 2, "#9a9aa3"); R(px + 4, py + 5, 4, 1, "#55555c"); R(px + 7, py + 6, 1, 5, "#55555c"); R(px + 9, py + 10, 4, 1, "#55555c"); }
      }
      if (!cleared) { const b = Math.round(Math.sin(t * 5) * 1.5); R(px + 6, py - 8 + b, 4, 7, "#1a1423"); R(px + 7, py - 7 + b, 2, 3, "#ffd54f"); R(px + 7, py - 3 + b, 2, 1, "#ffd54f"); }
      return;
    }
    if (e.type === "boss") {
      const L = LESSONS[e.id], spr = Sprites.monster(L.m), done = save.done[e.id];
      const b = done ? 0 : Math.round(Math.sin(t * 2) * 2);
      ctx.fillStyle = "rgba(0,0,0,.3)"; ctx.fillRect(px - 4, py + 13, 24, 3);
      ctx.globalAlpha = done ? 0.35 : 1;
      ctx.drawImage(spr, px - 8, py + T - spr.height * 2 + b, 32, spr.height * 2);
      ctx.globalAlpha = 1;
      if (!done && !UNLOCK && zoneLessons(L.zone).some((k) => !save.done[k])) {
        ctx.strokeStyle = `rgba(160,120,255,${0.5 + Math.sin(t * 4) * 0.3})`; ctx.strokeRect(px - 9.5, py - 18.5, 34, 35);
      }
      return;
    }
    const look = e.type === "lesson" ? LESSONS[e.id].look : e.look;
    shadow();
    const b = Math.round(Math.sin(t * 2 + e.x) * 0.6);
    ctx.drawImage(NpcSprites.npc(e.id, look), px, py + b - 1);
    if (e.id === "echo" && dueList().length) {
      const bb = Math.round(Math.sin(t * 5) * 1.5);
      R(px + 3, py - 12 + bb, 10, 10, "#1a1423"); R(px + 4, py - 11 + bb, 8, 8, "#b39ddb");
      [[6, 1, 3, 1], [5, 2, 1, 1], [9, 2, 1, 2], [8, 4, 1, 1], [7, 5, 1, 1], [7, 7, 1, 1]].forEach(([x, y, w, hh]) => R(px + x, py - 11 + bb + y, w, hh, "#1a1423"));
    }
    if (e.type === "lesson") {
      const st = save.done[e.id], bb = Math.round(Math.sin(t * 5) * 1.5);
      if (st) { ctx.fillStyle = "#ffd54f"; ctx.font = "8px monospace"; ctx.fillText("★".repeat(st), px + 8 - st * 3.5, py - 2); }
      else { R(px + 6, py - 9 + bb, 4, 7, "#1a1423"); R(px + 7, py - 8 + bb, 2, 3, "#ffd54f"); R(px + 7, py - 4 + bb, 2, 1, "#ffd54f"); }
    }
  }

  function render() {
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) drawTile(tileAt(x, y), x, y);
    const list = zone().entities.map((e) => ({ y: e.y, f: () => drawEntity(e) }));
    list.push({ y: player.fy + 0.01, f: drawPlayer });
    list.sort((a, b) => a.y - b.y).forEach((o) => o.f());
  }

  function drawPlayer() {
    const px = Math.round(player.fx * T), py = Math.round(player.fy * T);
    ctx.fillStyle = "rgba(0,0,0,.25)"; ctx.fillRect(px + 3, py + 14, 10, 2);
    const bob = player.moving && Math.floor(player.prog * 2) % 2 ? -1 : 0;
    const spr = Sprites.human(HERO, player.dir === "up");
    if (player.dir === "left") { ctx.save(); ctx.scale(-1, 1); ctx.drawImage(spr, -px - T, py + bob - 1); ctx.restore(); }
    else ctx.drawImage(spr, px, py + bob - 1);
  }

  // ---------------- 移动 ----------------
  const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
  const held = [];
  function tryMove(d) {
    player.dir = d;
    const nx = player.tx + DIRS[d][0], ny = player.ty + DIRS[d][1];
    const e = entityAt(nx, ny);
    if (e && e.type === "portal") return usePortal(e);
    if (blocked(nx, ny)) return;
    player.moving = true; player.prog = 0; player.nx = nx; player.ny = ny;
  }
  function update(dt) {
    if (player.moving) {
      player.prog += dt * 5;
      if (player.prog >= 1) { player.moving = false; player.tx = player.nx; player.ty = player.ny; player.prog = 0; }
    }
    if (!player.moving && state.mode === "walk" && held.length) tryMove(held[held.length - 1]);
    const p = player.moving ? player.prog : 0;
    player.fx = player.tx + (player.moving ? (player.nx - player.tx) * p : 0);
    player.fy = player.ty + (player.moving ? (player.ny - player.ty) * p : 0);
  }

  function enterZone(id, from) {
    state.zone = id;
    const z = ZONES[id], pos = (from && z.arrive[from]) || z.start;
    player.tx = pos[0]; player.ty = pos[1]; player.moving = false; player.dir = "down";
    held.length = 0;
    hud();
    const b = document.getElementById("banner");
    b.textContent = z.name; b.classList.remove("show"); void b.offsetWidth; b.classList.add("show");
  }
  function usePortal(e) {
    if (!portalOpen(e)) {
      EH.sfx("bump");
      return dialog([`通往【${e.label}】的传送门被一股力量封印着……`, `需要先打败【${LESSONS[e.need].npc}】才能解开封印。`], { speaker: "传送门" });
    }
    EH.sfx("portal");
    enterZone(e.to, state.zone);
  }

  // ---------------- 交互 ----------------
  function interact() {
    const [dx, dy] = DIRS[player.dir];
    let e = entityAt(player.tx + dx, player.ty + dy);
    if (!e || e.type === "portal") e = Object.values(DIRS).map(([a, b]) => entityAt(player.tx + a, player.ty + b)).find((x) => x && x.type !== "portal");
    if (!e) return;
    if (e.type === "talk") return talk(e);
    if (e.type === "lesson" || e.type === "boss") return talkLesson(e.id);
    if (e.type === "obstacle" && !save.obstacles[e.id]) return useItem(e);
  }

  const allBosses = () => ["forest_boss", "castle_boss", "temple_boss"].every((k) => save.done[k]);
  function talk(e) {
    if (e.id === "echo") {
      const n = dueList().length, total = mistakeList().length;
      return dialog([...e.lines, total ? `你的错题本里有 ${total} 道题，其中 ${n} 道现在该复习了。` : "你的错题本现在是空的，继续闯关吧！"], {
        speaker: e.name, choices: [{ t: n ? `开始复习（${n} 题）` : "开始复习", f: startReview }, { t: "看看错题本", f: () => openBag(true) }, { t: "下次再说", f: () => {} }] });
    }
    if (e.id === "guide" && save.done.tower_boss) return dialog([
      "星辰高塔也亮起来了！乱码魔的最后一缕残影，被你彻底赶跑了。",
      "单词、句子、时态，再加上高塔里的八种高级魔法——初中英语语法的主干，你都走过一遍了。",
      `你一共获得了 ${totalStars()} / ${maxStars()} 颗星。别忘了常去找复习精灵 Echo，学过的才能一直记住！`,
      "我宣布：你是语法王国的——【星辰英雄 Star Hero】！",
    ], { speaker: e.name });
    if (e.id === "guide" && allBosses()) return dialog([
      "英雄，你回来了！整个王国都听说了你的故事！",
      "你认识了八种词性，搭出了七种句子，还让时间重新流动。",
      `你一共获得了 ${totalStars()} / ${maxStars()} 颗星。还没满星的关卡，随时可以回去再挑战！`,
      "我宣布：你就是语法王国的——【English Hero】！",
      "不过……最近村子【西边】出现了一座【星辰高塔】，夜里总闪着奇怪的光。",
      "听说乱码魔最后一缕残影逃进了塔里。顺着村里的大路一直往西走，就能看到传送门。去看看吧！",
    ], { speaker: e.name });
    dialog(e.lines, { speaker: e.name });
  }

  function talkLesson(id) {
    const L = LESSONS[id], done = save.done[id];
    if (L.boss && !UNLOCK) {
      const missing = zoneLessons(L.zone).filter((k) => !save.done[k]);
      if (missing.length) return dialog([`${L.npc}被一层紫色结界保护着……`, `还需要先完成：${missing.map((k) => "【" + LESSONS[k].title + "】").join("、")}`], { speaker: "结界" });
    }
    const go = { t: done ? "再次挑战" : "开始挑战！", f: () => fight(id) };
    const later = { t: "等会儿再来", f: () => {} };
    if (done) return dialog([`又见面了！你在这里拿到了 ${"★".repeat(done)}。`, "要再听一遍讲解，还是直接再挑战一次？"], {
      speaker: L.npc, choices: [{ t: "再听讲解", f: () => dialog(L.intro, { speaker: L.npc, choices: [go, later] }) }, go, later] });
    dialog(L.intro, { speaker: L.npc, choices: [go, later] });
  }

  function fight(id) {
    const L = LESSONS[id];
    const qs = L.boss ? EH.shuffle(L.pool.flatMap((p) => LESSONS[p].qs)).slice(0, L.count) : L.qs;
    state.mode = "battle"; held.length = 0;
    Battle.start({ lesson: L, qs, hearts: L.boss ? 4 : 3,
      onAnswer: (q, ok, first, picked) => recordAnswer(q, ok, first, picked, false),
      onEnd: (r) => {
      state.mode = "walk";
      if (r.win) reward(id, r.stars); else if (r.retry) fight(id);
    } });
  }

  function reward(id, stars) {
    const L = LESSONS[id], first = !save.done[id];
    save.done[id] = Math.max(save.done[id] || 0, stars);
    const lines = [`太棒了！你获得了 ${"★".repeat(stars)}！`];
    if (first) lines.push(`获得知识卡【${L.card.n}】！打开背包可以随时复习。`);
    if (first && L.items) {
      L.items.forEach((it) => save.items.includes(it) || save.items.push(it));
      lines.push(`获得介词道具：${L.items.map((k) => PREP_ITEMS[k].n).join("、")}！`, "森林深处的栅栏、小河和巨石，正需要这些道具。");
    }
    if (first && L.win) lines.push(...L.win);
    if (!first && stars < 3) lines.push("还差一点就满星了，下次一定可以！");
    persist(); hud();
    if (first) EH.sfx("item");
    dialog(lines, { speaker: L.boss ? "旁白" : L.npc, onDone: () => {
      if (allBosses() && !save.ended) { save.ended = true; persist(); dialog(["乱码魔被彻底打败了！语法王国恢复了和平。", "回到【语法村】和村长说说话吧！"], { speaker: "旁白" }); }
    } });
  }

  function useItem(e) {
    if (!save.items.length) return dialog([e.desc, "你翻了翻背包……里面还没有能用的道具。", "也许该先去找【道具屋老板 Pip】学习介词？"], { speaker: "旁白" });
    dialog([e.desc, e.q], { speaker: "障碍", choices: save.items.map((k) => ({ t: k.replace("_", " "), f: () => {
      if (k === e.a) { save.obstacles[e.id] = true; persist(); EH.sfx("item"); EH.speak(e.q.replace(/（.*）/, "").replace("___", k)); dialog([e.ok], { speaker: "旁白" }); }
      else { EH.sfx("bad"); dialog([`你用了「${k.replace("_", " ")}」……好像不太对。`, `提示：${e.hint}`], { speaker: "旁白" }); }
    } })) });
  }

  // ---------------- 对话框 ----------------
  const dEl = document.getElementById("dialog");
  const D = {};
  function dialog(lines, opts = {}) {
    Object.assign(D, { lines, i: 0, speaker: opts.speaker || "", choices: opts.choices, onDone: opts.onDone, typing: false });
    state.mode = "dialog"; held.length = 0;
    dEl.classList.remove("hidden");
    showLine();
  }
  function showLine() {
    const text = D.lines[D.i];
    dEl.innerHTML = `${D.speaker ? `<div class="d-speaker">${EH.esc(D.speaker)}</div>` : ""}<div class="d-text"></div><div class="d-choices"></div><div class="d-next">▼</div>`;
    const tEl = dEl.querySelector(".d-text");
    let n = 0; D.typing = true;
    clearInterval(D.timer);
    D.timer = setInterval(() => {
      n += 1; tEl.textContent = text.slice(0, n);
      if (n % 3 === 0) EH.sfx("talk");
      if (n >= text.length) endType();
    }, 22);
    D.finish = () => { clearInterval(D.timer); tEl.innerHTML = EH.fmt(text); D.typing = false; showChoices(); };
    function endType() { D.finish(); }
  }
  function showChoices() {
    const last = D.i === D.lines.length - 1;
    dEl.querySelector(".d-next").style.visibility = last && D.choices ? "hidden" : "visible";
    if (!last || !D.choices) return;
    const box = dEl.querySelector(".d-choices");
    D.choices.forEach((c, i) => {
      const b = document.createElement("button");
      b.className = "btn"; b.innerHTML = `<em>${i + 1}</em> ${EH.esc(c.t)}`;
      b.onclick = (ev) => { ev.stopPropagation(); pick(i); };
      box.appendChild(b);
    });
  }
  function pick(i) { const c = D.choices[i]; closeDialog(); c.f(); }
  function closeDialog() { clearInterval(D.timer); dEl.classList.add("hidden"); state.mode = "walk"; }
  function advance() {
    if (D.typing) return D.finish();
    if (D.i < D.lines.length - 1) { D.i++; return showLine(); }
    if (D.choices) return;
    closeDialog();
    if (D.onDone) { const f = D.onDone; D.onDone = null; f(); }
  }
  dEl.addEventListener("click", advance);

  // ---------------- 背包 ----------------
  const bag = document.getElementById("bag");
  function mistakeHtml() {
    const list = mistakeList().sort((a, b) => a[1].due - b[1].due), n = dueList().length;
    let html = `<div class="mk-sum">待复习 <b>${n}</b> 题 · 错题本共 <b>${list.length}</b> 题 · 已掌握 <b>${save.mastered || 0}</b> 题
      ${n ? `<button class="btn small primary" data-act="review">开始复习</button>` : ""}</div>`;
    if (!list.length) return html + `<div class="mk-empty">还没有错题。闯关时第一次答错的题会自动记到这里。</div>`;
    html += `<div class="mk-list">`;
    for (const [id, m] of list) {
      const q = QINDEX[id], due = m.due <= Date.now();
      const dots = INTERVALS.map((_, i) => `<i class="${i < m.box ? "on" : ""}"></i>`).join("");
      html += `<div class="mk ${due ? "due" : ""}">
        <div class="mk-top"><span class="mk-tag">${EH.esc(LESSONS[q._lesson].title)}</span><span class="mk-dots" title="复习进度">${dots}</span>
          <span class="mk-time">${due ? "该复习了！" : relTime(m.due)}</span></div>
        <div class="mk-q">${EH.fmt(q.q)}</div>
        <div class="mk-a">正确答案：<b>${EH.esc(Battle.answerText(q))}</b>${m.picked ? `　<s>你选过：${EH.esc(m.picked)}</s>` : ""}　<small>错过 ${m.wrong} 次</small></div>
        ${q.tip ? `<div class="mk-tip">${EH.fmt(q.tip)}</div>` : ""}
      </div>`;
    }
    return html + `</div>`;
  }
  function openBag(mistakesOnly) {
    state.mode = "bag"; held.length = 0;
    const zones = [["forest", "词法森林"], ["castle", "句法城堡"], ["temple", "时光神殿"], ["tower", "星辰高塔"]];
    let html = `<div class="panel bag-panel"><div class="bag-head"><b>背包 · 语法图鉴</b><button class="btn" data-act="close">关闭 ✕</button></div><div class="bag-scroll">`;
    html += `<h3 id="mk-head">错题本</h3>${mistakeHtml()}`;
    for (const [z, name] of zones) {
      html += `<h3>${name}</h3><div class="cards">`;
      for (const k of Object.keys(LESSONS).filter((k) => LESSONS[k].zone === z)) {
        const L = LESSONS[k], st = save.done[k];
        html += st ? `<button class="card ${L.boss ? "boss" : ""}" data-card="${k}"><b class="reward-name">${Sprites.itemIcon(k)}${EH.esc(L.card.n)}</b><small>${EH.esc(L.title)}</small><span class="stars">${"★".repeat(st)}</span></button>`
          : `<div class="card locked"><b>？？？</b><small>${EH.esc(L.title)}</small></div>`;
      }
      html += `</div>`;
    }
    html += `<h3>介词道具</h3><div class="cards">`;
    for (const k of Object.keys(PREP_ITEMS)) html += save.items.includes(k)
      ? `<button class="card item" data-item="${k}">${Sprites.itemIcon(k)}<b>${EH.esc(PREP_ITEMS[k].n)}</b></button>` : `<div class="card locked"><b>？？？</b></div>`;
    html += `</div><div class="bag-foot">总星数：★ ${totalStars()} / ${maxStars()}　<button class="btn small" data-act="reset">重新开始游戏</button></div></div><div class="bag-detail hidden"></div></div>`;
    bag.innerHTML = html;
    bag.classList.remove("hidden");
    if (mistakesOnly === true) bag.querySelector(".bag-scroll").scrollTop = 0;
  }
  function closeBag() { bag.classList.add("hidden"); state.mode = "walk"; }
  bag.addEventListener("click", (ev) => {
    const t = ev.target.closest("[data-act],[data-card],[data-item]");
    const det = bag.querySelector(".bag-detail");
    if (!t) return;
    if (t.dataset.act === "close") return closeBag();
    if (t.dataset.act === "review") { closeBag(); return startReview(); }
    if (t.dataset.act === "back") return det.classList.add("hidden");
    if (t.dataset.act === "reset") {
      EH.confirm("确定要清空这个玩家的所有进度，从头开始吗？").then((yes) => {
        if (!yes) return;
        save = fresh(); persist(); closeBag(); enterZone("village"); hud();
      });
      return;
    }
    const title = t.dataset.card ? LESSONS[t.dataset.card].card.n : PREP_ITEMS[t.dataset.item].n;
    const body = t.dataset.card ? LESSONS[t.dataset.card].card.d : PREP_ITEMS[t.dataset.item].d;
    det.innerHTML = `<h3>${Sprites.itemIcon(t.dataset.card || t.dataset.item)}${EH.esc(title)}</h3><div class="card-body">${EH.fmt(body)}</div><button class="btn primary" data-act="back">返回</button>`;
    det.classList.remove("hidden");
  });

  // ---------------- HUD ----------------
  // 系统没装英文语音引擎时，把朗读按钮标成不可用，别让孩子以为是坏了
  let ttsReady = !window.EHNative || !window.EHNative.ttsReady || window.EHNative.ttsReady();
  if (window.EHNative && !ttsReady) {
    const timer = setInterval(() => {
      if (window.EHNative.ttsReady && window.EHNative.ttsReady()) { ttsReady = true; clearInterval(timer); hud(); }
    }, 1500);
    setTimeout(() => clearInterval(timer), 15000);
  }
  const totalStars = () => Object.values(save.done).reduce((a, b) => a + b, 0);
  const maxStars = () => Object.keys(LESSONS).length * 3;
  function hud() {
    document.getElementById("hud-zone").textContent = zone().name;
    document.getElementById("hud-stars").textContent = `★ ${totalStars()} / ${maxStars()}`;
    const n = dueList().length, rb = document.getElementById("btn-review");
    rb.textContent = n ? `复习 (${n})` : "复习";
    rb.classList.toggle("due", n > 0);
    document.getElementById("btn-sound").textContent = EH.settings.sound ? "音效：开" : "音效：关";
    const ttsBtn = document.getElementById("btn-tts");
    ttsBtn.textContent = ttsReady ? (EH.settings.tts ? "朗读：开" : "朗读：关") : "朗读：无";
    ttsBtn.disabled = !ttsReady;
    ttsBtn.style.opacity = ttsReady ? "" : ".45";
    const me = Profiles.active();
    document.getElementById("btn-player").textContent = me ? me.name : "玩家";
  }
  document.getElementById("btn-review").onclick = () => state.mode === "walk" && startReview();
  setInterval(hud, 20e3);
  document.getElementById("btn-bag").onclick = () => state.mode === "walk" && openBag();
  document.getElementById("btn-player").onclick = () => state.mode === "walk" && Profiles.openPicker(startPlaying);
  document.getElementById("btn-sound").onclick = () => { EH.settings.sound = !EH.settings.sound; EH.saveSettings(); hud(); };
  document.getElementById("btn-tts").onclick = () => { if (!ttsReady) return; EH.settings.tts = !EH.settings.tts; EH.saveSettings(); hud(); };

  // ---------------- 输入 ----------------
  const KEYS = { ArrowUp: "up", KeyW: "up", ArrowDown: "down", KeyS: "down", ArrowLeft: "left", KeyA: "left", ArrowRight: "right", KeyD: "right" };
  const press = (d) => { if (!held.includes(d)) held.push(d); };
  const release = (d) => { const i = held.indexOf(d); if (i >= 0) held.splice(i, 1); };
  function action() {
    if (state.mode === "walk") interact();
    else if (state.mode === "dialog") advance();
  }
  addEventListener("keydown", (e) => {
    if (state.mode === "battle") return Battle.key(e);
    if (state.mode === "bag") { if (e.code === "Escape" || e.code === "KeyB") closeBag(); return; }
    if (KEYS[e.code]) { e.preventDefault(); if (state.mode === "walk") press(KEYS[e.code]); return; }
    if (e.code === "Space" || e.code === "Enter") { e.preventDefault(); if (!e.repeat) action(); return; }
    if (state.mode === "dialog" && /^Digit[1-9]$/.test(e.code) && D.choices && !D.typing && D.i === D.lines.length - 1) {
      const i = +e.code.slice(5) - 1; if (D.choices[i]) pick(i);
    }
    if (e.code === "KeyB" && state.mode === "walk") openBag();
  });
  addEventListener("keyup", (e) => KEYS[e.code] && release(KEYS[e.code]));
  addEventListener("blur", () => (held.length = 0));
  document.getElementById("btn-a").addEventListener("pointerdown", (e) => { e.preventDefault(); action(); });

  // ---------------- 虚拟摇杆 ----------------
  // 游戏是格子移动，模拟输入只取「一个方向」；斜推时保留当前方向避免抖动
  const stickEl = document.getElementById("stick");
  const stickKnob = stickEl && stickEl.querySelector(".stick-knob");
  let stickDir = null, stickId = null;
  function setStickDir(d) {
    if (d === stickDir) return;
    if (stickDir) release(stickDir);
    stickDir = d;
    if (d) press(d);
  }
  function stickMove(ev) {
    const r = stickEl.getBoundingClientRect();
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    const max = r.width / 2 - 6, dead = r.width * 0.13;
    let dx = ev.clientX - cx, dy = ev.clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > max) { dx *= max / dist; dy *= max / dist; }
    stickKnob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
    if (state.mode !== "walk" || dist < dead) { setStickDir(null); return; }
    const ax = Math.abs(dx), ay = Math.abs(dy);
    let d = ax > ay ? (dx > 0 ? "right" : "left") : (dy > 0 ? "down" : "up");
    if (stickDir === "left" || stickDir === "right") { if (ax >= ay * 0.9) d = stickDir; }
    else if (stickDir === "up" || stickDir === "down") { if (ay >= ax * 0.9) d = stickDir; }
    setStickDir(d);
  }
  function stickEnd(ev) {
    if (ev && stickId !== null && ev.pointerId !== stickId) return;
    stickId = null;
    setStickDir(null);
    stickKnob.style.transform = "translate(-50%, -50%)";
    stickEl.classList.remove("active");
  }
  if (stickEl) {
    stickEl.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      stickId = e.pointerId;
      try { stickEl.setPointerCapture(stickId); } catch (err) { /* 不支持就算了 */ }
      stickEl.classList.add("active");
      stickMove(e);
    });
    stickEl.addEventListener("pointermove", (e) => { if (stickId !== null && e.pointerId === stickId) stickMove(e); });
    ["pointerup", "pointercancel", "lostpointercapture"].forEach((t) => stickEl.addEventListener(t, stickEnd));
  }

  // ---------------- 屏幕适配（APK / 平板） ----------------
  // 画布按可用高度缩放，并尽量用整数倍，保证像素画不被拉糊
  const NATIVE = !!window.EHNative;
  if (NATIVE) {
    document.body.classList.add("native");
    document.addEventListener("contextmenu", (e) => e.preventDefault());
  }
  function fit() {
    // 平板/大横屏：棋盘铺满屏幕，方向键浮在画面上（main.js 里靠这个 class 控制样式）
    const overlay = matchMedia("(pointer: coarse)").matches && innerWidth >= 900 && innerWidth > innerHeight;
    document.body.classList.toggle("stage-full", overlay);
    const hud = document.getElementById("hud").offsetHeight;
    const pad = overlay ? 0 : document.getElementById("pad").offsetHeight;
    const chrome = overlay ? hud + 4 : hud + pad + 2 * 8 + 16;   // gap + padding
    const availH = innerHeight - chrome;
    const availW = innerWidth - (overlay ? 0 : 16);
    // 尽量把棋盘铺满（pixelated 缩放即使不是整数倍也不会糊）
    const scale = Math.max(0.6, Math.min(availH, availW / (320 / 192)) / 192);
    const w = Math.min(availW, 320 * scale);
    document.documentElement.style.setProperty("--w", w + "px");
    syncControls();
  }

  // 对话/答题/背包时把浮在外面的方向键淡出，不挡内容
  let controlsHidden = null;
  function syncControls() {
    const hide = document.body.classList.contains("stage-full") && state.mode !== "walk";
    if (hide === controlsHidden) return;
    controlsHidden = hide;
    document.body.classList.toggle("controls-hidden", hide);
  }
  addEventListener("resize", fit);
  addEventListener("orientationchange", () => setTimeout(fit, 150));
  fit();
  // APK 返回键：先交给页面处理，返回 true 表示已消化
  window.EHBack = () => {
    if (Profiles.isOpen()) return true;          // 选人界面：别让返回键退游戏
    if (state.mode === "bag") { closeBag(); return true; }
    if (state.mode === "dialog") { advance(); return true; }
    if (state.mode === "battle") { if (NATIVE) EH.toast("先答完这一题吧"); return true; }
    return false;
  };

  // ---------------- 主循环 ----------------
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    state.t += dt; update(dt); render(); syncControls();
    requestAnimationFrame(frame);
  }
  // ---------------- 启动：先选玩家 ----------------
  function startPlaying(id) {
    Profiles.setActive(id);
    Profiles.closePicker();
    syncHero();
    save = Profiles.load();
    state.mode = "walk";
    dEl.classList.add("hidden");
    clearInterval(D.timer);
    bag.classList.add("hidden");
    enterZone("village");
    hud();
    if (!Object.keys(save.done).length) setTimeout(() => talk(ZONES.village.entities.find((e) => e.id === "guide")), 600);
  }

  enterZone("village");
  requestAnimationFrame(frame);

  Profiles.migrateLegacy();                       // 老存档 -> 玩家 1
  if (!Profiles.active() && Profiles.all().length) Profiles.setActive(Profiles.all()[0].id);
  save = Profiles.load();
  syncHero();
  hud();
  Profiles.openPicker(startPlaying);              // 一台设备多个孩子，每次先选人

  // 从 APK 原生文件选择器回来的存档内容
  window.EH_IMPORT = (text) => {
    const p = Profiles.importText(text);
    if (p) Profiles.openPicker(startPlaying);   // 导入完直接让玩家挑人
    return !!p;
  };

  window.__EH = { state, player, save: () => save, dialog, fight, enterZone, profiles: Profiles, startPlaying };
})();
