// 정산기 본체: 몬스터 고르기, 전날 대비 획득, 상재 130%, 읽은 결과 반영.
{
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt = n => Math.round(n).toLocaleString('ko-KR');
// 펴지는 단추(날짜·서버·테마): 커서를 대면 펴진다(style.css). 휴대폰과 자판에서는 눌러서 편다
const drops = [...document.querySelectorAll('.drop')], dropBtn = el => el.querySelector('.tnow');
const openDrop = (el, on) => { for (const x of drops) { const o = on && x === el; x.classList.toggle('open', o); dropBtn(x).setAttribute('aria-expanded', o); } el.classList.remove('shut'); };
const shutDrop = el => { openDrop(el, false); if (el.contains(document.activeElement)) dropBtn(el).focus({preventScroll: true}); el.classList.add('shut'); }; // 고른 뒤에는 커서가 떠날 때까지 접어 둔다
for (const el of drops) {
  dropBtn(el).onclick = () => openDrop(el, !el.classList.contains('open'));
  el.addEventListener('mouseleave', () => openDrop(el, false));
  el.addEventListener('keydown', e => { if (e.key === 'Escape') shutDrop(el); });
}
document.addEventListener('click', e => { const p = e.composedPath(); for (const el of drops) if (el.classList.contains('open') && !p.includes(el)) openDrop(el, false); });
const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0'); };
const KEY = 'gersang-calc-mine-v1';

// 내 기록: days = {날짜: {아이템: {prev, now}}} — 이 브라우저에만 저장
const S = {days: {}, selected: [], sangjae: false};
try { Object.assign(S, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) {}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} };
// 드랍 자료에 없어도 처음부터 아는 아이템 (雷는 드랍 자료와 같은 글자 U+F949)
const MAPS = ['', '(水)', '(火)', '(\uF949)', '(風)'].map(e => '오래된 유물지도' + e), MAP_DROPS = MAPS.map(n => n + '(거래불가)'), MORE_ITEMS = [...MAPS, ...MAP_DROPS];
let ITEMS = [], MON = new Map(), NORM = new Map();

