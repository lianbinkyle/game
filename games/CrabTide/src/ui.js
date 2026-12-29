import { SPECIES, SPECIES_ORDER, UPGRADES, UPGRADE_ORDER, PERKS, CRAB_LEVELS, WEATHER, DIFFICULTY, RANKS, DAYS } from './config.js';
import { fmtClock } from './util.js';

export function fishIcon(id, size = 30) {
  const [a, b, c] = SPECIES[id].colors;
  let body;
  if (id === 'jelly') {
    body = `<path d="M6 15a10 9 0 0 1 20 0z" fill="${a}"/><path d="M9 15v6M14 15v7M19 15v7M24 15v5" stroke="${c}" stroke-width="2" stroke-linecap="round"/>`;
  } else if (id === 'chest') {
    body = `<rect x="6" y="12" width="20" height="11" rx="2" fill="${a}"/><path d="M6 13a10 7 0 0 1 20 0z" fill="${a}"/><rect x="14" y="11" width="4" height="6" fill="${b}"/><path d="M10 12v11M22 12v11" stroke="${b}" stroke-width="2"/>`;
  } else if (id === 'boot') {
    body = `<path d="M10 4h9v11h8a3 3 0 0 1 3 3v3H10z" fill="${a}"/><rect x="9" y="20" width="22" height="3" fill="${c}"/>`;
  } else if (id === 'flounder') {
    body = `<path d="M7 13L1 8v10z" fill="${c}"/><ellipse cx="17" cy="13" rx="12" ry="7" fill="${a}"/><circle cx="24" cy="10" r="1.6" fill="#fff"/><circle cx="20" cy="9" r="1.6" fill="#fff"/>`;
  } else if (id === 'eel') {
    body = `<path d="M3 14c4-7 8 7 12 0s8 7 13-1" fill="none" stroke="${a}" stroke-width="6" stroke-linecap="round"/><circle cx="28" cy="11" r="1.3" fill="#fff"/>`;
  } else {
    const ry = id === 'puffer' ? 8.5 : 6.5;
    body = `<path d="M9 13L2 7v12z" fill="${c}"/><ellipse cx="19" cy="13" rx="12" ry="${ry}" fill="${a}"/><path d="M11 15h15" stroke="${b}" stroke-width="2.4" opacity=".6"/><circle cx="26" cy="10.5" r="1.8" fill="#fff"/><circle cx="26.5" cy="10.5" r=".9" fill="#111"/>`;
  }
  return `<svg class="fi" viewBox="0 0 34 26" width="${size}" height="${Math.round((size * 26) / 34)}">${body}</svg>`;
}

const kbd = (k) => `<kbd>${k}</kbd>`;
const CRAB_TXT = { walk: '正往鱼篓摸过来', grab: '在翻你的鱼篓！', carry: '叼着鱼跑了！', climb: '正从水里爬上来', stunned: '晕头转向', flee: '被吓跑了', peek: '在洞口张望' };
const BAIT = ['面包', '虾', '鱿鱼', '秘制'];

