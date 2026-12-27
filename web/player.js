(() => {
  const loading = document.getElementById('loading');
  const canvas = document.getElementById('screen');
  const muteBtn = document.getElementById('muteBtn');
  const titleEl = document.getElementById('title');
  const romInfo = document.getElementById('romInfo');

  let Emu = null;
  let muted = false;

  const setStatus = (s) => {
    loading.textContent = s;
    loading.classList.toggle('hidden', s === '');
  };

  // Input state is merged from keyboard, touch, and gamepad before being sent to the emulator.
  const blank = () => ({
    UP: false, RIGHT: false, DOWN: false, LEFT: false,
    A: false, B: false, SELECT: false, START: false
  });
  const sources = { kb: blank(), touch: blank(), pad: blank() };
  let sent = blank();

  function merged() {
    const out = blank();
    for (const k of Object.keys(out)) {
      out[k] = !!(sources.kb[k] || sources.touch[k] || sources.pad[k]);
    }
    return out;
  }

  function syncInput(force) {
    if (!Emu) return;
    const m = merged();
    let changed = !!force;
    for (const k of Object.keys(m)) if (m[k] !== sent[k]) changed = true;
    if (!changed) return;
    sent = m;
    try { Emu.setJoypadState(m); } catch (e) {}
  }

  function releaseInputs() {
    sources.kb = blank();
    sources.touch = blank();
    sources.pad = blank();
    for (const btn of document.querySelectorAll('#touch button.held')) {
      btn.classList.remove('held');
    }
    syncInput(true);
  }

  function wakeAudio() {
    if (!Emu) return;
    try { Emu.resumeAudioContext(); } catch (e) {}
  }

  function applyMute() {
    if (!Emu) return;
    try {
      const channels = Emu._getAudioChannels();
      for (const key of Object.keys(channels)) {
        const ch = channels[key];
        if (ch.gainNode) ch.gainNode.gain.value = muted ? 0 : 1;
        if (muted) ch.mute && ch.mute();
        else ch.unmute && ch.unmute();
      }
    } catch (e) {}
    muteBtn.textContent = muted ? 'SOUND OFF' : 'SOUND ON';
  }

  // Keyboard.
  const keyMap = {
    ArrowUp: 'UP', KeyW: 'UP',
    ArrowLeft: 'LEFT', KeyA: 'LEFT',
    ArrowRight: 'RIGHT', KeyD: 'RIGHT',
    ArrowDown: 'DOWN', KeyS: 'DOWN',
    KeyZ: 'B', KeyJ: 'B',
    KeyX: 'A', KeyK: 'A', Space: 'A',
    Enter: 'START', ShiftLeft: 'SELECT', ShiftRight: 'SELECT'
  };
  const pulse = (btn) => {
    sources.kb[btn] = true;
    syncInput(false);
    setTimeout(() => { sources.kb[btn] = false; syncInput(false); }, 90);
  };
  window.addEventListener('keydown', (ev) => {
    const btn = keyMap[ev.code];
    if (!btn) return;
    ev.preventDefault();
    wakeAudio();
    if (ev.repeat) return;
    if (btn === 'START' || btn === 'SELECT') { pulse(btn); return; }
    sources.kb[btn] = true;
    syncInput(false);
  }, { passive: false });
  window.addEventListener('keyup', (ev) => {
    const btn = keyMap[ev.code];
    if (!btn) return;
    ev.preventDefault();
    if (btn === 'START' || btn === 'SELECT') return;
    sources.kb[btn] = false;
    syncInput(false);
  }, { passive: false });
  window.addEventListener('blur', releaseInputs);
  window.addEventListener('pointerdown', wakeAudio, { passive: true });

  // WasmBoy pauses itself when the tab is hidden. Resume it when the tab
  // comes back, and release held buttons so nothing sticks across the switch.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      releaseInputs();
      return;
    }
    setTimeout(async () => {
      if (document.hidden || !Emu || !window.GbcWeb || !window.GbcWeb.ready) return;
      try {
        if (Emu.isPaused ? Emu.isPaused() : Emu.paused) await Emu.play();
        wakeAudio();
        applyMute();
        syncInput(true);
      } catch (e) {
        console.error(e);
      }
    }, 40);
  });

  // Touch d-pad and A/B.
  for (const btn of document.querySelectorAll('#touch [data-btn]')) {
    const name = btn.dataset.btn;
    const down = (ev) => {
      ev.preventDefault();
      wakeAudio();
      sources.touch[name] = true;
      btn.classList.add('held');
      if (btn.setPointerCapture && ev.pointerId !== undefined) {
        try { btn.setPointerCapture(ev.pointerId); } catch (e) {}
      }
      syncInput(false);
    };
    const up = (ev) => {
      if (ev) ev.preventDefault();
      sources.touch[name] = false;
      btn.classList.remove('held');
      syncInput(false);
    };
    btn.addEventListener('pointerdown', down);
    btn.addEventListener('pointerup', up);
    btn.addEventListener('pointercancel', up);
    btn.addEventListener('pointerleave', up);
    btn.addEventListener('contextmenu', (ev) => ev.preventDefault());
  }

  // On-page START, SELECT, and sound buttons.
  const tapButton = (name) => {
    wakeAudio();
    sources.touch[name] = true;
    syncInput(false);
    setTimeout(() => { sources.touch[name] = false; syncInput(false); }, 110);
  };
  document.getElementById('startBtn').addEventListener('pointerdown', (ev) => {
    ev.preventDefault();
    tapButton('START');
  });
  document.getElementById('selectBtn').addEventListener('pointerdown', (ev) => {
    ev.preventDefault();
    tapButton('SELECT');
  });
  muteBtn.addEventListener('pointerdown', (ev) => {
    ev.preventDefault();
    wakeAudio();
    muted = !muted;
    applyMute();
  });

  // Gamepad polling.
  function pollGamepad() {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const gp = pads && Array.from(pads).find((p) => p && p.connected);
    if (!gp) {
      sources.pad = blank();
    } else {
      const ax = gp.axes[0] || 0;
      const ay = gp.axes[1] || 0;
      const b = (i) => !!(gp.buttons[i] && gp.buttons[i].pressed);
      sources.pad = {
        UP: b(12) || ay < -0.4,
        DOWN: b(13) || ay > 0.4,
        LEFT: b(14) || ax < -0.4,
        RIGHT: b(15) || ax > 0.4,
        A: b(0), B: b(1), SELECT: b(8), START: b(9)
      };
    }
    syncInput(false);
    requestAnimationFrame(pollGamepad);
  }

  async function doReset() {
    if (!Emu) return;
    setStatus('Resetting...');
    try {
      await Emu.reset();
      Emu.disableDefaultJoypad();
      await Emu.play();
      sent = blank();
      applyMute();
      syncInput(true);
      setStatus('');
    } catch (e) {
      console.error(e);
      setStatus('Reset failed: ' + (e && e.message ? e.message : e));
    }
  }
  document.getElementById('resetBtn').addEventListener('pointerdown', (ev) => {
    ev.preventDefault();
    wakeAudio();
    doReset();
  });

  async function boot() {
    let cfg = { title: 'GBC WEB', romName: '', romBytes: 0, romUrl: '/rom.gbc' };
    try {
      const res = await fetch('/api/config', { cache: 'no-store' });
      if (res.ok) cfg = await res.json();
    } catch (e) {}

    titleEl.textContent = cfg.title || 'GBC WEB';
    document.title = (cfg.title || 'GBC WEB') + ' - GBC Web';
    if (cfg.romName) {
      const kb = Math.max(1, Math.round((cfg.romBytes || 0) / 1024));
      romInfo.textContent = cfg.romName + ' (' + kb + ' KB)';
    } else {
      romInfo.textContent = '';
    }

    try {
      setStatus('Starting emulator...');
      Emu = (window.WasmBoy && window.WasmBoy.WasmBoy) ? window.WasmBoy.WasmBoy : window.WasmBoy;
      await Emu.config({
        isAudioEnabled: true,
        isGbcEnabled: true,
        gameboyFrameRate: 60,
        disablePauseOnHidden: false
      }, canvas);

      setStatus('Loading ROM...');
      const res = await fetch(cfg.romUrl || '/rom.gbc', { cache: 'no-store' });
      if (!res.ok) throw new Error('ROM request failed: HTTP ' + res.status);
      const rom = new Uint8Array(await res.arrayBuffer());
      await Emu.loadROM(rom);
      Emu.disableDefaultJoypad();
      await Emu.play();
      applyMute();
      syncInput(true);
      requestAnimationFrame(pollGamepad);
      setStatus('');
      window.GbcWeb = { WasmBoy: Emu, ready: true, config: cfg, sources, syncInput, doReset };
    } catch (err) {
      console.error(err);
      setStatus('Could not start the emulator: ' + (err && err.message ? err.message : err));
      window.GbcWeb = { error: String(err) };
    }
  }

  boot();
})();
