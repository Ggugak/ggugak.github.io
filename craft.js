// 제작 탭: 용병 / 아이템 / 주술. 제작식은 recipes.json(tools/recipes.py가 거상짱·지플릭스·거상 위키 자료로 만듦), 처음 열 때 받는다.
// 가격: 육의전 = Prices.market(정해진 값 → 내 육의전가 → 공유 육의전가), 없으면 저장된 상점가. 지정가 = 여기서만 쓰는 내 값(공유로 나가지 않는다)
window.Craft = (() => {
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const fmt = n => Math.round(n).toLocaleString('ko-KR');
  const norm = s => s.normalize('NFKC').replace(/\s+/g, '').toLowerCase();
  const KINDS = {m: '용병', i: '아이템', s: '주술'};
  const KEY = 'gersang-calc-craft-v1';
  const S = {kind: 'm', pick: {}, n: 1, mode: 'market', own: {}, modes: {}, via: {}, qty: {}, make: {}}; // pick: {종류: 고른 이름}, own: {재료: 지정가}, modes: {제작식: 한꺼번에 고른 방식}, via: {제작식: {재료: 그 줄만 따로 고른 방식}}, qty: {자리: 원래 개수에서 더하거나 뺀 수}, make: {제작식: 1 = 사지 않고 만든 값으로}
  try { Object.assign(S, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) {}
  if (!KINDS[S.kind]) S.kind = 'm';
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} };
  let R = null, asked = false; // R: 제작식 목록
  const shown = () => !$('p-craft').hidden;
  const id = r => r.g + '|' + r.n;

  // ---------- 계산 ----------
  // 방식(육의전·지정가): 재료 줄에서 고른 것 → 그 계산기 판에서 한꺼번에 고른 것 → 맨 아래 계산기 판을 따른다
  const modeOf = r => S.modes[id(r)] || S.mode;
  const viaOf = (r, name) => S.via[id(r)]?.[name] || modeOf(r);
  const price = (name, mode) => mode === 'own' && S.own[name] > 0 ? {p: S.own[name], src: '지정가'} : market(name);
  // 가격이 적힌 이름과 제작식 이름의 띄어쓰기·'의'·괄호 모양이 달라도 찾는다
  const loose = s => norm(s).replace(/[·_]/g, '').replace(/[\[<]/g, '(').replace(/[\]>]/g, ')').replace(/(?<=[가-힣])의(?=[가-힣])/g, '');
  let alias = null; // {느슨한 이름: 가격이 있는 이름}, 가격이 바뀌면 다시 만든다
  function market(name){
    if (name === '1억지전') return {p: 100000000, src: '지전 1장'};
    let it = App.resolve(name) || name;
    if (!Prices.market(it) && !Prices.get(it)) { if (!alias) { alias = new Map(); for (const n of Prices.names()) if (!alias.has(loose(n)) && (Prices.market(n) || Prices.get(n))) alias.set(loose(n), n); } it = alias.get(loose(name)) || it; }
    const m = Prices.market(it);
    if (m) return {p: m.price, src: {fixed: '정해진 값', shared: '공유 육의전가'}[m.src] || '내 육의전가'};
    const b = Prices.get(it); return b > 0 ? {p: b, src: '상점가'} : null;
  }
  const times = (x, r) => Math.ceil(x.need / (r.q || 1));
  // 재료 한 줄의 값: 가격을 모르거나, 하위 계산기 판에서 '만든 값'을 골랐으면(S.make) 만드는 값
  // path: 이 판이 놓인 자리(맨 아래 제작식>재료>재료…). 고친 개수는 자리마다 따로 기억하고, 횟수가 바뀌어도 더하거나 뺀 만큼은 그대로 둔다
  function line(r, a, n, path){
    const key = path + '>' + a[0], base = a[1] * n, mode = viaOf(r, a[0]);
    const x = {name: a[0], lv: a[2], key, base, need: Math.max(0, base + (S.qty[key] || 0)), sub: a[3] ?? -1, mode, got: price(a[0], mode)};
    x.made = x.sub >= 0 && (!x.got || !!S.make[id(R[x.sub])]);
    if (!x.need) return {...x, sum: 0, miss: [], none: false};
    if (!x.made) return {...x, sum: x.got ? x.got.p * x.need : 0, miss: x.got ? [] : [a[0]], none: !x.got};
    const t = cost(R[x.sub], times(x, R[x.sub]), key);
    return {...x, sum: t.sum, miss: t.miss, none: !(t.sum > 0)};
  }
  function cost(r, n, path = id(r)){
    const rows = r.m.map(a => line(r, a, n, path)), fee = (r.f || 0) * n;
    return {rows, fee, n, sum: fee + rows.reduce((s, x) => s + x.sum, 0), miss: [...new Set(rows.flatMap(x => x.miss))]};
  }

  // ---------- 목록 ----------
  function drawList(){
    const q = norm($('cq').value), box = $('clist'); let g = '', html = '';
    for (const [i, r] of R.entries()) {
      if (r.k !== S.kind || (q && !norm(r.n + r.g).includes(q))) continue;
      if (r.g !== g) { g = r.g; html += `<h3 class="cgrp">${esc(g)}</h3>`; }
      html += `<button data-i="${i}"${id(r) === S.pick[S.kind] ? ' class="on" aria-current="true"' : ''}>${esc(r.n)}</button>`;
    }
    box.innerHTML = html || '<p class="muted" style="padding:10px 6px">찾는 이름이 없습니다.</p>';
  }

  // ---------- 계산기 판 ----------
  // stack: 펼친 하위 재료의 줄 번호들. 맨 아래(0번)는 목록에서 고른 것, 그 위로 하나씩 겹친다
  let stack = [];
  const cur = () => R.find(r => r.k === S.kind && id(r) === S.pick[S.kind]);
  function layers(){
    const r = cur(); if (!r) return [];
    const out = [{r, t: cost(r, S.n)}];
    for (const k of stack) { const p = out.at(-1), x = p.t.rows[k]; if (!x || x.sub < 0) break; out.push({r: R[x.sub], t: cost(R[x.sub], times(x, R[x.sub]), x.key), x}); }
    return out;
  }
  const part = x => x.miss.length && !x.none ? '<small class="miss">모르는 값 빠짐</small>' : '';
  const sumOf = x => x.none ? '-' : fmt(x.sum) + part(x);
  const how = x => x.made ? '만든 값' : x.got ? x.got.src : '가격 모름';
  // 개수 칸: 숫자를 적거나 위아래 단추(누르고 있으면 계속)나 키보드 위아래로 바꾼다. k = 'n'(만들 횟수) 또는 줄 번호
  const stepper = (k, v, w) => `<span class="stp"><input class="n" inputmode="numeric" autocomplete="off" data-q="${k}" aria-label="${esc(w)}" value="${fmt(v)}"><span><button data-step="${k}:1" tabindex="-1" aria-label="${esc(w)} 늘리기"></button><button data-step="${k}:-1" tabindex="-1" aria-label="${esc(w)} 줄이기"></button></span></span>`;
  const undo = (x, i) => x.need === x.base ? '' : `<button data-undo="${i}" title="원래 개수로 되돌리기" aria-label="${esc(x.name)} 원래 개수 ${fmt(x.base)}개로 되돌리기">↺ ${fmt(x.base)}</button>`;
  const seg = (attr, on, w) => `<div class="seg" role="group" aria-label="${esc(w)}">${[['market', '육의전'], ['own', '지정가']].map(([k, t]) => `<button data-${attr}${k}"${on === k ? ' class="on"' : ''} aria-pressed="${on === k}">${t}</button>`).join('')}</div>`;
  const row = (x, i) => {
    const m = market(x.name), skip = x.made && x.got; // skip: 하위 판에서 '만든 값'을 쓰기로 고른 줄. 여기서 육의전·지정가를 누르면 다시 사는 값으로 돌아온다
    const each = x.mode === 'own' && !skip ? `<input class="n own" inputmode="numeric" autocomplete="off" data-own="${esc(x.name)}" aria-label="${esc(x.name)} 지정가" value="${S.own[x.name] ? fmt(S.own[x.name]) : ''}" placeholder="${m ? fmt(m.p) : '가격'}"><small data-h="${i}">${how(x)}</small>`
      : x.made ? '<b>만든 값</b>' : x.got ? `<b>${fmt(x.got.p)}</b><small>${x.got.src}</small>` : '<b class="miss">가격 모름</b>';
    const nm = `${esc(x.name)}${x.lv ? ` <em>${esc(x.lv)}</em>` : ''}`;
    return `<tr><td class="l">${x.sub >= 0 ? `<button class="mk" data-sub="${i}" aria-haspopup="dialog" title="만드는 재료 펼치기">${nm}</button>` : `<span class="cnm">${nm}</span>`}</td><td class="cq">${stepper(i, x.need, x.name + ' 개수')}<span class="cundo" data-z="${i}">${undo(x, i)}</span></td>
      <td class="cp"><div>${seg(`via="${i}:`, skip ? '' : x.mode, x.name + ' 가격')}<span class="ceach">${each}</span></div></td><td class="cs" data-s="${i}">${sumOf(x)}</td></tr>`;
  };
  const body = t => t.rows.map(row).join('') + (t.fee ? `<tr class="fee"><td class="l">수수료</td><td></td><td></td><td class="cs">${fmt(t.fee)}</td></tr>` : '');
  const total = ({t, r}) => {
    const n = (r.q || 1) * t.n, sub = [n > 1 && r.k !== 's' && `1개에 ${fmt(t.sum / n)}냥`, t.miss.length && `<span title="${esc(t.miss.join(', '))}">가격 모르는 재료 ${t.miss.length}가지 빠짐</span>`].filter(Boolean);
    return `<span>총 합계</span><div><b>${fmt(t.sum)}냥</b>${sub.length ? `<small>${sub.join(' · ')}</small>` : ''}</div>`;
  };
  // 하위 계산기 판: 상위 계산에 산 값과 만든 값 중 무엇을 넣을지(사는 값을 알 때만 고른다)
  const useHtml = ({x, t}) => !x || !x.got ? ''
    : `<div class="cuse"><span>상위 계산에 넣을 값</span><div class="seg" role="group" aria-label="상위 계산에 넣을 값">${[[0, '사는 값', x.got.p * x.need], [1, '만든 값', t.sum]].map(([k, w, v]) => `<button data-use="${k}"${x.made === !!k ? ' class="on"' : ''} aria-pressed="${x.made === !!k}">${w} <b>${fmt(v)}</b></button>`).join('')}</div></div>`;
  function inner(l, d, all){
    const {r, t, x} = l, ms = new Set(t.rows.map(y => y.mode));
    const info = [r.r && ['조건', r.r.join(', ')], r.t && ['주술할 아이템', r.t + (/강화된|세공된/.test(r.m[0][0]) ? '' : ' (값은 따로)')], r.a && ['붙는 능력', r.a]].filter(Boolean);
    return `<div class="chead">${d ? `<button class="cx" data-back="${d - 1}" aria-label="${esc(r.n)} 닫기">×</button>` : ''}
        ${d ? `<p class="ckick">${all.slice(0, d).map((p, i) => `<button data-back="${i}">${esc(p.r.n)}</button>`).join(' › ')}</p>` : ''}
        <h2 tabindex="-1">${esc(r.n)}${r.q > 1 ? ` <small>한 번에 ${r.q}개</small>` : ''}</h2></div>
      ${info.length ? `<dl class="cinfo">${info.map(([a, b]) => `<div><dt>${a}</dt><dd>${esc(b)}</dd></div>`).join('')}</dl>` : ''}
      <div class="cbar">${d ? `<span>필요한 개수 <b>${fmt(x.need)}</b>${r.q > 1 ? ` (${fmt(t.n)}번 제작)` : ''}</span>` : `<div class="cn">${r.k === 's' ? '주술' : '만들'} 횟수 ${stepper('n', S.n, r.k === 's' ? '주술 횟수' : '만들 횟수')}</div>`}
        <div class="call"><span>모두</span>${seg('m="', ms.size === 1 ? [...ms][0] : '', '모든 재료 가격')}</div></div>
      <div class="tw"><div class="csum" aria-live="polite">${total(l)}</div><table class="list craft"><thead><tr><th class="l">재료</th><th>개수</th><th>가격</th><th>금액</th></tr></thead><tbody>${body(t)}</tbody></table></div>
      <div data-u>${useHtml(l)}</div>`;
  }
  const roll = (body, d, cls, attr = '') => `<article class="scrl ${cls}" style="--d:${d}" data-d="${d}" ${attr}><div class="silk"><div class="hin">${body}</div></div></article>`;
  // fresh: 새로 펼치는 계산기 판의 층(그것만 펼쳐진다). 없으면 움직임 없이 다시 그린다
  function drawBox(fresh = -1){
    const box = $('cbox'), all = layers();
    if (!all.length) { box.innerHTML = roll(`<p class="cnone">목록에서 ${KINDS[S.kind]}을 고르면<br>제작식이 여기에 나옵니다.</p>`, 0, 'shut'); return; }
    stack.length = all.length - 1;
    box.innerHTML = all.map((l, d) => roll(inner(l, d, all), d, d === fresh ? 'unroll' : '', `${d ? 'role="dialog" ' : ''}aria-label="${esc(l.r.n)} 제작 계산"${d < all.length - 1 ? ' inert' : ''}`)).join('');
    size(box.children[fresh]);
  }
  const size = el => { const s = el?.querySelector('.silk'); if (s) s.style.setProperty('--h', s.scrollHeight + 'px'); }; // 펼치고 말 높이
  // 가격을 적는 동안에는 칸을 새로 그리지 않고 숫자만 바꾼다
  function fill(){
    for (const [d, l] of layers().entries()) {
      const el = $('cbox').querySelector(`[data-d="${d}"]`); if (!el) return;
      l.t.rows.forEach((x, i) => { const h = el.querySelector(`[data-h="${i}"]`); el.querySelector(`[data-s="${i}"]`).innerHTML = sumOf(x); el.querySelector(`[data-z="${i}"]`).innerHTML = undo(x, i); if (h) h.textContent = how(x); });
      el.querySelector('.csum').innerHTML = total(l); el.querySelector('[data-u]').innerHTML = useHtml(l);
    }
  }
  const topEl = () => $('cbox').querySelector('.scrl:last-child');
  // 펼치고 마는 움직임은 윈도우의 움직임 끄기와 상관없이 보여 준다(사용자가 원한 모양이고, 배너 엽전과 같다). 화면 밀기만 그 설정을 따른다
  const calm = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
  function reach(el){ const t = el.getBoundingClientRect().top, bar = document.querySelector('.tabbar').offsetHeight; if (t < bar || t > innerHeight * .5) el.scrollIntoView({behavior: calm() ? 'auto' : 'smooth', block: 'start'}); }
  function openSub(i){ stack.push(i); drawBox(stack.length); const el = topEl(); el.querySelector('h2').focus({preventScroll: true}); reach(el); }
  let closing = 0;
  function back(d){ // d층까지만 남기고 위의 계산기 판을 말아 올린다
    if (closing || d >= stack.length) return;
    const from = stack[d], els = [...$('cbox').children].slice(d + 1);
    const done = () => { closing = 0; stack.length = Math.min(stack.length, d); drawBox(); const b = topEl()?.querySelector(`[data-sub="${from}"]`); if (b && shown()) { b.focus({preventScroll: true}); const y = b.getBoundingClientRect(); if (y.top < 120 || y.bottom > innerHeight) b.scrollIntoView({block: 'center'}); } };
    for (const e of els) { e.classList.remove('unroll'); size(e); e.classList.add('rollup'); } closing = setTimeout(done, 240);
  }

  function draw(){
    for (const b of document.querySelectorAll('[data-craft]')) { const on = b.dataset.craft === S.kind; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }
    $('cq').placeholder = KINDS[S.kind] + ' 이름 검색';
    if (R) { drawList(); drawBox(0); return; }
    if (asked) return; asked = true; $('cbox').innerHTML = '<p class="muted">제작식을 불러오는 중입니다.</p>';
    fetch('recipes.json?v=202612291803').then(r => { if (!r.ok) throw r.status; return r.json(); }).then(d => { R = d.list; draw(); })
      .catch(() => { asked = false; $('cbox').innerHTML = '<p class="muted">제작식을 불러오지 못했습니다. 새로고침해 주세요.</p>'; });
  }
  const reset = () => { clearTimeout(closing); closing = 0; stack = []; };
  function kind(k){ if (!KINDS[k]) return; if (k !== S.kind) { S.kind = k; $('cq').value = ''; reset(); save(); } if (shown()) { draw(); $('clist').scrollTop = 0; } }
  const typing = () => $('cbox').contains(document.activeElement) && document.activeElement.matches('input');

  $('cq').oninput = () => R && drawList();
  $('cseg').onclick = e => { const b = e.target.closest('[data-craft]'); if (b) kind(b.dataset.craft); };
  $('clist').onclick = e => {
    const b = e.target.closest('[data-i]'); if (!b) return;
    S.pick[S.kind] = id(R[b.dataset.i]); S.n = 1; S.qty = {}; reset(); save();
    for (const x of $('clist').querySelectorAll('.on')) { x.classList.remove('on'); x.removeAttribute('aria-current'); }
    b.classList.add('on'); b.setAttribute('aria-current', 'true'); drawBox(0);
    if (matchMedia('(max-width:860px)').matches) $('cbox').scrollIntoView({behavior: calm() ? 'auto' : 'smooth', block: 'start'});
    else if ($('cbox').getBoundingClientRect().top < 0) reach($('cbox'));
  };
  $('cbox').onclick = e => {
    if (closing) return;
    const el = e.target.closest('.scrl'), at = q => e.target.closest(q);
    if (!el || (stack.length && +el.dataset.d < stack.length)) { if (stack.length) back(stack.length - 1); return; } // 밑에 깔린 계산기 판을 누르면 위의 것을 접는다
    const d = +el.dataset.d, again = q => { save(); drawBox(); topEl().querySelector(q)?.focus({preventScroll: true}); };
    if (at('[data-back]')) back(+at('[data-back]').dataset.back);
    else if (at('[data-sub]')) openSub(+at('[data-sub]').dataset.sub);
    else if (at('[data-m]')) { const m = at('[data-m]').dataset.m, k = id(layers()[d].r); delete S.via[k]; if (d) S.modes[k] = m; else { S.mode = m; delete S.modes[k]; } again(`[data-m="${m}"]`); }
    else if (at('[data-via]')) {
      const v = at('[data-via]').dataset.via, [i, m] = v.split(':'), l = layers()[d], x = l.t.rows[i];
      (S.via[id(l.r)] ??= {})[x.name] = m; if (x.sub >= 0) delete S.make[id(R[x.sub])];
      again(m === 'own' ? `[data-own="${CSS.escape(x.name)}"]` : `[data-via="${v}"]`);
    }
    else if (at('[data-undo]')) { const i = +at('[data-undo]').dataset.undo; setQty(i, layers()[d].t.rows[i].base); const q = topEl().querySelector(`[data-q="${i}"]`); q.value = fmt(layers()[d].t.rows[i].need); q.focus({preventScroll: true}); }
    else if (at('[data-step]')) { if (!held) step(at('[data-step]')); held = false; }
    else if (at('[data-use]')) { const u = at('[data-use]').dataset.use, k = id(layers()[d].r); if (+u) S.make[k] = 1; else delete S.make[k]; again(`[data-use="${u}"]`); }
  };
  // 개수 바꾸기: k = 'n'(만들 횟수) 또는 맨 위 판의 줄 번호
  function setQty(k, v){
    if (k === 'n') { S.n = Math.min(9999, Math.max(1, v || 1)); save(); topEl().querySelector('tbody').innerHTML = body(layers()[0].t); fill(); return; }
    const x = layers().at(-1).t.rows[k], d = Math.min(9999999, Math.max(0, v)) - x.base;
    if (d) S.qty[x.key] = d; else delete S.qty[x.key]; save(); fill();
  }
  const nowQty = k => k === 'n' ? S.n : layers().at(-1).t.rows[k].need;
  function step(b){ const [k, d] = b.dataset.step.split(':'); setQty(k, nowQty(k) + +d); topEl().querySelector(`[data-q="${k}"]`).value = fmt(nowQty(k)); }
  // 단추를 누르고 있으면 계속 바뀐다
  let hold = 0, held = false; const letGo = () => { clearTimeout(hold); hold = 0; };
  $('cbox').addEventListener('pointerdown', e => {
    held = false; letGo(); const b = e.target.closest('[data-step]'); if (!b || e.button || closing || +b.closest('.scrl').dataset.d < stack.length) return;
    const go = () => { if (!b.isConnected) return letGo(); held = true; step(b); hold = setTimeout(go, 70); }; hold = setTimeout(go, 420);
  });
  for (const ev of ['pointerup', 'pointercancel', 'blur']) addEventListener(ev, letGo);
  $('cbox').addEventListener('pointerout', e => { if (hold && e.target.closest('[data-step]')) letGo(); });
  $('cbox').onkeydown = e => {
    if (e.key === 'Escape' && stack.length) { e.stopPropagation(); back(stack.length - 1); return; }
    const k = e.target.dataset.q, d = {ArrowUp: 1, ArrowDown: -1}[e.key]; if (k === undefined || !d) return;
    e.preventDefault(); setQty(k, nowQty(k) + d); e.target.value = fmt(nowQty(k));
  };
  $('cbox').oninput = e => {
    const n = +e.target.value.replace(/[^\d]/g, ''), k = e.target.dataset.q, it = e.target.dataset.own;
    if (k !== undefined) { setQty(k, k !== 'n' && !e.target.value.trim() ? layers().at(-1).t.rows[k].base : n); return; } // 비우면 원래 개수
    if (!it) return;
    if (n > 0) S.own[it] = n; else delete S.own[it];
    for (const x of $('cbox').querySelectorAll('[data-own]')) if (x !== e.target && x.dataset.own === it) x.value = n ? fmt(n) : '';
    save(); fill();
  };
  $('cbox').onchange = e => { const {q, own} = e.target.dataset; if (q !== undefined) e.target.value = fmt(nowQty(q)); else if (own) e.target.value = S.own[own] ? fmt(S.own[own]) : ''; };
  Prices.onChange(() => { alias = null; if (R && shown() && !closing) typing() ? fill() : keepFocus(drawBox); });
  function keepFocus(f){ const a = document.activeElement, q = $('cbox').contains(a) && ['m', 'via', 'sub', 'use', 'back'].map(k => a.dataset[k] !== undefined && `[data-${k}="${a.dataset[k]}"]`).find(Boolean); f(); if (q) topEl().querySelector(q)?.focus({preventScroll: true}); }

  // ---------- 탭에 커서를 올리면 펴지는 메뉴 (탭 줄은 옆으로 밀리게 잘려 있어서 메뉴를 밖에 두고 탭 밑으로 옮긴다) ----------
  const tab = $('t-craft'), menu = $('craftMenu'); let shut = 0;
  const pop = on => {
    clearTimeout(shut); menu.classList.toggle('open', on); tab.setAttribute('aria-expanded', on); if (!on) return;
    const t = tab.getBoundingClientRect(), b = menu.offsetParent.getBoundingClientRect(), w = menu.offsetWidth;
    menu.style.left = Math.max(8, Math.min(t.left + t.width / 2 - w / 2, innerWidth - w - 8)) - b.left + 'px'; menu.style.top = t.bottom - b.top + 'px';
  };
  const soon = () => { clearTimeout(shut); shut = setTimeout(() => pop(false), 160); };
  for (const el of [tab, menu]) { el.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') pop(true); }); el.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') soon(); }); }
  let touch = false; tab.addEventListener('pointerdown', e => { touch = e.pointerType !== 'mouse'; });
  tab.addEventListener('click', () => { if (touch) pop(!menu.classList.contains('open')); touch = false; });
  tab.addEventListener('keydown', e => { if (e.key === 'ArrowDown') { e.preventDefault(); pop(true); menu.querySelector('button').focus(); } });
  menu.addEventListener('keydown', e => {
    const bs = [...menu.querySelectorAll('button')], i = bs.indexOf(document.activeElement), d = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
    if (e.key === 'Escape') { pop(false); tab.focus(); } if (d) { e.preventDefault(); bs[(i + d + bs.length) % bs.length].focus(); }
  });
  menu.onclick = e => { const b = e.target.closest('[data-craft]'); if (!b) return; pop(false); kind(b.dataset.craft); Tabs.show('craft'); tab.focus({preventScroll: true}); };
  document.addEventListener('pointerdown', e => { if (!menu.contains(e.target) && !tab.contains(e.target)) pop(false); });
  document.addEventListener('focusin', e => { if (!menu.contains(e.target) && e.target !== tab) pop(false); });
  return {draw, kind, _test: {S, cost, line, layers, list: () => R}};
})();
