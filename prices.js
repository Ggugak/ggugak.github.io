// 공유 가격표. 지금은 이 브라우저에만 저장하고, 공유 저장소(Supabase)를 연결하면 모두가 같이 쓴다.
// 다른 파일은 Prices.get / Prices.all / Prices.report / Prices.onChange 만 쓴다.
window.Prices = (() => {
  const KEY = 'gersang-calc-prices-v1';
  let map = {};            // {아이템: {base, n, at}}
  const subs = [];
  try { map = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) {}
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(map)); } catch (e) {} };
  const emit = () => subs.forEach(f => f());
  return {
    shared: false,
    get: it => map[it]?.base || 0,
    info: it => map[it] || null,
    all: () => map,
    // 가격 보고: 공유 저장소에서는 여러 사람 값의 중간값이 된다
    report(it, base) {
      if (!(base > 0)) { delete map[it]; } else map[it] = {base: Math.round(base), n: 1, at: Date.now()};
      save(); emit();
    },
    onChange: f => subs.push(f),
  };
})();
