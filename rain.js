// 배너에 엽전이 비처럼 내리는 움직임. 배경 그림과 글씨·인물 그림 사이의 칸(#rain)에 그린다
// 윈도우의 "애니메이션 효과"가 꺼져 있어도 움직인다(사용자 컴퓨터가 꺼져 있어 멈춰 보였음)
(() => {
  const c = document.getElementById('rain'), img = document.getElementById('coinImg'); if (!c || !img) return;
  const g = c.getContext('2d'), rnd = (a, b) => a + Math.random() * (b - a);
  let W = 0, H = 0, coins = [], seen = true, last = 0, id = 0;
  // z: 0 = 멀리(작고 흐리고 느림), 1 = 가까이
  const drop = (i, n, y) => { const z = Math.pow(Math.random(), 1.4); return {i, z, x: (i + rnd(.1, .9)) / n, y, r: .026 + .034 * z, v: .15 + .2 * z, tilt: rnd(-.7, .7), a: rnd(0, 6.3), spin: rnd(1.1, 2.3) * (Math.random() < .5 ? -1 : 1), sway: rnd(0, 6.3)}; };
  function size(){
    const w = c.clientWidth, h = c.clientHeight, d = Math.min(devicePixelRatio || 1, 2); if (!w || !h) return;
    W = w; H = h; c.width = w * d; c.height = h * d; g.setTransform(d, 0, 0, d, 0, 0);
    const n = Math.max(7, Math.min(24, Math.round(w / 78)));
    if (n !== coins.length) coins = Array.from({length: n}, (_, i) => drop(i, n, rnd(-.1, 1.05))).sort((a, b) => a.z - b.z);
    draw();
  }
  function draw(){
    g.clearRect(0, 0, W, H); if (!img.complete || !img.naturalWidth) return;
    for (const p of coins) {
      const r = p.r * H, k = Math.cos(p.a), s = Math.max(Math.abs(k), .14), x = p.x * W + Math.sin(p.sway) * r * .5, y = p.y * H;
      g.save(); g.translate(x, y); g.rotate(p.tilt); g.globalAlpha = .5 + .45 * p.z;
      g.fillStyle = '#7a4a18'; g.beginPath(); g.ellipse(r * .13 * Math.sign(k || 1), 0, r * s, r, 0, 0, 7); g.fill(); // 두께
      g.save(); g.scale(s, 1); g.drawImage(img, -r, -r, r * 2, r * 2); g.restore();
      const f = (Math.abs(k) - .93) / .07; // 정면을 볼 때 잠깐 반짝
      if (f > 0) { const q = r * 1.15 * f; g.translate(-r * .4, -r * .5); g.globalAlpha = f * (.45 + .5 * p.z); g.fillStyle = '#fff6d2'; g.beginPath(); for (let j = 0; j < 8; j++) { const t = j * Math.PI / 4, m = j % 2 ? q * .1 : q; g.lineTo(Math.cos(t) * m, Math.sin(t) * m); } g.fill(); }
      g.restore();
    }
  }
  function tick(t){
    id = 0; if (!seen) return; id = requestAnimationFrame(tick);
    if (t - last < 30) return; const dt = Math.min((t - last) / 1000, .1); last = t;
    coins.forEach((p, i) => { p.y += p.v * dt; p.a += p.spin * dt; p.sway += dt; if (p.y > 1 + p.r * 1.5) { const q = drop(p.i, coins.length, 0); Object.assign(p, {x: q.x, y: -p.r * 2 - Math.random() * .25, tilt: q.tilt}); } });
    draw();
  }
  const go = () => { if (!id) id = requestAnimationFrame(tick); };
  img.addEventListener('load', draw);
  new ResizeObserver(size).observe(c); new IntersectionObserver(e => { seen = e[e.length - 1].isIntersecting; if (seen) go(); }).observe(c); // 배너가 안 보이면 쉰다
  size(); go();
})();