export class UI {
  constructor(root) {
    this.root = root;
    this.on = {};
    this.cache = {};
    this.bannerT = 0;
    this.tipT = 0;
    this.hintHtml = '';
    root.innerHTML = `
<div id="hud" hidden>
  <div class="col tl">
    <div class="panel pday">
      <div class="row"><b id="hDay"></b><span id="hClock" class="num"></span><span class="sp"></span><span class="small">潮位</span><div class="tide"><i id="hTide"></i></div><span id="hTideTxt" class="small"></span></div>
      <div class="row small"><span>06</span><div class="daybar"><i id="hDayBar"></i><em></em></div><span>24</span><span class="sp"></span><span id="hWx" class="chip"></span><span id="hNight" class="chip dark">夜</span></div>
    </div>
    <div class="panel pbag">
      <div class="row"><b>鱼篓</b><span id="hBagN" class="num"></span><span class="sp"></span><span class="small">估值</span><b id="hBagV" class="num gold"></b><button class="mini" id="bSell" data-act="sell">${kbd('E')} 卖鱼</button></div>
      <div id="hBag" class="bag"></div>
      <div class="row small" id="hCageRow" hidden><span>蟹笼</span><b id="hCage" class="num"></b><span class="sp"></span><span id="hCageTip">砸晕螃蟹后放进去</span></div>
    </div>
    <div id="hOrders"></div>
  </div>
  <div class="col tc">
    <div class="panel pgoal"><span>还债</span><div class="bar"><i id="hDebt"></i></div><b id="hCoins" class="num gold">0</b><span class="small">/ <span id="hDebtN" class="num"></span></span></div>
    <div id="hBanner"></div>
    <div id="hCrab" class="crab-alert" hidden></div>
  </div>
  <div class="col tr">
    <button class="rbtn" id="bCodex" title="图鉴 (B)">图鉴</button>
    <button class="rbtn" id="bSound" title="声音 (M)">♪</button>
    <button class="rbtn" id="bPause" title="暂停 (P)">Ⅱ</button>
  </div>
  <div class="col bc">
    <div id="hFight" class="fight" hidden>
      <div class="fname"><b id="fName"></b><span id="fPhase"></span></div>
      <div class="track"><i class="z0"></i><i class="z1"></i><i class="z2"></i><i class="z3"></i><b id="fNeedle"></b></div>
      <div class="stam"><i id="fStam"></i></div>
      <div class="fhint">按住 ${kbd('↑')} / ${kbd('Shift')} 收线 · 松开放线</div>
    </div>
    <div id="hHint" class="hint"></div>
  </div>
  <div class="col br">
    <button class="bellbtn" id="bBell" data-act="bell"><span>铜铃</span>${kbd('F')}<i id="hBellCd"></i></button>
    <div class="keys">${kbd('A')}${kbd('D')} 转向　${kbd('W')}${kbd('S')} 伸缩<br>${kbd('空格')} 放线　${kbd('↑')}/${kbd('Shift')} 收线</div>
  </div>
  <div id="hTag" class="tag" hidden></div>
  <div id="hPops"></div>
</div>
<div id="title" class="screen">
  <div class="tbox">
    <h1><span>蟹潮</span>渔屋</h1>
    <p class="sub">摇着木吊机钓鱼，防着螃蟹偷鱼，五天还清渔屋的债</p>
    <div class="diff" id="tDiff"></div>
    <button class="big" id="bStart">开始经营</button>
    <button class="ghost" id="bCont" hidden></button>
    <div class="how">
      <div>${kbd('A')}${kbd('D')} 转动吊臂　${kbd('W')}${kbd('S')} 伸缩　把钩子移到鱼群上方</div>
      <div>${kbd('空格')} 放线　咬钩后按 ${kbd('↑')} 提竿，按住收线、松开放线</div>
      <div>把鱼吊进鱼篓，${kbd('E')} 卖鱼　螃蟹来了就砸它，或按 ${kbd('F')} 敲铃</div>
      <div>拖动鼠标转视角，滚轮缩放　${kbd('B')} 图鉴　${kbd('P')} 暂停　${kbd('M')} 声音</div>
    </div>
    <div class="best" id="tBest"></div>
  </div>
</div>
<div id="pause" class="screen dim" hidden>
  <div class="box">
    <h2>暂停</h2>
    <div class="how">
      <div>${kbd('A')}${kbd('D')} 转向　${kbd('W')}${kbd('S')} 伸缩　${kbd('空格')} 放线　${kbd('↑')}/${kbd('Shift')} 收线</div>
      <div>${kbd('F')} 敲铃　${kbd('E')} 卖鱼　${kbd('1')}${kbd('2')}${kbd('3')} 交付订单　${kbd('B')} 图鉴</div>
      <div>鱼咬钩后要马上提竿；张力停在绿色区鱼才累，进了红色区线会断。</div>
      <div>钩子靠近螃蟹它就不敢动；砸晕后可以关进蟹笼卖钱。戴铁桶的要砸两下，戴耳罩的不怕铃。</div>
    </div>
    <button class="big" id="bResume">继续</button>
    <button class="ghost" id="bEndDay">提前收工</button>
    <button class="ghost" id="bRestart">重新开始</button>
  </div>
</div>
<div id="market" class="screen dim" hidden><div class="box mbox" id="mBox"></div></div>
<div id="perk" class="screen dim" hidden><div class="box pbox"><h2>今日奇遇</h2><p class="sub">三选一，只管今天</p><div class="perks" id="pList"></div></div></div>
<div id="codex" class="screen dim" hidden><div class="box cbox"><h2>图鉴</h2><div class="cgrid" id="cGrid"></div><h3>螃蟹</h3><div class="cgrid cgrid5" id="cCrabs"></div><div class="cfoot"><button class="big" id="bCodexClose">关闭</button></div></div></div>
<div id="end" class="screen dim" hidden><div class="box ebox" id="eBox"></div></div>
<div id="touch" hidden>
  <div class="pad">
    <button data-act="out">▲</button><button data-act="left">◀</button><button data-act="right">▶</button><button data-act="in">▼</button>
  </div>
  <div class="tbtns"><button data-act="raise" class="tb r">收线</button><button data-act="lower" class="tb l">放线</button></div>
</div>`;
    const $ = (id) => root.querySelector('#' + id);
    this.$ = $;
    this.el = {};
    for (const id of ['hud', 'hDay', 'hClock', 'hWx', 'hTide', 'hTideTxt', 'hDayBar', 'hNight', 'hBagN', 'hBagV', 'hBag', 'hCageRow', 'hCage', 'hCageTip', 'hOrders', 'hDebt', 'hCoins', 'hDebtN', 'hBanner', 'hCrab', 'hFight', 'fName', 'fPhase', 'fNeedle', 'fStam', 'hHint', 'hBellCd', 'bBell', 'hTag', 'hPops', 'bSound', 'title', 'pause', 'market', 'perk', 'codex', 'end', 'touch', 'mBox', 'pList', 'cGrid', 'cCrabs', 'eBox', 'tDiff', 'bCont', 'tBest']) {
      this.el[id] = $(id);
    }
    $('bStart').onclick = () => this.on.start && this.on.start();
    $('bCont').onclick = () => this.on.cont && this.on.cont();
    $('bResume').onclick = () => this.on.resume && this.on.resume();
    $('bEndDay').onclick = () => this.on.endDay && this.on.endDay();
    $('bRestart').onclick = () => this.on.restart && this.on.restart();
    $('bPause').onclick = () => this.on.pause && this.on.pause();
    $('bSound').onclick = () => this.on.sound && this.on.sound();
    $('bCodex').onclick = () => this.on.codex && this.on.codex();
    $('bCodexClose').onclick = () => this.on.codex && this.on.codex();
    this.el.hOrders.addEventListener('click', (e) => {
      const o = e.target.closest('[data-o]');
      if (o && this.on.deliver) this.on.deliver(+o.dataset.o);
    });
    this.el.mBox.addEventListener('click', (e) => {
      const b = e.target.closest('[data-buy]');
      if (b && this.on.buy) this.on.buy(b.dataset.buy);
      else if (e.target.closest('#bNext') && this.on.next) this.on.next();
    });
    this.el.pList.addEventListener('click', (e) => {
      const b = e.target.closest('[data-perk]');
      if (b && this.on.perk) this.on.perk(b.dataset.perk);
    });
    this.el.eBox.addEventListener('click', (e) => {
      if (e.target.closest('#bEndCont') && this.on.endCont) this.on.endCont();
      else if (e.target.closest('#bEndRestart') && this.on.restart) this.on.restart();
    });
    this.diff = 'normal';
    this.touch = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
    window.addEventListener('touchstart', () => {
      this.touch = true;
      this.el.touch.hidden = !this.hudOn;
    }, { passive: true });
  }

