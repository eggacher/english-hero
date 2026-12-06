// 像素精灵：用字符画定义，按调色板上色，并自动描黑边
window.Sprites = (() => {
  const HUMAN = [
    "................",
    ".....hhhhhh.....",
    "....hhhhhhhh....",
    "....hssssssh....",
    "....sesssses....",
    "....ssssssss....",
    ".....ssmmss.....",
    "......ssss......",
    "....cccccccc....",
    "...sccccccccs...",
    "...sccccccccs...",
    "....dddddddd....",
    "....pppppppp....",
    "....ppp..ppp....",
    "....ppp..ppp....",
    "....bbb..bbb....",
  ];
  const HUMAN_BACK = HUMAN.map((r, i) =>
    i >= 3 && i <= 5 ? "....hhhhhhhh...." : i === 6 ? ".....hhhhhh....." : r);
  const HAT = ["......yyyy......", ".....yyyyyy.....", "...yyyyyyyyyy..."];
  const SLIME = [
    "................",
    "................",
    "................",
    "................",
    "................",
    "......gggg......",
    "....gglggggg....",
    "...gglgggggggg..",
    "..gglgggggggggg.",
    "..ggwkgggggwkgg.",
    "..ggwkgggggwkgg.",
    "..ggggggggggggg.",
    "..gggggmmmggggg.",
    "..ggggggggggggg.",
    "...ddddddddddd..",
    "................",
  ];
  const MONSTERS = {
    slime: SLIME,
    // 侧身飞龙：左侧长吻和獠牙，右翼高举，尾尖上卷。
    dragon: [
      "......y.....d...",
      ".....yy....dg...",
      "...gggy...dlg...",
      "..grgg...dllgd..",
      "gggggg..dgllgd..",
      "lllwgg..dgdlgdd.",
      "....lgg.dgd.d.d.",
      "....llgggg......",
      ".....llgggg....g",
      ".....lllgggg..gg",
      "......llggggggg.",
      ".....dgllggggd..",
      "....dg..dgg.....",
      "...yy...dg......",
      ".......yy.......",
      "................",
    ],
    // 句法魔王：双角从头盔两侧伸出，披风下握着宝石权杖。
    sorcerer: [
      "...y......y.....",
      "...yy....yy.....",
      "...dyyyyyyd.....",
      "....gggggg....r.",
      "....dkkkkd...ryr",
      "....kryyrk....y.",
      ".....dkkd.....y.",
      "..l..gyyg..l..y.",
      "..lggryyyrggl.y.",
      "...dggyyggdgggy.",
      "...dggygggd...y.",
      "..ddgggyggdd..y.",
      "..dggggygggd..y.",
      ".ddggggygggdd.y.",
      ".dggggyyygggd.y.",
      "dddddd...dddddy.",
    ],
    // 时间吞噬者：悬浮的金框沙漏，流沙穿过收窄的腰部。
    hourglass: [
      "..yyyyyyyyyyyy..",
      "...dyyyyyyyyd...",
      "...yl......ly...",
      "...ylb....bly...",
      "...y.bbyybb.y...",
      "...y..byyb..y...",
      "...g...yy...g...",
      "....g..ll..g....",
      "....g..ll..g....",
      "...g..l.yl..g...",
      "...y.l....l.y...",
      "...yl...y..ly...",
      "...yl..yyy.ly...",
      "...ylyyyyyyly...",
      "...dyyyyyyyyd...",
      "..yyyyyyyyyyyy..",
    ],
    // 混沌猫头鹰：竖起的耳羽、两只大圆眼、胸前浅色羽毛。
    owl: [
      "................",
      "...d........d...",
      "...dd......dd...",
      "...dggggggggd...",
      "..dgwwwggwwwgd..",
      "..dgwkwggwkwgd..",
      "..dgwwwggwwwgd..",
      "..dggggyyggggd..",
      ".dgggggyygggggd.",
      ".dgllggggggllgd.",
      ".dgllllggllllgd.",
      ".dggllllllllggd.",
      "..dggllllllggd..",
      "...dggggggggd...",
      "....yy....yy....",
      "................",
    ],
  };

  const cache = {};
  function shade(hex, amt) {
    const n = parseInt(hex.slice(1), 16);
    const c = (v) => Math.max(0, Math.min(255, v + amt));
    return "#" + [c(n >> 16), c((n >> 8) & 255), c(n & 255)].map((v) => v.toString(16).padStart(2, "0")).join("");
  }
  function build(rows, pal) {
    const w = 16, h = rows.length;
    const c = document.createElement("canvas");
    c.width = w; c.height = h;
    const x = c.getContext("2d");
    const filled = (i, y) => rows[y] && pal[rows[y][i]];
    for (let y = 0; y < h; y++) for (let i = 0; i < w; i++) {
      if (filled(i, y)) { x.fillStyle = pal[rows[y][i]]; x.fillRect(i, y, 1, 1); }
      else if (filled(i - 1, y) || filled(i + 1, y) || filled(i, y - 1) || filled(i, y + 1)) {
        x.fillStyle = "#1a1423"; x.fillRect(i, y, 1, 1);
      }
    }
    return c;
  }
  function get(key, rows, pal) { return cache[key] || (cache[key] = build(rows, pal)); }

  // 发型：在基础像素画上补几撮头发（[x, y] 坐标，16x16）
  const HAIR_STYLES = {
    short: [],
    spiky: [[4, 0], [6, 0], [8, 0], [10, 0], [11, 0]],
    bob: [[3, 3], [3, 4], [3, 5], [3, 6], [12, 3], [12, 4], [12, 5], [12, 6]],
    long: [[3, 3], [3, 4], [3, 5], [3, 6], [3, 7], [3, 8], [2, 9], [2, 10], [2, 11],
           [12, 3], [12, 4], [12, 5], [12, 6], [12, 7], [12, 8], [13, 9], [13, 10], [13, 11]],
    pony: [[3, 3], [3, 4], [3, 5], [12, 3], [12, 4], [12, 5], [13, 5], [14, 6], [14, 7], [14, 8]],
    bun: [[6, 0], [7, 0], [8, 0], [9, 0], [3, 3], [12, 3]],
  };

  // 衣着：整行替换（从第 12 行开始是下半身）
  const OUTFITS = {
    tee: null,
    dress: { 12: "..cccccccccccc..", 13: "..cddddddddddc..", 14: "...ss....ss.....", 15: "...bb....bb....." },
  };

  function human(look = {}, back = false) {
    const c = look.c || "#3a6fd8";
    const pal = { h: look.h || "#4a2f1b", s: "#f5c99b", e: "#222034", m: "#c0504d", c, d: shade(c, -50),
      p: look.p || "#2d2d44", b: "#5a3a1a", y: look.hat || "#000" };
    const grid = (back ? HUMAN_BACK : HUMAN).map((r) => r.split(""));
    (HAIR_STYLES[look.style] || []).forEach(([x, y]) => { if (grid[y] && grid[y][x] !== undefined) grid[y][x] = "h"; });
    const outfit = OUTFITS[look.outfit];
    if (outfit) Object.entries(outfit).forEach(([y, row]) => { grid[y] = row.split(""); });
    const rows = grid.map((r) => r.join(""));
    const withHat = look.hat ? [...HAT, ...rows.slice(3)] : rows;
    return get("h" + JSON.stringify(look) + back, withHat, pal);
  }
  function monster({ c: color, sprite = "slime" }) {
    const rows = MONSTERS[sprite] || SLIME;
    const pal = { g: color, l: shade(color, 70), d: shade(color, -60), w: "#ffffff", k: "#1a1423",
      m: "#7a1f2b", y: "#ffd54f", r: "#e53935", b: "#42a5f5" };
    return get("m" + color + sprite, rows, pal);
  }
  // 介词道具图鉴：16×16 像素轮廓。图案只含本地固定路径，不依赖字体或网络。
  const ITEM_ART = {
    // 通关奖励，与介词道具共用一套 16×16 图标渲染。
    noun: [["#5ab4ae", "M2 2h12v13H2z"], ["#ffe6ac", "M4 3h1v9H4z M7 5h5v2H7z M4 13h9v1H4z"]],
    pronoun: [["#af92e5", "M1 3l7 2 7-2v5l-4 5-3-2-3 2-4-5z"], ["#342851", "M3 6l4 1-1 2-3-1z M9 7l4-1v2l-3 1z"]],
    article: [0, 1, 2].map((k) => { const x = 1 + 5*k, y = 1 + (k === 1 ? 0 : 2); return [["#edb94e", "#d9e4f5", "#df9366"][k], `M${x} ${y}h4v5h-1v6h-3v-1h1v-2h1v-3h-2z M${x+1} ${y+1}v2h2v-2z`]; }),
    number: [["#d27662", "M3 8h4v7l-2-2-2 2z M9 8h4v7l-2-2-2 2z"], ["#ffd369", "M5 1h6l3 3v5l-3 3H5L2 9V4z"], ["#8a5c38", "M5 4h1v5H5z M8 4h1v5H8z M11 4h1v5h-1z"]],
    verb: [["#edc891", "M2 2h12v3h-2v7h2v2H2v-3h2V5H2z"], ["#bc7955", "M3 3h10v1H3z M3 12h10v1H3z M6 6h5v1H6z M6 8h3v1H6z"]],
    adjective: [["#58bed8", "M4 3h8l3 4-7 8L1 7z"], ["#bafaff", "M5 4h4L7 7H2z"], ["#507ec6", "M8 8h6l-6 6z"]],
    adverb: [["#67998b", "M5 1h6l3 4-1 8-4 2-7-3V5z"], ["#b4ffe7", "M9 3L5 8h3l-2 5 6-7H9z"]],
    preposition: [["#c69056", "M1 2l7 1 7-1v12l-7 1-7-1z"], ["#fff0b2", "M2 3l5 1v8l-5-1z M9 4l5-1v8l-5 1z"], ["#629f85", "M3 5h3v3H3z M10 6h3v1h-3z"]],
    forest_boss: [["#67c376", "M1 4l3-2 4 2 4-2 3 2v5l-7 6-7-6z"], ["#d5f58a", "M4 4h2v2H4z M7 9l5-4-4 6z"]],
    statement: [["#527fba", "M1 2h14v12H1z"], ["#dcf4ff", "M2 10h12v1H2z M3 6h1v6H3z M12 6h1v6h-1z M4 6l4 2 4-2-4 4z"]],
    question: [["#79dacf", "M2 6l4-5v3h5l2 2H6v3z"], ["#dba8ff", "M14 10l-4 5v-3H5l-2-2h7V7z"]],
    imperative: [["#d3dfee", "M1 7h6l2-3h4l2 2v5l-3 2H8l-3-4H1z"], ["#637d9d", "M9 6h3v2H9z M1 7h4v1H1z"]],
    exclamation: [["#ffcc54", "M5 1h8l-2 6-3 3H6z M5 12h3v3H5z"], ["#fff1b2", "M6 2h2v4H7z"]],
    object_clause: [["#cb8558", "M2 4l2-2h8l2 2v9H2z"], ["#ffe094", "M2 6h12v2H2z M5 9h6v3H5z"], ["#77506e", "M7 9h2v2H7z"]],
    attributive_clause: [["#95b9d6", "M1 8l5-5h4l2 2v3l-4 4-2-2 4-4-2-1-5 5z"], ["#ebce91", "M4 10l4-4 2 2-4 4 2 1 5-5 2 2-5 5H6l-2-2z"]],
    special: [["#dba655", "M3 6h10v9H3z M4 6V2h8v4h-2V4H6v2z"], ["#584152", "M7 8h3v2H9v3H7z"]],
    castle_boss: [["#eebd54", "M1 3l4 4 3-6 3 6 4-4-2 11H3z"], ["#ba5f91", "M7 8h2v3H7z"], ["#fff0aa", "M3 12h10v1H3z"]],
    simple_present: [["#e8b066", "M4 1h8l3 3v8l-3 3H4l-3-3V4z"], ["#fff3c7", "M5 3h6l2 2v6l-2 2H5l-2-2V5z"], ["#494461", "M7 4h2v4h3v2H7z"]],
    present_continuous: [["#a4dce8", "M3 2h10v3L9 8l4 3v3H3v-3l4-3-4-3z"], ["#ffd480", "M5 4h6L8 7z M5 13l3-3 3 3z"], ["#bb8254", "M2 1h12v2H2z M2 14h12v1H2z"]],
    simple_past: [["#ad90e6", "M3 6l5-5 5 4-1 7-5 3-4-3z"], ["#e8d0ff", "M4 6l4-4-2 9z"], ["#7659ae", "M8 8l4-3-1 6-4 3z"]],
    simple_future: [["#d6aa65", "M5 1h6l3 3v5l-3 3H9v3H6v-3L3 9V4z"], ["#92dce2", "M6 3h4l2 2v3l-2 2H6L5 8V5z"], ["#feffdb", "M7 4h2v2H7z"]],
    past_continuous: [["#aa8fce", "M1 3h14v10H1z"], ["#4e547d", "M3 5h10v6H3z"], ["#cbf2ff", "M4 8l3-3v6z M8 8l4-3v6z"]],
    present_perfect: [["#615e88", "M2 9l3-6 5-2 4 5-1 6-5 3-6-2z"], ["#a39ccc", "M3 8l3-4 4-2-3 6z"], ["#383954", "M7 10l6-4-1 6-4 2z"]],
    passive: [["#b98c67", "M2 15V4l3-3h6l3 3v11z"], ["#7abdc9", "M5 13V5l1-1h4l1 1v8z"], ["#cef7ff", "M5 9l5-5h1v2l-6 6z"]],
    temple_boss: [["#9894ed", "M1 4l3-2 4 2 4-2 3 2v5l-7 6-7-6z"], ["#ffe08c", "M5 5h6L8 8l3 3H5l3-3z"]],
    wh_question: [["#4db6ac", "M8 1l7 7-7 7-7-7z"], ["#e0f2f1", "M6 5h4v1h1v2H9v2H7V8h2V6H6z M7 11h2v2H7z"]],
    modal: [["#8d6e63", "M2 13l8-8 1 1-8 8z"], ["#ffd54f", "M10 2l1 2 2 1-2 1-1 2-1-2-2-1 2-1z"]],
    nonfinite: [["#ec407a", "M1 5h6v6H1z"], ["#f8bbd0", "M9 5h6v6H9z"], ["#ad1457", "M6 7h4v2H6z"]],
    conjunction: [["#cfd8dc", "M1 1h1l6 6 6-6h1v1L9 8l6 6v1h-1L8 9l-6 6H1v-1l6-6-6-6z"], ["#5d4037", "M6 6h4v4H6z"]],
    adverbial_clause: [["#ffd54f", "M7 1h2v12h3v2H4v-2h3z M2 4h12v1H2z"], ["#26a69a", "M1 5h4l-2 4z M11 5h4l-2 4z"]],
    tag_question: [["#43a047", "M5 2h5l3 3v4l-3 3H8l-3 3v-3L3 9V4z"], ["#e53935", "M10 4h3l2 2-3 1z"], ["#fafafa", "M7 5h2v2H7z"]],
    reported_speech: [["#e3f2fd", "M1 4h14v9H1z"], ["#42a5f5", "M1 4l7 5 7-5v1l-7 5-7-5z"]],
    pronoun_plus: [["#90a4ae", "M4 1h8v2h1v10h-1v2H4v-2H3V3h1z"], ["#e1f5fe", "M5 3h6v10H5z"], ["#ffffff", "M6 4h1v4H6z"]],
    tower_boss: [["#7e57c2", "M3 2l2 2h6l2-2v9l-5 4-5-4z"], ["#fff8c4", "M5 6h2v2H5z M9 6h2v2H9z"], ["#ffd54f", "M7 9h2v2H7z"]],
    in: [ // 系着金绳的皮袋
      ["#be6943", "M5 2h6l-2 4 3 2 2 3v3l-2 1H4l-2-1v-3l2-3 3-2z"],
      ["#ffd36a", "M5 5h6v2H5z M10 6h2v3h-1V8h-1z"],
      ["#eeab74", "M4 10h2v3H4z"]],
    on: [ // 木柄橡胶吸盘
      ["#ffc181", "M7 1h3v8H7z"], ["#ee675b", "M6 7h5v2h2v2h2v2H1v-2h2V9h3z"],
      ["#963b50", "M1 13h14v2H1z"], ["#ffa79a", "M4 10h3v1H4z"]],
    under: [ // 连帽斗篷
      ["#9976df", "M6 1h4l2 4-1 2 4 7-4 1-3-1-4 1-3-1 4-7-1-2z"],
      ["#493873", "M6 5l2-2 2 2v1H6z M8 8l3 6H9z"], ["#ffd36a", "M7 7h2v2H7z"]],
    next_to: [ // 用绳结连起的两只绳环
      ["#f1be6c", "M1 4h5v2H2v4h4V6h2v5H6v1H2v-1H0V6h1z M10 4h5v2h1v5h-2v1h-4v-2h4V6h-4v4H8V6h2z"],
      ["#ed7359", "M6 6h4v4H6z"]],
    between: [ // 剖面呈 V 字的衣夹，中央是金属转轴
      ["#f4c774", "M1 2h3l5 7 4 4-2 2-5-6z"], ["#d48b4c", "M7 1h3v6l4 5-2 2-5-7z"],
      ["#a5dce4", "M6 7h4v3H6z"], ["#445366", "M7 8h1v1H7z"]],
    over: [ // 鞋底装有折线弹簧
      ["#56bad2", "M2 2h6v3h2v1h3v1h2v2H2z"], ["#eff7db", "M2 2h6v1H2z M2 9h13v1H2z"],
      ["#ffc85a", "M3 10h9v1l-6 1h6v1l-7 1h8v1H2v-2l6-1H3z"]],
    across: [ // 横搭的木板：端面、木纹和钉头
      ["#a36438", "M1 8l12-6 2 2v4L3 14l-2-2z"], ["#e6ae65", "M1 8l12-6 2 2-12 6z"],
      ["#75462f", "M5 10l8-4v1l-8 4z"], ["#434654", "M3 8h1v1H3z M12 4h1v1h-1z"]],
    through: [ // 分层的螺旋钻头
      ["#ffbf57", "M3 1h10v3H3z"], ["#b4e1ed", "M3 4h10v3h-1v3h-2v3l-2 3-2-3v-3H4V7H3z"],
      ["#507eaa", "M3 6l10-2v2L4 8z M5 10l7-2v2l-6 2z M7 13l3-1-2 4z"]],
  };
  function itemIcon(id) {
    const art = ITEM_ART[id];
    return art ? `<svg class="item-icon" viewBox="0 0 16 16" aria-hidden="true" focusable="false">${art.map(([color, path]) => `<path fill="${color}" d="${path}"/>`).join("")}</svg>` : "";
  }
  return { human, monster, itemIcon, shade, HAIR_STYLES, OUTFITS };
})();
