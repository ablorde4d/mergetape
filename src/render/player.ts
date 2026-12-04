/**
 * The story page's synthesiser: plays a soundtrack Score with the Web Audio API and renders it to a
 * WAV file for download. Plain browser JavaScript, inlined in the page; no samples, no network.
 * `play(ctx, t0, arrangement)` schedules every note up front, so live playback (AudioContext) and the
 * download (OfflineAudioContext) are the same code. Each arrangement (genre) sets the groove and sounds.
 */
export const PLAYER_SCRIPT = String.raw`
(function () {
  var el = document.getElementById('score');
  var btn = document.getElementById('play');
  var dl = document.getElementById('dl');
  var pick = document.getElementById('genre');
  if (!el || !btn) return;
  var score = JSON.parse(el.textContent);
  var current = 0;
  var INTRO = 2, OUTRO = 2;
  // Slow grooves give each month one bar instead of two, so every version lands at about 40–50 seconds.
  function barsFor(arr) { return arr.bpm < 110 ? score.bars.filter(function (_, i) { return i % 2 === 0; }) : score.bars; }
  function timing(arr) { var step = 60 / arr.bpm / 4; return { STEP: step, BAR: step * 16, LENGTH: (barsFor(arr).length + INTRO + OUTRO) * step * 16 + 2 }; }

  function rng(seed) { var s = seed >>> 0; return function () { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; }
  var SCALE = score.mode === 'major' ? [0, 2, 4, 5, 7, 9, 11] : [0, 2, 3, 5, 7, 8, 10];
  function note(degree, octave) {
    var d = ((degree % 7) + 7) % 7, o = Math.floor(degree / 7);
    return score.root + SCALE[d] + 12 * (o + (octave || 0));
  }
  function hz(midi) { return 440 * Math.pow(2, (midi - 69) / 12); }

  function play(ctx, t0, arr) {
    var T = timing(arr), STEP = T.STEP, BAR = T.BAR, LENGTH = T.LENGTH, style = arr.style;
    var lush = style === 'jazz' || style === 'rnb';
    function chordTones(deg) { return lush ? [deg, deg + 2, deg + 4, deg + 6] : [deg, deg + 2, deg + 4]; }
    var master = ctx.createGain(); master.gain.value = 0.7;
    var comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4;
    var tone = ctx.createBiquadFilter(); tone.type = 'lowpass'; tone.frequency.value = score.lofi || style === 'boombap' ? 4200 : 16000;
    master.connect(tone); tone.connect(comp); comp.connect(ctx.destination);
    var end = t0 + LENGTH - 2;
    master.gain.setValueAtTime(0.7, end - BAR * OUTRO);
    master.gain.linearRampToValueAtTime(0.0001, end);

    var noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    var nd = noiseBuf.getChannelData(0); var nr = rng(score.seed ^ 0x5bd1e995);
    for (var i = 0; i < nd.length; i++) nd[i] = nr() * 2 - 1;

    function env(g, t, peak, a, d) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }
    function osc(type, f, t, peak, a, d, out) {
      var o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.value = f;
      env(g, t, peak, a, d); o.connect(g); g.connect(out || master); o.start(t); o.stop(t + a + d + 0.05); return o;
    }
    function lowpass(f) { var l = ctx.createBiquadFilter(); l.type = 'lowpass'; l.frequency.value = f; l.connect(master); return l; }
    function noise(t, dur, peak, type, freq) {
      var s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      s.buffer = noiseBuf; f.type = type; f.frequency.value = freq; env(g, t, peak, 0.002, dur);
      s.connect(f); f.connect(g); g.connect(master); s.start(t); s.stop(t + dur + 0.05);
    }

    var SOUND = {
      piano: function (m, t, d, v) { osc('triangle', hz(m), t, 0.22 * v, 0.005, 0.9); osc('sine', hz(m + 12), t, 0.05 * v, 0.005, 0.4); },
      rhodes: function (m, t, d, v) {
        var trem = ctx.createGain(); trem.gain.value = 1; trem.connect(master);
        var lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 5; lg.gain.value = 0.25; lfo.connect(lg); lg.connect(trem.gain); lfo.start(t); lfo.stop(t + 1.6);
        osc('sine', hz(m), t, 0.2 * v, 0.008, 1.4, trem); osc('sine', hz(m + 24), t, 0.03 * v, 0.002, 0.25, trem);
      },
      bass: function (m, t, d, v) {
        var f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(900, t); f.frequency.exponentialRampToValueAtTime(180, t + 0.25); f.connect(master);
        osc('sawtooth', hz(m - 12), t, 0.2 * v, 0.008, Math.max(0.18, d), f);
      },
      sub808: function (m, t, d, v) {
        var o = osc('sine', hz(m - 12) * 1.5, t, 0.5 * v, 0.005, Math.max(0.5, d));
        o.frequency.setValueAtTime(hz(m - 12) * 1.5, t); o.frequency.exponentialRampToValueAtTime(hz(m - 12), t + 0.06);
      },
      upright: function (m, t, d, v) { osc('triangle', hz(m - 12), t, 0.3 * v, 0.004, 0.35, lowpass(700)); },
      cello: function (m, t, d, v) {
        var f = lowpass(900);
        [-5, 5].forEach(function (c) { var o = osc('sawtooth', hz(m - 12), t, 0.16 * v, Math.min(0.5, d / 2), d, f); o.detune.value = c; });
      },
      strings: function (m, t, d, v) {
        var f = lowpass(1800);
        [-8, 0, 8].forEach(function (c) { var o = osc('sawtooth', hz(m), t, 0.035 * v, Math.min(0.6, d / 2), d, f); o.detune.value = c; });
      },
      bells: function (m, t, d, v) {
        var mod = ctx.createOscillator(), mg = ctx.createGain(); mod.frequency.value = hz(m + 12) * 3.5; mg.gain.value = hz(m + 12) * 1.2;
        mod.connect(mg); var car = osc('sine', hz(m + 12), t, 0.1 * v, 0.003, 1.4); mg.connect(car.frequency); mod.start(t); mod.stop(t + 1.5);
      },
      pluck: function (m, t, d, v) {
        var f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(3000, t); f.frequency.exponentialRampToValueAtTime(400, t + 0.2); f.connect(master);
        osc('square', hz(m), t, 0.08 * v, 0.003, 0.25, f);
      },
      pad: function (m, t, d, v) {
        var f = lowpass(1400);
        [-6, 6].forEach(function (c) { var o = osc('sawtooth', hz(m), t, 0.05 * v, Math.min(0.4, d / 2), d, f); o.detune.value = c; });
      },
    };
    // Each genre swaps in its own sounds for an agent's voice: Claude's piano becomes a Rhodes in hip-hop and R&B, and so on.
    var SWAP = {
      boombap: { piano: 'rhodes', pad: 'rhodes', bassline: 'sub808' },
      rnb: { piano: 'rhodes', pad: 'strings', bassline: 'sub808' },
      jazz: { pad: 'piano', pluck: 'piano', bassline: 'upright' },
      classical: { pad: 'strings', pluck: 'strings', bells: 'bells', bassline: 'cello' },
    }[style] || {};
    function sound(v) { return SOUND[SWAP[v] || v]; }

    function kick(t, v) { var o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.setValueAtTime(style === 'boombap' ? 120 : 150, t); o.frequency.exponentialRampToValueAtTime(45, t + 0.12); env(g, t, (style === 'boombap' ? 1 : 0.9) * v, 0.002, 0.3); o.connect(g); g.connect(master); o.start(t); o.stop(t + 0.35); }
    function snare(t, v) { noise(t, style === 'boombap' ? 0.2 : 0.16, 0.38 * v, 'bandpass', style === 'boombap' ? 1400 : 1800); osc('triangle', 190, t, 0.12 * v, 0.002, 0.08); }
    function snap(t, v) { noise(t, 0.05, 0.3 * v, 'bandpass', 2600); }
    function hat(t, v) { noise(t, 0.04, 0.1 * v, 'highpass', 8000); }
    function ride(t, v) { noise(t, 0.5, 0.07 * v, 'highpass', 6000); osc('sine', 5200, t, 0.01 * v, 0.002, 0.4); }
    function crash(t) { noise(t, 1.6, 0.25, 'highpass', 5000); }

    var PATTERNS = {
      four: { kick: [0, 4, 8, 12], snare: [4, 12], hat: [2, 6, 10, 14] },
      backbeat: { kick: [0, 8, 10], snare: [4, 12], hat: [0, 2, 4, 6, 8, 10, 12, 14] },
      punk: { kick: [0, 4, 8, 12], snare: [4, 12], hat: [0, 2, 4, 6, 8, 10, 12, 14] },
      halftime: { kick: [0, 3], snare: [8], hat: [0, 2, 4, 6, 8, 10, 12, 14] },
      swing: { kick: [0, 8], snare: [4, 12], hat: [0, 3, 4, 7, 8, 11, 12, 15] },
      boombap: { kick: [0, 7, 10], snare: [4, 12], hat: [0, 2, 4, 6, 8, 10, 12, 14] },
      rnb: { kick: [0, 3, 10], snare: [8], snap: [4, 12], hat: [0, 2, 4, 6, 8, 10, 12, 14] },
      jazz: { kick: [0], snare: [], ride: [0, 4, 6, 8, 12, 14], hat: [4, 12] },
      ambient: { kick: [], snare: [], hat: [] },
      classical: { kick: [], snare: [], hat: [] },
    };
    var pat = PATTERNS[style] || PATTERNS.backbeat;
    var swing = { swing: 0.33, halftime: 0.33, jazz: 0.33, boombap: 0.18, rnb: 0.12 }[style] || 0;
    function at(bar, step) { return t0 + bar * BAR + step * STEP + (step % 2 === 1 ? swing * STEP : 0); }

    var lead = score.voices[0], others = score.voices.slice(1);
    var bassVoice = score.voices.filter(function (v) { return v.voice === 'bass'; })[0];
    var r = rng(score.seed);
    var bars = [];
    for (var b = 0; b < INTRO; b++) bars.push({ chord: 0, energy: 0.15, drop: false });
    bars = bars.concat(barsFor(arr));
    for (var b2 = 0; b2 < OUTRO; b2++) bars.push({ chord: 0, energy: 0.1, drop: false });
    var drums = style !== 'ambient' && style !== 'classical';

    var pitch = 2;
    bars.forEach(function (bar, i) {
      var e = bar.energy, chord = chordTones(bar.chord);
      if (bar.drop) crash(at(i, 0));
      if (drums && i >= INTRO && e > 0.12) {
        pat.kick.forEach(function (s) { if (s % 4 === 0 || e > 0.6 || bar.drop) kick(at(i, s), bar.drop ? 1 : (style === 'jazz' ? 0.35 : 0.6 + 0.4 * e)); });
        if (e > 0.25) pat.snare.forEach(function (s) { snare(at(i, s), 0.5 + 0.5 * e); });
        (pat.snap || []).forEach(function (s) { snap(at(i, s), 0.5 + 0.5 * e); });
        (pat.ride || []).forEach(function (s) { ride(at(i, s), 0.6 + 0.4 * e); });
        pat.hat.forEach(function (s, k) { if (e > 0.45 || k % 2 === 0) hat(at(i, s), 0.4 + 0.6 * e); });
      }

      var bassLevel = bassVoice ? bassVoice.level : 0.5, bassSound = sound('bassline') || SOUND.bass;
      if (style === 'jazz') {
        [0, 4, 8, 12].forEach(function (s, k) { bassSound(note(chord[k % 4] - 7), at(i, s), STEP * 4, bassLevel); });
      } else if (style === 'classical' || style === 'ambient') {
        bassSound(note(chord[0]), at(i, 0), BAR * 0.95, bassLevel);
      } else {
        var bassSteps = style === 'punk' ? [0, 2, 4, 6, 8, 10, 12, 14] : style === 'boombap' ? [0, 7, 10] : style === 'rnb' ? [0, 10] : [0, 6, 8, 14];
        bassSteps.forEach(function (s) { bassSound(note(chord[0]), at(i, s), STEP * 3, bassLevel * (0.5 + 0.5 * Math.max(e, 0.3))); });
      }

      others.forEach(function (v) {
        if (v.voice === 'bass') return;
        var play_ = sound(v.voice);
        if (style === 'classical' || style === 'ambient' || style === 'rnb' || v.voice === 'pad') {
          chord.forEach(function (d) { play_(note(d), at(i, 0), BAR * 0.95, v.level * 0.8); }); return;
        }
        if (v.voice === 'bells') { [0, 4, 8, 12].forEach(function (s, k) { if (k === 0 || e > 0.3) play_(note(chord[k % 3]), at(i, s), STEP * 3, v.level * 0.8); }); return; }
        var comp_ = style === 'jazz' ? [3, 10] : [0, 8].concat(e > 0.5 ? [4, 12] : []);
        comp_.forEach(function (s) { chord.forEach(function (d) { play_(note(d), at(i, s), STEP * 3, v.level * 0.45); }); });
      });

      var leadSound = sound(lead.voice);
      if (style === 'classical') {
        var stepEvery = e > 0.5 ? 1 : 2;
        for (var a = 0; a < 16; a += stepEvery) leadSound(note(chord[(a / stepEvery) % 3] + 7), at(i, a), STEP * 2, lead.level * (0.5 + 0.5 * e));
        return;
      }
      var sparse = style === 'boombap' || style === 'rnb' || style === 'ambient';
      var density = style === 'ambient' ? 0.12 : (sparse ? 0.12 : 0.22) + (sparse ? 0.3 : 0.5) * e;
      for (var s3 = 0; s3 < 16; s3 += style === 'punk' ? 1 : 2) {
        if (r() > density && s3 !== 0) continue;
        if (s3 % 4 === 0) { var target = chord[Math.floor(r() * 3)] + 7; pitch += Math.sign(target - pitch); if (r() < 0.5) pitch = target; }
        else pitch += r() < 0.5 ? -1 : 1;
        pitch = Math.max(4, Math.min(16, pitch));
        leadSound(note(pitch), at(i, s3), STEP * (sparse ? 4 : 2), lead.level);
      }
    });
    if (score.lofi || style === 'boombap') {
      for (var c = 0; c < LENGTH * (score.lofi ? 6 : 3); c++) noise(t0 + r() * LENGTH, 0.01, 0.04, 'highpass', 2500);
    }
  }

  var PLAY = '▶ play your year', live = null;
  function stop() { if (live) { live.close(); live = null; } btn.textContent = PLAY; }
  btn.addEventListener('click', function () {
    if (live) { stop(); return; }
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) { btn.textContent = 'no audio in this browser'; return; }
    var arr = score.arrangements[current];
    live = new AC();
    play(live, live.currentTime + 0.1, arr);
    btn.textContent = '■ stop';
    var mine = live;
    setTimeout(function () { if (live === mine) stop(); }, timing(arr).LENGTH * 1000);
  });
  if (pick) pick.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('button[data-i]');
    if (!b) return;
    current = Number(b.getAttribute('data-i'));
    Array.prototype.forEach.call(pick.querySelectorAll('button'), function (x) { x.setAttribute('aria-pressed', String(x === b)); });
    var wasPlaying = !!live; stop(); if (wasPlaying) btn.click();
  });

  function wav(buffer) {
    var ch = buffer.numberOfChannels, len = buffer.length, rate = buffer.sampleRate;
    var data = new DataView(new ArrayBuffer(44 + len * ch * 2));
    function str(o, s) { for (var i = 0; i < s.length; i++) data.setUint8(o + i, s.charCodeAt(i)); }
    str(0, 'RIFF'); data.setUint32(4, 36 + len * ch * 2, true); str(8, 'WAVE'); str(12, 'fmt ');
    data.setUint32(16, 16, true); data.setUint16(20, 1, true); data.setUint16(22, ch, true); data.setUint32(24, rate, true);
    data.setUint32(28, rate * ch * 2, true); data.setUint16(32, ch * 2, true); data.setUint16(34, 16, true); str(36, 'data'); data.setUint32(40, len * ch * 2, true);
    var chans = []; for (var c = 0; c < ch; c++) chans.push(buffer.getChannelData(c));
    var peak = 0; chans.forEach(function (d) { for (var k = 0; k < d.length; k++) peak = Math.max(peak, Math.abs(d[k])); });
    var gain = peak > 0 ? 0.95 / peak : 1;
    var o = 44;
    for (var i = 0; i < len; i++) for (var c2 = 0; c2 < ch; c2++) { var v = Math.max(-1, Math.min(1, chans[c2][i] * gain)); data.setInt16(o, v < 0 ? v * 0x8000 : v * 0x7fff, true); o += 2; }
    return new Blob([data], { type: 'audio/wav' });
  }
  window.mergetapeRender = function (rate, index) {
    var arr = score.arrangements[index === undefined ? current : index];
    var OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    var ctx = new OAC(2, Math.ceil(timing(arr).LENGTH * (rate || 44100)), rate || 44100);
    play(ctx, 0.05, arr);
    return ctx.startRendering();
  };
  window.mergetapeWav = wav;
  if (dl) dl.addEventListener('click', function () {
    dl.textContent = 'rendering…';
    var arr = score.arrangements[current];
    window.mergetapeRender().then(function (buf) {
      var a = document.createElement('a'); a.href = URL.createObjectURL(wav(buf));
      a.download = dl.getAttribute('data-name').replace('.wav', score.arrangements.length > 1 ? '-' + arr.genre + '.wav' : '.wav');
      document.body.appendChild(a); a.click(); a.remove(); dl.textContent = '↓ download the song';
    });
  });
})();
`;
