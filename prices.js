// 공유 가격표. 지금은 이 브라우저에만 저장하고, 공유 저장소(Supabase)를 연결하면 모두가 같이 쓴다.
// 육의전(유저 거래) 가격은 상점가와 따로 저장한다: 상점가를 다시 읽어도 덮어쓰지 않고, 지우면 상점가로 돌아간다.
// 다른 파일은 Prices.market / Prices.setMarket / Prices.get / Prices.all / Prices.report / Prices.onChange 만 쓴다.
// 드랍 자료에만 붙어 있는 "(솔로사냥)"은 게임 속 이름이 아니라서 뗀다. 예전에 그 이름으로 저장된 기록도 옮긴다
window.baseName = s => s.replace(/\s*\(솔로사냥\)$/, '');
window.Prices = (() => {
  // 값이 정해진 아이템 (사용자 지정 2026-12-19: 오래된 유물지도 260만, 속성 구분 없이). 상재는 붙지 않는다. 직접 넣은 가격이 있으면 그 값이 먼저
  const FIXED = [['오래된유물지도', 2600000]];
  const fixed = it => (FIXED.find(([n]) => it && it.normalize('NFKC').replace(/\s+/g, '').startsWith(n)) || [])[1] || 0;
  const rename = m => { for (const k of Object.keys(m)) { const b = baseName(k); if (b !== k) { m[b] ||= m[k]; delete m[k]; } } return m; };
  const KEY = 'gersang-calc-prices-v1';
  let map = {};            // {아이템: {base, n, at, place, gameDate}}  place: 물품취급 마을에서 읽었으면 그 마을
  const MKEY = 'gersang-calc-market-v1';
  let mk = {};             // {아이템: {price, at, src}}  src: 'hand'(직접 입력) | 'screen'(화면에서 읽음)
  const subs = [];
  try { mk = JSON.parse(localStorage.getItem(MKEY) || '{}'); } catch (e) {}
  try { map = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) {}
  rename(mk); rename(map);
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(map)); } catch (e) {} };
  const emit = () => subs.forEach(f => f());
  return {
    shared: false,
    get: it => map[it]?.base || 0,
    info: it => map[it] || null,
    // 물품취급 마을에 파는 물건(무기)인지: 상재(1.3배)가 붙지 않는다
    noSangjae: it => !!(map[it] && (map[it].goods || map[it].place)),
    all: () => map,
    // 가격 보고: 공유 저장소에서는 여러 사람 값의 중간값이 된다
    report(it, base, from) {
      if (!(base > 0)) { delete map[it]; } else map[it] = {base: Math.round(base), n: 1, at: Date.now(), ...(from?.place ? {place: from.place, gameDate: from.gameDate} : {}), ...(from?.place || from?.goods ? {goods: true} : {})};
      save(); emit();
    },
    fixed,
    market: it => { const p = fixed(it); return p && mk[it]?.src !== 'hand' ? {price: p, at: 0, src: 'fixed'} : mk[it] || null; },
    setMarket(it, price, src = 'hand') {
      if (src === 'screen' && fixed(it)) return;
      if (!(price > 0)) delete mk[it]; else mk[it] = {price: Math.round(price), at: Date.now(), src};
      try { localStorage.setItem(MKEY, JSON.stringify(mk)); } catch (e) {}
      emit();
    },
    onChange: f => subs.push(f),
  };
})();