  screen(name) {
    for (const s of ['title', 'pause', 'market', 'perk', 'codex', 'end']) this.el[s].hidden = s !== name;
  }

  hud(on) {
    this.hudOn = on;
    this.el.hud.hidden = !on;
    this.el.touch.hidden = !(on && this.touch);
  }

  _set(id, v) {
    if (this.cache[id] !== v) {
      this.cache[id] = v;
      this.el[id].textContent = v;
    }
  }

  _html(id, v) {
    if (this.cache[id] !== v) {
      this.cache[id] = v;
      this.el[id].innerHTML = v;
    }
  }

  banner(text, cls = '', dur = 2.8) {
    const b = this.el.hBanner;
    b.className = 'show ' + cls;
    b.textContent = text;
    b.style.animation = 'none';
    void b.offsetWidth;
    b.style.animation = `banner ${dur}s ease forwards`;
    this.bannerT = dur;
  }

  hint(html) {
    if (this.tipT > 0) return;
    if (html === this.hintHtml) return;
    this.hintHtml = html;
    this.el.hHint.innerHTML = html;
    this.el.hHint.classList.toggle('show', !!html);
  }

  tip(text, dur = 1.8) {
    this.el.hHint.textContent = text;
    this.el.hHint.classList.add('show');
    this.tipT = dur;
  }

