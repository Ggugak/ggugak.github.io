// 거상 화면 연결: 브라우저 화면 공유로 거상 창을 받아 일정 간격으로 한 장씩 읽는다.
// 글자 읽기는 window.Recognizer.read(canvas) 가 맡는다 (recognize.js, 캡처를 받은 뒤 만든다).
{
const $ = id => document.getElementById(id);
const vid = $('vid'), cv = document.createElement('canvas'), ctx = cv.getContext('2d', {willReadFrequently: true});
let stream = null, timer = null, busy = false, lastSig = '';
const msg = (t, bad) => { $('scrMsg').textContent = t; $('scrMsg').className = bad ? 'warn' : 'muted'; };

function grab(){
  if (!stream || !vid.videoWidth) return null;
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
async function readNow(force){
  if (busy) return; const c = grab(); if (!c) return;
  const sig = signature(c); if (!force && sig === lastSig) return; lastSig = sig;
  busy = true;
  try {
    const parts = [];
    // 가방: 숫자 모양 비교라 빠르다 (0.1초 안팎, 추측)
    let bag = window.Bag && Bag.read(c);
    if (bag) {
      const r = App.applyResult({inventory: bag.inventory});
      parts.push(`가방 ${bag.inventory.length}종` + (r.inv ? ` (수량 ${r.inv}개 바뀜)` : '') + (bag.unknown.length ? ` · 이름 모르는 그림 ${bag.unknown.length}개` : ''));
      drawBag(bag);
    }
    // 설명 창 가격: 노란 "판매가격" 줄이 있을 때만 글자 읽기
    if (window.Recognizer) {
      const res = await Recognizer.read(c, {items: App.items(), hint: App.selectedItems()});
      if (res.noPrice?.length) parts.push(res.noPrice.join(', ') + ': 상점에서 파는 물건이라 판매가격이 없습니다');
      if (res.shop.length) { App.applyResult({shop: res.shop}); parts.push(`가격 ${res.shop.map(x => (x.item || x.name) + ' ' + x.price.toLocaleString('ko-KR') + '냥').join(', ')}`); }
      // 가방에서 Shift 설명 창을 띄운 경우: 그 칸 그림에 아이템 이름을 자동으로 붙이고 수량을 계산기에 넣는다
      const hit = res.shop.find(x => x.item && x.sure !== false && App.items().includes(x.item));
      if (bag?.hover && hit) {
        const t = Bag.nameHover(bag.hover, hit.item);
        if (t) { bag = {...bag, ...t}; const r = App.applyResult({inventory: t.inventory}); drawBag(bag, hit.item); parts.push(`가방 그림에 "${hit.item}" 이름을 붙였습니다` + (r.inv ? ` (수량 ${r.inv}개 반영)` : '')); }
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
  box.innerHTML = `<p class="muted" style="margin:0 0 8px">Shift를 누른 채 아이템에 마우스를 올리면 이름이 자동으로 저장됩니다.${todo ? ` 못 읽은 것 ${todo}개는 검색해서 저장해 주세요.` : ''}</p>
    <div class="baglist">${b.list.map((u, i) => {
      const edit = !u.item || editing.has(i);
      return `<div class="bagrow${edit ? ' new' : ''}${fresh.has(u.item) ? ' got' : ''}" data-u="${i}">
        <span class="bimg"><img src="${u.img}" alt=""><b>${u.n.toLocaleString('ko-KR')}</b></span>
        ${edit ? `<input type="text" list="allItems" value="${escH(u.item)}" placeholder="아이템 검색" aria-label="아이템 이름"><button class="btn" data-a="ok">저장</button>`
               : `<button class="nm" data-a="edit" title="눌러서 고치기">${escH(u.item)}</button><span class="ok" aria-hidden="true">✓</span>`}</div>`; }).join('')}</div>
    <p class="muted" style="margin:8px 0 0"><button class="lnk" id="bagReset">가방 다시 읽기</button></p>`;
  box.querySelector('.baglist').scrollTop = top;
}
function saveBagName(card){
  if (!bagView) return;
  const i = +card.dataset.u, u = bagView.list[i], inp = card.querySelector('input'), name = inp.value.trim();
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
function setAuto(){ clearInterval(timer); timer = stream ? setInterval(() => readNow(false), 1500) : null; } // 연결돼 있는 동안 1.5초마다 읽기

$('connect').onclick = async () => {
  if (stream) { stop(); return; }
  if (!navigator.mediaDevices?.getDisplayMedia) { msg('이 브라우저는 화면 공유를 지원하지 않습니다. PC의 Chrome이나 Edge로 열어 주세요.', true); return; }
  try {
    stream = await navigator.mediaDevices.getDisplayMedia({video: {displaySurface: 'window', frameRate: 5}, audio: false});
  } catch (e) { stream = null; msg(e.name === 'NotAllowedError' ? '화면 연결을 취소하셨습니다.' : '화면을 연결하지 못했습니다: ' + e.message, true); return; }
  vid.srcObject = stream; await vid.play().catch(() => {});
  $('vid').parentElement.classList.add('on');
  $('connect').textContent = '연결 끊기';
  stream.getVideoTracks()[0].addEventListener('ended', stop);
  const st = stream.getVideoTracks()[0].getSettings();
  msg(`연결했습니다 (${st.width || '?'}×${st.height || '?'}). 가방을 열고 Shift + 마우스로 아이템을 보세요.`);
  setAuto();
};
function stop(){
  clearInterval(timer); timer = null;
  stream?.getTracks().forEach(t => t.stop()); stream = null; vid.srcObject = null;
  $('vid').parentElement.classList.remove('on');
  $('connect').textContent = '게임 화면 연결';
  msg('연결을 끊었습니다.');
}
}
