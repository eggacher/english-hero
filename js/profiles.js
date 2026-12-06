// 多用户存档：同一台设备上每个玩家一份独立进度
// - 玩家列表：localStorage english-hero-profiles-v1
// - 每个玩家的进度：english-hero-save-v1:<玩家 id>
// - 当前玩家：english-hero-active-v1
// 旧的单存档键 english-hero-save-v1 会在首次运行时自动迁移成「玩家 1」
window.Profiles = (() => {
  const LIST_KEY = "english-hero-profiles-v1";
  const ACTIVE_KEY = "english-hero-active-v1";
  const LEGACY_KEY = "english-hero-save-v1";
  const BACKUP_KEY = "english-hero-save-v1-legacy-backup";
  const SAVE_PREFIX = "english-hero-save-v1:";
  const APP_ID = "english-hero";

  const HAIR_COLORS = ["#3b2412", "#1f1b16", "#5a3a1a", "#8a5a2b", "#a33a2a", "#2b2b2b", "#4a2f1b", "#6b4a2b"];
  const CLOTH_COLORS = ["#d94848", "#3a6fd8", "#e0a526", "#4caf50", "#7e57c2", "#26c6da", "#ef6c9a", "#5c6bc0"];
  const PANT_COLORS = ["#2b3a67", "#2d2d44", "#4a3a5a", "#243044", "#3a2b44", "#5a3a1a"];
  const pickOne = (a) => a[Math.floor(Math.random() * a.length)];

  // 随机形象：性别决定可选发型/衣着范围，颜色全随机
  function randomAvatar(gender) {
    const g = gender === "girl" || gender === "boy" ? gender : Math.random() < 0.5 ? "girl" : "boy";
    const styles = g === "girl" ? ["bob", "long", "pony", "bun"] : ["short", "spiky", "bun"];
    const outfits = g === "girl" ? ["dress", "tee"] : ["tee"];
    return { gender: g, style: pickOne(styles), outfit: pickOne(outfits),
      h: pickOne(HAIR_COLORS), c: pickOne(CLOTH_COLORS), p: pickOne(PANT_COLORS) };
  }

  // 老存档只有 h/c/p 三个颜色，补齐默认值
  function normalizeAvatar(a) {
    if (!a) return randomAvatar();
    return {
      gender: a.gender === "girl" ? "girl" : "boy",
      style: a.style || "short",
      outfit: a.outfit || "tee",
      h: a.h || "#3b2412",
      c: a.c || "#d94848",
      p: a.p || "#2b3a67",
    };
  }

  const fresh = () => ({ done: {}, obstacles: {}, items: [], ended: false, mistakes: {}, mastered: 0 });

  const readJson = (key, fallback) => {
    try { const v = JSON.parse(localStorage.getItem(key)); return v == null ? fallback : v; } catch (e) { return fallback; }
  };
  const writeJson = (key, v) => localStorage.setItem(key, JSON.stringify(v));
  const uid = () => "p" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const clean = (s) => String(s || "").replace(/[\u0000-\u001f]/g, "").trim();

  let list = readJson(LIST_KEY, []);
  if (!Array.isArray(list)) list = [];
  list = list.map((p) => ({ ...p, avatar: normalizeAvatar(p.avatar) }));
  let activeId = localStorage.getItem(ACTIVE_KEY) || null;

  const persistList = () => writeJson(LIST_KEY, list);
  const get = (id) => list.find((p) => p.id === id) || null;
  const active = () => get(activeId);
  const all = () => list.slice();
  const saveKey = (id) => SAVE_PREFIX + id;

  function setActive(id) {
    activeId = id || null;
    if (activeId) localStorage.setItem(ACTIVE_KEY, activeId);
    else localStorage.removeItem(ACTIVE_KEY);
  }

  function create(name, avatar, save) {
    const p = {
      id: uid(),
      name: clean(name).slice(0, 8) || `玩家 ${list.length + 1}`,
      avatar: normalizeAvatar(avatar || randomAvatar()),
      created: Date.now(),
    };
    list.push(p);
    persistList();
    if (save) writeSave(p.id, save);
    return p;
  }

  function rename(id, name) {
    const p = get(id);
    if (!p) return;
    p.name = clean(name).slice(0, 8) || p.name;
    persistList();
  }

  function remove(id) {
    list = list.filter((p) => p.id !== id);
    persistList();
    localStorage.removeItem(saveKey(id));
    if (activeId === id) setActive(list[0] ? list[0].id : null);
  }

  function load(id) {
    const pid = id || activeId;
    const s = pid ? readJson(saveKey(pid), null) : null;
    return Object.assign(fresh(), s || {});
  }
  function writeSave(id, s) { localStorage.setItem(saveKey(id), JSON.stringify(s)); }
  function saveActive(s) { if (activeId) writeSave(activeId, s); }

  // 老版本只有一个存档键，首次运行迁移成第一个玩家
  function migrateLegacy() {
    const raw = localStorage.getItem(LEGACY_KEY);
    if (!raw || list.length) return;
    const legacy = readJson(LEGACY_KEY, null);
    localStorage.setItem(BACKUP_KEY, raw);
    const p = create("玩家 1", randomAvatar(), Object.assign(fresh(), legacy || {}));
    setActive(p.id);
    localStorage.removeItem(LEGACY_KEY);
  }

  function stats(id) {
    const s = load(id);
    const stars = Object.values(s.done || {}).reduce((a, b) => a + b, 0);
    return { stars, mistakes: Object.keys(s.mistakes || {}).length };
  }

  const stamp = () => {
    const d = new Date();
    const p2 = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}-${p2(d.getHours())}${p2(d.getMinutes())}`;
  };

  function exportData(id) {
    const p = get(id) || active();
    if (!p) return null;
    const safe = p.name.replace(/[\\/:*?"<>|\s]+/g, "_");
    return {
      filename: `english-hero-${safe}-${stamp()}.json`,
      text: JSON.stringify({
        app: APP_ID, version: 1, exportedAt: new Date().toISOString(),
        profile: { name: p.name, avatar: p.avatar }, save: load(p.id),
      }, null, 2),
    };
  }

  function importData(text) {
    let d;
    try { d = JSON.parse(text); } catch (e) { throw new Error("文件内容不是有效的 JSON"); }
    if (!d || d.app !== APP_ID || !d.save || typeof d.save !== "object") {
      throw new Error("这不是 English Hero 的存档文件");
    }
    return create((d.profile && d.profile.name) || "导入玩家", d.profile && d.profile.avatar,
      Object.assign(fresh(), d.save));
  }

  function drawAvatar(cv, avatar) {
    const ctx = cv.getContext("2d");
    const spr = Sprites.human(avatar || {});
    const scale = Math.max(1, Math.floor(cv.width / 16));
    const size = 16 * scale;
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.drawImage(spr, (cv.width - size) / 2, (cv.height - size) / 2, size, size);
  }

  // ---------------- 玩家选择界面 ----------------
  let el = null, onPick = null, editingId = null;

  function openPicker(cb) {
    onPick = cb || onPick;
    if (!el) {
      el = document.createElement("div");
      el.id = "profiles";
      el.addEventListener("click", onClick);
      el.addEventListener("keydown", onKey);
      document.body.appendChild(el);
    }
    editingId = null;
    renderPicker();
    el.classList.remove("hidden");
  }
  const closePicker = () => { if (el) el.classList.add("hidden"); };
  const isOpen = () => !!el && !el.classList.contains("hidden");

  function renderPicker() {
    const cards = list.map((p) => {
      const st = stats(p.id);
      const editing = editingId === p.id;
      const ava = `<canvas class="pf-ava" width="64" height="64" data-ava="${p.id}"></canvas>`;
      return `<div class="pf-card ${p.id === activeId ? "active" : ""}" data-id="${p.id}">
        ${ava}
        ${editing
          ? `<div class="pf-edit">
               <button class="pf-op" data-act="reroll" data-id="${p.id}">🎲 换形象</button>
               <button class="pf-op" data-act="gender" data-id="${p.id}">${p.avatar.gender === "girl" ? "♀ 女生" : "♂ 男生"}</button>
             </div>
             <input class="pf-name-input" data-input="${p.id}" value="${EH.esc(p.name)}" maxlength="8" />`
          : `<b class="pf-name">${EH.esc(p.name)}</b>`}
        <span class="pf-meta">★ ${st.stars} · 错题 ${st.mistakes}</span>
        <span class="pf-ops">
          <button class="pf-op" data-act="rename" data-id="${p.id}" title="改名">✎</button>
          <button class="pf-op" data-act="export" data-id="${p.id}" title="导出存档">⇪</button>
          <button class="pf-op" data-act="del" data-id="${p.id}" title="删除">✕</button>
        </span>
      </div>`;
    }).join("");

    el.innerHTML = `<div class="panel pf-panel">
      <div class="pf-head">
        <h2>谁在玩？</h2>
        <span class="pf-hint">选择自己的头像，进度互不影响</span>
      </div>
      <div class="pf-grid">
        ${cards}
        <button class="pf-card new" data-act="new"><span class="pf-plus">＋</span><b>新玩家</b></button>
      </div>
      <div class="pf-foot">
        <button class="btn small" data-act="import">导入存档</button>
        <input type="file" class="pf-file hidden" accept="application/json,.json" />
      </div>
    </div>`;

    list.forEach((p) => {
      const cv = el.querySelector(`canvas[data-ava="${p.id}"]`);
      if (cv) drawAvatar(cv, p.avatar);
    });
    const input = el.querySelector(".pf-name-input");
    if (input) { input.focus(); input.select(); }
  }

  function pick(id) {
    setActive(id);
    editingId = null;
    closePicker();
    if (onPick) onPick(id);
  }

  function onclick(ev) {
    const op = ev.target.closest("[data-act]");
    if (op) {
      ev.stopPropagation();
      const id = op.dataset.id;
      if (op.dataset.act === "new") {
        const p = create();
        editingId = p.id;
        renderPicker();
        return;
      }
      if (op.dataset.act === "rename") { editingId = id; renderPicker(); return; }
      if (op.dataset.act === "reroll" || op.dataset.act === "gender") {
        const p = get(id);
        const input = el.querySelector(".pf-name-input");
        if (input) rename(id, input.value);            // 先记住正在改的名字
        if (op.dataset.act === "gender") p.avatar = randomAvatar(p.avatar.gender === "girl" ? "boy" : "girl");
        else p.avatar = randomAvatar(p.avatar.gender);
        persistList();
        renderPicker();
        return;
      }
      if (op.dataset.act === "del") {
        EH.confirm(`删除「${get(id).name}」的进度？这个操作不能撤销。`).then((yes) => {
          if (!yes) return;
          remove(id);
          if (!list.length) {
            // 至少保留一个玩家，新建后直接进入改名
            const p = create();
            setActive(p.id);
            editingId = p.id;
          }
          renderPicker();
        });
        return;
      }
      if (op.dataset.act === "export") { exportTo(id); return; }
      if (op.dataset.act === "import") { importFrom(); return; }
      return;
    }
    const card = ev.target.closest(".pf-card[data-id]");
    if (card) pick(card.dataset.id);
  }
  const onClick = onclick;

  function onKey(ev) {
    if (!ev.target.matches(".pf-name-input")) return;
    if (ev.key === "Enter" || ev.key === "Escape") {
      ev.preventDefault();
      const id = ev.target.dataset.input;
      if (ev.key === "Enter") rename(id, ev.target.value);
      editingId = null;
      renderPicker();
    }
    ev.stopPropagation();
  }

  function exportTo(id) {
    const d = exportData(id);
    if (!d) return;
    if (window.EHNative && window.EHNative.exportText) { window.EHNative.exportText(d.filename, d.text); return; }
    const url = URL.createObjectURL(new Blob([d.text], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url; a.download = d.filename; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  function importFrom() {
    if (window.EHNative && window.EHNative.importText) { window.EHNative.importText(); return; }
    const input = el.querySelector(".pf-file");
    input.value = "";
    input.onchange = () => {
      const f = input.files && input.files[0];
      if (!f) return;
      const r = new FileReader();
      r.onload = () => importText(String(r.result));
      r.readAsText(f);
    };
    input.click();
  }

  function importText(text) {
    try {
      const p = importData(text);
      renderPicker();
      EH.toast(`已导入「${p.name}」的存档`);
      return p;
    } catch (e) {
      EH.toast("导入失败：" + e.message);
      return null;
    }
  }

  return { fresh, all, get, active, setActive, create, rename, remove, load, saveActive,
    stats, migrateLegacy, exportData, importData, exportTo, importText, drawAvatar,
    openPicker, closePicker, isOpen, renderPicker };
})();
