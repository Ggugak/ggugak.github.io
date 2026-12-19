// 가격·아이템 그림 이름 공유 (Supabase). 주소와 공개용 키를 넣으면 켜지고, 비어 있으면 아무것도 보내거나 받지 않는다.
// 보내는 것: 아이템 이름과 가격, 가방 그림의 요약값(숫자 162개)과 이름. 수량·총액·게임 화면은 보내지 않는다.
// 저장소 쪽 표와 규칙은 supabase/공유표.sql
window.Share = (() => {
  const URL_ = 'https://lpsdtxkgeuzmdxkfziaz.supabase.co', KEY_ = 'sb_publishable__vnWzNwddb9PhRNYNCFg7g_hp-ZjPZ7'; // 공개용 키(publishable key)만. 비밀 키는 절대 넣지 않는다
  const on = !!(URL_ && KEY_);
  // 임의 번호와 보낸 기록. 이름이 gersang-calc- 로 시작하지 않아 "전부 초기화"에도 남는다 (지우면 한 사람이 두 사람으로 세어짐)
  const SK = 'gersang-share-v1'; let me = {};
  try { me = JSON.parse(localStorage.getItem(SK) || '{}') || {}; } catch (e) {}
  me.sent ||= {};
  if (on && !me.id) me.id = crypto.randomUUID();
  const save = () => { try { localStorage.setItem(SK, JSON.stringify(me)); } catch (e) {} };
  const q = new Map(); // 보낼 것: 열쇠 → {t, v, row}
  const WAIT = 5000, AGAIN = 12 * 3600000; // 고치는 중인 값을 보내지 않게 5초 기다림, 같은 값은 12시간에 한 번만
  let sending = false, pauseTo = 0, since = null, turn = 0;

  const rpc = (name, body, keepalive) => fetch(`${URL_}/rest/v1/rpc/${name}`, {method: 'POST', keepalive: !!keepalive, signal: AbortSignal.timeout(15000),
    headers: {apikey: KEY_, 'Content-Type': 'application/json'}, body: JSON.stringify(body)}).then(r => { if (!r.ok) throw new Error(name + ' ' + r.status); return r.json(); });

  // v가 0이면 전에 올린 내 값을 거둔다
  function put(key, v, row){
    const s = me.sent[key];
    if (!v ? !s : s && s[0] === v && Date.now() - s[1] < AGAIN) { q.delete(key); return; }
    if (q.get(key)?.v === v) return;
    q.delete(key); q.set(key, {t: Date.now(), v, row}); if (q.size > 1000) q.delete(q.keys().next().value);
  }
  function price(kind, item, v){
    if (!on) return;
    const server = kind === 'shop' ? 0 : +window.App?.server() || 0; if (kind !== 'shop' && !server) return; // 서버를 안 골랐으면 육의전 가격은 보내지 않는다
    v = v > 0 ? Math.round(v) : 0; put(server + '|' + item, v, {server, item, price: v});
  }
  const b64 = f => btoa(String.fromCharCode(...f));
  function icon(f, item, keep){
    if (!on || f.length !== 162) return;
    const s = b64(f); put('i|' + item + '|' + s, keep ? 1 : 0, {f: s, item, ...(keep ? {} : {del: true})});
  }
  async function flush(last){
    if (!on || !q.size || (!last && (sending || Date.now() < pauseTo))) return;
    const list = [...q].filter(([, x]) => last || Date.now() - x.t >= WAIT).slice(0, 50); if (!list.length) return;
    sending = true;
    try {
      const isIcon = ([k]) => k.startsWith('i|');
      await rpc('gc_put', {p_device: me.id, p_prices: list.filter(x => !isIcon(x)).map(([, x]) => x.row), p_icons: list.filter(isIcon).map(([, x]) => x.row)}, last);
      for (const [k, x] of list) { if (x.v) me.sent[k] = [x.v, Date.now()]; else delete me.sent[k]; if (q.get(k) === x) q.delete(k); }
      save();
    } catch (e) { pauseTo = Date.now() + 60000; } // 끊겼거나 너무 많이 보냈으면 1분 쉬고 다시
    sending = false;
  }
  // 처음과 서버를 바꿨을 때는 전부, 그 뒤로는 바뀐 것만 받는다
  async function pull(){
    if (!on) return;
    const my = ++turn, all = since === null;
    try {
      const d = await rpc('gc_get', {p_server: +window.App.server() || 0, p_since: since}); if (my !== turn) return;
      since = d.now; Prices.setShared(d, all);
      const known = new Set(App.items()), icons = d.icons.filter(([, item]) => known.has(item)).map(([s, item, n]) => ({f: Array.from(atob(s), c => c.charCodeAt(0)), item, n}));
      Bag.setShared(icons, all);
    } catch (e) {} // 못 받으면 내 가격으로 계산한다
  }
  if (on) {
    save();
    const start = setInterval(() => {
      if (!window.App?.items().length) return; clearInterval(start); // 드랍 자료를 받은 뒤에
      pull(); for (const k of Bag.checked()) icon(k.f, k.item, true);
      setInterval(pull, 60000); setInterval(flush, 1000);
      document.addEventListener('visibilitychange', () => { if (!document.hidden) pull(); });
      addEventListener('pagehide', () => flush(true));
    }, 200);
  }
  return {on, price, icon, reload(){ since = null; Prices.setShared({shop: [], market: []}, true); pull(); }};
})();
