'use strict';
/* Wiggle World - main shell. Wires the UI, runs the loop, and lets the
   child pick how they show up on screen. v2.3.1 */

const scenes = [new Ocean(), new Space(), new Jungle(), new Dinos(), new Snow(), new Bees()];
const AVATAR_CYCLE = ['scene', 'stick', 'smiley', 'none'];
const AVATAR_LABELS = { scene: 'Scene Character', stick: 'Stick Figure', smiley: 'Wiggly Smiley', none: 'Just Sparkles' };
const AVATAR_ICONS = { scene: '🎭', stick: '🖍️', smiley: '😄', none: '✨' };
let current = 0, autoSwitch = false, autoTimer = 0, running = false, lastT = 0, elapsed = 0;

/* ---------- saved settings (this runs on a real site, storage is fine) ---------- */
function save(k, v){ try { localStorage.setItem('ww_' + k, v); } catch (e) {} }
function load(k){ try { return localStorage.getItem('ww_' + k); } catch (e) { return null; } }

function toast(msg, ms = 2600){
  const el = document.getElementById('toast');
  el.textContent = msg; el.classList.add('show');
  clearTimeout(el._t);
  el._t = setTimeout(() => el.classList.remove('show'), ms);
}

function setScene(i){
  current = (i + scenes.length) % scenes.length;
  particles.length = 0;
  scenes[current].enter();
  document.querySelectorAll('.scenebtn').forEach((b, k) => b.classList.toggle('active', Number(b.dataset.scene) === current));
  const nameEl = document.getElementById('sceneName');
  nameEl.textContent = scenes[current].icon + ' ' + scenes[current].name;
  nameEl.classList.add('flash');
  clearTimeout(nameEl._t);
  nameEl._t = setTimeout(() => nameEl.classList.remove('flash'), 2200);
  Sound.twinkle();
}

function setAvatar(type, announce){
  Avatars.type = type;
  save('avatar', type);
  document.querySelectorAll('.avbtn').forEach(b => b.classList.toggle('active', b.dataset.av === type));
  if (type === 'none') Pose.reset();
  const btn = document.getElementById('avatarBtn');
  if (btn) btn.textContent = AVATAR_ICONS[type];
  if (announce) toast(AVATAR_ICONS[type] + ' ' + AVATAR_LABELS[type]);
}

/* ---------- main loop ---------- */
function loop(t){
  if (!running) return;
  const dt = Math.min(0.05, (t - lastT) / 1000 || 0.016);
  lastT = t; elapsed += dt;

  Motion.sample(W, H);
  if (!Motion.touchMode && Avatars.type !== 'none'){
    Pose.update(Motion.video, W, H, elapsed);
    Pose.injectPoints(Motion.points, elapsed);
  }

  scenes[current].update(dt);
  Avatars.render(ctx, scenes[current].avatar, elapsed, dt, W, H);

  if (particles.length < MAX_TRAIL){
    for (let i = 0; i < Motion.points.length; i += 6){
      const p = Motion.points[i];
      if (Math.random() < 0.5)
        spawnParticle(p.x, p.y, scenes[current].trailGlyph(), { life: rand(0.5, 1), size: rand(12, 22) });
    }
  }
  updateParticles(dt);

  if (autoSwitch){
    autoTimer += dt;
    if (autoTimer > 90){ autoTimer = 0; setScene(current + 1); }
  }
  raf = requestAnimationFrame(loop);
}

/* ---------- UI wiring ---------- */
const dock = document.getElementById('dock');
scenes.forEach((s, i) => {
  const b = document.createElement('button');
  b.className = 'scenebtn'; b.dataset.scene = i; b.textContent = s.icon; b.title = s.name; b.setAttribute('aria-label', s.name);
  b.addEventListener('click', () => { setScene(i); autoTimer = 0; });
  dock.insertBefore(b, dock.querySelector('.divider'));
});

let uiTimer;
function showUI(){
  document.body.classList.add('ui-visible');
  clearTimeout(uiTimer);
  uiTimer = setTimeout(() => {
    if (!document.getElementById('settings').classList.contains('open')) document.body.classList.remove('ui-visible');
  }, 5000);
}
['pointermove', 'pointerdown', 'keydown'].forEach(ev => window.addEventListener(ev, showUI));

canvas.addEventListener('pointerdown', e => Motion.touchPts.push({ x: e.clientX, y: e.clientY, t: performance.now() }));
canvas.addEventListener('pointermove', e => {
  if (e.buttons || e.pointerType === 'touch') Motion.touchPts.push({ x: e.clientX, y: e.clientY, t: performance.now() });
});

