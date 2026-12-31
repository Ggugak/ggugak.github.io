// 전투 횟수: 연결한 게임 화면의 아래쪽 양 끝 판 무늬로 전투 중인지 보고, 평소 화면 → 전투 화면이 될 때마다 1회.
// screen.js가 0.5초마다 see를, app.js가 날짜·합계를 다시 그릴 때 draw를 부른다. 무늬는 battle.json(tools/battle.py가 만듦)
window.Battle = (() => {
  const $ = id => document.getElementById(id);
  const KEY = 'gersang-calc-battle-v1', PW = 250, PH = 110, C = 5, M = 2, NX = PW / C, NY = PH / C;
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } }; // {날짜: [1번, 2번, 3번]}
  const cv = document.createElement('canvas'), g = cv.getContext('2d', {willReadFrequently: true}); cv.width = PW + 2 * M; cv.height = PH + 2 * M;
  let T = null; fetch('battle.json?v=202612311847').then(r => r.json()).then(d => { T = d; }).catch(() => {});

  // 판 하나를 원래 크기로 줄여 밝기로. sx·sy = 게임이 늘어난 배수
  function light(src, W, H, side, sx, sy){
    const w = cv.width, h = cv.height; g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
    g.drawImage(src, side === 'r' ? W - (2 + PW + M) * sx : (2 - M) * sx, H - (3 + PH + M) * sy, w * sx, h * sy, 0, 0, w, h);
    const D = g.getImageData(0, 0, w, h).data, L = new Float32Array(w * h); for (let i = 0; i < L.length; i++) L[i] = D[i*4] * .3 + D[i*4+1] * .59 + D[i*4+2] * .11; return L;
  }
  function cells(L, dx, dy){ // 5점씩 묶기. dx·dy = 창 테두리 때문에 어긋난 만큼
    const o = new Float32Array(NX * NY), w = cv.width;
    for (let y = 0; y < PH; y++) for (let x = 0; x < PW; x++) o[(y / C | 0) * NX + (x / C | 0)] += L[(y + M + dy) * w + x + M + dx] / (C * C);
    return o;
  }
  function like(a, t){ // 무늬가 닮은 정도 (1 = 같음). 전체 밝기가 달라도 된다
    let n = 0, ma = 0, mt = 0; for (let i = 0; i < t.length; i++) if (t[i] !== null) { n++; ma += a[i]; mt += t[i]; } ma /= n; mt /= n;
    let s = 0, p = 0, q = 0; for (let i = 0; i < t.length; i++) if (t[i] !== null) { const x = a[i] - ma, y = t[i] - mt; s += x * y; p += x * x; q += y * y; }
    return s / (Math.sqrt(p * q) + 1e-6);
  }
  // 'fight' 전투 중 | 'field' 평소 | '' 모름(넘어가는 중, 가려짐)
  function look(src, W, H){
    if (!T || !W || !H) return '';
    const sx = W / 1024, best = {fight: -1, field: -1};
    for (const sy of new Set([sx, (H - 27) / 768, H / 768])) {
      const l = light(src, W, H, 'l', sx, sy), r = light(src, W, H, 'r', sx, sy);
      for (const dx of [0, -2, 2]) for (const dy of [0, -2, 2]) {
        const a = cells(l, dx, dy), b = cells(r, dx, dy);
        for (const k in best) best[k] = Math.max(best[k], Math.min(like(a, T[k].l), like(b, T[k].r)));
        if (best.fight > .9) return 'fight'; if (best.field > .9) return 'field';
      }
    }
    return best.fight > .75 && best.fight > best.field + .3 ? 'fight' : best.field > .65 && best.field > best.fight + .3 ? 'field' : '';
  }

  // 번호마다 전투 중인 화면을 마지막으로 본 시각(0 = 평소). 모르는 화면이면 그대로 둔다.
  // 새로고침하거나 연결을 끊었다 다시 이어도 같은 전투를 또 세지 않게 저장하고, 5분이 지났으면 다른 전투로 본다
  const LAST = 'gersang-calc-fighting-v1', SAME = 300000; let last = [0, 0, 0], saved = 0;
  try { const v = JSON.parse(localStorage.getItem(LAST)); if (Array.isArray(v)) last = [0, 1, 2].map(k => +v[k] || 0); } catch (e) {}
  const keep = () => { saved = Date.now(); try { localStorage.setItem(LAST, JSON.stringify(last)); } catch (e) {} };
  function see(k, src, W, H){
    const s = look(src, W, H), t = Date.now(); if (!s) return;
    if (s === 'field') { if (last[k]) { last[k] = 0; keep(); } return; }
    const same = last[k] && t - last[k] < SAME; last[k] = t;
    if (same) { if (t - saved > 5000) keep(); return; }
    keep();
    const all = load(), d = App.today(), n = all[d] ||= [0, 0, 0]; n[k]++;
    try { localStorage.setItem(KEY, JSON.stringify(all)); } catch (e) {}
    draw();
  }
  function draw(){
    const n = load()[$('date').value] || [0, 0, 0], sum = n[0] + n[1] + n[2], many = n.filter(Boolean).length > 1, box = $('fights');
    box.hidden = !sum && !window.ScreenRead?.connected();
    box.textContent = `전투 ${sum.toLocaleString('ko-KR')}회` + (many ? ` (${n.map((c, k) => c && `${k + 1}번 ${c.toLocaleString('ko-KR')}`).filter(Boolean).join(' · ')})` : '');
  }
  return {see, draw, look};
})();
