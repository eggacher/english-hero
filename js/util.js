window.EH = (() => {
  const settings = Object.assign({ sound: true, tts: true },
    JSON.parse(localStorage.getItem("english-hero-settings") || "{}"));
  const saveSettings = () => localStorage.setItem("english-hero-settings", JSON.stringify(settings));

  let ac;
  function tone(f, d, type = "square", vol = 0.05, when = 0) {
    if (!settings.sound) return;
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)();
      const t = ac.currentTime + when, o = ac.createOscillator(), g = ac.createGain();
      o.type = type; o.frequency.value = f;
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(g).connect(ac.destination);
      o.start(t); o.stop(t + d + 0.02);
    } catch (e) { /* 音频不可用时静默 */ }
  }
  const seq = (notes, d, type, vol, gap) => notes.forEach((f, i) => tone(f, d, type, vol, i * gap));
  const SFX = {
    ok: () => seq([523, 659, 784], 0.12, "square", 0.05, 0.08),
    bad: () => { tone(196, 0.2, "sawtooth", 0.05); tone(147, 0.3, "sawtooth", 0.05, 0.12); },
    win: () => seq([523, 659, 784, 1047, 784, 1047], 0.16, "square", 0.05, 0.12),
    lose: () => seq([392, 330, 262, 196], 0.22, "triangle", 0.07, 0.18),
    talk: () => tone(600 + Math.random() * 250, 0.03, "square", 0.012),
    item: () => seq([784, 988, 1175, 1568], 0.12, "triangle", 0.08, 0.07),
    hit: () => tone(110, 0.12, "square", 0.08),
    portal: () => seq([262, 330, 392, 523, 659], 0.1, "sine", 0.08, 0.05),
    bump: () => tone(80, 0.05, "square", 0.03),
  };
  const sfx = (n) => SFX[n] && SFX[n]();

  function speak(text) {
    if (!settings.tts || !text) return;
    const clean = String(text).replace(/_+/g, " ");
    // APK 里没有 window.speechSynthesis，交给系统 TTS
    if (window.EHNative && window.EHNative.speak) { window.EHNative.speak(clean); return; }
    if (!window.speechSynthesis) return;
    const u = new SpeechSynthesisUtterance(clean);
    u.lang = "en-US"; u.rate = 0.85;
    const v = speechSynthesis.getVoices().find((v) => /en[-_]US/i.test(v.lang));
    if (v) u.voice = v;
    speechSynthesis.cancel(); speechSynthesis.speak(u);
  }

  const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]);
  const fmt = (s) => esc(s)
    .replace(/【([^】]*)】/g, '<b class="hl">【$1】</b>')
    .replace(/_{3,}/g, '<span class="blank">___</span>')
    .replace(/\n/g, "<br>");
  function shuffle(a) {
    a = a.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }
  // 原生提示（仅 APK 内有）
  const toast = (msg) => { if (window.EHNative && window.EHNative.toast) window.EHNative.toast(String(msg)); };

  // 自制确认框：WebView 里 window.confirm 默认不弹，所以自己画一个
  function confirmBox(msg) {
    return new Promise((resolve) => {
      const mask = document.createElement("div");
      mask.className = "modal-mask";
      mask.innerHTML = `<div class="panel modal-panel"><div class="modal-msg"></div>
        <div class="modal-ops"><button class="btn" data-a="no">取消</button><button class="btn primary" data-a="yes">确定</button></div></div>`;
      mask.querySelector(".modal-msg").textContent = msg;
      const done = (v) => { mask.remove(); resolve(v); };
      mask.addEventListener("click", (ev) => {
        const t = ev.target.closest("[data-a]");
        if (t) done(t.dataset.a === "yes");
        else if (ev.target === mask) done(false);
      });
      document.body.appendChild(mask);
    });
  }

  return { settings, saveSettings, sfx, speak, fmt, esc, shuffle, toast, confirm: confirmBox };
})();
