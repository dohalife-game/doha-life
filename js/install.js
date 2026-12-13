// "Install app" button on the title screen
const btn = document.getElementById('btnInstall'), help = document.getElementById('installHelp');
export const installed = () => navigator.standalone === true || ['fullscreen', 'standalone', 'minimal-ui'].some(m => matchMedia(`(display-mode: ${m})`).matches) && !document.fullscreenElement;
let ask = null; // the browser's own install dialog, when it offers one
addEventListener('beforeinstallprompt', e => { e.preventDefault(); ask = e; });
addEventListener('appinstalled', () => { ask = null; btn.classList.add('hidden'); say('✅ Installed. Open Doha Life from your home screen or apps list.'); });
function say(t) { help.textContent = t; help.classList.remove('hidden'); }
function steps() {
  const ua = navigator.userAgent;
  if (/iPhone|iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'On iPhone or iPad: tap the Share button, then “Add to Home Screen”.';
  if (/Android/.test(ua)) return 'On Android: open the browser menu (⋮), then tap “Install app” or “Add to Home screen”.';
  if (/Firefox/.test(ua)) return 'To install, open this link in Chrome or Edge.';
  if (/Macintosh/.test(ua) && !/Chrome/.test(ua)) return 'In Safari: open the File menu, then choose “Add to Dock”.';
  return 'In Chrome or Edge: click the install icon at the right of the address bar, or look for “Install” in the browser menu.';
}
btn.classList.toggle('hidden', installed());
btn.onclick = async () => {
  if (!ask) { say(steps()); return; }
  const a = ask; ask = null; a.prompt(); const r = await a.userChoice.catch(() => null);
  if (r?.outcome !== 'accepted') say(steps());
};