  coinPulse() {
    const c = this.el.hCoins;
    c.classList.remove('pulse');
    void c.offsetWidth;
    c.classList.add('pulse');
  }

  renderBag(g) {
    let used = 0, val = 0, html = '';
    for (const it of g.basket) {
      used += it.slots || 1;
      val += g.itemValue(it);
      for (let i = 0; i < (it.slots || 1); i++) html += fishIcon(it.id, 26);
    }
    for (let i = used; i < g.basketCap; i++) html += '<i class="slot"></i>';
    this._html('hBag', html);
    this._set('hBagN', `${used}/${g.basketCap}`);
    this._set('hBagV', val);
    this._set('hCage', `${g.cageToday}/${g.cageCap}`);
    this.el.hCageRow.hidden = g.cageCap <= 0;
    this._set('hCageTip', g.cageCap > 0 ? '砸晕螃蟹后放进去' : '');
  }

  renderOrders(g) {
    const have = {};
    for (const it of g.basket) have[it.id] = (have[it.id] || 0) + 1;
    let html = '';
    g.orders.forEach((o, i) => {
      if (o.done) return;
      let ready = true, needs = '';
      for (const id in o.needs) {
        const ok = (have[id] || 0) >= o.needs[id];
        if (!ok) ready = false;
        needs += `<span class="need ${ok ? 'ok' : ''}">${fishIcon(id, 24)}<b>${Math.min(have[id] || 0, o.needs[id])}/${o.needs[id]}</b></span>`;
      }
      html += `<div class="order ${ready ? 'ready' : ''}" data-o="${i}"><div class="row"><b>${o.customer}</b><span class="sp"></span><span class="num gold">+${Math.round(o.reward * g.sellMul())}</span></div><div class="row">${needs}${ready ? `<span class="deliver">${kbd(i + 1)} 交付</span>` : ''}</div></div>`;
    });
    this._html('hOrders', html);
  }

