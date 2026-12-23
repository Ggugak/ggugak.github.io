// 거상 화면 연결: 브라우저 화면 공유로 거상 창을 받아 일정 간격으로 한 장씩 읽는다.
// 글자 읽기는 window.Recognizer.read(canvas) 가 맡는다 (recognize.js, 캡처를 받은 뒤 만든다).
{
const $ = id => document.getElementById(id);
const vid = $('vid'), cv = document.createElement('canvas'), ctx = cv.getContext('2d', {willReadFrequently: true});
let stream = null, timer = null, busy = false, lastSig = '';
// 자세한 글은 아래 칸에, 연결 버튼 옆에는 두 줄까지만 (전체는 마우스를 올리면)
const msg = (t, bad) => { $('scrMsg').textContent = t; $('scrMsg').className = bad ? 'warn' : 'muted'; $('connMsg').textContent = $('connMsg').title = t; $('connMsg').classList.toggle('bad', !!bad); };

// 크롬이 게임 창에 가려지거나 다른 탭을 보고 있으면(document.hidden) 동영상 칸이 멈출 수 있어서, 공유 화면에서 바로 한 장을 받는다
let icap = null, lastRead = 0;
async function grab(){
  if (!stream) return null;
  if (document.hidden && icap) {
    const b = await Promise.race([icap.grabFrame().catch(() => null), new Promise(r => setTimeout(r, 1000, null))]);
    if (b) { cv.width = b.width; cv.height = b.height; ctx.drawImage(b, 0, 0); b.close(); return cv; }
  }
  if (!vid.videoWidth) return null;
  cv.width = vid.videoWidth; cv.height = vid.videoHeight;
  ctx.drawImage(vid, 0, 0);
  return cv;
}
// 화면이 바뀌었을 때만 읽도록 작은 요약값을 비교한다
function signature(c){
  const s = document.createElement('canvas'); s.width = 32; s.height = 24;
  const g = s.getContext('2d'); g.drawImage(c, 0, 0, 32, 24);
  const d = g.getImageData(0, 0, 32, 24).data; let out = '';
  for (let i = 0; i < d.length; i += 4) out += ((d[i] + d[i+1] + d[i+2]) / 48 | 0).toString(16);
  return out;
}
// 물품취급 마을 창: 내가 팔 때(구매 칸) 가장 비싼 마을 값을 기본가로 쓴다.
// 목록 하나(list)마다 주인 무기를 정해 두고, 같은 목록을 내려 볼 때만 값을 모은다. 마을 값이 달라지면 다른 무기의 새 목록으로 본다.
// (전에는 앞 무기의 더 비싼 값이 다음 무기에 남는 일이 있었다)
let lastGoods = null, list = null, listSeq = 0; // lastGoods: 방금 설명 창으로 본 무기
function villagePrice(rows, bag){
  const sel = bag?.sel, cell = sel ? sel.row + ',' + sel.col : '', now = Date.now();
  const old = list && now - list.at < 300000 ? list : null;
  let hit = 0, diff = 0; if (old) for (const r of rows) if (r.town && old.towns.has(r.town)) old.towns.get(r.town) === r.buy ? hit++ : diff++;
  const moved = !!(old && cell && old.cell && cell !== old.cell);
  // 같은 목록: 값이 다른 마을이 없고, 겹치는 마을이 있거나(내려 보는 중) 고른 칸이 그대로일 때.
  // 무기만 새로 누르고 창은 아직 앞 무기 것이면 겹치므로 주인이 바뀌지 않는다. 창을 닫았다가 다른 칸으로 다시 열었으면 새 목록
  const same = old && !diff && (hit ? !(old.gone && moved) : !moved && !old.gone);
  if (!same) {
    // 고른 칸을 모를 때는, 앞 목록이 뜬 뒤에 새로 Shift로 본 무기만 주인으로 믿는다
    const g = lastGoods && now - lastGoods.at < 180000 && (sel || lastGoods.at > (list?.start || 0)) ? lastGoods : null;
    let item = sel ? sel.item : g ? g.item : '';
    // 고른 칸의 이름을 아직 모르면: 방금 설명 창으로 본 무기가 그 칸일 때 이름을 붙인다
    if (sel && !item && g && Bag.isHovered(g.hover, sel, g.item)) {
      item = g.item; const t = Bag.learn(sel.f, item); App.applyResult({inventory: t.inventory}); drawBag({...bag, ...t}, item);
    }
    list = {id: 'v' + ++listSeq, start: now, item, cell, icon: sel && !item ? sel.f : null, towns: new Map(), top: null, shown: ''};
  }
  list.at = now; list.gone = false;
  if (!list.item && sel && cell === list.cell && sel.item) { list.item = sel.item; list.icon = null; } // 표에서 이름을 골라 준 뒤
  for (const r of rows) { if (r.town) list.towns.set(r.town, r.buy); if (!list.top || r.buy > list.top.buy) list.top = r; }
  const t = list.top, item = list.item, key = item + '|' + t.buy, fresh = key !== list.shown || !App.hasRow(item, list.id); list.shown = key;
  return {fresh, vid: list.id, name: item || `물품취급 마을 ${t.buy.toLocaleString('ko-KR')}냥`, item, price: t.buy, sure: App.items().includes(item), place: t.town, gameDate: t.date, icon: list.icon};
}
// 육의전 창: 아이템마다 가장 싼 매물 값을 육의전 가격으로 저장한다. 바뀐 값만 저장해서, 직접 고친 값을 같은 화면이 다시 덮지 않는다
// 검색한 물품만 받는다. 검색 칸이 비었거나, 글자만 적고 아직 검색을 안 눌러 다른 물품이 섞여 있으면 아무것도 넣지 않는다
function searched(m){
  const flat = s => s.normalize('NFKC').replace(/\s+/g, ''); // 생김새가 같은 한자(雷 등)는 같은 글자로
  for (const s of m.query) {
    const q = flat(s); if (!q || !m.rows.every(r => flat(r.name).includes(q))) continue;
    // 이름을 끝까지 적었으면 그 물품만, 일부만 적었으면 검색에 나온 물품 모두
    const whole = App.items().some(x => flat(x) === q) || m.rows.some(r => flat(r.name) === q);
    // 이름은 우리 목록의 이름으로 바꾼다. 검색 칸과 목록에서 똑같이 읽힌 이름은 드랍표에 없어도 새 아이템으로 받는다
    return (whole ? m.rows.filter(r => flat(r.name) === q) : m.rows).map(r => ({...r, name: App.resolve(r.name, whole) || r.name}));
  }
  return [];
}
const yuk = new Map(); // 아이템 → 마지막으로 받아들인 화면 {min, max, at}
function marketPrices(m){
  const by = new Map(), out = [];
  for (const r of searched(m)) { const b = by.get(r.name); if (!b) by.set(r.name, {min: r.price, max: r.price}); else { b.min = Math.min(b.min, r.price); b.max = Math.max(b.max, r.price); } }
  for (const [item, b] of by) {
    const old = yuk.get(item), recent = old && Date.now() - old.at < 300000;
    if (recent && b.min > old.min && (b.min >= old.max || m.partial)) continue; // 다음 쪽(더 비싼 매물)이거나 싼 줄이 가려짐
    const known = App.items().includes(item);
    const changed = !old || old.min !== b.min;
    if (known && changed) Prices.setMarket(item, b.min, 'screen');
    if (changed || !App.hasRow(item)) App.applyResult({shop: [{name: item, item, kind: 'yuk', price: (known && Prices.market(item)?.price) || b.min, sure: known}]}); // 가격 표에도 보이게
    yuk.set(item, {...b, at: Date.now()}); out.push(`${item} ${b.min.toLocaleString('ko-KR')}냥` + (known ? '' : ' (드랍표에 없는 이름)'));
  }
  return out;
}
async function readNow(force){
  if (busy) return; busy = true;
  try {
    const raw = await grab(); if (!raw || !stream) { busy = false; return; }
    $('live').textContent = `● 실시간 읽는 중 · ${new Date().toLocaleTimeString('ko-KR')}`;
    // 요약값이 같아도 작은 변화(개수 등)를 놓치지 않게 4초에 한 번은 꼭 읽는다
    const sig = signature(raw); if (!force && sig === lastSig && Date.now() - lastRead < 4000) { busy = false; return; }
    lastSig = sig; lastRead = Date.now();
    const c = window.Unscale ? Unscale.native(raw) : raw; // 게임 해상도를 바꿔 늘어난 화면이면 원래 크기로 되살려 읽는다
    const parts = [];
    // 가방: 숫자 모양 비교라 빠르다 (0.1초 안팎, 추측)
    let bag = window.Bag && Bag.read(c);
    if (bag) {
      const r = App.applyResult({inventory: bag.inventory}); if (bag.track) window.Tabs?.track(bag.track);
      parts.push(`가방 ${bag.inventory.length}종` + (r.inv ? ` (수량 ${r.inv}개 바뀜)` : '') + (bag.unknown.length ? ` · 이름 모르는 그림 ${bag.unknown.length}개` : ''));
      drawBag(bag);
    }
    // 설명 창 가격: 노란 "판매가격" 줄이 있을 때만 글자 읽기
    if (window.Recognizer) {
      const res = await Recognizer.read(c, {items: App.items(), hint: App.selectedItems(), tipAt: bag?.tipAt});
      for (const x of res.shop) if (x.item && x.sure !== false) x.item = App.resolve(x.item, x.notInList && x.exact) || x.item; // 띄어쓰기만 다른 이름은 우리 이름으로, 드랍표에 없는 이름은 새로 더함
      if (res.noPrice?.length) parts.push(res.noPrice.join(', ') + ': 마을마다 가격이 다른 물건입니다. 물품취급 마을 창을 열면 가격이 들어갑니다');
      if (res.shop.length) { App.applyResult({shop: res.shop}); parts.push(`가격 ${res.shop.map(x => (x.item || x.name) + ' ' + x.price.toLocaleString('ko-KR') + '냥').join(', ')}`); }
      // 가방에서 Shift 설명 창을 띄운 경우: 그 칸 그림에 아이템 이름을 자동으로 붙이고 수량을 계산기에 넣는다
      const goods = (res.goods || []).map(x => App.resolve(x.item, x.exact)).find(Boolean); if (goods) lastGoods = {item: goods, at: Date.now(), hover: bag?.hover};
      if (goods) { const p = Prices.info(goods); App.applyResult({shop: [{name: goods, item: goods, kind: 'goods', price: 0, sure: true, ...(p && !App.hasRow(goods) ? {price: p.base, place: p.place, gameDate: p.gameDate} : {})}]}); } // 무기도 가격 표에 보이게 (가격은 마을 창을 열면)
      let hit = res.shop.find(x => x.item && x.sure !== false && App.items().includes(x.item)) || (goods && {item: goods});
      if (!hit && bag?.hover && bag.tipAt) { const item = await Recognizer.tipName(c, bag.tipAt, {items: App.items(), resolve: App.resolve}); if (item) hit = {item}; } // Shift 없이 마우스만 올려도 이름은 나온다
      if (bag?.hover && hit) {
        const t = Bag.nameHover(bag.hover, hit.item);
        if (t) { if (t.was && !t.inventory.some(x => x.item === t.was)) App.clearToday(t.was); bag = {...bag, ...t}; const r = App.applyResult({inventory: t.inventory}); drawBag(bag, hit.item); parts.push(`가방 그림에 "${hit.item}" 이름을 붙였습니다` + (r.inv ? ` (수량 ${r.inv}개 반영)` : '')); }
      }
      if (res.market) { const t = marketPrices(res.market); parts.push(t.length ? '육의전 최저가 ' + t.join(', ') : searched(res.market).length ? '육의전: 앞서 읽은 최저가를 그대로 둡니다' : res.market.typed ? '육의전: 검색한 물품과 목록이 달라 넣지 않았습니다. 물품명을 적고 검색을 눌러 주세요' : '육의전: 물품명을 검색하면 그 물품의 가격만 들어갑니다'); }
      if (!res.village && list) list.gone = true;
      if (res.village) {
        const v = villagePrice(res.village, bag); if (v.fresh) App.applyResult({shop: [v]}); // 같은 값이면 다시 넣지 않는다 (직접 고친 값을 덮지 않게)
        parts.push(`${v.item || '이름 모르는 물건'} ${v.place} ${v.price.toLocaleString('ko-KR')}냥` + (v.sure ? '' : ' (아래 표에서 아이템 이름을 골라 주세요)'));
      }
    }
    if (parts.length) msg(`${new Date().toLocaleTimeString('ko-KR')} 읽음: ${parts.join(' / ')}` + (bag?.note ? ' — ' + bag.note : ''));
    else if (force) msg('가방 창이나 Shift 설명 창을 찾지 못했습니다.');
  } catch (e) { msg('읽지 못했습니다: ' + e.message, true); }
  busy = false;
}
// 가방 아이템 목록: 이름이 자동으로 읽힌 칸은 이름만(저장 끝), 못 읽은 칸만 검색 + 저장. 이름을 누르면 고칠 수 있다
const escH = s => String(s).replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
let bagView = null, fresh = new Set(), editing = new Set(), bagKey = '';
function drawBag(b, named){
  window.Tabs?.bag(b.list);
  bagView = b; if (named) { fresh.add(named); setTimeout(() => fresh.delete(named), 4000); }
  const box = $('bagBox');
  if (box.contains(document.activeElement) && document.activeElement.tagName === 'INPUT') return; // 고치는 중에는 다시 그리지 않음
  if (!b.list.length) { box.innerHTML = '<p class="muted">가방을 열면 여기에 아이템이 나옵니다.</p>'; return; }
  const todo = b.list.filter(u => !u.item).length;
  // 바뀐 게 없으면 다시 그리지 않는다 (1.5초마다 다시 그려서 스크롤이 맨 위로 가던 문제)
  const key = JSON.stringify([b.list.map(u => [u.item, u.n, u.img.length]), [...editing], [...fresh]]);
  if (key === bagKey && box.querySelector('.baglist')) return;
  bagKey = key;
  const top = box.querySelector('.baglist')?.scrollTop || 0;
  box.innerHTML = `<p class="muted" style="margin:0 0 8px">수량은 가방만 열어 두면 계속 반영됩니다.${todo ? ` 이름 모르는 ${todo}개는 마우스를 한 번 올리거나 검색해서 저장해 주세요. 그다음부터는 자동입니다.` : ''}</p>
    <div class="baglist">${b.list.map((u, i) => {
      const edit = !u.item || editing.has(i);
      return `<div class="bagrow${edit ? ' new' : ''}${fresh.has(u.item) ? ' got' : ''}" data-u="${i}">
        <span class="bimg"><img src="${u.img}" alt=""><b>${u.n.toLocaleString('ko-KR')}</b></span>
        ${edit ? `<input type="text" list="allItems" value="${escH(u.item)}" placeholder="아이템 검색" aria-label="아이템 이름"><button class="btn" data-a="ok">저장</button>`
               : `<button class="nm" data-a="edit" title="눌러서 고치기">${escH(u.item)}</button><span class="ok" aria-hidden="true">✓</span>`}</div>`; }).join('')}</div>
    <p class="muted" style="margin:8px 0 0"><button class="lnk" id="bagReset">가방 다시 읽기</button></p>`;
  box.querySelector('.baglist').scrollTop = top;
}
// 초기화 버튼이 부른다: 이어 붙인 가방·읽은 창을 잊고 처음부터 다시 읽는다 (아이템 이름은 그대로)
window.ScreenRead = {connected: () => !!stream, restart(){ window.Bag?.reset(); bagView = null; editing.clear(); bagKey = ''; list = null; lastGoods = null; yuk.clear(); lastSig = ''; $('bagBox').innerHTML = '<p class="muted">가방을 열면 여기에 아이템이 나옵니다.</p>'; }};
function saveBagName(card){
  if (!bagView) return;
  const i = +card.dataset.u, u = bagView.list[i], inp = card.querySelector('input'), name = App.resolve(inp.value.trim()) || inp.value.trim();
  if (!App.items().includes(name)) { msg('목록에 있는 아이템 이름을 검색해서 골라 주세요.', true); inp.focus(); return; }
  editing.delete(i); inp.blur();
  if (name === u.item) { drawBag(bagView); return; }
  const old = u.item, b = {...bagView, ...Bag.learn(u.f, name)};
  if (old && old !== name && !b.inventory.some(x => x.item === old)) App.clearToday(old);
  App.applyResult({inventory: b.inventory}); drawBag(b, name); msg(`${name} 저장했습니다.`);
}
$('bagBox').addEventListener('click', e => {
  if (e.target.id === 'bagReset') { Bag.reset(); bagView = null; editing.clear(); bagKey = ''; $('bagBox').innerHTML = ''; lastSig = ''; readNow(true); return; }
  const card = e.target.closest('[data-u]'); if (!card || !bagView) return;
  if (e.target.dataset.a === 'ok') saveBagName(card);
  if (e.target.dataset.a === 'edit') { editing.add(+card.dataset.u); drawBag(bagView); const inp = $('bagBox').querySelector(`[data-u="${card.dataset.u}"] input`); inp?.focus(); inp?.select(); }
});
$('bagBox').addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') saveBagName(e.target.closest('[data-u]')); });
// 연결돼 있는 동안 1.5초마다 읽기. 가려진 탭의 시계는 브라우저가 늦추기 때문에, 늦춰지지 않는 별도 일꾼(Worker)의 시계를 쓴다
function stopAuto(){ if (timer) { if (timer.terminate) timer.terminate(); else clearInterval(timer); } timer = null; }
function setAuto(){
  stopAuto(); if (!stream) return;
  try { timer = new Worker(URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 1500)'], {type: 'text/javascript'}))); timer.onmessage = () => readNow(false); }
  catch (e) { timer = setInterval(() => readNow(false), 1500); }
}

$('connect').onclick = async () => {
  if (stream) { stop(); return; }
  if (!navigator.mediaDevices?.getDisplayMedia) { msg('이 브라우저는 화면 공유를 지원하지 않습니다. PC의 Chrome이나 Edge로 열어 주세요.', true); return; }
  const asked = Date.now();
  try {
    stream = await navigator.mediaDevices.getDisplayMedia({video: {displaySurface: 'window', frameRate: 5}, audio: false});
  } catch (e) { stream = null; msg(e.name === 'NotAllowedError' ? (Date.now() - asked < 500 ? '이 브라우저에서는 화면 공유가 막혀 있습니다. PC의 Chrome이나 Edge로 이 주소를 열어 주세요.' : '화면 연결을 취소하셨습니다.') : '화면을 연결하지 못했습니다: ' + e.message, true); return; }
  try { icap = window.ImageCapture ? new ImageCapture(stream.getVideoTracks()[0]) : null; } catch (e) { icap = null; }
  vid.srcObject = stream; await vid.play().catch(() => {});
  $('vid').parentElement.classList.add('on');
  $('connect').textContent = '연결 끊기'; $('connect').classList.add('on');
  stream.getVideoTracks()[0].addEventListener('ended', stop);
  const st = stream.getVideoTracks()[0].getSettings();
  msg(`연결했습니다 (${st.width || '?'}×${st.height || '?'}). 가방을 열고 Shift + 마우스로 아이템을 보세요.`);
  setAuto();
};
function stop(){
  stopAuto(); icap = null; $('live').textContent = '';
  stream?.getTracks().forEach(t => t.stop()); stream = null; vid.srcObject = null;
  $('vid').parentElement.classList.remove('on');
  $('connect').textContent = '게임 화면 연결'; $('connect').classList.remove('on');
  msg('연결을 끊었습니다.');
}
}
