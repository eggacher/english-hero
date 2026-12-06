// 挑战（战斗）系统：答对 = 攻击怪物，答错 = 失去一颗心，错题会排到队尾再出现
window.Battle = (() => {
  const root = document.getElementById("battle");
  let S = null;

  const PLACES = {
    in: { x: 60, y: 43, label: "in the basket" },
    on: { x: 100, y: 30, label: "on the box" },
    between: { x: 80, y: 46, label: "between the basket and the box" },
    under: { x: 80, y: 76, label: "under the table" },
    next_to: { x: 24, y: 76, label: "next to the table" },
    above: { x: 80, y: 14, label: "above the table" },
  };

  const h = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const $ = (s) => root.querySelector(s);

  function start(opts) {
    S = { ...opts, queue: opts.qs.slice(), hp: opts.qs.length, max: opts.qs.length,
      hearts: opts.hearts || 3, maxHearts: opts.hearts || 3, phase: "q", keys: [], tried: new Set() };
    root.innerHTML = `<div class="panel battle-panel">
      <div class="b-top">
        <canvas class="b-mon" width="16" height="16"></canvas>
        <div class="b-info">
          <div class="b-name"></div>
          <div class="hpbar"><i></i></div>
          <div class="b-say"></div>
        </div>
        <div class="b-hearts"></div>
      </div>
      <div class="b-q"></div><div class="b-body"></div><div class="b-fb"></div></div>`;
    root.classList.remove("hidden");
    const m = opts.lesson.m;
    const spr = Sprites.monster(m);
    const cv = $(".b-mon");
    cv.width = 16; cv.height = spr.height;
    cv.getContext("2d").drawImage(spr, 0, 0);
    $(".b-name").textContent = `${m.n}${opts.lesson.boss ? "（BOSS）" : ""}`;
    $(".b-say").textContent = `${m.n} 出现了！${m.say}`;
    status();
    next();
  }

  function status() {
    $(".hpbar i").style.width = (S.hp / S.max) * 100 + "%";
    if (S.noHearts) { $(".b-hearts").innerHTML = ""; return; }
    $(".b-hearts").innerHTML = Array.from({ length: S.maxHearts }, (_, i) =>
      `<span class="heart ${i < S.hearts ? "" : "lost"}">♥</span>`).join("");
  }

  function anim(sel, cls) { const e = $(sel); e.classList.remove(cls); void e.offsetWidth; e.classList.add(cls); }

  function fullSentence(q) {
    const t = q.t || "choice";
    if (t === "order") return q.w.join(" ");
    if (t === "spot") {
      const w = q.w.slice(), p = (w[q.a].match(/[.?!]$/) || [""])[0];
      if (q.fix.startsWith("删")) { w.splice(q.a, 1); if (p && q.a > 0) w[q.a - 1] += p; } else w[q.a] = q.fix + p;
      return w.join(" ");
    }
    if (t === "place") return q.q;
    const ans = q.o[q.a];
    if (!/_{3}/.test(q.q)) return /^[A-Za-z]/.test(ans) ? ans : "";
    const parts = ans.startsWith("/") ? [""] : ans.split(" / ");
    let i = 0;
    let s = q.q.replace(/_{3,}/g, () => parts[Math.min(i++, parts.length - 1)]);
    s = s.replace(/[（(][^）)]*[）)]/g, "").replace(/\s+/g, " ").trim();
    s = s.replace(/^— /, "").replace(/ — /g, ". ");
    return /[\u4e00-\u9fa5]/.test(s) ? "" : s;
  }

  function answerText(q) {
    const t = q.t || "choice";
    if (t === "order") return q.w.join(" ");
    if (t === "spot") return `${q.w[q.a]} → ${q.fix}`;
    if (t === "place") return PLACES[q.a].label;
    return q.o[q.a];
  }

  function next() {
    S.phase = "q"; S.keys = [];
    const q = S.queue[0];
    const fb = $(".b-fb"); fb.innerHTML = ""; fb.className = "b-fb";
    const qEl = $(".b-q"), body = $(".b-body");
    body.innerHTML = ""; body.className = "b-body";
    const t = q.t || "choice";
    qEl.innerHTML = `<span class="b-count">第 ${S.max - S.hp + 1} / ${S.max} 击</span>` + EH.fmt(q.q);

    if (t === "choice") {
      body.classList.add("opts");
      EH.shuffle(q.o.map((s, i) => ({ s, ok: i === q.a }))).forEach((o, i) => {
        const b = h("button", "btn opt", `<em>${i + 1}</em> ${EH.esc(o.s)}`);
        b.dataset.ok = o.ok;
        const fn = () => { b.classList.add(o.ok ? "right" : "wrong"); answer(o.ok, o.s); };
        b.onclick = fn; S.keys.push(fn);
        body.appendChild(b);
      });
    } else if (t === "order") {
      const ans = h("div", "order-ans"), pool = h("div", "order-pool");
      let words = EH.shuffle([...q.w, ...(q.x || [])]);
      for (let k = 0; k < 5 && words.slice(0, q.w.length).join(" ") === q.w.join(" "); k++) words = EH.shuffle(words);
      const tiles = words.map((w) => {
        const b = h("button", "btn tile", EH.esc(w));
        b.onclick = () => { if (S.phase !== "q") return; (b.parentNode === pool ? ans : pool).appendChild(b); EH.sfx("talk"); };
        pool.appendChild(b); return b;
      });
      const bar = h("div", "order-bar");
      const ok = h("button", "btn primary", "搭好了！✔");
      const clr = h("button", "btn", "清空");
      clr.onclick = () => tiles.forEach((b) => pool.appendChild(b));
      ok.onclick = () => {
        if (S.phase !== "q" || !ans.children.length) return;
        const got = [...ans.children].map((b) => b.textContent).join(" ");
        const right = got === q.w.join(" ");
        ans.classList.add(right ? "right" : "wrong");
        answer(right, got);
      };
      S.keys.push(ok.onclick);
      bar.append(clr, ok);
      body.append(h("div", "order-label", "你的桥："), ans, h("div", "order-label", "单词积木（点击放上桥 / 再点拿回来）："), pool, bar);
    } else if (t === "spot") {
      const line = h("div", "spot-line");
      q.w.forEach((w, i) => {
        const b = h("button", "btn word", EH.esc(w));
        b.onclick = () => { if (S.phase !== "q") return; b.classList.add(i === q.a ? "right" : "wrong"); answer(i === q.a, w); };
        line.appendChild(b);
      });
      body.appendChild(line);
    } else if (t === "place") {
      const cv = h("canvas", "scene"); cv.width = 160; cv.height = 96;
      body.append(cv, h("div", "order-label", "点击画面里的虚线圈，把球放到正确的位置。"));
      drawScene(cv, null);
      cv.onclick = (e) => {
        if (S.phase !== "q") return;
        const r = cv.getBoundingClientRect();
        const x = ((e.clientX - r.left) / r.width) * 160, y = ((e.clientY - r.top) / r.height) * 96;
        let best = null, bd = 16;
        for (const [k, p] of Object.entries(PLACES)) { const d = Math.hypot(p.x - x, p.y - y); if (d < bd) { bd = d; best = k; } }
        if (!best) return;
        drawScene(cv, best, best === q.a ? null : q.a);
        answer(best === q.a, PLACES[best].label);
      };
    }
  }

  function answer(ok, picked) {
    if (S.phase !== "q") return;
    S.phase = "fb";
    const q = S.queue.shift();
    const first = !S.tried.has(q);
    S.tried.add(q);
    if (S.onAnswer) S.onAnswer(q, ok, first, picked);
    if (ok) { S.hp--; EH.sfx("ok"); setTimeout(() => EH.sfx("hit"), 200); anim(".b-mon", "hit"); }
    else {
      if (!S.noHearts) S.hearts--;
      S.queue.push(q); EH.sfx("bad"); anim(".battle-panel", "shake");
      $(".b-body").querySelectorAll('.opt[data-ok="true"]').forEach((b) => b.classList.add("right"));
    }
    status();
    const sentence = fullSentence(q);
    const fb = $(".b-fb");
    fb.className = "b-fb " + (ok ? "good" : "bad");
    fb.innerHTML = `<div class="fb-title">${ok ? "✔ 正确！攻击命中！" : "✘ 哎呀，被怪物反击了！"}</div>
      ${ok ? "" : `<div>正确答案：<b>${EH.esc(answerText(q))}</b>（这题等会儿还会再出现${first ? "，并记进错题本" : ""}）</div>`}
      <div class="fb-tip">${EH.fmt(q.tip || "")}</div>`;
    const bar = h("div", "fb-bar");
    if (sentence) {
      const s = h("button", "btn", "▶ 听一听");
      s.onclick = () => EH.speak(sentence);
      bar.appendChild(s);
      if (ok) setTimeout(() => EH.speak(sentence), 450);
    }
    const go = h("button", "btn primary", "继续 ▶");
    go.onclick = proceed;
    bar.appendChild(go);
    fb.appendChild(bar);
    S.keys = [proceed];
    go.focus();
  }

  function proceed() {
    if (S.phase !== "fb") return;
    if (S.hp <= 0) return finish(true);
    if (S.hearts <= 0) return finish(false);
    next();
  }

  function finish(win) {
    S.phase = "end";
    const stars = win && !S.review ? Math.max(1, Math.min(3, S.hearts)) : 0;
    $(".b-q").innerHTML = "";
    $(".b-fb").innerHTML = ""; $(".b-fb").className = "b-fb";
    const body = $(".b-body"); body.className = "b-body end";
    if (win && S.review) {
      EH.sfx("win"); anim(".b-mon", "dead");
      body.innerHTML = `<div class="end-title">复习完成！</div><div>${S.lesson.m.n} 被赶跑了，学过的知识保住了！</div>`;
      const b = h("button", "btn primary", "查看结果");
      b.onclick = () => close({ win: true });
      body.appendChild(b); S.keys = [b.onclick]; b.focus();
    } else if (win) {
      EH.sfx("win"); anim(".b-mon", "dead");
      body.innerHTML = `<div class="end-title">胜利！</div>
        <div class="stars">${"★".repeat(stars)}<span class="dim">${"★".repeat(3 - stars)}</span></div>
        <div>${S.lesson.m.n} 被打败了！剩余 ${S.hearts} 颗心。</div>`;
      const b = h("button", "btn primary", "收下奖励");
      b.onclick = () => close({ win: true, stars });
      body.appendChild(b); S.keys = [b.onclick]; b.focus();
    } else {
      EH.sfx("lose");
      body.innerHTML = `<div class="end-title">体力耗尽……</div>
        <div>没关系！每个英雄都会失败。刚才的讲解再想一想，再来一次吧！</div>`;
      const r = h("button", "btn primary", "再试一次");
      const l = h("button", "btn", "先离开");
      r.onclick = () => close({ win: false, retry: true });
      l.onclick = () => close({ win: false });
      body.append(r, l); S.keys = [r.onclick, l.onclick]; r.focus();
    }
  }

  function close(result) {
    root.classList.add("hidden");
    root.innerHTML = "";
    const cb = S.onEnd; S = null;
    cb(result);
  }

  function key(e) {
    if (!S) return;
    if (/^Digit[1-9]$/.test(e.code) && S.phase === "q") { const f = S.keys[+e.code.slice(5) - 1]; if (f) f(); }
    else if ((e.code === "Enter" || e.code === "Space") && S.phase !== "q") { e.preventDefault(); S.keys[0] && S.keys[0](); }
  }

  // ---------- 介词场景（侧视图：桌子、篮子、箱子） ----------
  function drawScene(cv, ball, ghost) {
    const c = cv.getContext("2d");
    const r = (x, y, w, hh, col) => { c.fillStyle = col; c.fillRect(x, y, w, hh); };
    r(0, 0, 160, 84, "#f3e6c8");
    for (let y = 8; y < 84; y += 12) r(0, y, 160, 1, "#eadbb8");
    r(0, 84, 160, 12, "#b07a4a"); r(0, 84, 160, 1, "#7a4f2c");
    r(130, 10, 20, 16, "#7ec8e3"); r(130, 10, 20, 2, "#5b3a1e"); r(139, 10, 2, 16, "#5b3a1e");
    const drawBall = (k, col) => {
      const p = PLACES[k];
      for (let dy = -5; dy <= 5; dy++) for (let dx = -5; dx <= 5; dx++)
        if (dx * dx + dy * dy <= 25) r(p.x + dx, p.y + dy, 1, 1, dx * dx + dy * dy > 18 ? "#7a1a1a" : col);
      r(p.x - 2, p.y - 3, 2, 2, "#ffffff");
    };
    // 桌子
    r(38, 52, 84, 5, "#8b5a2b"); r(38, 56, 84, 1, "#5e3a18");
    r(43, 57, 5, 27, "#7a4c22"); r(112, 57, 5, 27, "#7a4c22");
    // 箱子
    r(90, 36, 22, 16, "#d9a441"); r(90, 36, 22, 1, "#8a6420"); r(90, 51, 22, 1, "#8a6420");
    r(90, 36, 1, 16, "#8a6420"); r(111, 36, 1, 16, "#8a6420"); r(100, 36, 2, 16, "#b5832a");
    // 篮子（后壁）
    r(50, 40, 22, 3, "#a86f2a");
    if (ball === "in") drawBall("in", "#e53935");
    r(50, 42, 22, 10, "#c98b3a");
    for (let x = 52; x < 72; x += 4) r(x, 42, 1, 10, "#a86f2a");
    r(50, 46, 22, 1, "#a86f2a");
    // 可点击位置提示
    if (!ball) {
      for (const p of Object.values(PLACES)) {
        c.strokeStyle = "rgba(60,60,160,.55)"; c.setLineDash([2, 2]);
        c.beginPath(); c.arc(p.x + 0.5, p.y + 0.5, 7, 0, Math.PI * 2); c.stroke();
      }
      c.setLineDash([]);
    }
    if (ghost) {
      const p = PLACES[ghost];
      c.strokeStyle = "#2e7d32"; c.lineWidth = 1.5; c.beginPath(); c.arc(p.x + 0.5, p.y + 0.5, 7, 0, Math.PI * 2); c.stroke(); c.lineWidth = 1;
    }
    if (ball && ball !== "in") drawBall(ball, "#e53935");
  }

  return { start, key, answerText, active: () => !!S };
})();
