// 드랍 시뮬레이터 (드랍률 탭): 고른 몬스터를 N마리 잡거나 전투를 N번 한 것처럼 드랍률대로 뽑는다. app.js의 drawRate가 show를 부른다
// 한 마리마다 아이템별로 따로 뽑고, 나오면 1개로 센다. 저장하지 않고, 몬스터나 세는 방식을 바꾸면 처음부터
window.Sim = (() => {
  const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const fmt = n => Math.round(n).toLocaleString('ko-KR'), pct = r => +(r * 100).toPrecision(6) + '%';
  const COUNTS = [1, 10, 100, 1000, 10000];
  let mon = '', list = [], team = null, box = null;       // team: 전투 조합 [[몬스터, 마리 수, 드랍률]] (모르면 null)
  let fight = false, per = 10, solo = false;              // fight: 전투로 세기, per: 조합을 모를 때 한 전투의 마리 수
  let rows = [], got = [], runs = 0, hit = null;

  const gap = p => p >= 1 ? 0 : Math.floor(Math.log(1 - Math.random()) / Math.log1p(-p)); // 나오기 전까지 허탕 친 수
  function times(n, p){ let c = 0; for (let i = gap(p); i < n; i += 1 + gap(p)) c++; return c; } // n마리에서 나온 수
  const atLeast = src => -Math.expm1(src.reduce((a, x) => a + x.c * Math.log1p(-x.p), 0)); // 한 번(한 마리 또는 한 전투)에 하나라도 나올 확률
  // 하나는 나온 것이 확실한 전투에서 나온 수: 처음 나온 마리를 고르고 그 뒤는 그대로 뽑는다
  function some(src){
    let u = Math.random() * atLeast(src), n = 0;
    for (const {p, c} of src) for (let k = 0; k < c; k++) { if (n) { if (Math.random() < p) n++; } else if (u < p) n = 1; else u = (u - p) / (1 - p); }
    return n || 1;
  }

  const crew = () => !fight ? [[mon, 1, list]] : team || [[mon, per, list]];
  const size = () => crew().reduce((a, [, c]) => a + c, 0);
  // 아이템 줄: 여러 몬스터가 같은 아이템을 주면 한 줄로. 솔로사냥이면 같은 아이템의 일반 확률 대신 솔로 확률을 쓴다
  function build(){
    const by = new Map();
    for (const [, c, l] of crew()) for (const [it, p, s] of l) {
      const on = solo ? s || !l.some(([x, , y]) => y && x === it) : !s, id = (s ? 1 : 0) + it; if (!by.has(id)) by.set(id, {it, s, src: [], off: []});
      by.get(id)[on ? 'src' : 'off'].push({p, c});
    }
    rows = [...by.values()].map(r => ({...r, p: atLeast(r.src.length ? r.src : r.off)})).sort((a, b) => b.p - a.p);
    got = rows.map(() => 0); runs = 0; hit = null;
  }
  function hunt(n, skip = -1){ runs += n; hit = null; rows.forEach((r, i) => { if (i !== skip) for (const {p, c} of r.src) got[i] += times(n * c, p); }); }
  function until(i){ const n = 1 + gap(rows[i].p); hunt(n, i); got[i] += some(rows[i].src); hit = {i, n}; }

  function draw(){
    const unit = it => { const p = App.priceOf(it); return App.sangjae() ? p.best : p.plain; }, u1 = fight ? '회' : '마리';
    let sum = 0, none = 0; rows.forEach(({it}, i) => { if (!got[i]) return; const u = unit(it); if (u) sum += u * got[i]; else none++; });
    const key = box.contains(document.activeElement) && document.activeElement.dataset.k;
    const seg = (on, k, t) => `<button class="${on ? 'on' : ''}" aria-pressed="${on}" data-k="${k}">${t}</button>`;
    const html = `<h2>${esc(mon)}</h2>
      <div class="sim" role="group" aria-label="드랍 시뮬레이터"><b>드랍 시뮬레이터</b><div class="seg">${seg(!fight, 'kill', '마리')}${seg(fight, 'fight', '전투')}</div>${COUNTS.map(n => `<button class="chip" data-k="n${n}" data-n="${n}">${fmt(n)}${u1}</button>`).join('')}${rows.some(r => r.s) ? `<label class="c"><input type="checkbox" data-k="solo"${solo ? ' checked' : ''}> 솔로사냥</label>` : ''}${runs ? '<button class="lnk" data-k="clear">처음부터</button>' : ''}</div>
      ${fight ? `<div class="simteam">한 전투: ${team ? esc(team.map(([m, c]) => `${m} ${c}`).join(', ')) : `<input type="number" data-k="per" min="1" max="100" value="${per}" aria-label="한 전투에 나오는 마리 수">마리 <small class="muted">조합을 몰라 직접 적어 주세요</small>`}</div>` : ''}
      <div class="simout" aria-live="polite">${runs ? `<span>${fight ? `전투 <b>${fmt(runs)}회</b> <small class="muted">${fmt(runs * size())}마리</small>` : `잡은 수 <b>${fmt(runs)}마리</b>`}</span><span>예상 금액 <b>${fmt(sum)} 냥</b>${none ? ` <small class="muted">가격 없는 아이템 ${none}개</small>` : ''}</span>` : ''}</div>
      <ul class="rates">${rows.map(({it, s, p, src}, i) => `<li class="${got[i] ? 'got' : ''}${src.length ? '' : ' off'}"><span>${esc(it)}${s ? ' <em>솔로</em>' : ''}${hit?.i === i ? ` <strong>${fight ? `${fmt(hit.n)}번째 전투에서 나옴` : `${fmt(hit.n)}마리 만에 나옴`}</strong>` : ''}</span><i>${got[i] ? '+' + fmt(got[i]) : ''}</i><b>${fight ? pct(+p.toPrecision(3)) : pct(p)}</b><button class="lnk" data-k="u${i}" data-u="${i}"${src.length ? '' : ' disabled'} aria-label="${esc(it)} 나올 때까지 ${fight ? '전투하기' : '잡기'}">나올 때까지</button></li>`).join('')}</ul><p class="muted">${fight ? '확률은 한 전투에서 하나라도 나올 확률 · ' : ''}참고용 · 실제와 다를 수 있음</p>`;
    if (box._h === html) return; box.innerHTML = box._h = html;
    if (key) box.querySelector(`[data-k="${key}"]`)?.focus({preventScroll: true});
  }
  function show(el, name, rates, group){
    if (!box) {
      box = el;
      box.addEventListener('click', e => {
        const b = e.target.closest('button'), k = b?.dataset.k; if (!b) return;
        if (b.dataset.n) hunt(+b.dataset.n); else if (b.dataset.u) until(+b.dataset.u); else if (k === 'clear') build(); else if (k === 'kill' || k === 'fight') { if (fight === (k === 'fight')) return; fight = !fight; build(); } else return;
        draw();
      });
      box.addEventListener('change', e => {
        const t = e.target, k = t.dataset.k; if (k === 'solo') solo = t.checked; else if (k === 'per') per = Math.min(100, Math.max(1, Math.round(+t.value) || 1)); else return;
        build(); box._h = ''; draw();
      });
    }
    const was = team; team = group;
    if (name !== mon || rates !== list || (fight && !was !== !group)) { mon = name; list = rates; build(); }
    draw();
  }
  return {show, _test: {times, gap, some, atLeast}};
})();
