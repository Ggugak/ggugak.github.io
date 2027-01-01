// 임무 탭: 왼쪽에서 묶음을 고르면 순서·목표·보상. 자료는 quests.json(tools/quests.py가 거상 공식 홈페이지 안내로 만듦), 처음 열 때 받는다.
window.Quest = (() => {
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const fmt = n => n.toLocaleString('ko-KR');
  const norm = s => s.normalize('NFKC').replace(/[\s_]+/g, '').toLowerCase();
  let R = null, asked = false, pick = 0; // R: 묶음 목록, pick: 고른 묶음 번호
  const query = () => norm($('qq').value);
  const has = (x, q) => norm([x.q, x.p, x.w, x.g, x.i].join('|')).includes(q);
  const hits = (d, q) => q ? d.r.filter(x => has(x, q)).length : 0;
  const found = (d, q) => !q || norm(d.n).includes(q) || hits(d, q) > 0;

  function drawList(){
    const q = query(); let c = '', html = '';
    for (const [i, d] of R.entries()) {
      if (!found(d, q)) continue;
      if (d.c !== c) { c = d.c; html += `<h3 class="cgrp">${esc(c)}</h3>`; }
      html += `<button data-i="${i}"${i === pick ? ' class="on" aria-current="true"' : ''}>${esc(d.n)}<small>${d.r.length ? (hits(d, q) || d.r.length) + '개' : '링크'}</small></button>`;
    }
    $('qlist').innerHTML = html || '<p class="muted" style="padding:10px 6px">찾는 임무가 없습니다.</p>';
  }

  function reward(x){
    const a = [x.e && `경험치\u00a0${fmt(x.e)}`, x.c && `신용도\u00a0${fmt(x.c)}`, x.m && `${fmt(x.m)}냥`].filter(Boolean).join(' · ');
    return (a ? `<b>${a}</b>` : '') + (x.i ? `<span>${esc(x.i)}</span>` : '') + (x.x ? `<small>${esc(x.x)}</small>` : '') || '<small>보상 확인 안 됨</small>';
  }
  function drawBox(){
    const d = R[pick], q = query(), only = hits(d, q) > 0, sum = k => d.r.reduce((s, x) => s + x[k], 0), allOld = d.r.length > 0 && d.r.every(x => x.o);
    let html = `<h2>${esc(d.n)}</h2>`, npc = null;
    if (d.r.length) html += `<p class="qsum">${[['임무', d.r.length + '개'], ['경험치', sum('e') && fmt(sum('e'))], ['신용도', sum('c') && fmt(sum('c'))], ['돈', sum('m') && fmt(sum('m')) + '냥']].filter(a => a[1]).map(a => `<span>${a[0]} <b>${a[1]}</b></span>`).join('')}</p>`;
    if (allOld) html += '<p class="muted">옛 자료일 수 있음</p>';
    if (d.t) html += `<p class="muted">${esc(d.t)}</p>`;
    if (d.l) html += `<p class="qlinks">${d.l.map(([t, u]) => `<a href="${esc(encodeURI(u))}" target="_blank" rel="noopener">${esc(t)}</a>`).join('')}</p>`;
    if (d.r.length) {
      if (only) html += `<p class="muted">찾은 임무 ${hits(d, q)}개 <button class="lnk" id="qall">전체 보기</button></p>`;
      html += '<table class="list qt"><thead><tr><th>순서</th><th class="l">임무</th><th class="l">목표</th><th class="l">보상</th></tr></thead><tbody>';
      d.r.forEach((x, i) => {
        if (only && !has(x, q)) return;
        const at = x.p + '|' + x.w;
        if (at !== npc) { npc = at; html += `<tr class="qnpc"><th class="l" colspan="4" scope="rowgroup">${esc(x.p)}${x.w ? ` <small>${esc(x.w)}</small>` : ''}</th></tr>`; }
        html += `<tr><td class="qn">${i + 1}</td><td class="l qq">${esc(x.q)}${x.o && !allOld ? '<small>옛 자료일 수 있음</small>' : ''}</td><td class="l qg">${esc(x.g)}</td><td class="l qr">${reward(x)}</td></tr>`;
      });
      html += '</tbody></table>';
    }
    $('qbox').innerHTML = html;
  }

  function draw(){
    if (R) { drawList(); drawBox(); return; }
    if (asked) return; asked = true; $('qbox').innerHTML = '<p class="muted">임무를 불러오는 중입니다.</p>';
    fetch('quests.json?v=202701020450').then(r => { if (!r.ok) throw r.status; return r.json(); }).then(d => { R = d.list; pick = Math.max(0, R.findIndex(x => x.r.some(y => !y.o))); draw(); const on = $('qlist').querySelector('.on'); if (on) $('qlist').scrollTop = on.offsetTop - $('qlist').offsetTop - 60; })
      .catch(() => { asked = false; $('qbox').innerHTML = '<p class="muted">임무를 불러오지 못했습니다. 새로고침해 주세요.</p>'; });
  }

  $('qq').oninput = () => {
    if (!R) return; const q = query();
    if (!found(R[pick], q)) { const i = R.findIndex(d => found(d, q)); if (i >= 0) pick = i; }
    drawList(); drawBox();
  };
  $('qlist').onclick = e => {
    const b = e.target.closest('[data-i]'); if (!b) return; pick = +b.dataset.i;
    for (const x of $('qlist').querySelectorAll('button')) { const on = x === b; x.classList.toggle('on', on); on ? x.setAttribute('aria-current', 'true') : x.removeAttribute('aria-current'); }
    drawBox();
    if (matchMedia('(max-width:860px)').matches || $('qbox').getBoundingClientRect().top < document.querySelector('.tabbar').offsetHeight) $('qbox').scrollIntoView({behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth', block: 'start'});
  };
  $('qbox').onclick = e => { if (e.target.id === 'qall') { $('qq').value = ''; drawList(); drawBox(); } };
  return {draw};
})();
