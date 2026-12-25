// 가방 개수 읽기
// 1) 가방 창의 "가방/주머니" 탭 그림을 찾아 칸 위치(가로 7 × 세로 8, 44픽셀 간격)를 정한다
// 2) 칸 오른쪽 아래 흰 숫자를 게임 글꼴 모양과 그대로 비교해 읽는다 (글자 읽기 도구 없이)
// 3) 칸 그림을 작은 요약값으로 만들어, 사용자가 한 번 이름을 붙여 둔 그림과 맞춘다
// 4) 가방을 스크롤해도 겹치는 줄을 맞춰 이어 붙이고, 같은 아이템은 합친다
window.Bag = (() => {
  const PITCH = 44, COLS = 7, ROWS = 8, GX = 9, GY = 25; // 칸 (0,0) = 탭 그림 위치 + (9, 25)
  const AW = 154, AH = 22;
  const ANCHOR = '50,16,77;33,16,77;44,17,80;52,11,90;35,14,99;36,7,251;104,15,72;48,12,250;43,12,251;40,13,101;44,8,101;7,1,68;112,16,230;124,16,230;117,16,230;102,10,87;106,10,91;117,7,230;112,7,230;118,12,96;76,3,101;4,9,34;151,3,91;82,3,90;38,15,82;74,5,117;2,1,33;30,7,92;51,7,251;47,15,79;48,18,80;40,17,83;133,15,68;12,1,45;40,7,101;47,7,98;99,14,78;121,15,82;105,18,75;132,18,71;49,9,95;129,17,73;9,5,117;33,8,97;110,14,91;132,7,230;36,11,252;1,20,48;101,7,230;120,18,80;46,10,102;133,11,83;38,9,102;131,13,84;105,7,230;127,15,77;125,7,93;149,5,96;125,11,92;108,12,90;121,7,100;108,8,94;123,13,96;121,11,99;119,9,98;111,10,97;113,13,97;116,10,96;123,9,96;84,5,95;4,3,21;2,12,65;51,2,1;73,2,1;45,2,1;15,2,1;38,2,1;19,2,2;65,2,2;30,2,1;69,2,1;85,2,1;145,2,1;26,2,1;57,2,1;34,2,1;126,2,1;61,2,1;120,2,1;139,2,1;146,19,58;64,11,77;71,8,72;71,19,60;91,17,62;132,14,230;95,10,77;114,4,52;95,19,62;67,17,64;32,13,93;110,10,96;43,8,252;44,19,78;63,17,68;134,12,81;132,8,230;138,19,64;21,18,65;135,13,79;124,11,230;68,9,72;43,20,77;99,17,71;129,12,86;63,9,77;34,20,76;97,13,78;129,9,88;72,20,60'
    .split(';').map(s => s.split(',').map(Number));
  // 숫자 0~9: 한 칸에 세로 8줄, 왼쪽부터 5열 (1은 3열)
  const DIGITS = {
    0: '01111110|10000001|10000001|10000001|01111110',
    1: '01000000|01000000|11111111|00000000|00000000',
    2: '01100011|10000101|10001001|10010001|01100001',
    3: '01000010|10010001|10010001|10010001|01101110',
    4: '00001100|00110100|11000100|11111111|00000100',
    5: '11110010|10010001|10010001|10010001|10001110',
    6: '01111110|10010001|10010001|10010001|01001110',
    7: '10000000|10000000|10000111|10111000|11000000',
    8: '01101110|10010001|10010001|10010001|01101110',
    9: '01110010|10001001|10001001|10001001|01111110',
  };
  const DG = Object.entries(DIGITS).map(([d, s]) => [d, s.replace(/\|/g, '')]);

  // v1 기록은 마우스 위치로 칸을 짐작해 붙인 이름이라 옆 칸 것이 섞여 있다 → 쓰지 않고 새로 배운다 (지우지는 않음)
  const KEY = 'gersang-calc-icons-v2';
  let icons = []; // [{f: 요약값, item: 이름, v: 1이면 설명 창의 큰 그림과 맞춰 확인한 이름, 없으면 사용자가 직접 고른 이름}]
  try { icons = JSON.parse(localStorage.getItem(KEY) || '[]'); for (const k of icons) k.item = baseName(k.item || ''); } catch (e) {}
  // 처음부터 아는 그림 (icons.json: {이름: 요약값 162개를 base64로}). 사용자가 붙인 이름이 먼저다
  let builtin = [];
  fetch('icons.json?v=202612251530').then(r => r.json()).then(o => { builtin = Object.entries(o).map(([item, s]) => ({item, v: 1, f: Array.from(atob(s), c => c.charCodeAt(0))})); }).catch(() => {});
  let shared = []; // 다른 사람이 설명 창으로 확인한 그림 이름 [{f, item, n: 몇 명}]. 내 이름과 처음부터 아는 이름이 먼저다
  const dist = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i]); return s / a.length; };
  const SAME = 0.8; // 이보다 가까우면 똑같은 그림 (실제 화면 405쌍에서 같은 그림의 차이는 0이었다)
  // 이름을 바꿔 저장하고, 설명 창으로 확인했던 이름이 빠지면 올렸던 것도 거둔다
  function setIcons(next){
    for (const k of icons) if (k.v && !next.some(x => x.v && x.item === k.item && dist(x.f, k.f) < SAME)) window.Share?.icon(k.f, k.item, false);
    icons = next; saveIcons();
  }
  const saveIcons = () => { try { localStorage.setItem(KEY, JSON.stringify(icons)); } catch (e) {} };

  // 게임 화면(클라이언트) 하나의 가방. 그림 이름은 위의 것을 모두 함께 쓴다
  function make(){
  let last = null;          // 마지막으로 찾은 탭 그림 위치
  let curK = 0;             // 지금 보이는 맨 윗줄이 R의 몇 번째 줄인지
  let pend = null;          // 이름이 이미 있는 그림에 다른 이름을 붙일 때는 두 번 연속 확인
  let want = new Map();     // 그 칸을 아직 깨끗하게 못 봐서 나중에 붙일 이름: 아이템 → 설명 창(hover)
  // 설명 창의 회색 네모(아이템 큰 그림 틀, 약 61픽셀)는 마우스 위치에서 늘 (115, 30)만큼 떨어져 있다 (사용자 화면 10장으로 잰 값, 허용 범위 107~130)
  const TIP_DX = 115, TIP_DY = 30;
  const isG = (D, i) => { const r = D[i], g = D[i+1], b = D[i+2]; return Math.abs(r - g) < 16 && Math.abs(g - b) < 16 && r > 115 && r < 220; };
  function tipBox(D, W, H, ox, oy){
    let best = 0.7, bb = null;
    const x0 = Math.max(0, ox + 40), x1 = Math.min(W - 66, ox + PITCH * COLS + TIP_DX), y0 = Math.max(0, oy - 10), y1 = Math.min(H - 66, oy + PITCH * ROWS + TIP_DY);
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      let q = 0; for (let k = 0; k < 24; k += 4) if (isG(D, (y * W + x + k) * 4)) q++; if (q < 3) continue; // 윗변이 회색인 곳만
      for (const s of [60, 61, 62]) {
        let c = 0;
        for (let k = 0; k <= s; k += 2) { if (isG(D, (y * W + x + k) * 4)) c++; if (isG(D, ((y + s) * W + x + k) * 4)) c++; if (isG(D, ((y + k) * W + x) * 4)) c++; if (isG(D, ((y + k) * W + x + s) * 4)) c++; }
        const sc = c / (2 * (s + 2)); if (sc > best) { best = sc; bb = {x, y}; }
      }
    }
    return bb;
  }
  // 눌러서 고른 칸 = 밝은 금색 테두리 (금색 정도 = 빨강 - 파랑: 고른 칸 약 140, 다른 칸 40 이하로 잼)
  function selectedCell(D, W, H, ox, oy, skip){
    const out = [];
    for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLS; i++) {
      if (skip(i, j)) continue;
      let s = 0, n = 0; const x0 = ox + i * PITCH, y0 = oy + j * PITCH;
      for (let k = 5; k < 38; k += 2) for (const [x, y, vx] of [[k, 0, 0], [k, 42, 0], [0, k, 1], [42, k, 1]]) {
        let b = 0; for (let e = -2; e <= 2; e++) { const X = x0 + x + (vx ? e : 0), Y = y0 + y + (vx ? 0 : e); if (X < 0 || Y < 0 || X >= W || Y >= H) continue; const q = (Y * W + X) * 4; b = Math.max(b, D[q] - D[q+2]); }
        s += b; n++;
      }
      out.push({i, j, v: s / n});
    }
    out.sort((a, b) => b.v - a.v);
    return out[0] && out[0].v > 85 && (!out[1] || out[0].v > out[1].v * 1.5) ? out[0] : null;
  }
  let R = [];               // 이어 붙인 가방 줄들: [[{f, n, empty, img}] × 7]
  let unknown = [];         // 이름 모르는 그림: [{f, img, n}]

  function gray(D, W, H){ const o = new Uint8Array(W * H); for (let i = 0; i < W * H; i++) o[i] = (D[i*4] * 3 + D[i*4+1] * 6 + D[i*4+2]) / 10; return o; }
  function score(G, W, x, y, cap){
    let s = 0; for (const p of ANCHOR) { s += Math.abs(G[(y + p[1]) * W + x + p[0]] - p[2]); if (s > cap) return s; } return s;
  }
  function findAnchor(G, W, H){
    const lim = ANCHOR.length * 12;
    if (last && last.x + AW <= W && last.y + AH <= H && score(G, W, last.x, last.y, lim) < lim) return last;
    let best = lim, bx = -1, by = -1;
    for (let y = 0; y + AH <= H; y++) for (let x = 0; x + AW <= W; x++) { const s = score(G, W, x, y, best); if (s < best) { best = s; bx = x; by = y; } }
    return bx < 0 ? null : (last = {x: bx, y: by});
  }
  function readCount(D, W, x0, y0){
    let out = '';
    for (const sx of [34, 28, 22, 16, 10]) {
      let bits = '';
      for (let x = sx; x < sx + 5; x++) for (let y = 31; y < 39; y++) { const i = ((y0 + y) * W + x0 + x) * 4; bits += Math.min(D[i], D[i+1], D[i+2]) > 200 ? '1' : '0'; }
      if (!bits.includes('1')) break;
      let bd = null, bs = 99; for (const [d, t] of DG) { let s = 0; for (let k = 0; k < 40; k++) if (bits[k] !== t[k]) s++; if (s < bs) { bs = s; bd = d; } }
      if (bs > 3) { if (out) break; return null; } // 숫자 앞의 그림 조각이면 거기서 멈추고, 끝자리부터 아니면 가려진 칸
      out = bd + out;
    }
    return out ? +out : null;
  }
  function cellInfo(src, D, W, x0, y0){
    let bright = 0;
    for (let y = y0 + 3; y < y0 + 40; y++) for (let x = x0 + 3; x < x0 + 40; x++) { const i = (y * W + x) * 4; if (Math.max(D[i], D[i+1], D[i+2]) > 90) bright++; }
    // 사신의 조각(土)처럼 아주 어두운 그림은 밝은 점이 거의 없다 → 개수 숫자가 있으면 빈 칸이 아니다
    const n = readCount(D, W, x0, y0);
    if (bright < 15 && n == null) return {empty: true};
    const f = [];
    for (let by = 0; by < 6; by++) for (let bx = 0; bx < 9; bx++) {
      let r = 0, g = 0, b = 0;
      for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { const i = ((y0 + 4 + by * 4 + y) * W + x0 + 3 + bx * 4 + x) * 4; r += D[i]; g += D[i+1]; b += D[i+2]; }
      f.push(r >> 4, g >> 4, b >> 4);
    }
    const g = new Uint8Array(SW * SH); // 숫자가 적힌 아래쪽 띠의 밝기: 앞자리가 가려졌는지 볼 때 씀
    for (let y = 0; y < SH; y++) for (let x = 0; x < SW; x++) { const i = ((y0 + SY + y) * W + x0 + SX + x) * 4; g[y * SW + x] = (D[i] * 3 + D[i+1] * 6 + D[i+2]) / 10; }
    const pic = new Uint8ClampedArray(PW * PW * 4); // 칸 그림 그대로: 설명 창의 큰 그림과 맞춰 볼 때 씀
    for (let y = 0; y < PW; y++) pic.set(D.subarray(((y0 + y) * W + x0) * 4, ((y0 + y) * W + x0 + PW) * 4), y * PW * 4);
    return {f, g, n, pic, x0, y0, src};
  }
  const SX = 5, SY = 26, SW = 34, SH = 15, PW = 42;
  // 37이 7로 줄어 보일 때, 정말 줄었는지 마우스가 앞자리를 가렸는지: 정말 줄었으면 없어진 숫자 자리만 바뀌고 그 둘레 그림은 그대로다
  function frontCovered(o, c){
    if (!o.g || !c.g || o.n == null || c.n == null || o.n === c.n || !String(o.n).endsWith(String(c.n))) return false;
    const end = Math.min(SW, 34 - 6 * String(c.n).length + 5 - SX); let diff = 0;
    for (let y = 0; y < SH; y++) for (let x = 0; x < end; x++) {
      if (Math.abs(o.g[y * SW + x] - c.g[y * SW + x]) < 20) continue;
      let digit = false; for (let b = -2; b <= 2 && !digit; b++) for (let a = -2; a <= 2; a++) { const X = x + a, Y = y + b; if (X >= 0 && Y >= 0 && X < SW && Y < SH && o.g[Y * SW + X] > 190) { digit = true; break; } }
      if (!digit) diff++;
    }
    return diff >= 4;
  }
  // 이 그림에 붙은 이름들. 가장 가까운 그림의 이름만 본다. 사용자가 직접 고른 이름이 있으면 그것 하나, 그림까지 똑같은 물품이 둘이면 둘 다
  function namesOf(f){
    let best = 2; const near = [];
    for (const k of [...icons, ...builtin]) { const d = dist(f, k.f); if (d < 2) { near.push([d, k]); best = Math.min(best, d); } }
    const list = near.filter(([d]) => d < best + SAME / 2).map(([, k]) => k), hand = list.find(k => !k.v);
    if (hand) return [hand.item]; if (list.length) return [...new Set(list.map(k => k.item))];
    return sharedNames(f);
  }
  // 공유된 이름: 2명 이상 확인한 이름이 있으면 그것만 본다. 그래도 여럿이면 모르는 그림으로 두고 마우스를 한 번 올리게 한다
  function sharedNames(f){
    let best = 2; const near = [], by = new Map();
    for (const k of shared) { const d = dist(f, k.f); if (d < 2) { near.push([d, k]); best = Math.min(best, d); } }
    for (const [d, k] of near) if (d < best + SAME / 2) by.set(k.item, (by.get(k.item) || 0) + k.n);
    const all = [...by], sure = all.filter(([, n]) => n >= 2); return (sure.length ? sure : all).map(([it]) => it);
  }
  const mine = (f, item) => [...icons, ...builtin].some(k => k.item === item && dist(k.f, f) < SAME);
  // 칸의 이름. undefined = 모름 (그림이 똑같은 물품이 여럿인데 이 칸이 어느 것인지 아직 모를 때도)
  function who(c){ const l = namesOf(c.f); return l.length < 2 ? l[0] : l.includes(c.name) ? c.name : undefined; }

  // ---------- 설명 창의 큰 그림 ↔ 가방 칸 그림 ----------
  // 큰 그림은 칸 그림을 약 1.5배로 늘린 것이다. 마우스 위치로 칸을 짐작하면 설명 창 폭이 넓거나 칸 가장자리일 때 옆 칸이 되므로 그림으로 찾는다
  const TP = 6, TW = 74;
  function tipPic(D, W, H, t){
    if (t.x < TP || t.y < TP || t.x - TP + TW > W || t.y - TP + TW > H) return null;
    const o = new Uint8ClampedArray(TW * TW * 4); for (let y = 0; y < TW; y++) { const i = ((t.y - TP + y) * W + t.x - TP) * 4; o.set(D.subarray(i, i + TW * 4), y * TW * 4); }
    return o;
  }
  const cvA = document.createElement('canvas'), cvB = document.createElement('canvas'); cvA.width = cvA.height = PW;
  function likeness(T, c, sizes, reach){
    cvA.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(c.pic), PW, PW), 0, 0);
    let best = -1;
    for (const s of sizes) {
      cvB.width = cvB.height = s; const g = cvB.getContext('2d', {willReadFrequently: true}); g.imageSmoothingQuality = 'high'; g.drawImage(cvA, 0, 0, s, s);
      const P = g.getImageData(0, 0, s, s).data, step = reach > 1 ? 2 : 3, pts = [];
      for (let y = 5; y < s * 0.68; y += step) for (let x = 5; x < 56; x += step) pts.push([x, y, (y * s + x) * 4]); // 아래쪽 개수 숫자는 뺀다
      for (let dy = -reach; dy <= reach; dy++) for (let dx = -reach; dx <= reach; dx++) {
        let a = 0, b = 0, aa = 0, bb = 0, ab = 0; const n = pts.length * 3;
        for (const [x, y, i] of pts) { const j = ((y + dy + TP) * TW + x + dx + TP) * 4; for (let z = 0; z < 3; z++) { const p = P[i + z], q = T[j + z]; a += p; b += q; aa += p * p; bb += q * q; ab += p * q; } }
        best = Math.max(best, (n * ab - a * b) / Math.sqrt((n * aa - a * a) * (n * bb - b * b) + 1));
      }
    }
    return best;
  }
  // 설명 창(h)의 그림과 같은 칸. 뚜렷하지 않으면 null
  function findCell(h){
    if (!h || !h.pic) return null;
    const kinds = []; let unseen = false;
    R.forEach((row, r) => row.forEach((c, i) => { if (c.hid) unseen = true; if (!c.f || !c.pic) return; const k = kinds.find(k => dist(k.c.f, c.f) < SAME); if (k) k.at.push([r, i, c]); else kinds.push({c, at: [[r, i, c]]}); }));
    for (const k of kinds) k.s = likeness(h.pic, k.c, [64], 1);
    kinds.sort((a, b) => b.s - a.s); const top = kinds.slice(0, 4); for (const k of top) k.s = Math.max(k.s, likeness(h.pic, k.c, [62, 64, 66], 2)); top.sort((a, b) => b.s - a.s);
    const [a, b] = top; if (!a || a.s < 0.6 || (b && a.s - b.s < 0.06)) return null;
    // 아직 못 본 칸이 있으면 그 칸일 수도 있으니, 줄이 맞거나 아주 닮았을 때만 믿는다
    if (unseen && a.s < 0.9 && !a.at.some(([r]) => r === h.row)) return null;
    const far = ([r, i]) => Math.abs(r - h.row) * 10 + Math.abs(i - h.col); // 똑같은 그림이 여러 칸이면 마우스에 가까운 칸
    return a.at.sort((x, y) => far(x) - far(y))[0][2];
  }

  // 다 없어진 아이템: 보이던 칸에서 사라지고 3초 넘게 다른 칸에도 없으면 한 번만 0개로 알린다 (마우스로 잠깐 집어 든 것과 구분)
  const missing = new Map(); // 아이템 → 처음 안 보인 시각
  const present = () => { const s = new Map(); R.forEach(row => row && row.forEach((c, i) => { if (c && c.f) { const it = who(c); if (it) { if (!s.has(it)) s.set(it, []); s.get(it).push([row, i]); } } })); return s; };
  function soldOut(before, oldRows){
    const now = present(), t = Date.now(), out = [];
    for (const [it, at] of before) if (!now.has(it) && !missing.has(it)) missing.set(it, {t, at: at.map(([row, i]) => [oldRows.indexOf(row), i])});
    const covered = at => at.some(([r, i]) => { const c = R[r] && R[r][i]; return c && (c.hid || (c.f && who(c) === undefined)); });
    for (const [it, {t: at, at: cells}] of missing) if (now.has(it)) missing.delete(it); else if (covered(cells)) continue; else if (t - at >= 3000) { missing.delete(it); out.push({name: it, item: it, count: 0, sure: true}); }
    return out;
  }

  // ---------- 시간당 상재용: 얻은 것 세기 ----------
  // 두 번 연속 똑같이 읽힌 칸만 확실한 것(ok)으로 본다. 그 전까지는 앞서 확실했던 내용(base)으로 센다. base가 null이면 처음 보는 칸
  const steady = (a, b) => a.empty || b.empty ? !!(a.empty && b.empty) : a.n != null && a.n === b.n && dist(a.f, b.f) < SAME;
  function settle(c, o, joined){
    if (c === o || c.hid) return;
    if (!o || o.hid) c.base = null;
    else if (steady(c, o)) { c.ok = true; c.base = null; if (!o.ok && !o.base && !c.empty) joined.push(c); } // joined: 원래 있던 것을 이제야 처음 본 칸 (얻은 것이 아님)
    else c.base = o.ok ? o : o.base || null;
  }
  // {reset: 가방을 처음부터 새로 읽기 시작함, cells: 확실한 칸 수, list, joined: [{f, item, n}]}
  function tracked(reset, joined){
    const list = []; let cells = 0;
    const put = (to, c) => { if (c.empty || c.n == null || !c.f) return; const item = who(c) || '', s = to.find(x => x.item === item && dist(x.f, c.f) < SAME); if (s) s.n += c.n; else to.push({f: c.f, item, n: c.n, img: c.img}); };
    for (const row of R) for (const c of row) { const x = c.ok ? c : c.base; if (x) { cells++; put(list, x); } }
    const first = []; for (const c of joined) put(first, c);
    return {reset, cells, list, joined: first};
  }

  // 새로 본 8줄을 이어 붙인 줄들(R)의 어디에 놓을지: 그림이 같은 줄이 가장 많이 겹치는 위치
  function place(V){
    if (!R.length) return 0;
    const sameRow = (a, b) => {
      let m = 0, real = 0;
      for (let i = 0; i < COLS; i++) { const x = a[i], y = b[i]; if (y.hid || x.hid) continue; if (!x.empty) real++; if ((x.empty && y.empty) || (x.f && y.f && dist(x.f, y.f) < 3)) m++; }
      return real >= 2 && m >= Math.min(5, b.filter(c => !c.hid).length - 1) && m >= 2;
    };
    // 빈칸이 많아 같은 줄이 하나뿐일 때: 겹치는 줄에 어긋나는 칸이 하나도 없으면 믿는다
    const agrees = (a, b) => a.every((x, i) => { const y = b[i]; return x.hid || y.hid || (x.empty && y.empty) || (x.f && y.f && dist(x.f, y.f) < 3); });
    let bestK = null, bestS = 0, clean = false;
    for (let k = -(ROWS - 1); k <= R.length; k++) {
      let s = 0, n = 0, ok = true; for (let r = 0; r < ROWS; r++) { const old = R[k + r]; if (!old) continue; n++; if (sameRow(old, V[r])) s++; if (!agrees(old, V[r])) ok = false; }
      if (s > bestS || (s === bestS && s && ok && !clean)) { bestS = s; bestK = k; clean = ok && n >= 2; }
    }
    return bestS >= 2 || (bestS === 1 && clean) ? bestK : null;
  }

  function read(canvas){
    const W = canvas.width, H = canvas.height;
    const D = canvas.getContext('2d', {willReadFrequently: true}).getImageData(0, 0, W, H).data;
    const a = findAnchor(gray(D, W, H), W, H); if (!a) return null;
    const ox = a.x + GX, oy = a.y + GY; if (ox + PITCH * COLS > W || oy + PITCH * ROWS > H) return null;
    // 설명 창이 떠 있으면 마우스 위치(= 회색 네모 - (109, 30))를 구하고, 그 오른쪽 아래(설명 창·마우스에 가린 칸)는 전에 읽은 값을 그대로 둔다
    const tip = tipBox(D, W, H, ox, oy), cur = tip && {x: tip.x - TIP_DX, y: tip.y - TIP_DY};
    // 폭이 넓은 설명 창은 짐작보다 왼쪽에서 시작하므로 64픽셀 여유를 둔다
    const hidden = (i, j) => cur && ox + (i + 1) * PITCH > cur.x - 64 && oy + (j + 1) * PITCH > cur.y && oy + j * PITCH < cur.y + 250; // 설명 창 높이 약 250
    const V = [];
    for (let j = 0; j < ROWS; j++) { const row = []; for (let i = 0; i < COLS; i++) row.push(hidden(i, j) ? {hid: true} : cellInfo(canvas, D, W, ox + i * PITCH, oy + j * PITCH)); V.push(row); }
    const sc = selectedCell(D, W, H, ox, oy, hidden), sf = sc && V[sc.j][sc.i].f;
    const sel = sf ? {f: sf, j: sc.j, col: sc.i, get row(){ return curK + sc.j; }, get item(){ const c = R[curK + sc.j] && R[curK + sc.j][sc.i]; return who(c && c.f ? c : {f: sf}) || ''; }} : null; // 고른 칸의 아이템 이름 (모르면 '')
    let k = place(V), note = '';
    // 마우스가 있을 만한 칸(짐작)과 설명 창의 큰 그림. 어느 칸인지는 그림으로 정한다(findCell)
    const pic = tip && tipPic(D, W, H, tip);
    const hoverAt = k0 => pic ? {row: k0 + Math.floor((cur.y - oy) / PITCH), col: Math.max(0, Math.min(COLS - 1, Math.floor((cur.x - ox) / PITCH))), pic} : null;
    const tipAt = tip ? {x: tip.x, y: tip.y} : null;
    if (k == null && tip) return {...totals(), note, hover: hoverAt(curK), tip: true, tipAt, sel}; // 가려서 위치를 못 맞추면 수량은 그대로
    if (k == null) { if (R.length) note = '가방 위치를 맞추지 못해 새로 읽었습니다.'; R = []; k = 0; want.clear(); missing.clear(); }
    const reset = !R.length, joined = [];
    const before = present(), came = []; // came: 전과 다른 아이템이 새로 나타난 칸 [새 칸, 옛 칸]
    if (k < 0) for (const h of want.values()) h.row -= k;
    while (k < 0) { R.unshift(null); k++; }
    const oldRows = [...R];
    for (let r = 0; r < ROWS; r++) {
      const old = R[k + r], row = V[r].map((c, i) => {
        if (c.hid) return old && old[i] ? old[i] : {hid: true};
        // 가려져서 숫자를 못 읽은 칸은 전에 읽은 값을 그대로 둔다
        if (!c.empty && c.n == null && old && old[i] && !old[i].empty && old[i].n != null) return old[i];
        // 마우스가 앞자리를 가려 37이 7로 읽힌 경우: 전에 읽은 값을 지킨다
        const o = old && old[i]; if (o && o.f && c.f && dist(o.f, c.f) < 3 && frontCovered(o, c)) return o;
        if (o && o.f && c.f) {
          if (dist(o.f, c.f) < SAME) { if (o.name) c.name = o.name; }
          // 개수는 그대로인데 모르는 그림이 됐으면 마우스가 그림을 가린 것으로 보고 잠깐(4번까지) 전 값을 지킨다
          else if (c.n === o.n && who(o) && who(c) === undefined && (o.kept || 0) < 4) { o.kept = (o.kept || 0) + 1; return o; }
        }
        if (c.f) c.img = thumb(c);
        delete c.src; return c;
      });
      row.forEach((c, i) => settle(c, old && old[i], joined));
      if (old) row.forEach((c, i) => { if (c.f && c.n != null && old[i] && !old[i].hid && old[i] !== c && !(old[i].f && dist(old[i].f, c.f) < 3)) came.push([c, old[i]]); });
      R[k + r] = row;
    }
    // 안 보이는 줄에 있던 아이템이 보이는 칸으로 옮겨 왔으면 옛 자리를 비운다 (두 번 세지 않게). 자리를 맞바꾼 경우 그 자리엔 밀려난 아이템을 둔다
    for (const [c, was] of came) for (let r = 0, done = false; r < R.length && !done; r++) {
      if (!R[r] || (r >= k && r < k + ROWS)) continue;
      const i = R[r].findIndex(x => x && x.f && x.n === c.n && dist(x.f, c.f) < 3);
      if (i >= 0) { if (R[r][i].name) c.name = R[r][i].name; const still = was.f && R.slice(k, k + ROWS).some(row => row.some(x => x.f && dist(x.f, was.f) < 3)); R[r][i] = was.f && !still ? was : {empty: true, ok: true}; done = true; }
    }
    R = R.filter(Boolean); curK = Math.max(0, k);
    for (const [item, h] of want) { const c = findCell(h); if (c) { want.delete(item); if (who(c) === undefined) attach(c, item); } }
    const t = totals(); t.inventory.push(...soldOut(before, oldRows));
    return {...t, note, hover: hoverAt(curK), tip: !!tip, tipAt, sel, track: tracked(reset, joined)};
  }
  function thumb(c){
    const t = document.createElement('canvas'); t.width = 42; t.height = 42;
    t.getContext('2d').drawImage(c.src, c.x0, c.y0, 42, 42, 0, 0, 42, 42);
    return t.toDataURL();
  }
  function totals(){
    const sum = new Map(), list = []; unknown = [];
    for (const row of R) for (const c of row) {
      if (c.empty || c.n == null || !c.f) continue;
      const it = who(c);
      const same = list.find(x => dist(x.f, c.f) < SAME && x.item === (it || '')); if (same) same.n += c.n; else list.push({f: c.f, img: c.img, item: it || '', n: c.n, isNew: it === undefined});
      if (it === undefined) { const u = unknown.find(u => dist(u.f, c.f) < SAME); if (u) u.n += c.n; else unknown.push({f: c.f, img: c.img, n: c.n}); }
      else if (it) sum.set(it, (sum.get(it) || 0) + c.n);
    }
    return {inventory: [...sum].map(([item, count]) => ({name: item, item, count, sure: true})), unknown, list, rows: R.length};
  }
  // 사용자가 직접 고른 이름
  function learn(f, item){
    const l = namesOf(f);
    if (l.length > 1 && l.includes(item)) { for (const row of R) for (const c of row) if (c.f && dist(c.f, f) < SAME && who(c) === undefined) c.name = item; return totals(); } // 그림이 똑같은 물품들 중에서 고른 것
    setIcons([...icons.filter(k => dist(k.f, f) >= SAME), {f, item}]);
    return totals();
  }
  // 설명 창의 이름 + 그림으로 확인한 이름. 그림이 똑같은 다른 물품도 이렇게 확인됐으면 둘 다 남기고 칸마다 구분한다
  function attach(c, item){
    setIcons([...icons.filter(k => dist(k.f, c.f) < SAME ? k.v && k.item !== item : k.item !== item), {f: c.f, item, v: 1}]); // 이 이름이 다른 그림에 잘못 붙어 있었으면 뗀다
    c.name = item; window.Share?.icon(c.f, item, true);
  }
  // 설명 창에서 읽은 이름을, 그 설명 창의 큰 그림과 같은 가방 칸에 붙인다. 바뀐 게 있으면 새 totals, 없으면 null
  function nameHover(h, item){
    const c = findCell(h);
    if (!c) { if (h && h.pic && !R.some(row => row.some(c => c.f && who(c) === item))) { want.delete(item); want.set(item, h); if (want.size > 8) want.delete(want.keys().next().value); } return null; }
    want.delete(item); const was = who(c);
    if (was === item) { pend = null; if (!mine(c.f, item)) attach(c, item); return null; } // 공유로 알던 이름을 직접 확인했으면 내 것으로 남기고 한 명 더한다
    if (was !== undefined) { // 이미 다른 이름이면 같은 결과를 두 번 본 뒤에만 바꾼다
      const key = was + '|' + item; if (pend !== key) { pend = key; return null; }
    }
    pend = null; if (was) for (const row of R) for (const x of row) if (x.f && x !== c && dist(x.f, c.f) < SAME && who(x) === was) x.name = was; // 그림이 똑같은 다른 칸들은 옛 이름 그대로
    attach(c, item); const twin = namesOf(c.f).length > 1; return {...totals(), was: twin ? '' : was || ''}; // was: 이 그림의 옛 이름
  }
  // 고른 칸(sel)이 방금 설명 창을 띄운 칸(h)이 맞는지. 이미 이 이름이 붙은 칸이 있으면 아님
  function isHovered(h, sel, item){
    if (R.some(row => row.some(c => c && c.f && who(c) === item))) return false;
    const c = findCell(h); return !!c && dist(c.f, sel.f) < SAME;
  }
  return {read, learn, totals, nameHover, isHovered, origin: () => last && {x: last.x + GX, y: last.y + GY}, reset(){ R = []; unknown = []; last = null; want.clear(); missing.clear(); },
    // 지금 아는 칸을 모두 '처음 보는 칸'으로 되돌린다 (한참 전에 읽은 가방을 시간당 상재의 시작점으로 쓰지 않게)
    stale(){ for (const row of R) for (const c of row) { c.ok = false; c.base = null; } }};
  }
  // 1~3번 클라이언트. 번호 없이 부르면 1번, reset·learn은 모두에게
  const bags = [make(), make(), make()];
  return {...bags[0], at: k => bags[k], known: () => icons.length,
    reset(){ for (const b of bags) b.reset(); }, learn(f, item){ return bags.map(b => b.learn(f, item))[0]; },
    same: (a, b) => dist(a, b) < SAME,
    checked: () => icons.filter(k => k.v), // 설명 창으로 확인한 이름
    setShared(list, all){ if (all) shared = []; for (const k of list) { const s = k.f.join(), old = shared.find(x => x.item === k.item && x.f.join() === s); if (old) old.n = k.n; else shared.push(k); } },
    forget(){ icons = []; saveIcons(); }};
})();