// ---------- 몬스터 목록 ----------
const ELEMS = ['전체','火','水','風','雷','土','무'];
let elem = '전체';
// 드랍 자료의 雷은 생김새만 같은 다른 글자(U+F949)라 NFKC로 맞추고, 토 속성은 (地)로 적혀 있다
const elemOf = n => { const m = n.normalize('NFKC').replace(/\s*\[.*\]$/, '').match(/\(([火水風雷土地])\)$/); return m ? (m[1] === '地' ? '土' : m[1]) : '무'; };
const ELEM_NAME = {전체: '전체', 火: '화(火)', 水: '수(水)', 風: '풍(風)', 雷: '뇌(雷)', 土: '토(土)', 무: '무속성'};
$('elems').innerHTML = ELEMS.map(e => `<button class="el${e === elem ? ' on' : ''}" data-e="${e}" title="${ELEM_NAME[e]}" aria-label="${ELEM_NAME[e]}" aria-pressed="${e === elem}"></button>`).join('');
$('elems').onclick = ev => { const b = ev.target.closest('[data-e]'); if (!b) return; elem = b.dataset.e; [...$('elems').children].forEach(c => { c.classList.toggle('on', c === b); c.setAttribute('aria-pressed', c === b); }); drawList(); };
// 드랍률 탭: 왼쪽에서 몬스터를 누르면 오른쪽에 아이템별 확률(높은 순). 상재 탭에서 고른 몬스터와는 별개
let RATES = new Map(), rateOf = '';
const pct = r => +(r * 100).toPrecision(6) + '%';
function drawRates(){
  if (!RATES.size) return;
  if (!rateOf) rateOf = picks('all').find(n => RATES.has(n)) || [...MON.keys()][0];
  const q = $('rq').value.trim();
  $('rlist').innerHTML = [...MON.keys()].filter(n => !q || n.includes(q)).sort((a, b) => a.includes('[도감 외') - b.includes('[도감 외')).map(n => `<button data-r="${esc(n)}" aria-pressed="${n === rateOf}" class="${n === rateOf ? 'on' : ''}">${esc(n)}</button>`).join('') || '<p class="muted">찾는 몬스터가 없습니다.</p>';
  drawRate();
}
function drawRate(){
  // 전투 조합: 자기 이름이 없거나(이름을 못 맞춤) 같은 몬스터가 두 번 나오면(조합 여러 개가 섞임) 모르는 것으로 본다
  const g = GROUPS[rateOf] || [], ok = g.some(([m]) => m === rateOf) && new Set(g.map(([m]) => m)).size === g.length && g.every(([m]) => RATES.has(m));
  Sim.show($('rbox'), rateOf, RATES.get(rateOf), ok ? g.map(([m, c]) => [m, c, RATES.get(m)]) : null); // 확률표와 드랍 시뮬레이터 (sim.js)
}
$('rq').oninput = drawRates;
$('rlist').onclick = ev => {
  const b = ev.target.closest('[data-r]'); if (!b) return; rateOf = b.dataset.r;
  for (const x of $('rlist').children) { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-pressed', on); }
  drawRate(); $('rbox').scrollTop = 0;
  if (matchMedia('(max-width:860px)').matches) $('rbox').scrollIntoView({block: 'start', behavior: 'smooth'}); // 휴대폰은 결과가 목록 아래에 있음
};
function drawList(){
  if (!MON.size) return;
  const q = $('q').value.trim(), hide = $('hideExtra').checked, out = [];
  for (const [n, d] of MON) {
    if (q && !n.includes(q)) continue;
    if (hide && /\[도감 외/.test(n)) continue;
    if (elem !== '전체' && elemOf(n) !== elem) continue;
    const mt = mates(n);
    out.push(`<button data-m="${esc(n)}" class="${picks(who).includes(n) ? 'on' : ''}"><span>${esc(n)}${mt.length ? `<em>+ ${esc(mt.join(', '))}</em>` : ''}</span></button>`);
  }
  $('mlist').innerHTML = out.join('') || '<p class="muted">찾는 몬스터가 없습니다.</p>';
}
$('mlist').onclick = ev => { const b = ev.target.closest('[data-m]'); if (b) toggle(b.dataset.m); };
$('q').oninput = drawList; $('hideExtra').onchange = drawList;
// 함께 나오는 몬스터(전투 조합): 고르면 같이 추가, 고른 몬스터를 빼면 같이 들어온 것도 뺀다
let GROUPS = {};
S.auto ||= {}; // 같이 들어온 몬스터 → 데려온 몬스터
const mates = n => (GROUPS[n] || []).map(([m]) => m).filter(m => m !== n && MON.has(m));
// 고른 몬스터는 클라이언트마다 따로: 1번은 S.selected·S.auto, 2·3번은 S.mob[번호] = {selected, auto}
const NOPICK = {selected: [], auto: {}}, mobOf = k => (k ? S.mob?.[k] : S) || NOPICK;
const picks = k => k === 'all' ? [...new Set([0, 1, 2].flatMap(k => mobOf(k).selected))] : mobOf(k).selected;
let who = 0; // 왼쪽 목록에서 고르면 들어갈 클라이언트
const linked = () => [0, 1, 2].filter(k => window.ScreenRead?.connected(k));
const drawMobs = () => { drawFor(); drawList(); drawSel(); drawTable(); };
function toggle(n, k = who){
  const o = k ? ((S.mob ||= {})[k] ||= {selected: [], auto: {}}) : S, i = o.selected.indexOf(n);
  if (i >= 0) {
    o.selected.splice(i, 1); delete o.auto[n];
    for (const [m, by] of Object.entries(o.auto)) if (by === n) { delete o.auto[m]; const j = o.selected.indexOf(m); if (j >= 0) o.selected.splice(j, 1); }
  } else {
    o.selected.push(n); delete o.auto[n];
    for (const m of mates(n)) if (!o.selected.includes(m)) { o.selected.push(m); o.auto[m] = n; }
  }
  save(); drawMobs();
}
// 몬스터를 넣을 번호 고르기. 연결된 번호만, 2번이나 3번이 연결됐을 때만 보인다
function drawFor(){
  const l = linked(), box = $('mobFor'); if (!l.includes(who)) who = l[0] || 0;
  box.hidden = !l.some(k => k);
  const html = l.map(k => `<button data-w="${k}" class="${k === who ? 'on' : ''}" aria-pressed="${k === who}">${k + 1}번</button>`).join('');
  if (box._h !== html) { const f = box.contains(document.activeElement) && document.activeElement.dataset.w; box.innerHTML = box._h = html; if (f) box.querySelector(`[data-w="${f}"]`)?.focus({preventScroll: true}); }
}
$('mobFor').onclick = e => { const b = e.target.closest('[data-w]'); if (!b) return; who = +b.dataset.w; if (view !== 'all' && view !== who) setView(S.cl[who] || !who ? who : 'all'); else drawMobs(); };
// 합계 화면에는 모든 번호의 몬스터가 번호와 함께, 번호를 고른 화면에는 그 번호 것만
const shownFor = () => view === 'all' ? [0, 1, 2] : [view];
function drawSel(){
  const g = n => (GROUPS[n] || []).map(([m, c]) => m + ' ' + c).join(', '), tag = !$('mobFor').hidden || mobOf(1).selected.length || mobOf(2).selected.length;
  $('sel').innerHTML = shownFor().map(k => { const o = mobOf(k); return o.selected.length ? (tag ? `<b class="who">${k + 1}번</b>` : '') + o.selected.map(n => o.auto[n]
    ? `<button class="chip mate" data-k="${k}" data-m="${esc(n)}" title="${esc(o.auto[n])} 전투에 함께 나옴 · 눌러서 빼기">${esc(n)} <small>함께</small> ✕</button>`
    : `<button class="chip" data-k="${k}" data-m="${esc(n)}" title="${GROUPS[n] ? '전투 조합: ' + esc(g(n)) + ' · ' : ''}눌러서 해제">${esc(n)} ✕</button>`).join('') : ''; }).join('') || '<span class="muted">왼쪽에서 몬스터를 골라 주세요.</span>';
}
$('sel').onclick = ev => { const b = ev.target.closest('[data-m]'); if (b) toggle(b.dataset.m, +b.dataset.k); };
$('clearSel').onclick = () => { for (const k of shownFor()) if (k) delete S.mob?.[k]; else { S.selected = []; S.auto = {}; } save(); drawMobs(); }; // 보이는 것만 모두 해제

// ---------- 클라이언트 (게임 화면 1~3번 = 0·1·2) ----------
// 하루 기록 {now: 모든 클라이언트를 더한 수량, c: {번호: 그날 읽은 수량}, b: {번호: 그 클라이언트를 처음 연결한 날 원래 있던 수량}}
// c가 없으면 1번만 읽은 것. 그날 안 읽은 클라이언트는 마지막으로 읽은 수량으로 더한다
S.cl ||= {}; // 2·3번을 쓴 적이 있으면 {번호: {first: 처음 읽은 날}}
const KS = [0, 1, 2], used = () => KS.filter(k => !k || S.cl[k]);
let view = 'all'; // 표에 보여 줄 것: 'all'(합계) 또는 번호
const readAt = (e, k) => !e ? null : e.c ? e.c[k] ?? null : k || e.now == null ? null : e.now;
const bornOf = (e, k) => !e?.b ? 0 : k === 'all' ? Object.values(e.b).reduce((a, n) => a + n, 0) : e.b[k] || 0;
// d보다 앞서(incl이면 d까지) 그 클라이언트에서 마지막으로 읽은 수량. 없으면 null
function lastOf(it, k, d, incl){
  if (k && !S.cl[k]) return null;
  for (const x of Object.keys(S.days).filter(x => (incl ? x <= d : x < d) && (!k || x >= S.cl[k].first)).sort().reverse()) { const v = readAt(S.days[x][it], k); if (v != null) return v; }
  return null;
}
// d부터 뒤로 합계를 다시 더한다
function resum(it, d){
  for (const x of Object.keys(S.days).filter(x => x >= d).sort()) {
    const e = S.days[x][it]; if (!e) continue;
    if (!e.c && e.now != null && (lastOf(it, 1, x) != null || lastOf(it, 2, x) != null)) e.c = {0: e.now};
    if (e.c) e.now = KS.reduce((a, k) => a + (lastOf(it, k, x, true) || 0), 0);
  }
}
// 고른 번호를 처음 연결하기 전 날짜는 고칠 수 없다
const locked = d => view > 0 && d < S.cl[view].first;
// 직접 고친 수량 넣기. 합계 화면이면 달라진 만큼을 많이 가진 클라이언트부터 더하고 뺀다
function editCount(d, it, v){
  if (view !== 'all') { setCount(d, it, v, view); return; }
  const l = KS.map(k => [k, lastOf(it, k, d, true)]).filter(([, n]) => n != null).sort((a, b) => b[1] - a[1]);
  if (l.length < 2) { setCount(d, it, v, l[0]?.[0] ?? 0); return; }
  if (v == null) { for (const [k] of l) if (readAt((S.days[d] || {})[it], k) != null) setCount(d, it, null, k); return; }
  let diff = v - l.reduce((a, [, n]) => a + n, 0);
  for (const [k, n] of l) { const to = Math.max(0, n + diff); if (to !== n) setCount(d, it, to, k); diff -= to - n; if (!diff) break; }
}
function setView(v){ view = v; if (v !== 'all') who = v; drawMobs(); refreshAll(); window.ScreenRead?.redraw(); }
$('clBar').onclick = e => { const b = e.target.closest('[data-v]'); if (b) setView(b.dataset.v === 'all' ? 'all' : +b.dataset.v); };
function drawClients(d, ds){
  // 지금 연결된 번호만 보여 준다. 연결을 끊어도 오늘 읽은 것은 합계에 그대로 들어 있다
  const ks = used().filter(k => window.ScreenRead?.connected(k)), bar = $('clBar'); bar.hidden = !ks.length || used().length < 2; if (bar.hidden) return;
  const sums = {all: 0, 0: 0, 1: 0, 2: 0};
  for (const it of Object.keys(S.days[d] || {})) if (counted(it, ds)) { const {unit} = calc(it, 'all'); shares(it).forEach((n, k) => { sums[k] += n * unit; sums.all += n * unit; }); }
  const sum = k => sums[k], off = KS.reduce((a, k) => a + (ks.includes(k) ? 0 : sums[k]), 0); // off: 지금 연결 안 된 번호로 오늘 얻은 금액
  const html = ['all', ...ks].map(k => `<button data-v="${k}" class="${k === view ? 'on' : ''}" aria-pressed="${k === view}"${S.cl[k]?.first === d ? ' title="처음 연결한 날이라 연결한 뒤에 얻은 것만 셉니다"' : ''}>${k === 'all' ? '합계' : k + 1 + '번'} <b>${fmt(sum(k))}</b></button>`).join('') + (off > 0 ? `<small class="muted">합계에는 연결을 끊은 번호의 ${fmt(off)}냥도 들어 있습니다</small>` : '');
  if (bar._h !== html) { const f = bar.contains(document.activeElement) && document.activeElement.dataset.v; bar.innerHTML = bar._h = html; if (f) bar.querySelector(`[data-v="${f}"]`)?.focus({preventScroll: true}); }
}

// ---------- 계산 ----------
function autoPrev(it, cur = $('date').value){
  for (const d of Object.keys(S.days).filter(d => d < cur).sort().reverse()) { const v = S.days[d][it]; if (v && v.now != null) return v.now; }
  return null;
}
function countOf(it, k){
  const d = $('date').value, e = (S.days[d] || {})[it] || {}, ap = k === 'all' ? autoPrev(it) : lastOf(it, k, d);
  const prev = (e.prev != null && !(k > 0) ? e.prev : ap ?? 0) + bornOf(e, k), now = k === 'all' ? e.now ?? null : readAt(e, k);
  return {prev, now, gain: now == null ? 0 : now - prev};
}
// 번호별로 얻은 수. 더하면 늘 합계와 같다: 한쪽에서 줄어든 만큼(다른 번호로 옮긴 것 등)은 많이 늘어난 번호부터 뺀다
function shares(it){
  const n = KS.map(k => S.cl[k] || !k ? Math.max(0, countOf(it, k).gain) : 0); let over = n[0] + n[1] + n[2] - Math.max(0, countOf(it, 'all').gain);
  if (over < 0) n[0] -= over;
  while (over > 0) { const k = n.indexOf(Math.max(...n)), cut = Math.min(over, n[k]); n[k] -= cut; over -= cut; }
  return n;
}
function calc(it, k = view){
  let {prev, now, gain} = countOf(it, k), moved = 0; const base = Prices.get(it);
  if (k !== 'all' && used().length > 1) { const own = shares(it)[k]; if (gain > 0) moved = gain - own; if (gain > 0 || own) gain = own; }
  const mk = Prices.market(it); // 육의전 가격이 있으면 그 값 그대로 (유저 거래라 상재가 붙지 않음)
  const unit = mk ? mk.price : S.sangjae && !Prices.noSangjae(it) ? Math.round(base * 1.3) : base; // 무기(물품취급 마을)는 상재 없음
  return {prev, now, gain, moved, base, mk, unit, money: gain > 0 ? gain * unit : 0};
}
// 아이템의 모든 가격. sang: 상재가(안 붙는 물건은 0), plain·best: 상재를 끄고·켜고 계산할 때 쓰는 값
function priceOf(it){
  const base = Prices.get(it), mk = Prices.market(it), sang = base && !Prices.noSangjae(it) ? Math.round(base * 1.3) : 0;
  return {base, mk, sang, no: Prices.noSangjae(it), plain: mk ? mk.price : base, best: mk ? mk.price : sang || base};
}
// 가방에서만 읽은 아이템(고른 몬스터 드랍표에 없음)을 표·합계에 넣을지
const dropSet = (k = 'all') => new Set(picks(k).flatMap(m => (MON.get(m) || []).map(([i]) => ITEMS[i])));
const counted = (it, ds) => S.showBag !== false || (ds || dropSet()).has(it);
let redraw = false; // 육의전 가격을 넣는 중에 들어온 다시 그리기는 다 넣은 뒤로 미룬다
function drawTable(){
  if (!MON.size) return;
  if (document.querySelector('#tableBox .mkedit')) { redraw = true; refreshCap(); return; }
  const agg = new Map(), d = $('date').value;
  for (const m of picks(view)) for (const [ii, r] of (MON.get(m) || [])) { const it = ITEMS[ii]; if (!agg.has(it)) agg.set(it, []); agg.get(it).push([m, r]); }
  // 화면 공유(가방)로 수량이 들어온 아이템은 고른 몬스터의 드랍표에 없어도 표에 넣는다 (체크를 풀면 뺀다)
  if (S.showBag !== false) { for (const it of Object.keys(S.days[d] || {})) if (!agg.has(it) && calc(it).now != null) agg.set(it, null); }
  // 번호 화면: 다른 번호에서 고른 몬스터의 드랍이라도 이 번호가 얻었으면 금액에 들어가므로 표에도 넣는다
  else if (view !== 'all') { const ds = dropSet(); for (const it of Object.keys(S.days[d] || {})) if (!agg.has(it) && ds.has(it) && calc(it).gain > 0) agg.set(it, null); }
  if (!agg.size) { $('tableBox').innerHTML = '<div class="empty">왼쪽에서 사냥한 몬스터를 고르거나, 위의 "게임 화면 연결"을 누르고 가방을 열면 아이템이 여기에 나옵니다.</div>'; refreshCap(); drawTotal(); return; }
  const iq = $('iq').value.trim(), only = $('onlyHas').checked, rows = [];
  for (const [it, who] of agg) {
    if (iq && !it.includes(iq)) continue;
    if (only && !(calc(it).gain > 0)) continue;
    const w = who ? '드랍: ' + who.map(([m, r]) => m + (r == null ? '' : ' ' + (+(r * 100).toPrecision(3)) + '%')).join(' · ') : '가방에서 읽은 아이템';
    rows.push(`<tr data-i="${esc(it)}"><td class="l" title="${esc(w)}">${esc(it)}${who ? '' : ' <span class="tag">가방</span>'}</td>
      <td class="q"><button class="gain" data-a="edit"></button></td>
      <td class="s"></td><td class="m"></td></tr>`);
  }
  $('tableBox').innerHTML = rows.length ? `<table class="main"><thead>
      <tr><th class="l">아이템</th><th>수량</th><th>가격</th><th>합계</th></tr></thead><tbody>${rows.join('')}</tbody></table>` : '<div class="empty">조건에 맞는 아이템이 없습니다.</div>';
  refreshAll();
}
const old = t => Date.now() - t > Prices.FRESH;
const mkTag = mk => ` <span class="tag${mk.src === 'shared' && old(mk.at) ? ' old' : ''}">${mk.src === 'fixed' ? '고정' : mk.src === 'shared' ? '육의전 공유' : '육의전'}</span>`;
function refreshRow(tr){
  const it = tr.dataset.i, c = calc(it), info = Prices.info(it);
  tr.classList.toggle('has', c.now != null);
  const g = tr.querySelector('.gain');
  if (g) {
    g.textContent = c.now == null ? '—' : (c.gain > 0 ? '+' : '') + fmt(c.gain);
    g.className = 'gain ' + (c.now == null ? '' : c.gain > 0 ? 'pos' : c.gain < 0 ? 'neg' : '');
    g.title = (c.now == null ? '오늘 수량 없음' : `전날 ${fmt(c.prev)}개 → 오늘 ${fmt(c.now)}개` + (c.moved ? ` · 다른 번호에서 줄어든 ${fmt(c.moved)}개는 뺌` : '')) + ((g.disabled = locked($('date').value)) ? '' : ' · 눌러서 오늘 수량 고치기');
  }
  const s = tr.querySelector('.s');
  if (!s.querySelector('.mkedit')) {
    s.innerHTML = `<button class="pr">${c.unit ? fmt(c.unit) : '<span class="muted">—</span>'}${c.mk ? mkTag(c.mk) : info?.shared ? ' <span class="tag">공유</span>' : info?.place ? `<small class="place">${esc(info.place)}</small>` : ''}</button>`;
    const day = t => new Date(t).toLocaleDateString('ko-KR');
    s.firstChild.title = (c.mk?.src === 'fixed' ? `고정 가격 ${fmt(c.mk.price)}냥 · 상재 없음` : c.mk ? `육의전 ${fmt(c.mk.price)}냥 · ${day(c.mk.at)} ${c.mk.src === 'shared' ? `공유 (${c.mk.n}명)` : c.mk.src === 'screen' ? '읽음' : '입력'} · 상재 없음${c.base ? ` (상점가 ${fmt(c.base)}냥)` : ''}`
      : c.base ? `기본가 ${fmt(c.base)}냥${Prices.noSangjae(it) ? ' · 무기라 상재 없음' : S.sangjae ? ' × 1.3' : ''}` + (info?.place ? ` · 물품취급 마을 중 최고가: ${info.place} (게임 날짜 ${info.gameDate})` : '') + (info ? ` · ${day(info.at)} ${info.shared ? `공유 (${info.n}명)` : '읽음'}` : '') : '화면 공유로 Shift 설명 창을 읽으면 들어갑니다') + ' · 눌러서 육의전 가격 넣기';
  }
  tr.querySelector('.m').textContent = c.money ? fmt(c.money) : '';
}
function refreshAll(){
  document.querySelectorAll('#tableBox tr[data-i]').forEach(refreshRow);
  if (typeof refreshCap === 'function') refreshCap();
  document.querySelectorAll('.sjToggle').forEach(x => x.checked = !!S.sangjae);
  drawTotal();
}
const two = n => String(n).padStart(2, '0'), WEEK = '일월화수목금토';
let calM = '', calD = '', calKey = '';
function drawDay(){
  const d = $('date').value, t = today(); if (!d) return; if (d !== calD) { calD = d; calM = d.slice(0, 7); }
  const has = new Set(Object.keys(S.days).filter(x => x.startsWith(calM) && Object.values(S.days[x]).some(e => e.now != null)));
  const key = [d, t, calM, ...has].join(); if (key === calKey) return; calKey = key;
  const [y, m, n] = d.split('-').map(Number), [cy, cm] = calM.split('-').map(Number), first = new Date(cy, cm - 1, 1).getDay(), last = new Date(cy, cm, 0).getDate();
  $('dateNow').textContent = `${y === +t.slice(0, 4) ? '' : y + '년 '}${m}월 ${n}일 (${d === t ? '오늘' : WEEK[new Date(y, m - 1, n).getDay()]})`;
  $('cal').innerHTML = `<div class="calhd"><button data-mv="-1" aria-label="이전 달">‹</button><b>${cy}년 ${cm}월</b><button data-mv="1" aria-label="다음 달">›</button></div><div class="calg">${[...WEEK].map(w => `<small>${w}</small>`).join('')}${'<i></i>'.repeat(first)}${Array.from({length: last}, (_, i) => { const x = `${calM}-${two(i + 1)}`; return `<button data-d="${x}" class="${x === d ? 'on ' : ''}${x === t ? 'now ' : ''}${has.has(x) ? 'has' : ''}" aria-label="${cm}월 ${i + 1}일${has.has(x) ? ', 기록 있음' : ''}" aria-pressed="${x === d}">${i + 1}</button>`; }).join('')}</div>`;
}
function drawTotal(){
  drawDay();
  const d = $('date').value; let t = 0, np = 0;
  const ds = dropSet();
  for (const it of Object.keys(S.days[d] || {})) { if (!counted(it, ds)) continue; const c = calc(it, 'all'); if (c.gain > 0) { if (!c.unit) np++; t += c.money; } }
  drawClients(d, ds); window.Battle?.draw();
  $('total').textContent = fmt(t) + ' 냥';
  $('sumLab').textContent = '총 판매금액' + (np ? ` · 가격 없는 아이템 ${np}개` : '');
  const pd = Object.keys(S.days).filter(x => x < d && Object.keys(S.days[x]).length).sort();
  $('prevInfo').textContent = pd.length ? '' : '전날 기록 없음';
  window.Tabs?.changed(); // 다른 탭(1시간·히스토리·인벤토리)도 같이 다시 계산
}
function setCount(d, it, v, k = 0){
  const day = (S.days[d] ||= {}), e = (day[it] ||= {});
  if (k && !e.c) e.c = e.now != null ? {0: e.now} : {};
  if (!e.c) { if (v == null) delete e.now; else e.now = v; }
  else if (v != null) e.c[k] = v;
  else { delete e.c[k]; if (e.b) { delete e.b[k]; if (!Object.keys(e.b).length) delete e.b; } if (!Object.keys(e.c).length) { delete e.c; delete e.now; } }
  if (!Object.keys(e).length) delete day[it];
  resum(it, d);
}
// 수량 칸을 누르면 오늘 수량을 직접 고칠 수 있다 (보통은 화면 공유로 자동)
$('tableBox').addEventListener('click', ev => {
  const g = ev.target.closest('.gain'); if (!g) return;
  const tr = g.closest('tr'), it = tr.dataset.i, c = calc(it); if (locked($('date').value)) return;
  const td = g.parentElement; td.innerHTML = `<input class="n q" type="number" min="0" inputmode="numeric" value="${c.now ?? ''}" aria-label="오늘 수량" placeholder="오늘 수량">`;
  const inp = td.firstChild; inp.focus(); inp.select();
  let fin = false;
  const done = keep => { if (fin) return; fin = true; if (keep) { editCount($('date').value, it, inp.value === '' ? null : Math.max(0, Math.round(+inp.value))); save(); window.Tabs?.edited($('date').value, it); } td.innerHTML = '<button class="gain" data-a="edit"></button>'; refreshAll(); };
  inp.addEventListener('keydown', e => { if (e.key === 'Enter') inp.blur(); if (e.key === 'Escape') { inp.dataset.x = 1; inp.blur(); } });
  inp.addEventListener('blur', () => done(!inp.dataset.x));
  inp.addEventListener('change', () => done(true));
});
// 가격 칸을 누르면 육의전 가격을 넣는다. 비우면 상점가로 돌아간다
// "67.78만", "1억 2000만", "677,800" 모두 된다. 못 알아보면 NaN, 비었으면 0
function parseNyang(t){
  t = t.replace(/[\s,냥]/g, ''); if (!t) return 0;
  const m = t.match(/^(?:(\d+(?:\.\d+)?)억)?(?:(\d+(?:\.\d+)?)만)?(\d+(?:\.\d+)?)?$/);
  return m ? Math.round((+m[1] || 0) * 1e8 + (+m[2] || 0) * 1e4 + (+m[3] || 0)) : NaN;
}
const SERVERS = ['백호','주작','현무','청룡','봉황','해태','세종','신구','단군','비호','태극','화랑','태왕']; // 거리니닷컴 서버 번호 1~13 순서
$('srvs').innerHTML = ['고르지 않음', ...SERVERS].map((n, i) => `<button data-s="${i || ''}">${n}</button>`).join('');
const srvHint = () => {
  $('srvHint').hidden = !window.Share?.on || !!S.server; $('srvNow').textContent = S.server ? SERVERS[S.server - 1] + ' 서버' : '서버 고르기';
  for (const b of $('srvs').children) { const on = b.dataset.s === String(S.server || ''); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }
};
$('srvs').onclick = e => { const b = e.target.closest('[data-s]'); if (!b) return; S.server = b.dataset.s; save(); srvHint(); refreshAll(); shutDrop($('srvDrop')); window.Share?.reload(); };
srvHint();
addEventListener('load', srvHint);
$('tableBox').addEventListener('click', ev => {
  const b = ev.target.closest('.pr'); if (!b) return;
  const tr = b.closest('tr'), it = tr.dataset.i, td = b.parentElement, mk = Prices.market(it);
  td.innerHTML = `<div class="mkedit"><input type="text" class="n" value="${mk ? fmt(mk.price) : ''}" placeholder="육의전 가격" aria-label="육의전 가격" title="예: 67.78만 · ${mk && mk.src !== 'shared' && window.Share?.on ? '비우면 공유 가격, 없으면 상점가' : '비우면 상점가'}">
    ${S.server ? `<a href="https://gerinee.com/trade?server=${S.server}&q=${encodeURIComponent(it)}" target="_blank" rel="noopener noreferrer">시세 보기 ↗</a>` : '<small class="muted">위에서 서버를 고르면 시세 링크가 나옵니다</small>'}</div>`;
  const box = td.firstChild, inp = box.querySelector('input'); inp.focus(); inp.select();
  let fin = false;
  const done = keep => {
    if (fin) return; const v = parseNyang(inp.value);
    if (keep && Number.isNaN(v)) { inp.classList.add('bad'); inp.title = '숫자로 넣어 주세요 (예: 677,800 또는 67.78만)'; if (document.activeElement !== inp) inp.focus(); return; }
    fin = true; box.remove();
    if (keep && v !== (mk?.price || 0)) Prices.setMarket(it, v); else refreshRow(tr);
    if (redraw) { redraw = false; drawTable(); }
  };
  inp.addEventListener('input', () => inp.classList.remove('bad'));
  inp.addEventListener('keydown', e => { if (e.key === 'Enter') done(true); if (e.key === 'Escape') done(false); });
  // 시세 보기를 누르거나 다른 창에 다녀오는 동안에는 열어 둔다
  box.addEventListener('focusout', () => setTimeout(() => { if (!fin && document.hasFocus() && !box.contains(document.activeElement)) done(true); }, 0));
});
// 상재 스위치(각 계산기 맨 위)는 모두 같이 움직인다
document.addEventListener('change', e => { if (e.target.classList?.contains('sjToggle')) { S.sangjae = e.target.checked; save(); refreshAll(); drawCap(); } });
// 날짜: 단추에 커서를 대면 달력이 펴진다. 기록이 있는 날은 점으로 표시
const pickDay = d => { $('date').value = d; drawTable(); drawDay(); shutDrop($('dateDrop')); };
$('toToday').onclick = () => pickDay(today());
$('cal').onclick = e => {
  const b = e.target.closest('button'); if (!b) return; if (b.dataset.d) return pickDay(b.dataset.d);
  const [y, m] = calM.split('-').map(Number), n = new Date(y, m - 1 + +b.dataset.mv, 1); calM = `${n.getFullYear()}-${two(n.getMonth() + 1)}`; drawDay();
  $('cal').querySelector(`[data-mv="${b.dataset.mv}"]`).focus({preventScroll: true});
};
$('onlyHas').onchange = drawTable; $('iq').oninput = drawTable;
$('showBag').checked = S.showBag !== false;
$('showBag').onchange = () => { S.showBag = $('showBag').checked; save(); drawTable(); };
Prices.onChange(refreshAll);

// ---------- 읽은 결과 반영 (screen.js가 부름) ----------
const norm = s => s.normalize('NFKC').replace(/\s+/g, '').replace(/[［\[]/g, '[').replace(/[］\]]/g, ']').replace(/（/g, '(').replace(/）/g, ')');
const match = name => NORM.get(norm(name)) || ITEMS.find(it => norm(it).includes(norm(name)) || norm(name).includes(norm(it))) || '';
const toBase = p => p; // 설명 창 가격은 상재가 붙지 않은 기본가
// 읽은 이름 → 우리 목록의 이름 (띄어쓰기·괄호 모양이 달라도). 목록에 없는 이름은, 점 하나 안 틀리고 읽혔을 때만(add) 새 아이템으로 더한다
// 유물지도는 속성·거래불가를 적는 순서나 띄어쓰기가 달라도 같은 것으로 본다
function mapName(name){
  const t = norm(name); if (!t.includes('유물지도')) return name;
  const e = (t.match(/[水火雷風]/) || [''])[0].replace('雷', '\uF949');
  return '오래된 유물지도' + (e && `(${e})`) + (t.includes('거래불가') ? '(거래불가)' : '');
}
function resolve(name, add){
  if (!name || !ITEMS.length) return '';
  name = mapName(name);
  const hit = NORM.get(norm(name)); if (hit) return hit;
  if (!add || name.length > 30 || !/[가-힣]{2}/.test(name)) return '';
  (S.extra ||= []).push(name); save(); addItems([name]); return name;
}
function addItems(list){
  list = list.filter(it => !NORM.has(norm(it))); if (!list.length) return;
  ITEMS = [...ITEMS, ...list]; for (const it of list) NORM.set(norm(it), it);
  $('allItems').insertAdjacentHTML('beforeend', list.map(it => `<option value="${esc(it)}">`).join(''));
}
// 2026-12-19 잠깐 동안 설명 문장이 새 아이템 이름으로 들어간 적이 있어, 그때 더해진 이름을 한 번만 모두 비운다 (진짜 이름은 다시 보면 들어온다)
if (!S.extraFixed) {
  const bad = new Set((S.extra || []).filter(n => mapName(n) === n && !n.includes('유물지도'))), drop = (key, f) => { try { const v = JSON.parse(localStorage.getItem(key)); if (v) localStorage.setItem(key, JSON.stringify(f(v))); } catch (e) {} };
  if (bad.size) {
    for (const day of Object.values(S.days)) for (const n of bad) delete day[n];
    for (const n of bad) { Prices.setMarket(n, 0); Prices.report(n, 0); }
    drop('gersang-calc-icons-v2', l => l.filter(k => !bad.has(k.item)));
    drop('gersang-calc-names-v1', m => ({...m, names: Object.fromEntries(Object.entries(m.names || {}).filter(([, n]) => !bad.has(n)))}));
  }
  drop('gersang-calc-icons-v2', l => l.map(k => ({...k, item: mapName(k.item)})));
  S.extra = []; S.extraFixed = 1; save();
}
let capRows = [], capSeq = 0, capLate = false, capBusy = false, lastApply = null;
// 저장된 가격(내 가격·공유 가격)으로 표를 채운다. pre: 게임에서 이번에 읽은 것이 아니라 미리 채운 줄. 바뀐 게 있으면 true
function syncCap(){
  const read = new Set(capRows.filter(r => !r.pre).map(r => r.item)), had = new Map(capRows.filter(r => r.pre).map(r => [r.item, r])), out = [];
  let diff = false;
  for (const it of ITEMS) {
    if (read.has(it)) continue;
    const p = Prices.info(it), mk = Prices.market(it); if (!p?.base && !mk) continue;
    const v = p?.base ? {price: p.base, kind: '', place: p.place || '', gameDate: p.gameDate, goods: Prices.noSangjae(it), from: p.shared ? p.n : 0} : {price: mk.price, kind: 'yuk', place: '', goods: false, from: 0};
    let r = had.get(it);
    if (!r) { r = {id: ++capSeq, name: it, item: it, sure: true, ok: true, pre: true, ...v}; diff = true; }
    else if (!r._t && Object.keys(v).some(k => r[k] !== v[k])) { Object.assign(r, v); diff = true; } // 고치는 중인 줄은 그대로 둔다
    had.delete(it); out.push(r);
  }
  if (had.size) diff = true;
  if (diff) capRows = [...capRows.filter(r => !r.pre), ...out.sort((a, b) => a.item.localeCompare(b.item, 'ko'))];
  return diff;
}
function applyResult(res, k = 0){ // k: 수량을 읽은 클라이언트
  capBusy = true; try { // 가격을 저장하는 동안 표의 줄 번호가 바뀌지 않게
  for (const x of res.shop || []) {
    const item = x.item ? resolve(x.item, x.notInList && x.exact) || x.item : match(x.name), pre = capRows.findIndex(r => r.pre && item && r.item === item);
    if (pre >= 0) { if (!(x.price > 0)) continue; capRows.splice(pre, 1); } // 미리 채운 줄은 방금 읽은 줄로 바꿔 맨 위로
    const byItem = capRows.findIndex(r => (item && r.item === item) || r.name === x.name), old = byItem >= 0 ? byItem : x.vid ? capRows.findIndex(r => r.vid === x.vid) : -1;
    const row = {id: old >= 0 ? capRows[old].id : ++capSeq, name: x.name, price: x.price, item, sure: x.sure !== false, place: x.place, gameDate: x.gameDate, icon: x.icon, kind: x.kind, vid: x.vid, goods: !!x.place || x.kind === 'goods', ok: !!item && ITEMS.includes(item) && x.sure !== false && x.price > 0, key: x.key};
    if (!(x.price > 0) && old >= 0) continue; // 무기를 다시 봤을 뿐이면 이미 읽은 가격을 지우지 않는다
    if (row.ok && !row.kind) { Prices.report(item, toBase(x.price), row); window.Recognizer?.remember(x.key, item); row.saved = true; } // 확실히 읽은 가격은 바로 저장
    if (old >= 0) capRows[old] = row; else { capRows.unshift(row); capTop = true; } // 방금 읽은 것이 맨 위
  }
  } finally { capBusy = false; }
  if (res.shop?.length) drawCap();
  const d = today(), applied = [], skipped = [], was = it => readAt((S.days[d] || {})[it], k);
  if (k && res.inventory && !S.cl[k]) { S.cl[k] = {first: d}; save(); refreshAll(); }
  for (const x of res.inventory || []) { const item = x.item ? resolve(x.item) || x.item : match(x.name); if (item && x.sure !== false) applied.push([item, x.count]); else skipped.push(x.name); }
  const changed = applied.filter(([it, c]) => was(it) !== c);
  if (changed.length) {
    lastApply = {d, k, rows: changed.map(([it]) => [it, was(it)])};
    // 처음 연결한 날: 일단 원래 있던 것으로 두고, 그 뒤에 얻은 만큼은 tabs.js가 born으로 알려 준다
    for (const [it, c] of changed) { setCount(d, it, c, k); const e = S.days[d][it]; if (k && S.cl[k].first === d && e.b?.[k] == null) (e.b ||= {})[k] = c; }
    save();
    const fresh = changed.some(([it]) => !document.querySelector(`#tableBox tr[data-i="${CSS.escape(it)}"]`));
    const moved = $('date').value !== d; if (moved) $('date').value = d;
    if (fresh || moved) drawTable(); else refreshAll();
    drawCnt(changed, skipped, k);
  }
  return {shop: (res.shop || []).length, inv: changed.length};
}
function drawCnt(applied, skipped, k){
  $('cntBox').innerHTML = `<div class="cnt"><b>${used().length > 1 ? k + 1 + '번 ' : ''}인벤토리 수량 반영 (${new Date().toLocaleTimeString('ko-KR')})</b> <button class="lnk" id="undo">되돌리기</button><br>
    ${applied.map(([it, c]) => esc(it) + ' ' + fmt(c) + '개').join(' · ')}
    ${skipped.length ? `<br><span class="warn">못 맞춘 것: ${skipped.map(esc).join(' · ')}</span>` : ''}</div>`;
}
$('cntBox').addEventListener('click', e => {
  if (e.target.id !== 'undo' || !lastApply) return;
  for (const [it, v] of lastApply.rows) setCount(lastApply.d, it, v, lastApply.k);
  save(); lastApply = null; refreshAll(); $('cntBox').innerHTML = '<div class="cnt">방금 반영한 수량을 되돌렸습니다.</div>';
});
// 아이템 상재 가격 표: 체크 / 읽은 이름 / 아이템명 / 가격 / 기본가격(상재) / 합계(기본가격 × 오늘 획득)
// 육의전 가격을 넣은 아이템은 여기서도 그 값으로 (두 표의 합계가 어긋나지 않게)
const capUnit = r => Prices.market(r.item) ? Prices.market(r.item).price : S.sangjae && !r.goods && !Prices.noSangjae(r.item) ? Math.round(toBase(r.price) * 1.3) : toBase(r.price);
const capGain = r => ITEMS.includes(r.item) && counted(r.item) ? Math.max(0, calc(r.item, 'all').gain) : 0;
// 이 가격이 어디서 왔는지: 육의전 / 물품취급 마을 / 아직 마을 창을 안 연 무기
const capNote = r => r.pre && !r.goods && Prices.market(r.item)?.src !== 'fixed' ? (r.kind === 'yuk' ? '' : `<small class="muted">${r.from ? `공유 가격 · ${r.from}명` : '내가 저장한 가격'}</small>`) : Prices.market(r.item)?.src === 'fixed' ? '<small class="muted">고정 가격 · 상재 없음</small>' : r.kind === 'yuk' ? '<small class="muted">육의전 최저가</small>' : r.place ? `<small class="muted">${esc(r.place)} (물품취급 마을) · 상재 없음</small>` : r.kind === 'goods' && !r.price ? '<small class="warn">물품취급 마을을 열면 가격이 들어갑니다</small>' : r.goods ? '<small class="muted">무기 · 상재 없음</small>' : '';
let capTop = false;
function drawCap(){
  const box = $('capBox');
  // 이름을 고치는 중에는 다시 그리지 않고, 다 고친 뒤에 그린다 (게임 창에 가 있을 때는 고치는 중이 아님)
  if (document.hasFocus() && box.contains(document.activeElement) && document.activeElement.tagName === 'INPUT' && document.activeElement.type !== 'checkbox') { capLate = true; refreshCap(); return; }
  capLate = false; syncCap();
  if (!capRows.length) { box.innerHTML = '<p class="muted">Shift를 누른 채 아이템에 마우스를 올리면 여기에 나옵니다.</p>'; return; }
  const top = capTop ? 0 : box.querySelector('.tblwrap')?.scrollTop || 0; capTop = false;
  box.innerHTML = `<div class="tblwrap"><table class="captbl"><thead><tr><th>체크</th><th class="l">아이템명</th><th>가격</th>
    <th>${S.sangjae ? '상재 가격' : '기본가격'}</th><th>합계</th></tr></thead><tbody>${capRows.map(r => `
    <tr data-k="${r.id}"><td><label class="c"><input type="checkbox" data-c="ok" ${r.ok ? 'checked' : ''} aria-label="체크"></label></td>
    <td class="l">${r.pre ? `<span class="capnm">${esc(r.item)}</span>` : `<input type="text" list="allItems" data-c="item" value="${esc(r.item || r.name)}" placeholder="아이템 검색" aria-label="아이템명" title="읽은 이름: ${esc(r.name)}">`}${r.item && !ITEMS.includes(r.item) ? '<small class="warn">드랍표에 없는 이름</small>' : ''}${capNote(r)}</td>
    <td><input class="n p" type="number" min="0" data-c="price" value="${r.price || ''}" aria-label="가격"></td>
    <td class="s" data-o="unit"></td><td class="m" data-o="sum"></td></tr>`).join('')}</tbody>
    <tfoot><tr><td colspan="4" class="l">체크한 아이템 총합계</td><td class="m" id="capTotal"></td></tr></tfoot></table></div>
    ${capRows.some(r => !r.pre) ? '<div class="row" style="margin-top:10px"><button class="btn alt" id="capClear">읽은 목록 지우기</button><span class="muted">저장된 가격은 남습니다</span></div>' : ''}`;
  box.querySelector('.tblwrap').scrollTop = top;
  refreshCap();
}
const capRow = tr => capRows.find(r => r.id === +tr.dataset.k); // 줄 순서가 바뀌어도 제 아이템을 찾게 번호로
// 수량이 있는데 합계가 0일 때 그 까닭
function capWhy(r){
  if (!ITEMS.includes(r.item)) return '';
  const c = calc(r.item, 'all'); if (!(c.now > 0)) return '';
  return !counted(r.item) ? '"인벤토리 아이템 포함"이 꺼져 있음' : c.gain <= 0 ? `전날 ${fmt(c.now - c.gain)}개 → 오늘 ${fmt(c.now)}개` : '';
}
function refreshCap(){
  let t = 0;
  document.querySelectorAll('#capBox tr[data-k]').forEach(tr => {
    const r = capRow(tr); if (!r) return;
    const unit = capUnit(r), g = capGain(r), sum = unit * g;
    tr.querySelector('[data-o=unit]').innerHTML = unit ? fmt(unit) + (Prices.market(r.item) ? mkTag(Prices.market(r.item)) : '') : '';
    const m = tr.querySelector('[data-o=sum]'); m.textContent = g ? fmt(sum) : '0'; const why = g ? '' : capWhy(r); if (why) m.insertAdjacentHTML('beforeend', `<small class="muted why">${why}</small>`); m.title = `오늘 획득 ${fmt(g)}개`;
    if (r.ok) t += sum;
  });
  const tot = $('capTotal'); if (tot) tot.textContent = fmt(t) + ' 냥';
}
$('capBox').addEventListener('input', e => {
  const tr = e.target.closest('tr[data-k]'); if (!tr) return; const r = capRow(tr), c = e.target.dataset.c; if (!r) return;
  if (c === 'ok') r.ok = e.target.checked;
  if (c === 'price') { r.price = Math.max(0, Math.round(+e.target.value || 0)); r.place = ''; }
  if (c === 'item') { r.item = resolve(e.target.value.trim()) || e.target.value.trim(); if (ITEMS.includes(r.item)) { r.ok = true; tr.querySelector('[data-c=ok]').checked = true; } }
  if (r.pre && c === 'ok') { refreshCap(); return; } // 미리 채운 줄은 체크만으로 저장하지 않는다 (남의 공유 가격이 내 가격으로 올라가지 않게)
  // 고친 이름·가격도 따로 누를 것 없이 저장
  clearTimeout(r._t); r._t = setTimeout(() => { r._t = 0; if (r.ok && ITEMS.includes(r.item) && r.price > 0) { if (r.kind === 'yuk') Prices.setMarket(r.item, r.price); else Prices.report(r.item, toBase(r.price), r); window.Recognizer?.remember(r.key, r.item); if (r.icon) { window.Bag?.learn(r.icon, r.item); r.icon = null; } } }, 600); // icon: 이름 모르던 가방 칸 그림도 이 이름으로 기억
  refreshCap();
});
Prices.onChange(() => { if (!capBusy && syncCap()) drawCap(); });
$('capBox').addEventListener('focusout', () => setTimeout(() => { if (capLate) drawCap(); }, 0));
$('capBox').addEventListener('click', e => {
  if (e.target.id === 'capClear') { capRows = []; drawCap(); }
});

// ---------- 초기화 ----------
// 1) 보고 있는 날짜의 수량만: 바로 되돌릴 수 있음. 가방이 열려 있으면 곧 다시 읽어 채운다  2) 전부: 이 브라우저의 기록을 모두 지움
let wiped = null;
function drawReset(mode){
  const d = $('date').value, b = $('resetBox'); b.hidden = !mode;
  if (mode === 'ask') b.innerHTML = `<b>무엇을 초기화할까요?</b>
    <div class="row"><button class="btn" data-r="count">${d === today() ? '오늘' : esc(d)} 수량 다시 읽기</button><span class="muted">수량과 읽은 목록만 지웁니다. 가방을 열면 처음부터 다시 셉니다. 가격·아이템 이름·다른 날짜 기록은 남습니다.</span></div>
    <div class="row"><button class="btn alt" data-r="all">전부 초기화</button><span class="muted">모든 날짜의 수량, 가격, 아이템 이름, 고른 몬스터까지 지웁니다.</span></div>
    <button class="lnk" data-r="close">닫기</button>`;
  if (mode === 'sure') b.innerHTML = `<b class="warn">정말 모두 지울까요? 되돌릴 수 없습니다.</b>
    <div class="row"><button class="btn" data-r="yes">네, 모두 지우기</button><button class="btn alt" data-r="close">아니요</button></div>`;
  if (mode === 'done') b.innerHTML = `${esc(wiped.d)} 수량을 초기화했습니다. 가방을 열면 다시 읽습니다. <button class="lnk" data-r="undo">되돌리기</button> <button class="lnk" data-r="close">닫기</button>`;
}
$('resetBtn').onclick = () => drawReset($('resetBox').hidden ? 'ask' : '');
$('resetBox').onclick = e => {
  const r = e.target.dataset.r; if (!r) return;
  if (r === 'close') drawReset('');
  if (r === 'count') {
    const d = $('date').value; wiped = {d, day: S.days[d], cap: capRows}; delete S.days[d]; for (const it in wiped.day) resum(it, d); capRows = []; lastApply = null;
    window.ScreenRead?.restart(); $('cntBox').innerHTML = ''; save(); drawCap(); drawTable(); refreshAll(); drawReset('done');
  }
  if (r === 'undo' && wiped) { if (wiped.day) { S.days[wiped.d] = wiped.day; for (const it in wiped.day) resum(it, wiped.d); } capRows = wiped.cap; wiped = null; save(); drawCap(); drawTable(); refreshAll(); drawReset(''); }
  if (r === 'all') drawReset('sure');
  if (r === 'yes') { const wipe = () => { for (const k of Object.keys(localStorage)) if (k.startsWith('gersang-calc-')) localStorage.removeItem(k); }; wipe(); addEventListener('pagehide', wipe); location.reload(); } // 화면 색만 남긴다
};

// ---------- 화면 색 ----------
function setTheme(t){ document.documentElement.dataset.theme = t; try { localStorage.setItem('gersang-theme', t); } catch (e) {} document.querySelectorAll('#themes [data-t]').forEach(b => { b.classList.toggle('on', b.dataset.t === t); b.setAttribute('aria-pressed', b.dataset.t === t); }); }
// 글꼴 고르기: 테마처럼 이 브라우저에만 기억(직접 고른 때만 저장). 설정창은 바꾼 모습을 보며 고르게 닫지 않는다
function setFont(f, keep) { const bs = [...document.querySelectorAll('#themes [data-f]')]; if (!bs.some(b => b.dataset.f === f)) f = 'hanseok'; document.documentElement.dataset.font = f; if (keep) try { localStorage.setItem('gersang-font', f); } catch (e) {} for (const b of bs) { b.classList.toggle('on', b.dataset.f === f); b.setAttribute('aria-pressed', b.dataset.f === f); } }
$('themes').addEventListener('click', e => { const b = e.target.closest('[data-t],[data-f]'); if (b) b.dataset.t ? setTheme(b.dataset.t) : setFont(b.dataset.f, true); });
for (const ev of ['mouseenter', 'focusin', 'click']) $('themes').addEventListener(ev, () => $('themes').classList.add('seen'), {once: true});
setTheme(document.documentElement.dataset.theme || 'dark');
setFont(document.documentElement.dataset.font);

// ---------- 시작 ----------
$('date').value = today(); drawDay();
drawSel();
fetch('groups.json?v=202701020450').then(r => r.json()).then(g => { GROUPS = g.groups || {}; drawList(); drawSel(); drawRates(); }).catch(() => {});
fetch('drops.json?v=202701020450').then(r => r.json()).then(data => {
  // "(솔로사냥)"이 붙은 이름은 같은 아이템이므로 하나로 합친다
  ITEMS = [...new Set(data.items.map(baseName))]; NORM = new Map(ITEMS.map(it => [norm(it), it]));
  const at = new Map(ITEMS.map((it, i) => [it, i]));
  // 한 몬스터에 둘 다 있으면 일반 사냥 쪽 확률만 남긴다
  // 목록은 가나다순. 이름이 같고 속성만 다르면 위 단추와 같은 火水風雷土 순
  const bare = m => m.normalize('NFKC').replace(/\s*\[도감 외.*\]$/, '').replace(/\([火水風雷土地]\)$/, ''), el = m => ELEMS.indexOf(elemOf(m));
  data.monsters.sort(([a], [b]) => bare(a).localeCompare(bare(b), 'ko', {numeric: true}) || el(a) - el(b));
  RATES = new Map(data.monsters.map(([m, list]) => [m, list.map(([i, r]) => { const b = baseName(data.items[i]); return [b, r, b !== data.items[i]]; }).sort((a, b) => b[1] - a[1])]));
  MON = new Map(data.monsters.map(([m, list]) => {
    const own = new Map(); for (const solo of [false, true]) for (const [i, r] of list) { const b = baseName(data.items[i]); if ((b !== data.items[i]) === solo && !own.has(at.get(b))) own.set(at.get(b), r); }
    return [m, [...own]];
  }));
  for (const day of Object.values(S.days)) for (const it of Object.keys(day)) { const b = mapName(baseName(it)); if (b !== it) { day[b] ||= day[it]; delete day[it]; } }
  $('allItems').innerHTML = ITEMS.map(it => `<option value="${esc(it)}">`).join('');
  addItems([...MORE_ITEMS, ...(S.extra || [])]);
  // 유물지도는 모든 몬스터의 드랍 목록에 넣는다 (사용자 지정 2026-12-19). 확률은 모름
  const maps = MAP_DROPS.map(n => [ITEMS.indexOf(n), null]); for (const list of MON.values()) list.push(...maps);
  drawList(); drawCap(); drawTable(); refreshAll(); drawRates();
}).catch(() => { $('mlist').innerHTML = '<p class="warn">드랍 자료를 불러오지 못했습니다. 새로고침해 주세요.</p>'; });

window.App = {UNKNOWN: '미확인 아이템', drawRates, applyResult, resolve, priceOf, inTotal(){ const ds = dropSet(); return it => counted(it, ds); }, days: () => S.days, sangjae: () => !!S.sangjae, today, server: () => S.server, hasRow: (it, vid) => capRows.some(r => !r.pre && ((it && r.item === it) || (vid && r.vid === vid))),
  // 가방 이름을 고쳤을 때: 예전 이름에 넣었던 오늘 수량 지우기
  clearToday(it, k = 0){ const d = today(); if (readAt((S.days[d] || {})[it], k) == null) return; setCount(d, it, null, k); save(); refreshAll(); },
  view: () => view, clients: used, connChanged(){ const w = who, h = $('mobFor').hidden; drawFor(); if (who !== w || $('mobFor').hidden !== h) { drawList(); drawSel(); } if (view !== 'all' && !window.ScreenRead?.connected(view)) setView('all'); else drawTotal(); }, // 보던 번호의 연결이 끊기면 합계로
  firstDay: k => S.cl[k]?.first === today(),
  // 처음 연결한 날의 클라이언트: 오늘 수량에서 연결한 뒤에 얻은 것(gain: 아이템 → 수)을 뺀 나머지가 원래 있던 것
  born(k, gain){
    let hit = false;
    for (const [it, e] of Object.entries(S.days[today()] || {})) { const c = readAt(e, k); if (c == null) continue; const b = Math.max(0, c - (gain.get(it) || 0)); if (e.b?.[k] !== b) { (e.b ||= {})[k] = b; hit = true; } }
    if (hit) { save(); refreshAll(); }
  }, items: () => ITEMS, selectedItems: (k = 'all') => [...dropSet(k)]};
}
