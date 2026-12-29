// 가격표. 내가 넣은 가격은 이 브라우저에 저장하고, 다른 사람이 올린 가격(share.js가 받아 옴)은 내 가격이 없을 때 쓴다.
// 육의전(유저 거래) 가격은 상점가와 따로 저장한다: 상점가를 다시 읽어도 덮어쓰지 않고, 지우면 상점가로 돌아간다.
// 다른 파일은 Prices.market / Prices.setMarket / Prices.get / Prices.all / Prices.report / Prices.onChange 만 쓴다 (share.js는 setShared도).
// 드랍 자료에만 붙어 있는 "(솔로사냥)"은 게임 속 이름이 아니라서 뗀다. 예전에 그 이름으로 저장된 기록도 옮긴다
window.baseName = s => s.replace(/\s*\(솔로사냥\)$/, '');
window.Prices = (() => {
  // 값이 정해진 아이템 (사용자 지정 2026-12-19: 유물지도 260만, 속성·거래불가 구분 없이). 상재는 붙지 않는다. 직접 넣은 가격이 있으면 그 값이 먼저
  const FIXED = [['유물지도', 2600000]];
  const fixed = it => (FIXED.find(([n]) => it && it.normalize('NFKC').replace(/\s+/g, '').includes(n)) || [])[1] || 0;
  const rename = m => { for (const k of Object.keys(m)) { const b = baseName(k); if (b !== k) { m[b] ||= m[k]; delete m[k]; } } return m; };
  const KEY = 'gersang-calc-prices-v1';
  let map = {};            // {아이템: {base, n, at, place, gameDate}}  place: 물품취급 마을에서 읽었으면 그 마을
  const MKEY = 'gersang-calc-market-v1';
  let mk = {};             // {아이템: {price, at, src}}  src: 'hand'(직접 입력) | 'screen'(화면에서 읽음). {off: 1} = 공유 육의전 가격을 안 쓰기로 함
  let sh = {shop: {}, market: {}}; // 공유 가격 {아이템: {price, n: 몇 명, at}}
  const FRESH = 3 * 86400000; // 육의전 시세는 3일 동안만 새 값으로 본다
  const subs = [];
  try { mk = JSON.parse(localStorage.getItem(MKEY) || '{}'); } catch (e) {}
  try { map = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) {}
  rename(mk); rename(map);
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(map)); } catch (e) {} };
  const emit = () => subs.forEach(f => f());
  // 육의전 가격: 정해진 값 → 내 가격 → 공유 가격. 내 가격이 3일 지났으면 더 새로운 공유 가격을 쓴다
  function market(it){
    const p = fixed(it), m = mk[it], s = sh.market[it];
    if (p && m?.src !== 'hand') return {price: p, at: 0, src: 'fixed'};
    if (m?.off) return null;
    if (m && (!s || Date.now() - m.at < FRESH || s.at <= m.at)) return m;
    return s ? {...s, src: 'shared'} : null;
  }
  return {
    FRESH,
    get: it => map[it]?.base || sh.shop[it]?.price || 0,
    info: it => map[it] || (sh.shop[it] ? {base: sh.shop[it].price, n: sh.shop[it].n, at: sh.shop[it].at, shared: true} : null),
    // 물품취급 마을에 파는 물건(무기)인지: 상재(1.3배)가 붙지 않는다
    noSangjae: it => !!(map[it] && (map[it].goods || map[it].place)),
    all: () => map,
    names: () => [...new Set([mk, sh.market, map, sh.shop].flatMap(o => Object.keys(o)))], // 가격이 있는 이름 (craft.js가 띄어쓰기가 다른 이름을 찾을 때)
    // 공유 저장소에서 받은 값. all이면 통째로 바꾸고, 아니면 바뀐 것만 더한다
    setShared(d, all){
      if (all) sh = {shop: {}, market: {}};
      for (const k of ['shop', 'market']) for (const [it, price, n, at] of d[k]) if (price > 0) sh[k][it] = {price, n, at};
      if (all || d.shop.length || d.market.length) emit();
    },
    // 가격 저장 + 공유. 무기는 게임 날짜마다 값이 달라 보여서 공유하지 않는다
    report(it, base, from) {
      if (!(base > 0)) { delete map[it]; } else map[it] = {base: Math.round(base), n: 1, at: Date.now(), ...(from?.place ? {place: from.place, gameDate: from.gameDate} : {}), ...(from?.place || from?.goods ? {goods: true} : {})};
      save(); if (!map[it]?.goods) window.Share?.price('shop', it, map[it]?.base || 0); emit();
    },
    fixed, market,
    setMarket(it, price, src = 'hand') {
      if (src === 'screen' && fixed(it)) return;
      const was = market(it)?.src;
      // 비우면: 내 가격 → 공유 가격 → 상점가 순서로 하나씩 내려간다
      if (!(price > 0)) { if (was === 'shared') mk[it] = {off: 1}; else delete mk[it]; } else mk[it] = {price: Math.round(price), at: Date.now(), src};
      try { localStorage.setItem(MKEY, JSON.stringify(mk)); } catch (e) {}
      if (price > 0 || was !== 'shared') window.Share?.price('market', it, price > 0 ? price : 0);
      emit();
    },
    onChange: f => subs.push(f),
  };
})();