let raf = 0, startToken = 0, starting = false;
document.body.classList.add('setup-visible');
const setupErr = document.getElementById('setupErr');
const startBtn = document.getElementById('startBtn');
const directCamera = document.getElementById('directCamera');
const framed = window.self !== window.top;
function cameraError(err){
  const name = err?.name || 'Error';
  recordCameraDiagnostic(name);
  const messages = {
    PolicyBlockedError: 'The launcher does not allow camera access here. Open Wiggle World directly in Safari or use touch mode.',
    NotAllowedError: 'Camera permission was blocked or denied. On iPad, open this game in Safari and allow Camera in the website settings. If restrictions are enabled, check Screen Time.',
    NotFoundError: 'No camera was found. Try another camera-enabled device.',
    NotReadableError: 'Camera is busy or unavailable. Close other camera apps or tabs and try again.',
    AbortError: 'Camera stopped before it was ready. Try again.',
    SecurityError: 'Camera requires a secure HTTPS page and browser permission.',
    NotSupportedError: 'Camera access is not available in this browser. Open the game in Safari.',
    TimeoutError: 'Camera opened but did not send video. Try again or play with touch.',
    OverconstrainedError: 'This camera could not use the requested settings.'
  };
  setupErr.textContent = (messages[name] || 'Camera could not start. Try Safari or play with touch.') + ' (' + name + ')';
  setupErr.style.display = 'block';
  directCamera.hidden = !framed;
}
function closePreview(){
  const video = document.getElementById('preview');
  video.pause(); video.srcObject = null;
  document.body.classList.remove('show-preview');
  document.getElementById('previewBtn').classList.remove('on');
}
function stopGame(message){
  startToken++; starting = false; running = false; cancelAnimationFrame(raf);
  Motion.stopCamera(); Pose.reset(); closePreview();
  document.body.classList.add('setup-visible');
  document.getElementById('setup').style.display = '';
  document.getElementById('settings').classList.remove('open');
  startBtn.disabled = false; startBtn.textContent = '📷 Play with camera';
  setupErr.textContent = message || ''; setupErr.style.display = message ? 'block' : 'none';
  directCamera.hidden = !(framed && message);
}
Motion.onLost = () => {
  recordCameraDiagnostic('NotReadableError');
  stopGame('Camera disconnected. Tap Play with camera to reconnect, or use touch.');
};
async function start(touchMode){
  if (running || (starting && !touchMode)) return;
  const token = ++startToken;
  starting = true;
  setupErr.style.display = 'none'; directCamera.hidden = true;
  document.getElementById('settings').classList.remove('open');
  Sound.init();
  if (Sound.ctx && Sound.ctx.state === 'suspended') Sound.ctx.resume().catch(() => {});
  Motion.touchMode = touchMode;
  if (touchMode) Motion.stopCamera();
  else {
    startBtn.disabled = true; startBtn.textContent = 'Starting camera…';
    try { await Motion.startCamera(); }
    catch (err){ if (token === startToken){ starting = false; startBtn.disabled = false; startBtn.textContent = '📷 Try camera again'; cameraError(err); } return; }
  }
  if (token !== startToken) return;
  starting = false; startBtn.disabled = false; startBtn.textContent = '📷 Play with camera';
  document.body.classList.remove('setup-visible');
  document.getElementById('setup').style.display = 'none';
  running = true; lastT = performance.now();
  setScene(current); raf = requestAnimationFrame(loop); showUI();
  if (!touchMode && Avatars.type !== 'none'){
    toast('✨ Waking up the magic mirror...', 4000);
    Pose.init().then(() => {
      if (!running || token !== startToken || Motion.touchMode) return;
      if (Pose.ready){
        toast('🪞 Magic mirror ready! Strike a pose!');
        if (load('multi') === '1') setMulti(true, false);
      } else if (Pose.failed) {
        window.RCDebug?.capture('compatibility','missing_capability','render','medium');
        toast('Avatar tracking unavailable here, sparkles still work!');
      }
    });
  }
}
document.getElementById('startBtn').addEventListener('click', () => start(false));
document.getElementById('touchBtn').addEventListener('click', () => start(true));
document.getElementById('stopBtn').addEventListener('click', () => stopGame());
document.addEventListener('visibilitychange', () => {
  if (document.hidden && running && !Motion.touchMode)
    stopGame('Camera paused while away. Tap Play with camera to start again.');
});
window.addEventListener('pagehide', () => { if (running || starting) stopGame(); });
document.querySelectorAll('.avbtn').forEach(b =>
  b.addEventListener('click', () => { setAvatar(b.dataset.av, false); if (running && !Motion.touchMode && b.dataset.av !== 'none') Pose.init(); }));

