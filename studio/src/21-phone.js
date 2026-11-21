/* ====================================================================== PHONE SHELL */
/* Up to 700px wide the header is a title bar (the project; a tap opens Projects & settings) and the tabs are a bar of
   icons at the bottom: Review, Revise, Prompt, Export and More, which holds the rest (the .tab-x tabs). The layout
   itself is CSS (the end of the stylesheet); this adds the icons, the More sheet and the browser's colours. */
const phoneShell = () => matchMedia('(max-width:700px)').matches;
const TAB_ICONS = {
  review: '<rect x="4" y="6" width="13" height="15" rx="2.5"/><path d="M8 3h9.5A2.5 2.5 0 0 1 20 5.5V17"/><path d="M7.5 13.5l2.2 2.2 4-4.4"/>',
  revise: '<path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
  prompt: '<path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z"/><path d="M18.5 15.5l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z"/>',
  export: '<path d="M12 3v11"/><path d="M7.5 9.5L12 14l4.5-4.5"/><path d="M4 15v3.5A2.5 2.5 0 0 0 6.5 21h11a2.5 2.5 0 0 0 2.5-2.5V15"/>',
  sources: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h6"/>',
  checker: '<path d="M12 3l7 3v5.5c0 4.4-3 8-7 9.5-4-1.5-7-5.1-7-9.5V6z"/><path d="M8.8 12l2.2 2.2 4.2-4.4"/>',
  analytics: '<path d="M5 20V11M12 20V5M19 20v-6"/>',
  assistant: '<path d="M12 2.5c.7 5 4.5 8.8 9.5 9.5-5 .7-8.8 4.5-9.5 9.5-.7-5-4.5-8.8-9.5-9.5 5-.7 8.8-4.5 9.5-9.5z"/>',
  more: '<circle cx="5.5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="18.5" cy="12" r="1.3"/>',
  settings: '<path d="M4 7h16M4 12h16M4 17h16"/>',
};
const tabIcon = k => `<svg class="ti" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${TAB_ICONS[k]}</svg>`;
$$('#tabs button[data-tab]').forEach(b => b.insertAdjacentHTML('afterbegin', tabIcon(b.dataset.tab)));
$('#tabMore').insertAdjacentHTML('afterbegin', tabIcon('more'));

/* More: the tabs that don't fit the bar, then Projects & settings */
function openMore(){
  const label = b => [...b.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join('').replace('✦', '').trim();
  const tabs = $$('#tabs button.tab-x').filter(b => !b.hidden);
  $('#moreList').innerHTML = tabs.map(b => `<button type="button" class="more-item${b.classList.contains('active') ? ' on' : ''}" data-go="${b.dataset.tab}">${tabIcon(b.dataset.tab)}<span>${esc(label(b))}</span>${b.querySelector('.pill:not(:empty):not([hidden])') ? `<span class="pill">${esc(b.querySelector('.pill').textContent)}</span>` : ''}</button>`).join('')
    + `<button type="button" class="more-item" data-go="sidebar">${tabIcon('settings')}<span>Projects, data &amp; settings</span></button>`;
  $('#moreDlg').showModal();
  document.activeElement.blur();   // no item looks picked before one is
}
$('#tabMore').onclick = openMore;
$('#moreList').onclick = e => {
  const b = e.target.closest('[data-go]'); if (!b) return;
  $('#moreDlg').close();
  if (b.dataset.go === 'sidebar') toggleSidebar(true); else showTab(b.dataset.go);
};
// a tap on the backdrop (outside the sheet) closes it
$('#moreDlg').addEventListener('click', e => { if (e.target === $('#moreDlg')) $('#moreDlg').close(); });

/* the "3 / 14" pill on the card opens the card list */
$('#hudPos').onclick = () => $('#reviewUI').classList.add('cards-open');

/* the title bar opens Projects & settings; on a phone they cover the screen, so picking a project closes them */
$('#hdrProj').onclick = () => toggleSidebar(true);
$('#sbScrim').onclick = () => toggleSidebar(false);
$('#tree').addEventListener('click', e => { if (phoneShell() && e.target.closest('.tn') && !e.target.closest('.tog')) setTimeout(() => toggleSidebar(false), 120); });

/* the browser's bars take the colour of the title bar (light, dark, or the theme chosen in the Studio) */
function syncThemeColor(){
  const c = getComputedStyle(document.body).getPropertyValue('--panel').trim(); if (!c) return;
  let m = $$('meta[name="theme-color"]');
  if (!m.length){ const x = document.createElement('meta'); x.name = 'theme-color'; document.head.appendChild(x); m = [x]; }
  m.forEach(x => { x.removeAttribute('media'); x.content = c; });
}
syncThemeColor();
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', syncThemeColor);
new MutationObserver(syncThemeColor).observe(document.documentElement, {attributes: true, attributeFilter: ['data-theme']});

/* iPhone and iPad zoom in on every text box with text under 16px and stay zoomed. maximum-scale stops that zoom; iOS
   still lets you pinch to zoom (elsewhere maximum-scale would block pinching, so it is set only on iOS) */
if (isIOS()){
  const v = $('meta[name=viewport]'); if (v && !/maximum-scale/.test(v.content)) v.content += ', maximum-scale=1';
}
