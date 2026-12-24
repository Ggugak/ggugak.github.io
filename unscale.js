// 게임 해상도를 바꿔도 읽을 수 있게: 늘어난 화면을 원래 크기로 되살린다.
// 거상은 1024×768로 그린 화면을 고른 해상도로 부드럽게(bilinear) 늘려서 보여 준다.
// (2026-12-19 실제 1280×960 화면으로 확인: 되돌렸다 다시 늘리면 차이가 0.2, 다른 크기로 보면 1.3 이상)
// 늘린 계산을 거꾸로 풀면 원래 점이 거의 그대로 나오므로, 글자·가방 읽기(recognize.js, bag.js)는 고칠 필요가 없다.
window.Unscale = (() => {
  const BASE_W = [1024, 800, 1152, 1280, 1360, 1366, 1440, 1600, 1680, 1920], BASE_H = [768, 600, 720, 800, 864, 900, 960, 1024, 1050, 1080];
  const GOOD = 0.6;  // 맞는 크기라면 차이가 조금 다른 크기로 볼 때의 60% 아래로 뚝 떨어진다
  // 한 방향의 늘리기: 화면 점 i(0~n-1) = 원래 점 k와 k+1을 (1-f) : f로 섞은 것
  const cache = new Map();
  function axis(n, m){
    const id = n + '/' + m; if (cache.has(id)) return cache.get(id);
    const K = new Int32Array(n), F = new Float32Array(n), D = new Float64Array(m).fill(1e-4), E = new Float64Array(m), g = new Float32Array(m), c = new Float32Array(m), e = new Float32Array(m);
    for (let i = 0; i < n; i++) { const p = Math.max(0, Math.min(m - 1, (i + .5) * m / n - .5)), k = Math.min(m - 2, Math.floor(p)), f = p - k; K[i] = k; F[i] = f; D[k] += (1 - f) ** 2; D[k+1] += f * f; E[k] += f * (1 - f); }
    for (let i = 0; i < m; i++) { g[i] = 1 / (D[i] - (i ? E[i-1] * c[i-1] : 0)); c[i] = E[i] * g[i]; e[i] = E[i]; }
    const a = {n, m, K, F, g, c, e}; if (cache.size > 400) cache.clear(); cache.set(id, a); return a;
  }
  // 한 줄을 되돌렸다가 다시 늘렸을 때의 차이 합
  function redo(line, a){
    const {n, m, K, F, g, c, e} = a, r = new Float32Array(m); let s = 0;
    for (let i = 0; i < n; i++) { r[K[i]] += (1 - F[i]) * line[i]; r[K[i]+1] += F[i] * line[i]; }
    r[0] *= g[0]; for (let i = 1; i < m; i++) r[i] = (r[i] - e[i-1] * r[i-1]) * g[i];
    for (let i = m - 2; i >= 0; i--) r[i] -= c[i] * r[i+1];
    for (let i = 4; i < n - 4; i++) s += Math.abs(r[K[i]] * (1 - F[i]) + r[K[i]+1] * F[i] - line[i]);
    return s / (n - 8);
  }
  const mean = (lines, n, m) => { const a = axis(n, m); let s = 0; for (const l of lines) s += redo(l, a); return s / lines.length; };
  // 맞는 크기인지: 몇 점 다른 크기로 볼 때보다 차이가 뚜렷이 작아야 한다
  function fit(lines, n, m){
    const d = mean(lines, n, m), o = Math.min(mean(lines, n, m - 4), mean(lines, n, m + 4));
    return o > 0.3 && d < o * GOOD ? d / o : 1;
  }
  const lum = (D, i) => D[i] * .3 + D[i+1] * .59 + D[i+2] * .11;
  const spread = (a, b, n) => Array.from({length: n}, (_, i) => Math.round(a + (b - a) * (i + .5) / n));

  // 게임 화면이 창 안 어디에 있고(l, t, nw, nh) 원래 크기가 얼마인지(mw, mh). 늘어난 화면이 아니면 null
  function detect(D, W, H){
    let hx = null;
    for (const l of [1, 0, 2, 8]) { // 창 테두리 폭
      const nw = W - 2 * l, lines = spread(H * .12, H * .97, 24).map(y => Float32Array.from({length: nw}, (_, x) => lum(D, (y * W + l + x) * 4)));
      const wide = Math.round(768 * nw / (H - (l ? 26 : 0)));
      for (const mw of new Set([...BASE_W, wide - 1, wide, wide + 1])) { if (mw >= nw - 4) continue; const q = fit(lines, nw, mw); if (q < 1 && (!hx || q < hx.q)) hx = {q, l, nw, mw}; }
      if (hx && hx.q < 0.4) break;
    }
    if (!hx) return null;
    const xs = spread(hx.l + 4, hx.l + hx.nw - 4, 16), col = (t, nh) => xs.map(x => Float32Array.from({length: nh}, (_, y) => lum(D, ((t + y) * W + x) * 4)));
    let best = null; const tops = [0, ...Array.from({length: 61}, (_, i) => i + 20)]; // 제목 줄 높이
    for (const b of hx.l ? [1, 0, 2, 8] : [0]) {
      for (const t of tops) {
        const nh = H - t - b, same = Math.round(nh * hx.mw / hx.nw); let lines = null;
        // 가로와 같은 비율이거나, 화면 비율이 달라 세로만 따로 늘어난 경우
        for (const mh of Math.abs(nh / same - hx.nw / hx.mw) < 0.002 && BASE_H.includes(same) ? [same] : BASE_H.includes(768) && nh > 772 ? [768] : []) {
          if (mh >= nh - 4) continue; lines ||= col(t, nh); const d = mean(lines, nh, mh); if (!best || d < best.d * 0.8) best = {d, t, nh, mh, lines};
        }
      }
      if (best && fit(best.lines, best.nh, best.mh) < 0.4) break;
    }
    if (!best || fit(best.lines, best.nh, best.mh) === 1) return null;
    return {l: hx.l, t: best.t, nw: hx.nw, nh: best.nh, mw: hx.mw, mh: best.mh};
  }

  // 원래 크기로 되살리기: 세로를 먼저 풀고 가로를 푼다
  function restore(D, W, p){
    const {l, t, nw, nh, mw, mh} = p, V = axis(nh, mh), X = axis(nw, mw), S = nw * 3, R = new Float32Array(mh * S), row = new Float32Array(S);
    for (let i = 0; i < nh; i++) {
      for (let x = 0, q = ((t + i) * W + l) * 4, o = 0; x < nw; x++, q += 4) { row[o++] = D[q]; row[o++] = D[q+1]; row[o++] = D[q+2]; }
      const f = V.F[i], h = 1 - f, a = V.K[i] * S, b = a + S; for (let o = 0; o < S; o++) { R[a+o] += h * row[o]; R[b+o] += f * row[o]; }
    }
    for (let i = 0; i < mh; i++) { const a = i * S, g = V.g[i], e = i ? V.e[i-1] : 0; if (!i) for (let o = 0; o < S; o++) R[o] *= g; else for (let o = 0; o < S; o++) R[a+o] = (R[a+o] - e * R[a-S+o]) * g; }
    for (let i = mh - 2; i >= 0; i--) { const a = i * S, c = V.c[i]; for (let o = 0; o < S; o++) R[a+o] -= c * R[a+S+o]; }
    const out = new ImageData(mw, mh), O = out.data, r = new Float32Array(mw * 3), {K, F, g, c, e} = X;
    for (let y = 0; y < mh; y++) {
      const a = y * S; r.fill(0);
      for (let i = 0; i < nw; i++) { const f = F[i], h = 1 - f, k = K[i] * 3, q = a + i * 3; for (let z = 0; z < 3; z++) { const v = R[q+z]; r[k+z] += h * v; r[k+3+z] += f * v; } }
      for (let z = 0; z < 3; z++) r[z] *= g[0];
      for (let i = 1; i < mw; i++) for (let z = 0; z < 3; z++) r[i*3+z] = (r[i*3+z] - e[i-1] * r[i*3-3+z]) * g[i];
      for (let i = mw - 2; i >= 0; i--) for (let z = 0; z < 3; z++) r[i*3+z] -= c[i] * r[i*3+3+z];
      for (let i = 0, o = y * mw * 4; i < mw; i++, o += 4) { O[o] = r[i*3]; O[o+1] = r[i*3+1]; O[o+2] = r[i*3+2]; O[o+3] = 255; }
    }
    return out;
  }

  // 창 크기마다 한 번만 알아낸다. 화면이 어둡거나 넘어가는 중이면 못 찾을 수 있어서 몇 초 뒤 다시 본다
  function make(){
  let size = '', plan = null, next = 0, tries = 0;
  const out = document.createElement('canvas'), og = out.getContext('2d', {willReadFrequently: true});
  function native(cv){
    const W = cv.width, H = cv.height, id = W + 'x' + H, now = Date.now();
    if (id !== size) { size = id; plan = null; next = 0; tries = 0; }
    if (W <= 1030 && H <= 830) return cv; // 원래 크기
    if (!plan && now < next) return cv;
    const D = cv.getContext('2d', {willReadFrequently: true}).getImageData(0, 0, W, H).data;
    if (!plan) { plan = detect(D, W, H); if (!plan) { next = now + Math.min(60000, 4000 * ++tries); return cv; } }
    const im = restore(D, W, plan); out.width = im.width; out.height = im.height; og.putImageData(im, 0, 0); return out;
  }
  return {native, plan: () => plan};
  }
  return {...make(), make, _test: {detect, restore}}; // make: 게임 화면마다 하나씩
})();
