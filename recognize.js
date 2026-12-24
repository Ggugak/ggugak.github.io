// 거상 화면에서 Shift 설명 창(이름 + 노란 "판매가격 : N 냥")을 찾아 읽는다.
// 거상 글자는 굴림체 12픽셀과 점 하나까지 같다 (2026-12-19 확인). 그래서
//  - 아이템 이름 1,774개를 굴림체 점 모양(glyphs.json)으로 미리 그려 두고, 화면의 이름 줄과 그대로 맞춘다
//    → 火·水·風·雷·土, 조선·일본·대만·중국 같은 괄호 속 글자까지 정확히 구분된다
//  - 가격 숫자도 굴림체 0~9 모양과 맞춘다
//  - 목록에 없는 이름일 때만 글자 읽기 도구(Tesseract)를 쓰고, 사용자가 확인한 이름은 기억한다
// 설명 창 가격은 상재가 붙지 않은 기본가다 (사용자 확인).
window.Recognizer = (() => {
  // ---------- 굴림체 점 모양 ----------
  let G = null, loadingG = null, index = null, FULL = null, HALF = null;
  const half = ch => ch.charCodeAt(0) < 128;
  const blank = w => Array(12).fill('0'.repeat(w));
  function glyph(ch){ return G[ch] || blank(half(ch) ? 6 : 12); }
  function render(s){ const rows = Array(12).fill(''); for (const ch of s) { const g = glyph(ch); for (let y = 0; y < 12; y++) rows[y] += g[y]; } return rows; }
  function tight(rows){
    const y0 = rows.findIndex(r => r.includes('1')); if (y0 < 0) return null;
    let y1 = rows.length - 1; while (!rows[y1].includes('1')) y1--;
    let x0 = 1e9, x1 = -1; for (const r of rows) { const a = r.indexOf('1'); if (a >= 0) { x0 = Math.min(x0, a); x1 = Math.max(x1, r.lastIndexOf('1')); } }
    return rows.slice(y0, y1 + 1).map(r => r.slice(x0, x1 + 1));
  }
  async function loadGlyphs(items){
    if (index && index.items === items) return;
    if (!G) G = await (loadingG ||= fetch('glyphs.json?v=202612241236').then(r => r.json()).then(raw => {
      // 글자마다 12줄: 온각 3자리 16진수, 반각(영문·숫자) 2자리
      const out = {}, full = new Map(), halfM = new Map();
      for (const [ch, h] of Object.entries(raw)) {
        const hw = half(ch), k = hw ? 2 : 3, rows = [];
        for (let y = 0; y < 12; y++) { const v = parseInt(h.slice(y * k, y * k + k), 16) >> (hw ? 2 : 0); rows.push(v.toString(2).padStart(hw ? 6 : 12, '0')); }
        out[ch] = rows; const key = rows.join('|');
        if (hw) { if (!halfM.has(key)) halfM.set(key, ch); }
        else if (key.includes('1') && !full.has(key)) full.set(key, ch);
      }
      FULL = full; HALF = halfM; return out;
    }));
    const exact = new Map(), byW = new Map();
    for (const it of items) {
      const t = tight(render(it)); if (!t) continue; const k = t.join('|');
      if (!exact.has(k)) exact.set(k, it);
      const w = t[0].length; if (!byW.has(w)) byW.set(w, []); byW.get(w).push([it, t]);
    }
    index = {items, exact, byW};
  }
  // 화면 줄 그림(t)과 같은 이름 찾기: 똑같으면 확실, 점 몇 개만 다르면 가장 가까운 것
  function lookup(t){
    const k = t.join('|'), hit = index.exact.get(k); if (hit) return {item: hit, sure: true};
    let best = null, bd = 1e9; const H = t.length, W = t[0].length;
    for (const w of [W - 1, W, W + 1]) for (const [it, r] of index.byW.get(w) || []) {
      if (r.length !== H) continue; let d = Math.abs(w - W) * H;
      for (let y = 0; y < H && d < bd; y++) for (let x = 0; x < Math.min(w, W); x++) if (r[y][x] !== t[y][x]) d++;
      if (d < bd) { bd = d; best = it; }
    }
    return best && bd <= H * W * 0.02 ? {item: best, sure: bd <= 3} : null;
  }

  // 목록에 없는 글줄도 읽기: 굴림체는 한글 12칸·영문 6칸 고정폭이라 칸마다 글자 모양을 찾는다
  function decode(t){
    if (!t || t.length > 12) return null;
    const near = (map, win, lim) => { let best = null, bd = lim + 1; for (const [k, ch] of map) { let d = 0; for (let i = 0; i < k.length && d < bd; i++) if (k[i] !== win[i]) d++; if (d < bd) { bd = d; best = ch; } } return best ? [best, bd] : null; };
    let res = null;
    for (let vy = 0; vy + t.length <= 12 && vy <= 3; vy++) for (let hx = 0; hx < 6; hx++) {
      const W = t[0].length + hx, rows = [];
      for (let y = 0; y < 12; y++) { const r = y >= vy && y < vy + t.length ? t[y - vy] : '0'.repeat(t[0].length); rows.push('0'.repeat(hx) + r + '0'.repeat(12)); }
      let pos = 0, text = '', bad = 0;
      while (pos < W && bad < 100) {
        const win = w => rows.map(r => r.slice(pos, pos + w)).join('|');
        const f = win(12), h = win(6);
        let ch = FULL.get(f), step = 12;
        if (!ch) { ch = HALF.get(h); step = 6; }
        if (!ch) { const a = near(FULL, f, 3), b = near(HALF, h, 2); const m = a && (!b || a[1] <= b[1]) ? [a, 12] : b ? [b, 6] : null; if (m) { ch = m[0][0]; bad += m[0][1]; step = m[1]; } }
        if (!ch) { bad += 100; break; }
        text += ch; pos += step;
      }
      if (!res || bad < res.bad) res = {text: text.replace(/\s+/g, ' ').trim(), bad};
      if (res.bad === 0) return res;
    }
    return res && res.bad < 10 ? res : null;
  }

  // ---------- 화면에서 글자 점 뽑기 ----------
  const MASK = {
    white: (D, i) => Math.min(D[i], D[i+1], D[i+2]) > 170,
    bright: (D, i) => Math.max(D[i], D[i+1], D[i+2]) > 170,
    yellow: (D, i) => D[i] > 200 && D[i+1] > 200 && D[i+2] < 140,
  };
  function grid(D, W, x0, x1, y0, y1, m){ const rows = []; for (let y = y0; y <= y1; y++) { let r = ''; for (let x = x0; x <= x1; x++) r += m(D, (y * W + x) * 4) ? '1' : '0'; rows.push(r); } return rows; }

  // 노란 글자(판매가격 줄) 덩어리 찾기: 8px 칸마다 노란 점을 세고 붙은 칸끼리 묶는다
  function yellowBoxes(D, W, H){
    const S = 8, cw = Math.ceil(W / S), ch = Math.ceil(H / S), cnt = new Uint16Array(cw * ch);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (MASK.yellow(D, (y * W + x) * 4)) cnt[(y / S | 0) * cw + (x / S | 0)]++;
    const seen = new Uint8Array(cw * ch), out = [];
    for (let k = 0; k < cw * ch; k++) {
      if (cnt[k] < 2 || seen[k]) continue;
      const st = [k]; seen[k] = 1; const b = {x0: 1e9, y0: 1e9, x1: 0, y1: 0, n: 0};
      while (st.length) {
        const q = st.pop(), cx = q % cw, cy = q / cw | 0;
        b.n += cnt[q]; b.x0 = Math.min(b.x0, cx * S); b.y0 = Math.min(b.y0, cy * S); b.x1 = Math.max(b.x1, cx * S + S); b.y1 = Math.max(b.y1, cy * S + S);
        // 3칸: "판매가격 :" 앞 빈틈이 칸 경계에 걸리면 줄이 둘로 끊겨 가격을 놓쳤다 (8번에 1번꼴)
        for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1],[2,0],[-2,0],[3,0],[-3,0]]) { const nx = cx + dx, ny = cy + dy; if (nx < 0 || ny < 0 || nx >= cw || ny >= ch) continue; const nk = ny * cw + nx; if (!seen[nk] && cnt[nk] >= 2) { seen[nk] = 1; st.push(nk); } }
      }
      if (b.n >= 40 && b.x1 - b.x0 >= 40 && b.y1 - b.y0 <= 24) out.push(b);
    }
    return out;
  }
  // 가격: 노란 줄을 세로 빈칸으로 덩어리 나누고, ":" 뒤의 덩어리를 숫자·쉼표 모양과 맞춘다
  function readPrice(D, W, H, b){
    const x0 = Math.max(0, b.x0 - 12), x1 = Math.min(W - 1, b.x1 + 12), y0 = Math.max(0, b.y0 - 4), y1 = Math.min(H - 1, b.y1 + 2);
    const rows = grid(D, W, x0, x1, y0, y1, MASK.bright); // 노란 글자는 위아래 색이 조금씩 달라 밝기로 뽑는다
    const segs = []; let s = -1;
    for (let x = 0; x <= rows[0].length; x++) {
      const on = x < rows[0].length && rows.some(r => r[x] === '1');
      if (on && s < 0) s = x; if (!on && s >= 0) { segs.push(tight(rows.map(r => r.slice(s, x)))); s = -1; }
    }
    const shape = ch => tight(glyph(ch)).join('|');
    const DIG = '0123456789'.split('').map(d => [d, shape(d)]), COMMA = shape(','), COLON = shape(':');
    const near = (a, b) => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) d++; return d <= 2; };
    const ci = segs.findIndex(t => t && near(t.join('|'), COLON)); if (ci < 0) return null;
    let out = '';
    for (const t of segs.slice(ci + 1)) {
      const k = t.join('|'); if (near(k, COMMA)) continue;
      const d = DIG.find(([, g]) => near(k, g)); if (!d) break; out += d[0];
    }
    return out ? +out : null;
  }
  // 가격 줄 위쪽의 글줄들 (맨 위 줄부터)
  function textLines(D, W, b){
    const xa = Math.max(0, b.x0 - 80), xb = Math.min(W, b.x1 + 180), out = [];
    let cur = null, gap = 0;
    // 줄 높이는 가격 줄 근처 가로 구간만 보고 정한다 (옆의 가방 숫자 등이 끼지 않게)
    const ra = Math.max(0, b.x0 - 20), rb = Math.min(W, b.x1 + 60);
    for (let y = b.y0 - 2; y > Math.max(0, b.y0 - 420); y--) {
      let n = 0; for (let x = ra; x < rb; x++) if (MASK.white(D, (y * W + x) * 4)) n++;
      if (n >= 2) { if (!cur) cur = {y0: y, y1: y}; else cur.y0 = y; gap = 0; }
      else { if (cur) { if (cur.y1 - cur.y0 >= 6) out.push(cur); cur = null; } if (++gap > 26 && out.length) break; }
    }
    if (cur && cur.y1 - cur.y0 >= 6) out.push(cur);
    return out.reverse().map(l => {
      // 줄에서 글자가 이어진 가장 넓은 가로 구간 (띄어쓰기는 이어진 것으로 봄)
      let best = null, s = -1, last = -99;
      for (let x = xa; x < xb; x++) {
        let h = false; for (let y = l.y0; y <= l.y1 && !h; y++) h = MASK.white(D, (y * W + x) * 4);
        if (!h) continue; if (x - last > 12) s = x; last = x;
        if (!best || last - s > best.x1 - best.x0) best = {x0: s, x1: last};
      }
      return best && {y0: Math.max(0, l.y0 - 1), y1: l.y1 + 1, ...best};
    }).filter(Boolean);
  }

  // ---------- 목록에 없는 이름일 때만: 글자 읽기 도구 + 비슷한 이름 ----------
  let worker = null, loadingW = null;
  async function ocr(){
    if (worker) return worker;
    return (loadingW ||= (async () => {
      if (!window.Tesseract) await new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js'; s.onload = ok; s.onerror = () => no(new Error('글자 인식 도구를 받지 못했습니다')); document.head.append(s); });
      worker = await Tesseract.createWorker('kor'); await worker.setParameters({tessedit_pageseg_mode: '7'}); return worker;
    })());
  }
  function cropLine(src, l){
    const x = Math.max(0, l.x0 - 2), y = Math.max(0, l.y0 - 2), w = l.x1 - l.x0 + 5, h = l.y1 - l.y0 + 5, P = 12, sc = 2;
    const t = document.createElement('canvas'); t.width = w; t.height = h; const tg = t.getContext('2d'); tg.drawImage(src, x, y, w, h, 0, 0, w, h);
    const d = tg.getImageData(0, 0, w, h);
    for (let i = 0; i < d.data.length; i += 4) { const v = MASK.bright(d.data, i) ? 0 : 255; d.data[i] = d.data[i+1] = d.data[i+2] = v; }
    tg.putImageData(d, 0, 0);
    const c = document.createElement('canvas'); c.width = w * sc + P * 2; c.height = h * sc + P * 2; const g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.imageSmoothingQuality = 'high'; g.drawImage(t, P, P, w * sc, h * sc);
    return c;
  }
  const core = s => s.replace(/\(.*?\)|\[.*?\]/g, '').replace(/[^가-힣A-Za-z0-9]/g, '');
  function lev(a, b){
    const m = a.length, n = b.length; if (!m) return n; if (!n) return m;
    let p = Array.from({length: n + 1}, (_, j) => j);
    for (let i = 1; i <= m; i++) { const q = [i]; for (let j = 1; j <= n; j++) q[j] = Math.min(p[j] + 1, q[j-1] + 1, p[j-1] + (a[i-1] === b[j-1] ? 0 : 1)); p = q; }
    return p[n];
  }
  function matchName(raw, items, hint){
    const r = core(raw); if (r.length < 2) return null;
    const pick = (list, rate) => { let best = 1e9, g = []; for (const it of list) { const c = core(it); if (Math.abs(c.length - r.length) > best) continue; const d = lev(r, c); if (d < best) { best = d; g = [it]; } else if (d === best) g.push(it); } return best / r.length <= rate ? g : []; };
    let g = pick(hint.filter(it => items.includes(it)), 0.5); if (!g.length) g = pick(items, 0.34);
    return g.length ? {item: g[0], sure: false} : null; // 괄호 속 글자를 못 가리므로 늘 확인 필요
  }

  // ---------- 사용자가 확인한 이름 기억 (목록과 게임 이름이 다를 때 대비) ----------
  const MEM = 'gersang-calc-names-v1';
  let mem = {names: {}};
  try { Object.assign(mem, JSON.parse(localStorage.getItem(MEM) || '{}')); for (const k in mem.names) mem.names[k] = baseName(mem.names[k]); } catch (e) {}
  const saveMem = () => { try { localStorage.setItem(MEM, JSON.stringify(mem)); } catch (e) {} };
  function hash(s){ let h = 5381; for (let i = 0; i < s.length; i++) h = (h * 33 + s.charCodeAt(i)) >>> 0; return s.length.toString(36) + h.toString(36); }
  function remember(key, item){ if (key && item) { mem.names[key] = item; saveMem(); } }

  // 이름은 늘 큰 그림 틀(at) 바로 아래 가운데에 있다 (Shift를 눌러도, 안 눌러도)
  async function tipLine(canvas, D, at, opt){
    const W = canvas.width, H = canvas.height, cx = at.x + 31; if (at.y + 104 >= H) return null;
    const on = (x, y) => MASK.bright(D, (y * W + x) * 4), xa = Math.max(0, cx - 150), xb = Math.min(W - 1, cx + 150);
    let y0 = -1, y1 = -1;
    for (let y = at.y + 66; y <= at.y + 103; y++) {
      let n = 0; for (let x = Math.max(0, cx - 30); x < Math.min(W, cx + 30); x++) if (on(x, y)) n++;
      if (n >= 2) { if (y0 < 0) y0 = y; y1 = y; } else if (y0 >= 0 && y - y1 > 2) { if (y1 - y0 >= 6) break; y0 = -1; }
    }
    if (y0 < 0 || y1 - y0 < 6 || y1 - y0 > 14) return null;
    const ink = x => { for (let y = y0; y <= y1; y++) if (on(x, y)) return true; return false; };
    const grow = d => { let e = cx, gap = 0; for (let x = cx; x >= xa && x <= xb; x += d) if (ink(x)) { e = x; gap = 0; } else if (++gap > 12) break; return e; };
    const l = {x0: grow(-1), x1: grow(1), y0: Math.max(0, y0 - 1), y1: y1 + 1};
    return nameOf(canvas, D, W, l, {...opt, stage: 'decode'});
  }
  // Shift 없이 마우스만 올린 설명 창: 가격은 없고 이름만 있다. 우리 목록에 있는 이름과 확실히 맞을 때만 돌려준다
  async function tipName(canvas, at, opt){
    const D = canvas.getContext('2d', {willReadFrequently: true}).getImageData(0, 0, canvas.width, canvas.height).data; await loadGlyphs(opt.items);
    const f = await tipLine(canvas, D, at, opt);
    const it = f && f.item && f.sure !== false ? (opt.resolve ? opt.resolve(f.item) : f.item) : ''; return opt.items.includes(it) ? it : null;
  }

  // 게임 창 자체의 글자 (설명 창 위쪽에 있어도 이름이 아님)
  const UI_WORDS = /^(가방|주머니|창닫기|공정|전투모드|거래허용|일반|상단|파티|설명|설정)$/;
  // 가격 줄 위 글줄들에서 이름 찾기: 1) 드랍표 이름과 그대로 같은 줄  2) 가까운 줄을 글자 하나씩 읽기  3) 글자 읽기 도구
  // 설명 창의 큰 그림을 찾았으면 그 아래 한 줄만 이름으로 본다. 근처 글줄을 다 보면 설명 문장이 이름으로 들어간다
  const SENTENCE = /[.,!?]$|다$|요$|( \S+){4}/;
  async function findName(canvas, D, W, b, opt){
    const own = opt.tipAt && await tipLine(canvas, D, opt.tipAt, opt); if (own) return own;
    const lines = textLines(D, W, b).slice(-12), near = lines.filter(l => b.y0 - l.y0 < 220);
    for (const l of lines) { const f = await nameOf(canvas, D, W, l, {...opt, stage: 'list'}); if (f) return f; }
    if (opt.tipAt) return null;
    for (const l of near) { const f = await nameOf(canvas, D, W, l, {...opt, stage: 'decode'}); if (f && !(f.notInList && SENTENCE.test(f.item))) return f && {...f, exact: false}; }
    if (opt.noOcr) return null;
    for (const l of near.slice(0, 3)) { const f = await nameOf(canvas, D, W, l, {...opt, stage: 'ocr'}); if (f) return f; }
    return null;
  }
  // 한 줄을 이름으로 알아보기
  async function nameOf(canvas, D, W, l, opt){
    for (const m of ['white', 'bright']) {
      const t = tight(grid(D, W, l.x0, l.x1, l.y0, l.y1, MASK[m])); if (!t || t.length < 8) continue;
      const hit = lookup(t); if (hit) return {name: hit.item, ...hit, key: hash(t.join('|'))};
      const key = hash(t.join('|')); if (mem.names[key]) return {name: mem.names[key], item: mem.names[key], sure: true, key};
    }
    if (opt.stage === 'list') return null;
    for (const m of ['white', 'bright']) {
      const t = tight(grid(D, W, l.x0, l.x1, l.y0, l.y1, MASK[m])); const r = decode(t);
      if (r && /[가-힣]/.test(r.text) && !UI_WORDS.test(r.text)) {
        const inList = opt.items.includes(r.text);
        return {name: r.text, item: r.text, sure: r.bad <= 2, exact: r.bad === 0, notInList: !inList, key: hash(t.join('|'))};
      }
    }
    if (opt.stage !== 'ocr') return null;
    const t = tight(grid(D, W, l.x0, l.x1, l.y0, l.y1, MASK.white));
    const text = (await (await ocr()).recognize(cropLine(canvas, l))).data.text.trim();
    if (!/[가-힣]{2,}/.test(text)) return null;
    const hit = matchName(text, opt.items, opt.hint || []);
    return hit && {name: text, ...hit, key: t && hash(t.join('|'))};
  }

  // ---------- 물품취급 마을 창 (무기처럼 마을마다 가격이 다른 물건) ----------
  // 표 제목 "취급마을 · 날짜 · 판매 · 구매"를 점 모양으로 찾고, 그 아래 줄을 덩어리(마을 / 날짜 / 판매 / 구매)로 나눠 읽는다.
  // 구매 = 상점이 사 주는 값 = 내가 팔 때 받는 값 (거상짱 장팔사모 상점가 1,045,869 = 구매 칸 값으로 확인)
  const tplCache = new Map();
  function template(s){
    if (!tplCache.has(s)) { const t = tight(render(s)), on = [], off = []; t.forEach((r, y) => [...r].forEach((c, x) => (c === '1' ? on : off).push([x, y]))); tplCache.set(s, {w: t[0].length, h: t.length, on, off}); }
    return tplCache.get(s);
  }
  // 밝기가 T를 넘는 점만 1. sum: 왼쪽 위 구석부터 그 자리까지의 1의 수 (네모 안의 수를 바로 구할 때 씀)
  function brightMap(D, W, H, T){
    const M = new Uint8Array(W * H), I = M.sum = new Int32Array((W + 1) * (H + 1));
    for (let y = 0, i = 0; y < H; y++) for (let x = 0, n = 0, k = (y + 1) * (W + 1) + 1; x < W; x++, i++, k++) { const j = i * 4; if (D[j] > T || D[j+1] > T || D[j+2] > T) { M[i] = 1; n++; } I[k] = I[k - W - 1] + n; }
    return M;
  }
  function findText(M, W, s, x0, y0, x1, y1){
    const t = template(s), lim = Math.floor(t.on.length * 0.06), limOff = Math.floor(t.off.length * 0.06);
    // 네모 안의 밝은 점 수가 글자의 점 수와 비슷한 자리만 한 점씩 맞춰 본다 (결과는 같고 훨씬 빠르다)
    const I = M.sum, V = W + 1, min = t.on.length - lim, max = t.on.length + limOff;
    for (let y = Math.max(0, y0); y <= y1 - t.h; y++) next: for (let x = Math.max(0, x0); x <= x1 - t.w; x++) {
      const p = y * V + x, q = p + t.h * V, n = I[q + t.w] - I[q] - I[p + t.w] + I[p]; if (n < min || n > max) continue;
      let bad = 0; for (const [a, b] of t.on) if (!M[(y + b) * W + x + a] && ++bad > lim) continue next;
      bad = 0; for (const [a, b] of t.off) if (M[(y + b) * W + x + a] && ++bad > limOff) continue next;
      return {x, y, w: t.w, h: t.h};
    }
    return null;
  }
  // 이 창의 줄은 다른 창(굴림체 12점)과 달리 굴림 11점이고 글자마다 폭이 다르다 → 전용 글자 모양(glyphs11.json)으로 읽는다
  let G11 = null, loading11 = null;
  async function load11(){
    G11 ||= await (loading11 ||= fetch('glyphs11.json?v=202612241236').then(r => { if (!r.ok) throw new Error('glyphs11'); return r.json(); }).then(raw => {
      const all = Object.entries(raw).map(([ch, [w, h]]) => ({ch, w, cols: Array.from({length: w}, (_, x) => { let v = 0; for (let y = 0; y < 13; y++) if (parseInt(h.slice(y*4, y*4+4), 16) >> (15 - x) & 1) v |= 1 << y; return v; })}));
      return {num: all.filter(g => /[\d,]/.test(g.ch)), date: all.filter(g => /[\d\-: ]/.test(g.ch)), all};
    }).catch(e => { loading11 = null; throw e; }));
  }
  const bits = v => { let n = 0; while (v) { v &= v - 1; n++; } return n; };
  // 점 모양 한 줄 → 글자. 왼쪽부터 글자를 이어 붙여 틀린 점이 가장 적은 길을 고른다. 틀린 점이 많으면 null
  function decode11(t, set, limit){
    if (!t || t.length > 13) return null;
    const n = t[0].length; let best = null;
    for (let vy = 0; vy + t.length <= 13; vy++) {
      const col = Array.from({length: n}, (_, x) => { let v = 0; for (let y = 0; y < t.length; y++) if (t[y][x] === '1') v |= 1 << (y + vy); return v; });
      for (let lead = 0; lead < 6; lead++) { // 첫 글자 왼쪽의 빈 점
        const at = x => x < lead ? 0 : col[x - lead] || 0, N = n + lead, cost = new Array(N + 16).fill(1e9), from = []; cost[0] = 0;
        for (let x = 0; x < N; x++) { if (cost[x] > limit) continue; for (const g of set) { let c = cost[x]; for (let i = 0; i < g.w && c <= limit; i++) c += bits(at(x + i) ^ g.cols[i]); if (c <= limit && c < cost[x + g.w]) { cost[x + g.w] = c; from[x + g.w] = [x, g.ch]; } } }
        for (let e = N; e < N + 16; e++) if (cost[e] <= limit && (!best || cost[e] < best.bad)) { let s = '', x = e; while (x > 0) { s = from[x][1] + s; x = from[x][0]; } best = {text: s.trim(), bad: cost[e]}; }
        if (best && best.bad === 0) return best;
      }
    }
    return best;
  }
  async function readVillage(D, W, H, maps = T => brightMap(D, W, H, T)){
    for (const T of [170, 130, 100]) {
      const M = maps(T);
      const p = findText(M, W, '취급마을', 0, 0, W, H); if (!p) continue;
      const buyH = findText(M, W, '구매', p.x + 100, p.y - 3, Math.min(W, p.x + 340), p.y + p.h + 4); if (!buyH) continue;
      const near = (t, a, b) => findText(M, W, t, a, p.y - 3, b, p.y + p.h + 4), dateH = near('날짜', p.x + 60, buyH.x), sellH = near('판매', p.x + 100, buyH.x);
      if (!dateH || !sellH) continue;
      await load11();
      const xa = Math.max(0, p.x - 12), xb = Math.min(W - 1, buyH.x + 42); // 오른쪽 스크롤 막대는 뺀다
      const rows = []; let s = -1, gap = 0, skipped = 0;
      const line = (a, b) => {
        if (b - a < 6 || b - a > 13) return;
        const ink = x => { for (let y = a; y <= b; y++) if (M[y * W + x]) return true; return false; };
        // 칸 경계: 제목 위치로 정한 구간 안에서 가장 넓은 빈틈의 가운데 (숫자 칸 사이가 좁아서 간격만으로는 못 나눔)
        const cut = (x0, x1) => { let best = 0, at = -1, st = x0; for (let x = x0; x <= x1 + 1; x++) if (x > x1 || ink(x)) { if (x - st > best) { best = x - st; at = st + (best >> 1); } st = x + 1; } return best >= 2 ? at : -1; };
        const c1 = cut(dateH.x - 70, dateH.x - 28), c2 = cut(dateH.x + 50, sellH.x - 14), c3 = cut(sellH.x + 30, buyH.x - 14);
        if (c1 < 0 || c3 < 0) return; // 값이 여덟 자리를 넘으면 날짜와 판매 칸이 붙을 수 있지만, 쓰는 값은 구매 칸이라 괜찮다
        const mid = c2 < 0 ? sellH.x - 20 : c2, runs = [[xa, c1], [c1, mid], [mid, c3], [c3, xb]];
        const txt = ([x0, x1]) => { const o = []; for (let y = a; y <= b; y++) { let r = ''; for (let x = x0; x <= x1; x++) r += M[y * W + x] ? '1' : '0'; o.push(r); } return tight(o); };
        // 쉼표 자리까지 맞아야 값으로 인정한다 (1,096,213)
        const num = r => { const t = decode11(txt(r), G11.num, 3); return t && /^\d{1,3}(,\d{3})*$/.test(t.text) ? {v: +t.text.replace(/,/g, ''), bad: t.bad} : {v: 0, bad: 9}; };
        const B = num(runs[3]), S = num(runs[2]), buy = B.v, sell = S.v; if (!(buy > 0)) { skipped++; return; }
        // 엉뚱한 숫자를 막는다: 실제 화면에서 구매 = 판매의 90%였다. 이 비율이 맞으면 확실하고, 아니면 두 칸 모두 점 하나 안 틀리고 읽혔을 때만 받는다
        if (Math.abs(buy - sell * 0.9) > 2 && (B.bad || S.bad || buy >= sell)) { skipped++; return; }
        rows.push({town: decode11(txt(runs[0]), G11.all, 6)?.text || '', date: decode11(txt(runs[1]), G11.date, 6)?.text || '', sell, buy});
      };
      for (let y = p.y + p.h + 3; y < Math.min(H, p.y + 420); y++) {
        let n = 0; for (let x = xa; x <= xb && !n; x++) n = M[y * W + x];
        if (n) { if (s < 0) s = y; gap = 0; } else { if (s >= 0) { line(s, y - 1); s = -1; } if (++gap > 40) break; }
      }
      if (rows.length) { rows.skipped = skipped; return rows; }
    }
    return null;
  }

  // ---------- 육의전(유저 거래) 물품 목록 창 ----------
  // 표 제목 "판매개수 · 단가"를 찾아 칸 위치를 정하고, 줄마다 물품명과 단가(초록 글자)를 읽는다.
  // partial = 마우스 등에 가려 못 읽은 줄이 있음, query = 위쪽 "물품명" 검색 칸에 적힌 글자 후보 (빈 칸이면 [])
  function readMarket(D, W, H, maps = T => brightMap(D, W, H, T)){
    for (const T of [170, 130, 100]) {
      const M = maps(T);
      const q = findText(M, W, '판매개수', 0, 0, W, H); if (!q) continue;
      const u = findText(M, W, '단가', q.x + 150, q.y - 3, Math.min(W, q.x + 320), q.y + q.h + 4); if (!u) continue;
      const nx = [Math.max(0, q.x - 284), q.x - 40], px = [u.x - 30, Math.min(W - 1, u.x + 54)];
      const cell = ([x0, x1], a, b) => { const o = []; for (let y = a; y <= b; y++) { let r = ''; for (let x = x0; x <= x1; x++) r += M[y * W + x] ? '1' : '0'; o.push(r); } return tight(o); };
      const rows = []; let partial = false, s = -1, gap = 0;
      for (let y = q.y + q.h + 8; y < Math.min(H, q.y + 300); y++) {
        let n = 0; for (let x = px[0]; x <= px[1] && !n; x++) n = M[y * W + x];
        if (n) { if (s < 0) s = y; gap = 0; continue; }
        if (s >= 0) {
          const a = s, b = y - 1; s = -1;
          if (b - a >= 6) {
            const p = b - a <= 13 && cell(px, a, b), pt = p && decode(p), t = cell(nx, a - 4, b + 4), hit = t && lookup(t), nt = hit ? null : t && decode(t);
            const price = pt && /^[\d,]+$/.test(pt.text) ? +pt.text.replace(/,/g, '') : 0, name = hit ? hit.sure && hit.item : nt && nt.bad <= 2 && /[가-힣]/.test(nt.text) && nt.text;
            if (price > 0 && name) rows.push({name, price}); else partial = true;
          }
        }
        if (++gap > 40) break;
      }
      if (rows.length) {
        // 검색 칸은 표 제목에서 늘 같은 자리. 끝에 깜빡이는 입력 막대가 붙어 있을 수 있어서, 마지막 세로줄을 뗀 것도 후보로 둔다
        const ink = cell([Math.max(0, q.x - 106), q.x + 160], Math.max(0, q.y - 36), Math.max(0, q.y - 20)), box = ink && ink[0].length > 2 ? ink : null, query = []; // 폭 2 이하 = 입력 막대뿐인 빈 칸
        if (box) {
          for (const t of [box, tight(box.map(r => r.slice(0, -1))), tight(box.map(r => r.slice(0, -2)))]) { const hit = t && lookup(t), d = hit?.sure ? {text: hit.item} : t && decode(t); if (d?.text) query.push(d.text); }
        }
        return {rows, partial, query, typed: !!box};
      }
    }
    return null;
  }

  async function read(canvas, opt){
    const W = canvas.width, H = canvas.height;
    const D = canvas.getContext('2d', {willReadFrequently: true}).getImageData(0, 0, W, H).data;
    await loadGlyphs(opt.items);
    const kept = {}, maps = T => kept[T] ||= brightMap(D, W, H, T); // 두 창을 찾을 때 같이 쓴다
    const village = await readVillage(D, W, H, maps), market = village ? null : readMarket(D, W, H, maps), boxes = yellowBoxes(D, W, H); if (!boxes.length) return {shop: [], inventory: [], village, market};
    const shop = [], noPrice = [], goods = [];
    for (const b of boxes.slice(0, 6)) {
      // 가격 줄 전체를 글자로 읽고, 안 되면 숫자 덩어리만 맞춘다
      // 노란 글자 범위만 먼저 보고(옆 버튼 그림이 끼지 않게), 안 되면 조금 넓혀서
      const lineAt = (pad) => decode(tight(grid(D, W, Math.max(0, b.x0 - pad), Math.min(W - 1, b.x1 + pad), Math.max(0, b.y0 - 4), Math.min(H - 1, b.y1 + 2), MASK.bright)));
      const pt = lineAt(2) || lineAt(12);
      if (pt && !/판매/.test(pt.text)) continue; // 시계·노란 아이콘 등 다른 노란 글자
      let price = null;
      if (pt && /판매/.test(pt.text)) { const m = pt.text.match(/([\d,]+)\s*냥/); if (m) price = +m[1].replace(/,/g, ''); }
      if (price == null && !(pt && /물품취급/.test(pt.text))) price = readPrice(D, W, H, b);
      if (!(price > 0)) {
        if (pt && /물품취급/.test(pt.text)) { const f = await findName(canvas, D, W, b, {...opt, noOcr: true}); if (f) { noPrice.push(f.name); if (f.item && f.sure !== false) goods.push({item: f.item, exact: f.exact}); } }
        continue;
      }
      const found = await findName(canvas, D, W, b, opt);
      if (found) shop.push({name: found.name, item: found.item, price, sure: found.sure, key: found.key, notInList: found.notInList, exact: found.exact});
    }
    return {shop, inventory: [], noPrice, goods, village, market}; // goods = 물품취급 마을이 있는 물건(무기 등)의 이름
  }
  return {read, tipName, remember, matchName, forget(){ mem = {names: {}}; saveMem(); },
    // 시험용
    _test: {decode11, load11, g11: () => G11, readVillage, readMarket, decode, grid, render, tight, lookup, loadGlyphs, yellowBoxes, readPrice, MASK, textLines: (c, b) => textLines(c.getContext('2d').getImageData(0, 0, c.width, c.height).data, c.width, b)}};
})();