  // 每帧刷新 HUD
  update(g, dt) {
    if (this.bannerT > 0) {
      this.bannerT -= dt;
      if (this.bannerT <= 0) this.el.hBanner.className = '';
    }
    if (this.tipT > 0) {
      this.tipT -= dt;
      if (this.tipT <= 0) {
        this.el.hHint.textContent = '';
        this.el.hHint.classList.toggle('show', !!this.hintHtml);
        this.el.hHint.innerHTML = this.hintHtml;
      }
    }
    if (g.state !== 'playing' && g.state !== 'ending') return;
    this._set('hDay', g.endless ? `第 ${g.day} 天` : `第 ${g.day} / ${DAYS.length} 天`);
    this._set('hClock', fmtClock(g.hours));
    this._set('hWx', WEATHER[g.weather].name);
    this._set('hTideTxt', g.tide > 0.3 ? '满潮' : g.tide > -0.15 ? '涨潮' : '退潮');
    const tv = Math.round(((g.tide + 0.6) / 1.2) * 100);
    if (this.cache.tv !== tv) {
      this.cache.tv = tv;
      this.el.hTide.style.height = tv + '%';
      this.el.hTide.className = g.tide > 0.3 ? 'hi' : '';
    }
    const dv = Math.round(g.dayT * 100);
    if (this.cache.dv !== dv) {
      this.cache.dv = dv;
      this.el.hDayBar.style.width = dv + '%';
    }
    this.el.hNight.classList.toggle('on', g.night);
    this._set('hCoins', g.coins);
    this._set('hDebtN', g.debt);
    const dw = Math.min(100, Math.round((g.coins / g.debt) * 100));
    if (this.cache.dw !== dw) {
      this.cache.dw = dw;
      this.el.hDebt.style.width = dw + '%';
      this.el.hDebt.classList.toggle('full', dw >= 100);
    }
    const bagKey = g.basket.length + ':' + g.basketCap + ':' + g.basket.reduce((a, b) => a + b.value, 0) + ':' + g.cageToday + ':' + g.cageCap + ':' + g.mods.haggler + ':' + g.mods.nightowl;
    if (this.cache.bagKey !== bagKey) {
      this.cache.bagKey = bagKey;
      this.renderBag(g);
    }
    const ordKey = bagKey + ':' + g.orders.map((o) => (o.done ? 'd' : 'a')).join('');
    if (this.cache.ordKey !== ordKey) {
      this.cache.ordKey = ordKey;
      this.renderOrders(g);
    }
    // 螃蟹警报
    let worst = null, rank = 0;
    for (const c of g.crabs.crabs) {
      if (!c.active) continue;
      const r = { carry: 5, grab: 4, walk: 3, climb: 2, stunned: 1, flee: 1, peek: 0 }[c.state] || 0;
      if (r > rank) {
        rank = r;
        worst = c;
      }
    }
    if (worst && rank >= 2) {
      this._html('hCrab', `<b>${worst.lv.name}</b>${CRAB_TXT[worst.state] || ''}`);
      this.el.hCrab.hidden = false;
      this.el.hCrab.className = 'crab-alert ' + (rank >= 4 ? 'hot' : '');
    } else this.el.hCrab.hidden = true;
    // 铜铃冷却
    const cd = g.bellCd > 0 ? Math.round((g.bellCd / g.bellMax) * 100) : 0;
    if (this.cache.cd !== cd) {
      this.cache.cd = cd;
      this.el.hBellCd.style.height = cd + '%';
      this.el.bBell.classList.toggle('cd', cd > 0);
    }
    // 搏鱼
    const F = g.hook.fight;
    if (g.hook.state === 'fight' && F) {
      this.el.hFight.hidden = false;
      this._set('fName', g.hook.fish.sp.name);
      const ph = F.phase === 'run' ? '冲刺！松手' : F.phase === 'warn' ? '要冲了…' : '';
      this._set('fPhase', ph);
      this.el.fPhase.className = F.phase === 'run' ? 'run' : F.phase === 'warn' ? 'warn' : '';
      this.el.fNeedle.style.left = Math.min(100, (F.tension / 1.08) * 100) + '%';
      this.el.fStam.style.width = Math.max(0, (F.stamina / F.max) * 100) + '%';
      this.el.hFight.classList.toggle('danger', F.tension > 0.88);
      this.el.hFight.classList.toggle('slack', F.tension < 0.14);
    } else this.el.hFight.hidden = true;
  }

  tag(text, x, y, cls = '') {
    const t = this.el.hTag;
    if (!text) {
      t.hidden = true;
      return;
    }
    t.hidden = false;
    t.textContent = text;
    t.className = 'tag ' + cls;
    t.style.left = x + 'px';
    t.style.top = y + 'px';
  }

