// Adds one small button to Bilibili video pages. Everything else happens in the popup.
(() => {
  // Content scripts cannot load modules, so these two texts are kept here as well.
  const WORDS = {
    zh: ['下载', '用拾片下载这个视频'],
    en: ['Download', 'Download this video'],
    es: ['Descargar', 'Descargar este vídeo'],
  };

  const isVideo = () => {
    // Outside China the address can carry a language, as in /es/video/BV…
    const path = location.pathname.replace(/^\/[a-z]{2}(-[a-z]{2,4})?(?=\/)/i, '');
    if (/^\/(s\/)?video\/(BV|av)/i.test(path)) return true;
    return /^\/(list|medialist|festival)\//.test(path) && new URLSearchParams(location.search).has('bvid');
  };

  const host = document.createElement('shipian-button');
  const root = host.attachShadow({ mode: 'closed' });
  root.innerHTML = `
    <style>
      :host { all: initial; position: fixed; z-index: 99999; left: 0; bottom: 96px; }
      :host([hidden]) { display: none; }
      button {
        display: flex; align-items: center; height: 36px; padding: 0 10px 0 11px; border: 0; border-radius: 0 8px 8px 0;
        background: #ffcf33; color: #14213a; cursor: pointer; box-shadow: 0 2px 10px rgb(20 33 58 / .22);
        font: 600 14px/1 "PingFang SC", "Microsoft YaHei UI", "Microsoft YaHei", sans-serif;
      }
      button:hover { background: #ffd95c; }
      span { max-width: 0; overflow: hidden; white-space: nowrap; transition: max-width .16s ease-out; }
      button:hover span, button:focus-visible span { max-width: 110px; }
      b { padding-left: 7px; font-weight: 600; }
      @media (prefers-reduced-motion: reduce) { span { transition: none; } }
      button:focus-visible { outline: 2px solid #14213a; outline-offset: -4px; }
      svg { width: 16px; height: 16px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
    </style>
    <button type="button"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 2v8M4.5 7 8 10.5 11.5 7M2.5 14h11"/></svg><span><b></b></span></button>`;

  const refresh = () => {
    host.hidden = !isVideo() || Boolean(document.fullscreenElement);
  };

  const label = async () => {
    const { language } = await chrome.storage.local.get('language');
    const [word, description] = WORDS[language] ?? WORDS[chrome.i18n.getUILanguage().slice(0, 2)] ?? WORDS.en;
    root.querySelector('b').textContent = word;
    root.querySelector('button').setAttribute('aria-label', description);
  };
  label();
  chrome.storage.onChanged.addListener((changes) => changes.language && label());

  root.querySelector('button').addEventListener('click', () => {
    try {
      chrome.runtime.sendMessage({ to: 'background', type: 'open' }).catch(() => {});
    } catch {
      // The extension was updated while this page was open; the old button no longer works.
      location.reload();
    }
  });

  refresh();
  document.documentElement.append(host);
  // Put the button back if the page's own scripts clear it away.
  new MutationObserver(() => {
    if (!host.isConnected) document.documentElement.append(host);
  }).observe(document.documentElement, { childList: true });
  // Bilibili moves between videos without reloading the page.
  window.navigation?.addEventListener('currententrychange', refresh);
  document.addEventListener('fullscreenchange', refresh);
})();