document.getElementById('avatarBtn').addEventListener('click', () => {
  const next = AVATAR_CYCLE[(AVATAR_CYCLE.indexOf(Avatars.type) + 1) % AVATAR_CYCLE.length];
  setAvatar(next, true);
  if (next !== 'none' && !Pose.ready && !Pose.loading && !Motion.touchMode) Pose.init();
});

async function setMulti(on, announce){
  const btn = document.getElementById('multiBtn');
  btn.textContent = on ? '👥' : '👤';
  btn.classList.toggle('on', on);
  save('multi', on ? '1' : '0');
  if (on && Pose.ready && !Pose.detMulti && announce) toast('👥 Inviting everyone in...', 3000);
  if (!Pose.ready) { if (announce) toast(on ? 'Everyone mode selected' : 'Solo mode selected'); return; }
  await Pose.setMode(on ? 'multi' : 'single');
  if (announce){
    if (on) toast(Pose.detMulti ? '👥 Everyone can play! Up to 4 wigglers' : 'Multi mode unavailable on this device');
    else toast('👤 Solo mode');
  }
}
document.getElementById('multiBtn').addEventListener('click', () => setMulti(load('multi') !== '1', true));

document.getElementById('fsBtn').addEventListener('click', () => {
  if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(() => {});
  else if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => toast('Fullscreen unavailable on this device'));
  else toast('Fullscreen unavailable on this device');
});
document.getElementById('previewBtn').addEventListener('click', async e => {
  if (document.body.classList.contains('show-preview')){ closePreview(); return; }
  if (!Motion.ready || !Motion.stream){ toast('Start camera mode first'); return; }
  const video = document.getElementById('preview');
  video.srcObject = Motion.stream; document.body.classList.add('show-preview'); e.currentTarget.classList.add('on');
  try { await video.play(); } catch { recordCameraDiagnostic('NotReadableError'); closePreview(); toast('Camera preview unavailable'); }
});
const settings = document.getElementById('settings');
function toggleSettings(){ settings.classList.toggle('open'); showUI(); }
document.getElementById('settingsBtn').addEventListener('click', toggleSettings);
document.getElementById('setupSettings').addEventListener('click', toggleSettings);
document.getElementById('closeSettings').addEventListener('click', () => { settings.classList.remove('open'); showUI(); });
document.getElementById('sens').addEventListener('input', e => {
  Motion.threshold = 70 - Number(e.target.value);
  save('sens', e.target.value);
});
document.getElementById('autoToggle').addEventListener('click', e => {
  autoSwitch = !autoSwitch; autoTimer = 0;
  e.currentTarget.classList.toggle('on', autoSwitch);
});
document.getElementById('soundToggle').addEventListener('click', e => {
  Sound.on = !Sound.on;
  e.currentTarget.classList.toggle('on', Sound.on);
});
window.addEventListener('keydown', e => {
  const n = Number(e.key);
  if (n >= 1 && n <= scenes.length){ setScene(n - 1); autoTimer = 0; }
  if (e.key === 'a' || e.key === 'A') document.getElementById('avatarBtn').click();
});

/* ---------- restore saved settings ---------- */
(function restore(){
  document.getElementById('multiBtn').classList.toggle('on', load('multi') === '1');
  document.getElementById('multiBtn').textContent = load('multi') === '1' ? '👥' : '👤';
  const av = load('avatar');
  if (av && AVATAR_CYCLE.includes(av)) setAvatar(av, false);
  else setAvatar('scene', false);
  const s = load('sens');
  if (s){ document.getElementById('sens').value = s; Motion.threshold = 70 - Number(s); }
})();

/* ---------- iOS zoom lockdown: Safari ignores user-scalable=no ---------- */
for (const ev of ['gesturestart', 'gesturechange', 'gestureend'])
  document.addEventListener(ev, e => e.preventDefault());
document.addEventListener('touchmove', e => {
  if (e.touches.length > 1) e.preventDefault();
}, { passive: false });
let _lastTap = 0;
document.addEventListener('touchend', e => {
  if (e.target !== canvas) return;
  const now = Date.now();
  if (now - _lastTap < 350) e.preventDefault();
  _lastTap = now;
}, { passive: false });
