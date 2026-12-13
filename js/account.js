// Recovery code: the way back into an account when the password is forgotten
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function box(html) { document.getElementById('codeBox')?.remove(); const b = document.createElement('div'); b.id = 'codeBox'; b.className = 'modal'; b.innerHTML = `<div class="panel">${html}</div>`; for (const k of ['keydown', 'keyup', 'keypress']) b.addEventListener(k, e => e.stopPropagation()); document.body.append(b); return b; }

// shows a new code once; resolves when the player says it is saved
export function showCode(code, name, title = 'Save your recovery code') {
  return new Promise(done => {
    const b = box(`<div class="ph"><h2>🔑 ${esc(title)}</h2></div><p class="sub">If you ever forget your password, this code lets you choose a new one. It is shown <b>only now</b>, so write it down or save it. Do not give it to anyone.</p>
      <div class="codebig">${esc(code)}</div><div class="btns"><button class="btn ghost" data-cp>📋 Copy</button><button class="btn ghost" data-dl>💾 Save as a file</button></div>
      <label class="codeok"><input type="checkbox" data-ok> I have saved my code</label><button class="btn" data-go disabled>Continue</button>`), q = s => b.querySelector(s);
    q('[data-cp]').onclick = e => { const t = e.currentTarget, old = () => { const r = document.createRange(); r.selectNodeContents(q('.codebig')); const s = getSelection(); s.removeAllRanges(); s.addRange(r); return document.execCommand('copy') ? Promise.resolve() : Promise.reject(); }; (navigator.clipboard ? navigator.clipboard.writeText(code).catch(old) : old()).then(() => { t.textContent = '✅ Copied'; }, () => { t.textContent = 'Please write it down'; }); };
    q('[data-dl]').onclick = e => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([`Doha Life - recovery code\r\n\r\nPlayer: ${name}\r\nCode:   ${code}\r\n\r\nKeep this private. If you forget your password, open the game, choose Log in, then "Forgot your password?".\r\n`], { type: 'text/plain' })); a.download = 'doha-life-recovery-code.txt'; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 9000); e.currentTarget.textContent = '✅ Saved'; };
    q('[data-ok]').onchange = e => { q('[data-go]').disabled = !e.target.checked; }; q('[data-go]').onclick = () => { b.remove(); done(); };
  });
}
// asks a logged-in player to make a code (first = the account has none yet, otherwise the password is needed)
export function makeCode(G, first) {
  G.input.unlock(); G.ui.modalOpen = 'code'; const name = G.net.me?.name || '', end = () => { document.getElementById('codeBox')?.remove(); G.ui.closeAll(); };
  const b = box(`<div class="ph"><h2>🔑 Recovery code</h2></div><p class="sub">${first ? 'Your account has no recovery code yet. With a code you can choose a new password if you forget yours. Without one, a forgotten password cannot be changed.' : 'Make a new recovery code. Your old code will stop working. Type your password first:'}</p>
    ${first ? '' : '<input type="password" maxlength="128" autocomplete="current-password" placeholder="Your password">'}<div class="autherr"></div><div class="btns"><button class="btn" data-mk>Make my code</button><button class="btn ghost" data-no>${first ? 'Later' : 'Cancel'}</button></div>`), q = s => b.querySelector(s), pw = q('input');
  q('[data-no]').onclick = end; const go = async () => { q('[data-mk]').disabled = true; q('.autherr').textContent = ''; try { const code = await G.net.newCode(pw ? pw.value : ''); G.net.hasCode = true; await showCode(code, name); end(); G.ui.toast('🔑 Recovery code saved.'); } catch (e) { if (q('[data-mk]')) { q('[data-mk]').disabled = false; q('.autherr').textContent = e.message; } } };
  q('[data-mk]').onclick = go; if (pw) { pw.onkeydown = e => { if (e.key === 'Enter') go(); }; pw.focus(); }
}