  showTitle(meta, save) {
    this.screen('title');
    this.hud(false);
    this.el.tDiff.innerHTML = Object.keys(DIFFICULTY)
      .map((k) => `<button class="dbtn ${k === this.diff ? 'on' : ''}" data-d="${k}">${DIFFICULTY[k].name}<small>还 ${DIFFICULTY[k].debt}</small></button>`)
      .join('');
    this.el.tDiff.onclick = (e) => {
      const b = e.target.closest('[data-d]');
      if (!b) return;
      this.diff = b.dataset.d;
      this.el.tDiff.querySelectorAll('.dbtn').forEach((x) => x.classList.toggle('on', x.dataset.d === this.diff));
    };
    this.el.bCont.hidden = !save;
    if (save) this.el.bCont.textContent = `继续上次（第 ${save.day} 天，${save.coins} 金币）`;
    this.el.tBest.textContent = meta.best ? `最高纪录：${meta.best} 金币　已发现 ${Object.keys(meta.codex).length}/${SPECIES_ORDER.length} 种` : '';
  }

  showPause() {
    this.screen('pause');
  }

  showMarket(g) {
    const s = g.dayStats, next = g.day + 1;
    const lastDay = !g.endless && g.day >= DAYS.length;
    const rows = [
      ['卖鱼', `${s.sold} 条`, `+${s.soldValue}`, 'good'],
      ['订单', `${s.orders} 单`, `+${s.orderValue}`, 'good'],
      ['活捉螃蟹', `${s.caged} 只`, `+${s.cagedValue}`, 'good'],
      ['被螃蟹偷走', `${s.stolen} 条`, s.stolenValue ? `−${s.stolenValue}` : '', 'bad'],
      ['脱钩 / 断线', `${s.lost} 条`, '', 'bad'],
    ];
    let html = `<h2>第 ${g.day} 天 · 收工结算</h2><div class="mcols"><div class="msum"><div class="t">今日账目</div>`;
    for (const [a, b, c, cls] of rows) html += `<div class="line ${cls}"><span>${a}</span><span>${b}</span><b class="num">${c}</b></div>`;
    html += `<div class="line total"><span>现有金币</span><span></span><b class="num gold">${g.coins}</b></div>`;
    if (!g.endless) {
      const pct = Math.min(100, Math.round((g.coins / g.debt) * 100));
      html += `<div class="debt"><span>还债进度</span><div class="bar"><i class="${pct >= 100 ? 'full' : ''}" style="width:${pct}%"></i></div><b class="num">${g.coins} / ${g.debt}</b></div>`;
      html += `<p class="note">${lastDay ? (g.coins >= g.debt ? '债已经还清了！' : `还差 ${g.debt - g.coins} 金币，渔屋要被收走…`) : `还有 ${DAYS.length - g.day} 天。还清 ${g.debt} 金币，渔屋就是你的。`}</p>`;
    }
    html += `</div><div class="mshop"><div class="t">渔具铺 <small>升级永久保留</small></div><div class="shop">`;
    for (const k of UPGRADE_ORDER) {
      const u = UPGRADES[k], lv = g.up[k], max = u.cost.length;
      const cost = lv < max ? u.cost[lv] : 0;
      html += `<div class="card"><div class="cn"><b>${u.name}</b><span class="pips">${Array.from({ length: max }, (_, i) => `<i class="${i < lv ? 'on' : ''}"></i>`).join('')}</span></div><div class="cd">${u.desc}</div><div class="cv">${u.fmt(u.vals[lv])}${lv < max ? ` → <em>${u.fmt(u.vals[lv + 1])}</em>` : ''}</div>`;
      html += lv < max ? `<button class="buy" data-buy="${k}" ${g.coins < cost ? 'disabled' : ''}>${cost} 金币</button>` : `<button class="buy" disabled>已满级</button>`;
      html += `</div>`;
    }
    html += `</div></div></div><div class="mfoot"><div class="fore">${g.forecast()}</div><button class="big" id="bNext">${lastDay ? (g.coins >= g.debt ? '收下渔屋' : '听天由命') : `迎接第 ${next} 天`}</button></div>`;
    this.el.mBox.innerHTML = html;
    this.screen('market');
  }

