// 탭 네 개: 상재(app.js) / 시간당 상재 / 인벤토리 / 상재 히스토리
// screen.js가 가방을 읽을 때마다 Tabs.track(얻은 것 세기)과 Tabs.bag(가방 목록)을, app.js가 수량·가격이 바뀔 때마다 Tabs.changed를 부른다
window.Tabs = (() => {
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const fmt = n => Math.round(n).toLocaleString('ko-KR');
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) || d; } catch (e) { return d; } };
  const store = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };

  // ---------- 탭 바꾸기 (주소 끝의 #hour 등으로도 바로 열림) ----------
  const NAMES = ['calc', 'hour', 'inv', 'hist', 'rate'];
  let cur = '';
  function show(t){
    if (!NAMES.includes(t)) t = 'calc';
    if (t === cur) return; cur = t;
    for (const n of NAMES) { $('p-' + n).hidden = n !== t; $('t-' + n).setAttribute('aria-selected', n === t); $('t-' + n).tabIndex = n === t ? 0 : -1; }
    if (location.hash.slice(1) !== t) history.replaceState(null, '', t === 'calc' ? location.pathname + location.search : '#' + t);
    draw();
  }
  $('tabs').onclick = e => { const b = e.target.closest('[data-tab]'); if (b) show(b.dataset.tab); };
  $('tabs').onkeydown = e => {
    const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (!d) return;
    show(NAMES[(NAMES.indexOf(cur) + d + NAMES.length) % NAMES.length]); $('t-' + cur).focus();
  };
  addEventListener('hashchange', () => show(location.hash.slice(1)));
  const draw = () => { if (cur === 'hour') { drawHour(); drawPast(); } if (cur === 'hist') drawHist(); if (cur === 'inv') drawInv(); if (cur === 'rate') App.drawRates(); };

  // ---------- 시간당 상재 ----------
  // run: {asked, start(가방을 처음 읽은 때), end, late(끝난 뒤 가방을 다시 읽기 시작한 때), recs}
  // recs: [{f 그림, item 이름('' = 모름), last 지금 보이는 만큼의 수량, ref 아는 전체 수량, gain 얻은 수량, base 시작할 때 있던 것, p 한 번 더 확인할 늘어난 수, low 줄어든 것을 처음 본 때}]
  const HKEY = 'gersang-calc-hour-v1', HOUR = 3600000;
  const H = {run: null, past: [], ...load(HKEY, {})};
  const saveH = () => store(HKEY, H);
  let lastTrack = 0; // 가방을 마지막으로 읽은 때

  function track(t){
    const now = Date.now(), r = H.run, gap = now - lastTrack; lastTrack = now;
    if (!r) return;
    if (!r.start) {
      r.seen = (r.seen || 0) + 1;
      if (!t.cells || r.seen < 2) return; // 시작을 누른 뒤 두 번 읽어, 누르기 직전에 바뀐 수량까지 시작점에 넣는다
      r.start = now; r.end = now + HOUR; r.recs = [];
      for (const u of t.list) add(r.recs, u, true);
      saveH(); if (cur === 'hour') drawHour(); return;
    }
    if (now >= r.end) {
      if (now - r.end > 600000) { finish(); return; } // 끝난 지 10분이 넘었으면 그 뒤에 얻은 것일 수 있어 더 세지 않는다
      if (!r.late) { if (gap < 15000) { finish(); return; } r.late = now; }
    }
    count(r.recs, t, now);
    if (r.late && now - r.late >= 12000) { finish(); return; } // 닫혀 있던 가방을 다시 열었으면 12초 동안 마지막으로 센다
    saveH(); if (cur === 'hour') drawHour();
  }
  const add = (recs, u, base) => { const x = {f: u.f, item: u.item, last: base ? u.n : 0, ref: base ? u.n : 0, gain: 0, base, p: 0, low: 0}; recs.push(x); return x; };
  function count(recs, t, now){
    // 가방을 처음부터 다시 읽기 시작함: 보이는 만큼 다시 쌓아 가고, 알던 수량(ref)보다 많아지면 얻은 것
    if (t.reset) for (const x of recs) { x.last = 0; x.p = 0; x.low = 0; x.re = true; }
    const listed = it => t.list.some(v => v.item === it);
    const find = u => {
      let x = u.item && recs.find(x => x.item === u.item);
      // 이름이 나중에 붙거나 고쳐진 그림: 같은 그림의 기록을 이어서 쓴다
      const y = recs.find(y => y !== x && Bag.same(y.f, u.f) && (!y.item || !listed(y.item)) && (!x || (!y.item && !t.list.some(v => !v.item && Bag.same(v.f, y.f)))));
      if (x && y) { for (const k of ['last', 'ref', 'gain']) x[k] += y[k]; recs.splice(recs.indexOf(y), 1); }
      if (!x && y) { x = y; if (u.item) x.item = u.item; }
      return x;
    };
    for (const u of t.joined) {
      const x = find(u); if (!x) { add(recs, u, true); continue; }
      const was = Math.max(x.ref, x.last); x.last += u.n;
      if (x.last > was) { if (x.re) x.gain += x.last - was; x.ref = x.last; }
    }
    const sum = new Map(recs.map(x => [x, 0]));
    for (const u of t.list) { const x = find(u) || add(recs, u, false); sum.set(x, (sum.get(x) || 0) + u.n); }
    // 마우스가 그림을 가리면 모르는 그림이 잠깐 생긴다. 그동안에는 줄어든 수를 믿지 않는다
    const odd = recs.some(x => !x.item && !x.base && sum.get(x) > 0);
    for (const x of [...recs]) {
      const d = (sum.get(x) || 0) - x.last;
      if (d > 0) { // 두 번 연속 늘어나 있는 만큼만 센다
        const ok = Math.min(d, x.p); x.low = 0;
        if (ok > 0) { x.gain += ok; x.last += ok; x.ref += ok; }
        x.p = d - ok;
      } else {
        x.p = 0;
        if (!d) x.low = 0;
        else if (!x.item && !x.base) recs.splice(recs.indexOf(x), 1); // 잠깐 보였다 사라진 모르는 그림
        else if (!x.low) x.low = now;
        else if (now - x.low >= 6000 && !odd) { x.last += d; x.ref += d; x.low = 0; } // 팔거나 창고에 넣음: 이미 센 것은 그대로 둔다
      }
    }
  }
  const gained = recs => recs.filter(x => x.item && x.gain > 0).map(x => { const p = App.priceOf(x.item); return {item: x.item, n: x.gain, plain: p.plain, best: p.best}; });
  const unnamed = recs => recs.reduce((a, x) => a + (x.item ? 0 : x.gain), 0);
  const unit = x => App.sangjae() ? x.best : x.plain;
  const total = items => items.reduce((a, x) => a + unit(x) * x.n, 0);
  function finish(early){
    const r = H.run; if (!r) return; H.run = null;
    if (!r.start) { saveH(); stopClock(); draw(); return; }
    const items = gained(r.recs), end = early ? Math.min(Date.now(), r.end) : r.end;
    if (!early || items.length) H.past.unshift({start: r.start, end, items, unnamed: unnamed(r.recs)});
    saveH(); stopClock(); draw(); if (!early && Date.now() - end < 1800000) alarm(total(items)); // 한참 지나 다시 연 것이면 조용히 기록만
  }
  $('hStart').onclick = () => {
    if (H.run) return;
    sound(); hush();
    if (Date.now() - lastTrack > 15000) window.Bag?.stale();
    H.run = {asked: Date.now(), start: 0, end: 0, recs: []}; saveH(); startClock(); drawHour();
  };
  $('hStop').onclick = () => finish(true);

  // 가려진 탭에서도 늦춰지지 않게 별도 일꾼(Worker)의 시계를 쓴다
  let clock = null, rang = false;
  function startClock(){
    stopClock(); rang = false;
    try { clock = new Worker(URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 500)'], {type: 'text/javascript'}))); clock.onmessage = tick; }
    catch (e) { const i = setInterval(tick, 500); clock = {terminate: () => clearInterval(i)}; }
    tick();
  }
  function stopClock(){ clock?.terminate(); clock = null; $('tabLeft').textContent = ''; }
  const mmss = ms => { const s = Math.max(0, Math.ceil(ms / 1000)); return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); };
  function tick(){
    const r = H.run, now = Date.now(); if (!r) return;
    $('tabLeft').textContent = r.start ? mmss(r.end - now) : '대기';
    if (cur === 'hour') drawClock();
    if (!r.start || now < r.end) return;
    if (r.late) { if (now - r.late > 60000) finish(); return; } // 마지막으로 세다가 가방을 다시 닫음
    if (now - lastTrack < 15000 || now - r.end > 600000) { finish(); return; } // 가방이 열려 있었으면 바로 끝
    if (!rang) { rang = true; alarm(null); drawClock(); }
  }
  function drawClock(){
    const r = H.run, now = Date.now(), on = window.ScreenRead?.connected?.();
    $('hClock').textContent = r?.start ? mmss(r.end - now) : '60:00';
    $('hStart').hidden = !!r; $('hStop').hidden = !r; $('hStop').textContent = r?.start && now >= r.end ? '지금 끝내기' : r && !r.start ? '취소' : '그만하기';
    const m = !r ? '시작하기 전에 가방을 맨 아래까지 한 번 내려 보면 더 정확합니다.'
      : !on ? (r.start ? '화면 연결이 끊겨 있습니다. 시간은 계속 갑니다. ' : '') + '탭 아래 "게임 화면 연결"을 누르고 가방을 열어 주세요.'
      : !r.start ? '가방을 열어 주세요. 가방을 읽는 순간부터 60분을 잽니다.'
      : now >= r.end ? '1시간이 끝났습니다. 가방을 열어 두시면 마지막으로 한 번 세고 마칩니다.'
      : now - lastTrack > 15000 ? '가방이 닫혀 있습니다. 가방을 열면 그동안 늘어난 것까지 셉니다.'
      : '세는 중입니다. 시작할 때 있던 것은 빼고 늘어난 것만 셉니다.';
    if ($('hMsg').textContent !== m) $('hMsg').textContent = m;
  }
  const itemTable = (items, un) => items.length || un ? `<div class="tw"><table class="list"><thead><tr><th class="l">아이템</th><th>얻은 수량</th><th>가격</th><th>합계</th></tr></thead><tbody>${
    [...items].sort((a, b) => unit(b) * b.n - unit(a) * a.n).map(x => `<tr><td class="l">${esc(x.item)}</td><td>+${fmt(x.n)}</td><td>${unit(x) ? fmt(unit(x)) : '<span class="muted">가격 모름</span>'}</td><td>${unit(x) ? fmt(unit(x) * x.n) : '—'}</td></tr>`).join('')}${
    un ? `<tr><td class="l">이름 모르는 아이템<small class="muted">마우스를 한 번 올리거나 인벤토리 탭에서 이름을 골라 주세요</small></td><td>+${fmt(un)}</td><td>—</td><td>—</td></tr>` : ''}</tbody></table></div>` : '';
  function drawHour(){
    drawClock();
    const r = H.run, items = r ? gained(r.recs) : [], un = r ? unnamed(r.recs) : 0;
    $('hTotal').textContent = fmt(total(items)) + ' 냥';
    $('hLab').textContent = '1시간 동안 얻은 금액' + (App.sangjae() ? ' (상재 포함)' : '');
    $('hTable').innerHTML = itemTable(items, un) || (r?.start ? '<div class="empty">아직 새로 얻은 아이템이 없습니다.</div>' : '<div class="empty">시작을 누르면 그때부터 1시간 동안 얻은 아이템이 여기에 쌓입니다.</div>');
  }
  function drawPast(){
    const open = new Set([...document.querySelectorAll('#hPast details[open]')].map(d => d.dataset.s));
    $('hPast').innerHTML = H.past.length ? H.past.map((p, i) => {
      const s = new Date(p.start), t = d => new Date(d).toLocaleTimeString('ko-KR', {hour: '2-digit', minute: '2-digit'}), min = Math.round((p.end - p.start) / 60000);
      return `<details class="past" data-s="${p.start}"${open.has(String(p.start)) ? ' open' : ''}><summary><span>${s.getMonth() + 1}월 ${s.getDate()}일 ${t(p.start)}~${t(p.end)}</span><span class="muted">${min}분 · ${p.items.length}종</span><b>${fmt(total(p.items))} 냥</b></summary>
        ${itemTable(p.items, 0) || '<p class="muted">얻은 아이템이 없습니다.</p>'}${p.unnamed ? `<p class="muted">이름을 몰라 빠진 아이템 ${fmt(p.unnamed)}개</p>` : ''}<button class="lnk" data-del="${i}">이 기록 지우기</button></details>`; }).join('') : '<p class="muted">끝난 기록이 여기에 남습니다. 가격은 끝났을 때 값으로 남습니다.</p>';
  }
  $('hPast').onclick = e => {
    const b = e.target.closest('[data-del]'); if (!b) return;
    if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = '정말 지울까요? 한 번 더 누르면 지웁니다'; return; }
    H.past.splice(+b.dataset.del, 1); saveH(); drawPast();
  };

  // 알림: 소리 + 맨 위 노란 줄 + 창 제목. 소리는 사용자가 한 번 누른 뒤에만 낼 수 있어서 시작 버튼을 누를 때 준비한다
  let ac = null, blink = 0;
  const TITLE = document.title;
  function sound(){ try { ac ||= new AudioContext(); if (ac.state === 'suspended') ac.resume().catch(() => {}); } catch (e) {} }
  function ring(){
    sound(); if (!ac) return;
    for (let r = 0; r < 4; r++) [880, 1175, 1568].forEach((f, i) => {
      const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + r * 1.4 + i * 0.22;
      o.frequency.value = f; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.35, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
      o.connect(g).connect(ac.destination); o.start(t); o.stop(t + 0.55);
    });
  }
  function alarm(money){
    if (!rang || money == null) ring();
    $('alarm').innerHTML = (money == null ? '1시간이 끝났습니다. 게임에서 가방을 열어 두시면 마지막으로 세고 마칩니다.' : `1시간이 끝났습니다. ${fmt(money)} 냥`) + ' <button class="btn" data-x="see">결과 보기</button><button class="lnk" data-x="close">닫기</button>';
    $('alarm').hidden = false; clearInterval(blink); let on = false;
    blink = setInterval(() => { on = !on; document.title = on ? '🔔 1시간 끝!' : TITLE; }, 1000);
  }
  function hush(){ $('alarm').hidden = true; clearInterval(blink); document.title = TITLE; }
  $('alarm').onclick = e => { const x = e.target.dataset.x; if (!x) return; if (x === 'see') show('hour'); hush(); };

  // ---------- 상재 히스토리 ----------
  // PR: {날짜: {아이템: 그날 가격(상재 적용), 모르면 0}}. 상재 탭의 총액에 들어간 아이템만 적는다 (사용자 지정 2026-12-24)
  // 오늘 것은 계속 새로 적고, 날이 바뀌면 그대로 남는다. 나중에 몬스터나 "인벤토리 아이템 포함"을 바꿔도 지난 날은 그대로다
  const PKEY = 'gersang-calc-dayprice-v2', PR = load(PKEY, {});
  localStorage.removeItem('gersang-calc-dayprice-v1'); // 가방 아이템을 모두 적던 시험판 기록
  let range = +localStorage.getItem('gersang-calc-range') || 7;
  // 날짜마다 얻은 아이템 [아이템, 수량]. 정산표와 같은 방법: 그날 수량 - 그 전 마지막 수량
  function daily(){
    const days = App.days(), last = new Map(), out = new Map(); let first = '';
    for (const d of Object.keys(days).sort()) {
      const got = []; let any = false;
      for (const [it, e] of Object.entries(days[d])) if (e.now != null) { any = true; const g = e.now - (e.prev ?? last.get(it) ?? 0); if (g > 0) got.push([it, g]); }
      for (const [it, e] of Object.entries(days[d])) if (e.now != null) last.set(it, e.now);
      if (!any) continue; if (!first) first = d; out.set(d, got);
    }
    return {first, out};
  }
  function notePrices(){
    if (!App.items().length) return; // 드랍 자료를 받기 전에는 무엇이 총액에 들어가는지 모른다
    const d = App.today(), got = daily().out.get(d); if (!got) return;
    const inn = App.inTotal(), day = {};
    for (const [it] of got) if (inn(it)) day[it] = App.priceOf(it).best || PR[d]?.[it] || 0;
    if (JSON.stringify(day) !== JSON.stringify(PR[d])) { PR[d] = day; store(PKEY, PR); }
  }
  // 상재 탭에서 지난 날짜의 수량을 직접 고친 아이템은 그 날 기록에 넣는다
  function edited(d, it){ if (PR[d] && d !== App.today() && !(it in PR[d])) { PR[d][it] = 0; store(PKEY, PR); } }
  // 기록이 없는 지난 날은, 지금 상재 탭에서 그 날짜를 열었을 때와 같은 아이템을 센다
  function money(d, got, inn){
    let sum = 0, now = false, none = 0; got = got.filter(([it]) => PR[d] ? it in PR[d] : inn(it));
    for (const [it, n] of got) { const own = PR[d]?.[it], p = own || App.priceOf(it).best; if (!p) { none++; continue; } if (!own) now = true; sum += p * n; }
    return {sum, now, none, kinds: got.length};
  }
  const short = n => n >= 1e8 ? +(n / 1e8).toFixed(2) + '억' : n >= 1e4 ? fmt(n / 1e4) + '만' : fmt(n);
  const WEEK = '일월화수목금토';
  let shown = [];
  function drawHist(){
    const {first, out} = daily(), inn = App.inTotal(), all = [], [y, m, dd] = App.today().split('-').map(Number);
    for (let i = 29; i >= 0; i--) {
      const t = new Date(y, m - 1, dd - i), d = t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0') + '-' + String(t.getDate()).padStart(2, '0');
      all.push({d, md: `${t.getMonth() + 1}/${t.getDate()}`, w: WEEK[t.getDay()], first: d === first, rec: out.has(d), ...money(d, d === first ? [] : out.get(d) || [], inn)});
    }
    const add = l => l.reduce((a, x) => a + x.sum, 0);
    $('sum7').textContent = fmt(add(all.slice(-7))) + ' 냥'; $('sum30').textContent = fmt(add(all)) + ' 냥';
    document.querySelectorAll('#range button').forEach(b => { b.classList.toggle('on', +b.dataset.n === range); b.setAttribute('aria-pressed', +b.dataset.n === range); });
    shown = all.slice(-range);
    const max = Math.max(...shown.map(x => x.sum));
    let step = 10 ** Math.floor(Math.log10((max || 1) / 4)); step *= [1, 2, 5, 10].find(k => max / (step * k) <= 4.5) || 10;
    const top = max ? Math.ceil(max / step) * step : 1, ticks = max ? Array.from({length: Math.round(top / step) + 1}, (_, i) => i * step) : [0];
    const big = shown.findIndex(x => x.sum === max), n = shown.length, X = i => (i + 0.5) / n * 100;
    // 기록이 있는 날끼리만 잇는다. 한쪽 끝이라도 지금 가격으로 계산한 날이면 점선
    const pts = shown.map((x, i) => ({...x, i})).filter(x => x.rec && !x.first), lines = pts.slice(1).map((b, k) => { const a = pts[k]; return `<line x1="${X(a.i)}" y1="${100 - a.sum / top * 100}" x2="${X(b.i)}" y2="${100 - b.sum / top * 100}"${a.now || b.now ? ' class="now"' : ''}/>`; }).join('');
    // 금액 글자가 선에 걸치지 않게: 내려오는 길이면 오른쪽, 올라가는 길이면 왼쪽으로 비켜 적는다
    const side = i => { const k = pts.findIndex(p => p.i === i), up = p => p && p.sum > pts[k].sum, l = up(pts[k - 1]), r = up(pts[k + 1]); return l === r || (!l && !r) ? '' : l ? ' class="r"' : ' class="l"'; };
    $('chart').innerHTML = ticks.map(v => `<div class="gl" style="bottom:${v / top * 100}%"><span>${short(v)}</span></div>`).join('') + (max ? `<svg class="ln" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${lines}</svg>` : '') + `<div class="cols" role="img" aria-label="최근 ${range}일 하루마다 상재량 꺾은선 그래프. 숫자는 아래 표로 볼 수 있습니다">${shown.map((x, i) => {
      const h = x.sum / top * 100, dot = max && x.rec && !x.first, lab = range === 7 ? `${x.md} (${x.w})` : (n - 1 - i) % 5 === 0 ? x.md : '';
      return `<div class="col${x.now ? ' now' : ''}" data-i="${i}">${dot ? `<i style="bottom:${h}%"></i>` : ''}${dot && (range === 7 || i === big) ? `<em${side(i)} style="bottom:${h}%">${short(x.sum)}</em>` : ''}${lab ? `<span>${lab}</span>` : ''}</div>`; }).join('')}</div>${max ? '' : '<div class="empty">아직 보여 드릴 기록이 없습니다. 가방을 읽은 날부터 하루씩 쌓입니다.</div>'}`;
    $('chart').dataset.top = top;
    const none = shown.reduce((a, x) => a + x.none, 0);
    $('histNote').textContent = '상재 탭의 총액에 들어간 아이템만, 상재 특성(×1.3)을 적용해 셉니다. 무기와 육의전 가격에는 상재가 붙지 않습니다.' + (all.some(x => x.first) ? ` 처음 기록한 날(${all.find(x => x.first).md})은 원래 있던 아이템과 구분할 수 없어 뺐습니다.` : '') + (none ? ` 가격을 몰라 빠진 아이템이 ${none}건 있습니다.` : '');
    $('histTable').innerHTML = `<div class="tw" style="margin-top:8px"><table class="list"><thead><tr><th class="l">날짜</th><th>아이템</th><th>상재량</th><th>계산한 가격</th></tr></thead><tbody>${[...shown].reverse().map(x => `<tr><td class="l">${x.d} (${x.w})</td><td>${x.kinds ? x.kinds + '종' : '—'}</td><td>${x.first ? '첫날이라 뺌' : x.rec ? fmt(x.sum) + ' 냥' : '기록 없음'}</td><td>${x.sum ? x.now ? '지금 가격' : '그날 가격' : ''}</td></tr>`).join('')}</tbody></table></div>`;
  }
  $('range').onclick = e => { const n = +e.target.dataset.n; if (!n) return; range = n; try { localStorage.setItem('gersang-calc-range', n); } catch (e) {} drawHist(); };
  const unTip = () => $('chart').querySelector('.ctip')?.remove();
  $('chart').addEventListener('pointermove', e => {
    const b = e.target.closest('.col'); unTip(); if (!b) return; const x = shown[+b.dataset.i], t = document.createElement('div'); t.className = 'ctip';
    t.innerHTML = `${x.d} (${x.w})<b>${x.first ? '첫날이라 뺐습니다' : x.rec ? fmt(x.sum) + ' 냥' : '기록 없음'}</b>${x.sum ? `${x.kinds}종 · ${x.now ? '지금 가격으로 계산' : '그날 가격'}` : ''}`;
    $('chart').append(t); const c = $('chart'), right = b.offsetLeft + b.offsetWidth / 2 + 18, fit = right + t.offsetWidth <= c.clientWidth; // 점을 가리지 않게 옆에
    t.style.left = (fit ? right : Math.max(-50, right - 36 - t.offsetWidth)) + 'px';
    t.style.top = Math.min(c.clientHeight - t.offsetHeight, c.clientHeight * (1 - x.sum / +c.dataset.top) - t.offsetHeight / 2) + 'px';
  });
  $('chart').addEventListener('pointerleave', unTip); addEventListener('resize', unTip);

  // ---------- 인벤토리 ----------
  // 마지막으로 읽은 가방을 남겨 두어, 연결하지 않았을 때도 볼 수 있다
  const BKEY = 'gersang-calc-bag-v1'; let B = load(BKEY, null), bagKey = '';
  function bag(list){
    if (!list.length) return;
    const key = JSON.stringify(list.map(u => [u.item, u.n])), same = key === bagKey; bagKey = key;
    B = {at: Date.now(), list: list.map(u => ({item: u.item, n: u.n, img: u.img}))};
    if (!same) store(BKEY, B);
    if (cur === 'inv') { if (same) invNote(); else drawInv(); }
  }
  const invNote = () => { $('invNote').textContent = B ? `${new Date(B.at).toLocaleString('ko-KR', {month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit'})}에 읽은 가방입니다. 가방을 맨 아래까지 내려 보면 모두 들어옵니다.` : ''; };
  function drawInv(){
    invNote();
    if (!B) { $('invBox').innerHTML = '<div class="empty">탭 아래 "게임 화면 연결"을 누르고 가방을 열면 아이템마다 가격이 나옵니다.</div>'; return; }
    const by = new Map(), rows = [];
    for (const u of B.list) { const o = u.item && by.get(u.item); if (o) { o.n += u.n; continue; } const r = {...u}; if (u.item) by.set(u.item, r); rows.push(r); }
    for (const r of rows) { r.p = r.item ? App.priceOf(r.item) : {base: 0, sang: 0, mk: null, plain: 0, best: 0}; r.u = App.sangjae() ? r.p.best : r.p.plain; r.sum = r.u * r.n; }
    rows.sort((a, b) => b.sum - a.sum || !a.item - !b.item || a.item.localeCompare(b.item, 'ko'));
    const none = rows.filter(r => !r.u).length, top = $('invBox').querySelector('.tw')?.scrollTop || 0;
    // 합계에 쓰인 가격 칸은 굵게
    const cell = (v, use, sub) => `<td class="${use && v ? 'use' : ''}">${v ? fmt(v) : '<span class="muted">—</span>'}${sub ? `<small class="muted">${sub}</small>` : ''}</td>`;
    $('invBox').innerHTML = `<div class="tw"><table class="list"><thead><tr><th class="l">아이템</th><th>수량</th><th>기본가</th><th>상재가</th><th>육의전가</th><th>합계</th></tr></thead><tbody>${rows.map(r => `<tr>
      <td class="l"><div class="invnm"><img class="invimg" src="${esc(r.img || '')}" alt=""><span>${r.item ? esc(r.item) : '<span class="muted">이름 모름</span>'}</span></div></td><td>${fmt(r.n)}</td>
      ${cell(r.p.base, !r.p.mk && r.u === r.p.base)}${cell(r.p.sang, !r.p.mk && App.sangjae(), r.p.no ? '무기 · 없음' : '')}${cell(r.p.mk?.price, true, r.p.mk?.src === 'fixed' ? '고정' : r.p.mk?.src === 'shared' ? '공유' : '')}
      <td class="use">${r.u ? fmt(r.sum) : '<span class="muted">가격 모름</span>'}</td></tr>`).join('')}</tbody>
      <tfoot><tr><td class="l" colspan="5">총액${App.sangjae() ? ' (상재 포함)' : ''}${none ? ` · 가격 모르는 아이템 ${none}종은 빠짐` : ''}</td><td>${fmt(rows.reduce((a, r) => a + r.sum, 0))} 냥</td></tr></tfoot></table></div>`;
    $('invBox').querySelector('.tw').scrollTop = top;
  }

  // ---------- 함께 ----------
  // 수량·가격·상재가 바뀜: 잇달아 불리므로 한 번에 모아서
  let later = 0;
  function changed(){ if (later) return; later = setTimeout(() => { later = 0; notePrices(); draw(); }, 200); }

  // 접었다 펴는 칸: 마지막 상태를 기억한다. 처음에는 접어 두되, 기록이 하나도 없는 새 사람에게는 연결 방법을 펴 둔다
  const FOLD = 'gersang-calc-fold';
  let fold = {}; try { fold = JSON.parse(localStorage.getItem(FOLD)) || {}; } catch (e) {}
  for (const id of ['foldConn', 'foldCap']) {
    const d = $(id); d.open = fold[id] ?? (id === 'foldConn' && !Object.keys(App.days()).length);
    d.querySelector('summary').addEventListener('click', () => { fold[id] = !d.open; try { localStorage.setItem(FOLD, JSON.stringify(fold)); } catch (e) {} });
  }

  // 탭 줄 높이(타이머가 켜지면 한 줄 높아짐)를 알려 주어 시간 알림 띠가 바로 밑에 붙게 한다
  const bar = document.querySelector('.tabbar'); new ResizeObserver(() => document.documentElement.style.setProperty('--tb', bar.offsetHeight + 'px')).observe(bar);

  // app.js가 드랍 자료를 받기 전에도 문제없지만, 가격 이름을 옮긴 뒤에 처음 그리도록 한 박자 늦춘다
  setTimeout(() => { show(location.hash.slice(1)); if (H.run) { startClock(); addEventListener('pointerdown', sound, {once: true}); } }, 0);
  return {track, bag, changed, edited, show, _test: {H, PR, count, daily, finish}};
})();
