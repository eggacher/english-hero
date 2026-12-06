// 内容校验：地图 20x12、答案下标、可达性、题目 id 不重复/不丢失、boss 精灵尺寸
const fs = require("fs"), vm = require("vm");
function load(dir) {
  const ctx = { window: {} }; ctx.window = ctx; vm.createContext(ctx);
  for (const f of ["data.js", "maps.js"]) vm.runInContext(fs.readFileSync(dir + "/js/" + f, "utf8"), ctx);
  return ctx;
}
// 用法：node scripts/validate-data.js [旧版本目录]  —— 给了旧目录就额外检查老题目 id 一个不少（错题本靠它）
process.chdir(require("path").join(__dirname, ".."));
const cur = load("."), old = process.argv[2] ? load(require("path").resolve(process.argv[2])) : cur;
const { LESSONS, ZONES } = cur; let err = 0; const bad = (m) => { err++; console.log("ERR", m); };
const qid = (L) => Object.entries(L).flatMap(([lid, l]) => (l.qs || []).map((q) => [lid, q.t || "choice", q.q, (q.w || []).join(" ")].join("|")));
const oldIds = new Set(qid(old.LESSONS)), newIds = new Set(qid(LESSONS));
for (const id of oldIds) if (!newIds.has(id)) bad("old question id lost: " + id);
for (const k of Object.keys(old.LESSONS)) if (!LESSONS[k]) bad("old lesson lost " + k);
if (newIds.size !== qid(LESSONS).length) bad("duplicate question ids");
for (const [k, L] of Object.entries(LESSONS)) {
  if (!ZONES[L.zone]) bad(k + " zone");
  if (!L.card || !L.intro || !L.m) bad(k + " missing fields");
  if (L.boss) { L.pool.forEach((p) => LESSONS[p] || bad(k + " pool " + p)); continue; }
  for (const q of L.qs) {
    const t = q.t || "choice";
    if (t === "choice" && !(q.a >= 0 && q.a < q.o.length)) bad(k + " answer idx " + q.q);
    if (t === "choice" && new Set(q.o).size !== q.o.length) bad(k + " dup opts " + q.q);
    if (t === "spot" && !(q.a >= 0 && q.a < q.w.length && q.fix)) bad(k + " spot " + q.q);
    if (t === "order" && (q.x || []).some((x) => q.w.includes(x))) bad(k + " distractor dup " + q.q);
    if (!q.tip) bad(k + " no tip");
  }
}
for (const [z, Z] of Object.entries(ZONES)) {
  if (Z.map.length !== 12) bad(z + " rows");
  Z.map.forEach((r, i) => r.length === 20 || bad(`${z} row ${i} len ${r.length}`));
  const ent = (x, y) => Z.entities.find((e) => e.x === x && e.y === y);
  const blocked = (x, y) => { if (x < 0 || y < 0 || x >= 20 || y >= 12) return true; const e = ent(x, y); if (e) return e.type !== "obstacle"; return "TWh#c".includes(Z.map[y][x]); };
  for (const [from, p] of Object.entries(Z.arrive)) if (blocked(...p)) bad(`${z} arrive ${from} blocked`);
  const seen = new Set([Z.start.join()]), q = [Z.start];
  while (q.length) { const [x, y] = q.pop(); for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1]]) { const n = [x+dx, y+dy]; if (!blocked(...n) && !seen.has(n.join())) { seen.add(n.join()); q.push(n); } } }
  for (const e of Z.entities) {
    if (e.type === "lesson" || e.type === "boss") { if (!LESSONS[e.id] || LESSONS[e.id].zone !== z) bad(`${z} entity ${e.id}`); }
    if (e.type === "portal" && !ZONES[e.to]) bad("portal to " + e.to);
    if (e.type === "portal" && e.need && !LESSONS[e.need]) bad("portal need " + e.need);
    const near = [[1,0],[-1,0],[0,1],[0,-1]].some(([dx, dy]) => seen.has([e.x+dx, e.y+dy].join()));
    if (!near) bad(`${z} unreachable ${e.type} ${e.id || e.to}`);
    if (e.type === "portal" && ZONES[e.to] && !ZONES[e.to].arrive[z]) bad(`${e.to} lacks arrive.${z}`);
  }
  const lessonsHere = Object.keys(LESSONS).filter((k) => LESSONS[k].zone === z);
  for (const k of lessonsHere) if (!Z.entities.some((e) => e.id === k)) bad(`${k} not placed in ${z}`);
}
const sp = fs.readFileSync("js/sprites.js", "utf8"), owl = sp.match(/owl: \[([\s\S]*?)\]/)[1].match(/"[^"]*"/g);
owl.forEach((r, i) => r.length - 2 === 16 || bad("owl row " + i));
for (const k of Object.keys(LESSONS)) if (!new RegExp("\\b" + k + ": \\[").test(sp)) console.log("note: no icon", k);
console.log("lessons", Object.keys(LESSONS).length, "questions", newIds.size, "old ids kept", oldIds.size, "errors", err);