  showPerks(list) {
    this.el.pList.innerHTML = list.map((k) => `<button class="perk" data-perk="${k}"><b>${PERKS[k].name}</b><span>${PERKS[k].desc}</span></button>`).join('');
    this.screen('perk');
  }

  showCodex(meta) {
    const zone = { shallows: '浅滩', reef: '礁石', trench: '深沟' };
    this.el.cGrid.innerHTML = SPECIES_ORDER.map((id) => {
      const sp = SPECIES[id];
      if (!meta.codex[id]) return `<div class="cc unk"><div class="q">？</div><b>未发现</b><span>${zone[sp.zone]} · ${sp.time === 'night' ? '夜晚' : sp.time === 'day' ? '白天' : '全天'}${sp.bottom ? ' · 海底' : ''}</span></div>`;
      const extra = sp.hazard ? '碰到会被电' : sp.fixed ? '沉在深沟底' : sp.bait >= BAIT.length ? '什么饵都不咬' : `需要${BAIT[sp.bait]}饵${sp.line ? '、更结实的线' : ''}`;
      return `<div class="cc"><div class="ic">${fishIcon(id, 64)}</div><b>${sp.name}</b><span>${sp.desc}</span><em>${zone[sp.zone]} · ${sp.time === 'night' ? '夜晚' : sp.time === 'day' ? '白天' : '全天'} · ${extra} · 约 ${sp.value} 金币</em></div>`;
    }).join('');
    this.el.cCrabs.innerHTML = CRAB_LEVELS.slice(1)
      .map((c) => {
        const tips = ['', '钩子一靠近就僵住。', '会先假装后退，再突然冲刺。', '戴着铁桶，要砸两下。', '戴着耳罩，不怕铜铃。', '蟹潮之王，一次叼两条鱼。'][CRAB_LEVELS.indexOf(c)];
        return `<div class="cc"><div class="ic"><span class="crabdot" style="background:${c.color}"></span></div><b>${c.name}</b><span>${tips}</span><em>活捉售价 ${c.value} 金币</em></div>`;
      })
      .join('');
    this.screen('codex');
  }

  showEnd(g, win) {
    const s = g.stats;
    const rank = [...RANKS].reverse().find((r) => g.coins >= r.at) || RANKS[0];
    let html = `<h2 class="${win ? 'win' : 'lose'}">${win ? '渔屋保住了！' : '渔屋被收走了…'}</h2>`;
    html += `<p class="sub">${win ? `第 ${g.day} 天，债主数完金币，把房契还给了你。` : `还差 ${g.debt - g.coins} 金币。债主带走了渔屋，螃蟹们拍手称快。`}</p>`;
    html += `<div class="stats"><div><b class="num">${g.coins}</b><span>金币${win ? ` · ${rank.name}` : ''}</span></div><div><b class="num">${s.caught}</b><span>钓上来的鱼</span></div><div><b class="num">${s.stolen}</b><span>被偷走的鱼</span></div><div><b class="num">${s.bonks}</b><span>砸中的螃蟹</span></div><div><b class="num">${s.caged}</b><span>活捉的螃蟹</span></div><div><b class="num">${s.orders}</b><span>完成的订单</span></div></div>`;
    if (s.biggest) html += `<p class="note">最值钱的一尾：${SPECIES[s.biggest.id].name}（${s.biggest.value} 金币）</p>`;
    html += `<button class="big" id="bEndRestart">再来一局</button>`;
    if (win) html += `<button class="ghost" id="bEndCont">继续经营（无尽模式）</button>`;
    this.el.eBox.innerHTML = html;
    this.screen('end');
  }

  setSound(mode) {
    this.el.bSound.textContent = ['♪', '♪̸', '✕'][mode];
    this.el.bSound.classList.toggle('off', mode > 0);
  }
}
