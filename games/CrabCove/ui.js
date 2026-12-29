const paths={
coin:'<circle cx="20" cy="20" r="17" fill="#ff9f12"/><circle cx="20" cy="18.2" r="15.7" fill="#ffd949"/><circle cx="20" cy="18" r="11.5" stroke="#e99015"/><path fill="#fff5aa" stroke="#ef9c16" stroke-width="1.6" d="m20 9 2.9 5.4 6.1 1-4.4 4.4 1 6.1-5.6-3-5.6 3 1-6.1-4.4-4.4 6.1-1Z"/>',
sun:'<path stroke="#bb621a" stroke-width="3.3" d="M20 2v3m0 30v3M2 20h3m30 0h3M7 7l2 2m22 22 2 2M7 33l2-2M31 9l2-2"/><circle cx="20" cy="20" r="11" fill="#ffbd22" stroke="#a45c1d"/><path d="M13 18q1-4 5-5" stroke="#fff3ad"/>',
pause:'<rect x="9" y="7" width="8" height="26" rx="3" fill="currentColor"/><rect x="23" y="7" width="8" height="26" rx="3" fill="currentColor"/>',
sound:'<path fill="#2a5874" d="M5 15h6l10-8v26l-10-8H5z"/><path stroke-width="3.6" d="M26 14q5 6 0 12m5-17q10 11 0 22"/>',
mute:'<path fill="#2a5874" d="M5 15h6l10-8v26l-10-8H5z"/><path stroke-width="4" d="m27 16 8 8m0-8-8 8"/>',
book:'<path fill="#e59635" d="M5 9 30 5l5 25-23 5-5-3z"/><path d="m9 32 24-5" stroke="white"/><path fill="#51ccc0" d="M4 7 29 3l5 23-25 5z"/><path d="m10 7 4 22"/><path stroke-width="1.5" fill="#ffedaf" d="M16 16q4-8 10-2l3-4 1 8-4-1q-4 6-10-1z"/>',
shop:'<path fill="#ffc85d" d="M6 16h28v18H6z"/><path fill="#b47745" d="M16 23h8v11h-8z"/><path fill="#ff6941" d="M3 14 9 5h22l6 9q0 8-8 4-5 4-9 0-5 4-9 0-8 4-8-4z"/><path fill="#fff1c3" d="M11 18v-4l3-9h5l-1 9v4q-3 4-7 0m11 0V5h5l2 9v4q-3 4-7 0"/>',
hook:'<path stroke-width="5.4" d="M15 11v14a10 10 0 0020 0v-7l-6 5"/><circle cx="15" cy="7" r="4.2" stroke-width="4"/><path d="m3 15 4 3m-3 5h3" stroke-width="3"/>',
hammer:'<g transform="rotate(34 20 20)"><rect x="17" y="15" width="6" height="24" rx="2" fill="#f6b24a"/><rect x="5" y="5" rx="3" width="30" height="16" fill="#f88b34"/><path fill="#ffcf57" d="M8 5h6v16H8zM25 5h6v16h-6z"/><path stroke="#ffe494" d="M17 9h5"/></g>',
basket:'<path d="M6 16q-1-10 10-10t11 10" stroke="#7d432f" stroke-width="4"/><g transform="rotate(-24 25 13)"><path fill="#71d8ef" d="M9 14q8-12 20-3l7-5v14l-7-5q-11 9-20-1Z"/><circle cx="16" cy="13" r="1"/></g><path fill="#c57632" d="M4 19h32l-4 17H8z"/><path stroke="#f8bc5c" d="m12 22 2 11m6-11v11m8-11-2 11M8 28h24"/><rect x="2" y="17" width="36" height="6" rx="3" fill="#ffb846"/>',
clock:'<circle cx="20" cy="20" r="15.5" fill="white" stroke-width="3.7"/><path d="M20 10v11l7 4" stroke-width="3.7"/>',
close:'<path d="m10 10 20 20m0-20L10 30" stroke-width="5"/>',
crab:'<g fill="#ff5031"><path d="M11 19Q1 18 3 8l5 4 2-6q7 8 3 12m14 1q-6-6 2-13l2 6 6-4q2 10-8 12"/><path d="M11 26q-6-3-8 3m10 1q-4 0-5 5m21-9q6-3 8 3m-10 1q4 0 5 5" stroke-width="3.5"/><ellipse cx="20" cy="24" rx="13" ry="9"/></g><g fill="white"><circle cx="15" cy="15" r="5"/><circle cx="25" cy="15" r="5"/></g><path d="M15 15v1m10-1v1m-8 8q3 4 6 0" stroke-width="3"/>',
flag:'<path d="M10 36V5" stroke-width="4"/><path d="M11 6Q19 1 26 7q6 3 10 0l-4 8 4 7q-6 3-12-1t-13 0z" fill="#ff6b3b"/>'
}
export const icon=(name)=>'<svg viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+paths[name]+'</svg>'
export const $=id=>document.getElementById(id)
export const fishPic=(k)=>`<svg viewBox="0 0 64 44" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round"><g fill="${['#4fbedb','#ff7844','#49cc98','#e28bf3','#ffcf46','#497acf','#d43983'][k]}"><path d="M25 15 18 6q15-5 20 10M6 24Q21 2 44 19L58 9v28l-14-9Q21 43 6 24Z"/><path d="M35 24q5 7-7 10l-2-9" fill="#fff3cd"/></g><circle cx="19" cy="21" r="3"/></svg>`
document.body.insertAdjacentHTML('beforeend',`
<header>
 <div id="logo">${icon('crab')}<span><strong>小钳</strong>渔屋</span></div>
 <button class="pill" id="goal" title="查看今日目标">${icon('flag')}<span>今日目标</span><b id="quota">0 / 180</b></button>
 <div id="time" class="pill">${icon('sun')}<b id="day">第 1 天</b><i></i>${icon('clock')}<b id="clock">02:00</b></div>
 <nav>
 <button class="pill" id="money" title="金币与渔具铺">${icon('coin')}<b id="coins">0</b></button>
 ${[['shop','渔具铺'],['book','鱼类图鉴'],['sound','音效'],['pause','暂停与玩法']].map(([k,v])=>'<button class="pill round" id="'+k+'" aria-label="'+v+'" title="'+v+'">'+icon(k)+'</button>').join('')}
 </nav>
</header>
<div id="tag" hidden></div><div id="danger" hidden>!</div>
<div id="meter" hidden><b id="rule">指针到绿色时起钩</b><div id="track"><div id="green"></div><div id="perfect"></div><i id="arrow"></i></div><div id="life"></div></div>
<div id="tips"></div>
<footer>
 <div id="bag" class="pill">${icon('basket')}<div><small>鱼箱</small><b id="count">0 / 5</b></div><button id="sell" class="action">卖鱼 <kbd>E</kbd></button><div id="profit" hidden></div></div>
 <div id="main"><button id="cast" class="action">${icon('hook')}<span id="verb">下钩</span><kbd>空格</kbd></button></div>
 <button id="bonk" class="action">${icon('hammer')}<span id="smash">赶蟹</span><kbd>F</kbd></button>
</footer>
<div id="cover" hidden><section><button class="pill round" id="close" aria-label="关闭">${icon('close')}</button><div id="content"></div></section></div>`)

