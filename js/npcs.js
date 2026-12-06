// 地图 NPC：人形角色在玩家基础精灵上佩戴职业装备，奇幻角色使用独立剪影。
window.NpcSprites = (() => {
  const gear = {
    beard: [5, 6, ['w...w','wwwww','.www.','..w..']],
    cane: [1, 8, ['aaa','a.a','a..','a..','a..','a..','a..']],
    wings: [0, 7, ['ii............ii','ili..........ili','.ii..........ii.','..i..........i..']],
    bow: [9, 1, ['r..r','rrrr','r..r']],
    pack: [1, 8, ['.aa','aaa','aya','aaa','aaa']],
    hood: [2, 0, ['......c','....ccc','...ccccc','..ccccccc','cccccycccccc']],
    staff: [13, 4, ['.i.','iyi','.i.','.a.','.a.','.a.','.a.','.a.','.a.','.a.','.a.']],
    mask: [4, 4, ['yyyyyyyy','ykkyykky','.yy..yy.']],
    key: [0, 8, ['yyy','y.y','yyy','.y.','.yy','.y.','.yy']],
    apron: [5, 8, ['.a..a.','.aaaa.','aaaaaa','aayya.','aaaaaa','aaaaaa']],
    band: [3, 3, ['rrrrrrrrrr','rr......rr','r........r']],
    sash: [5, 8, ['.....y','....yy','...yy.','..yy..','.yy...','yy....']],
    helm: [2, 0, ['....yy','..mmymm.','.mmmymmm.','mmmmmmmmmmmm']],
    shield: [0, 8, ['.mmmmm','mmiiim','miiiii','miiyii','.miii.','..mm..']],
    lute: [9, 5, ['.....aa','.....ya','....ay.','...ay..','.aaay..','ayyya..','ayaya..','.aaa...']],
    hammer: [0, 7, ['mmmmm','mmmmm','..a..','..a..','..a..','..a..']],
    glasses: [3, 4, ['mmmmmmmmmm','mimm..mimm','.mm....mm.']],
    book: [0, 8, ['.cccc','cyyyc','cy..c','cyyyc','cwwwc']],
    scarf: [4, 7, ['rrrrrrrr','.....rr.','......rr','......rr']],
  };
  // 发型、服装、装备（后画的装备位于前景）
  const people = {
    guide: ['short','tee','beard cane'], echo: ['bun','dress','wings bow'], kid: ['pony','tee','bow scarf'],
    traveler: ['short','tee','pack cane'], stargazer: ['long','dress','hood staff'],
    noun: ['long','dress','beard book'], pronoun: ['bob','dress','mask'], article: ['short','tee','apron key'],
    number: ['spiky','tee','wings sash'], verb: ['pony','tee','band sash'], adjective: ['bun','dress','staff bow'],
    adverb: ['long','dress','hood book'], preposition: ['short','tee','apron pack'], statement: ['short','tee','helm hammer'],
    question: ['short','tee','helm shield'], imperative: ['pony','tee','band scarf'], exclamation: ['long','tee','lute'],
    attributive_clause: ['spiky','tee','apron hammer'], special: ['spiky','tee','glasses pack'],
    present_continuous: ['bob','dress','sash staff'], simple_future: ['long','dress','hood mask'],
    past_continuous: ['short','tee','glasses scarf'], passive: ['bob','dress','shield sash'],
    wh_question: ['bun','dress','glasses book'], modal: ['short','tee','apron staff'], nonfinite: ['pony','dress','bow wings'],
  };
  // 独立像素画居中、底部对齐；c/h 取自各自的 NPC 调色板。
  const forms = {
    object_clause: ['..yyyyyy..','.yccccccy.','ycwwwwwwcy','ycckcckccy','yccccccccy','yyyyyyyyyy','acccyyccca','acccyyccca','aaaaaaaaaa','.aa....aa.'],
    simple_present: ['.yy....yy.','yyy....yyy','..yyyyyy..','.ywwwwwwy.','ywwwkwwwwy','ywwwkwwwwy','ywwwkkkwwy','ywwwwwwwwy','.ywwwwwwy.','..yyyyyy..','..aa..aa..','.aaa..aaa.'],
    simple_past: ['....i....','...iih...','..iihhc..','.iihhhcc.','iihhhhccc','ihhkhhkcc','.hhhhccc.','..hhccc..','...hcc...','....c....'],
    present_perfect: ['.....ccc...','...cccchc..','..cchhhhcc.','.ccccchhcc.','ccycccycccc','ccccccccccc','.ccccccccc.','...ccccc...'],
    conjunction: ['..h.....h..','..ch...hc..','c..ccccc..c','.cccycyccc.','cc.ccccc.cc','..ccccccc..','.c.ccccc.c.','c.c.....c.c','..c.....c..'],
    adverbial_clause: ['.....y.....','yyyyyyyyyyy','a....y....a','a....y....a','a....y....a','ccc..y..ccc','.c...y...c.','.....y.....','....yyy....','..yyyyyyy..'],
    tag_question: ['...h.hh...','...hhhc...','..hhwkcyy.','..hccccyy.','..cccc....','.cciccc...','.ciiiicc..','cchiiicc..','c.hhhcc...','c..cc.....','...y.y....'],
    reported_speech: ['..ww......','..www..ww.','...www.wwk','...wwwwwwy','wwwwccwww.','.wwccccw..','..wcyyc...','...cccc...','....y.y...'],
    pronoun_plus: ['...hhhh...','..hhhhhh..','yyyyyyyyyy','..........','.kkk..kkk.','.kikyykik.','..k....k..','..........','..rrrrrr..','......rr..','.......rr.'],
  };
  const cache = new Map();
  function npc(id, look = {}) {
    if (cache.has(id)) return cache.get(id);
    const cv = document.createElement('canvas'); cv.width = cv.height = 16;
    const ctx = cv.getContext('2d');
    const pal = { c: look.c, h: look.h, k: '#241e30', w: '#fff5dc', y: '#ffd46b', a: '#94623c', m: '#94a9ba', i: '#a1edee', l: '#cba9ff', r: '#e67667' };
    function stamp(x, y, rows) {
      rows.forEach((row, dy) => [...row].forEach((p, dx) => {
        if (pal[p]) { ctx.fillStyle = pal[p]; ctx.fillRect(x + dx, y + dy, 1, 1); }
      }));
    }
    if (forms[id]) {
      const rows = forms[id]; stamp(Math.floor((16 - rows[0].length) / 2), 15 - rows.length, rows);
    } else if (people[id]) {
      const [style, outfit, props] = people[id];
      const hat = /\b(helm|hood)\b/.test(props) ? undefined : look.hat;
      ctx.drawImage(Sprites.human({ ...look, style, outfit, hat }), 0, 0);
      props.split(' ').forEach(prop => stamp(...gear[prop]));
    } else return Sprites.human(look);
    cache.set(id, cv); return cv;
  }
  return { npc };
})();
