// 공유 가격표. 지금은 이 브라우저에만 저장하고, 공유 저장소(Supabase)를 연결하면 모두가 같이 쓴다.
// 육의전(유저 거래) 가격은 상점가와 따로 저장한다: 상점가를 다시 읽어도 덮어쓰지 않고, 지우면 상점가로 돌아간다.
// 다른 파일은 Prices.market / Prices.setMarket / Prices.get / Prices.all / Prices.report / Prices.onChange 만 쓴다.
window.Prices = (() => {
  const KEY = 'gersang-calc-prices-v1';
  let map = {};            // {아이템: {base, n, at, place, gameDate}}  place: 물품취급 마을에서 읽었으면 그 마을
  const MKEY = 'gersang-calc-market-v1';
  let mk = {};             // {아이템: {price, at, src}}  src: 'hand'(직접 입력) | 'screen'(화면에서 읽음)
  const subs = [];
  try { mk = JSON.parse(localStorage.getItem(MKEY) || '{}'); } catch (e) {}
  try { map = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) {}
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
    market: it => mk[it] || null,
    setMarket(it, price, src = 'hand') {
      if (!(price > 0)) delete mk[it]; else mk[it] = {price: Math.round(price), at: Date.now(), src};
      try { localStorage.setItem(MKEY, JSON.stringify(mk)); } catch (e) {}
      emit();
    },
    onChange: f => subs.push(f),
  };
})();
