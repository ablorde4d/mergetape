/**
 * The story page's synthesiser: plays a soundtrack Score with the Web Audio API and renders it to a
 * WAV file for download. Plain browser JavaScript, inlined in the page; no samples, no network.
 * One `play(ctx, score)` schedules every note up front, so live playback (AudioContext) and the
 * download (OfflineAudioContext) are the same code.
 */
export const PLAYER_SCRIPT = String.raw`
(function () {
  var el = document.getElementById('score');
  var btn = document.getElementById('play');
  var dl = document.getElementById('dl');
  if (!el || !btn) return;
  var score = JSON.parse(el.textContent);
  var STEP = 60 / score.bpm / 4;
  var BAR = STEP * 16;
  var INTRO = 2, OUTRO = 2;
  var LENGTH = (score.bars.length + INTRO + OUTRO) * BAR + 2;

  function rng(seed) { var s = seed >>> 0; return function () { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; }
  var SCALE = score.mode === 'major' ? [0, 2, 4, 5, 7, 9, 11] : [0, 2, 3, 5, 7, 8, 10];
  function note(degree, octave) {
    var d = ((degree % 7) + 7) % 7, o = Math.floor(degree / 7);
    return score.root + SCALE[d] + 12 * (o + (octave || 0));
  }
  function hz(midi) { return 440 * Math.pow(2, (midi - 69) / 12); }
  function chordTones(deg) { return [deg, deg + 2, deg + 4]; }

  function play(ctx, t0) {
    var master = ctx.createGain(); master.gain.value = 0.7;
    var comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4;
    var tone = ctx.createBiquadFilter(); tone.type = 'lowpass'; tone.frequency.value = score.lofi ? 3200 : 16000;
    master.connect(tone); tone.connect(comp); comp.connect(ctx.destination);
    var end = t0 + LENGTH - 2;
    master.gain.setValueAtTime(0.7, end - BAR * OUTRO);
    master.gain.linearRampToValueAtTime(0.0001, end);

    var noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    var nd = noiseBuf.getChannelData(0); var nr = rng(score.seed ^ 0x5bd1e995);
    for (var i = 0; i < nd.length; i++) nd[i] = nr() * 2 - 1;

    function env(g, t, peak, a, d) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }
    function osc(type, f, t, dur, peak, a, d, out) {
      var o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.value = f;
      env(g, t, peak, a, d); o.connect(g); g.connect(out || master); o.start(t); o.stop(t + a + d + 0.05); return o;
    }
    function noise(t, dur, peak, type, freq) {
      var s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      s.buffer = noiseBuf; f.type = type; f.frequency.value = freq; env(g, t, peak, 0.002, dur);
      s.connect(f); f.connect(g); g.connect(master); s.start(t); s.stop(t + dur + 0.05);
    }

    var INSTR = {
      piano: function (m, t, d, v) { osc('triangle', hz(m), t, d, 0.22 * v, 0.005, 0.9); osc('sine', hz(m + 12), t, d, 0.05 * v, 0.005, 0.4); },
      bass: function (m, t, d, v) {
        var f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(900, t); f.frequency.exponentialRampToValueAtTime(180, t + 0.25); f.connect(master);
        osc('sawtooth', hz(m - 12), t, d, 0.2 * v, 0.008, Math.max(0.18, d), f);
      },
      bells: function (m, t, d, v) {
        var mod = ctx.createOscillator(), mg = ctx.createGain(); mod.frequency.value = hz(m + 12) * 3.5; mg.gain.value = hz(m + 12) * 1.2;
        mod.connect(mg); var car = osc('sine', hz(m + 12), t, d, 0.1 * v, 0.003, 1.4); mg.connect(car.frequency); mod.start(t); mod.stop(t + 1.5);
      },
      pluck: function (m, t, d, v) {
        var f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(3000, t); f.frequency.exponentialRampToValueAtTime(400, t + 0.2); f.connect(master);
        osc('square', hz(m), t, d, 0.08 * v, 0.003, 0.25, f);
      },
      pad: function (m, t, d, v) {
        var f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1400; f.connect(master);
        [-6, 6].forEach(function (c) { var o = osc('sawtooth', hz(m), t, d, 0.05 * v, Math.min(0.4, d / 2), d, f); o.detune.value = c; });
      },
    };
    function kick(t, v) { var o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(45, t + 0.12); env(g, t, 0.9 * v, 0.002, 0.28); o.connect(g); g.connect(master); o.start(t); o.stop(t + 0.35); }
    function snare(t, v) { noise(t, 0.16, 0.35 * v, 'bandpass', 1800); osc('triangle', 190, t, 0.1, 0.12 * v, 0.002, 0.08); }
    function hat(t, v) { noise(t, 0.04, 0.12 * v, 'highpass', 8000); }
    function crash(t) { noise(t, 1.6, 0.25, 'highpass', 5000); }

    var PATTERNS = {
      four: { kick: [0, 4, 8, 12], snare: [4, 12], hat: [2, 6, 10, 14] },
      backbeat: { kick: [0, 8, 10], snare: [4, 12], hat: [0, 2, 4, 6, 8, 10, 12, 14] },
      punk: { kick: [0, 4, 8, 12], snare: [4, 12], hat: [0, 2, 4, 6, 8, 10, 12, 14] },
      halftime: { kick: [0, 3], snare: [8], hat: [0, 2, 4, 6, 8, 10, 12, 14] },
      swing: { kick: [0, 8], snare: [4, 12], hat: [0, 3, 4, 7, 8, 11, 12, 15] },
      ambient: { kick: [], snare: [], hat: [] },
    };
    var pat = PATTERNS[score.style] || PATTERNS.backbeat;
    var swing = score.style === 'swing' || score.style === 'halftime' ? STEP * 0.33 : 0;
    function at(bar, step) { return t0 + bar * BAR + step * STEP + (step % 2 === 1 ? swing : 0); }

    var lead = score.voices[0], others = score.voices.slice(1);
    var bassVoice = score.voices.filter(function (v) { return v.voice === 'bass'; })[0];
    var r = rng(score.seed);
    var bars = [];
    for (var b = 0; b < INTRO; b++) bars.push({ chord: 0, energy: 0.15, drop: false });
    bars = bars.concat(score.bars);
    for (var b2 = 0; b2 < OUTRO; b2++) bars.push({ chord: 0, energy: 0.1, drop: false });

    var pitch = 2;
    bars.forEach(function (bar, i) {
      var e = bar.energy, chord = chordTones(bar.chord);
      if (bar.drop) crash(at(i, 0));
      if (score.style !== 'ambient' && i >= INTRO && e > 0.12) {
        pat.kick.forEach(function (s) { if (s % 4 === 0 || e > 0.6 || bar.drop) kick(at(i, s), bar.drop ? 1 : 0.6 + 0.4 * e); });
        if (e > 0.25) pat.snare.forEach(function (s) { snare(at(i, s), 0.5 + 0.5 * e); });
        pat.hat.forEach(function (s, k) { if (e > 0.45 || k % 2 === 0) hat(at(i, s), 0.4 + 0.6 * e); });
      }
      var bassLevel = bassVoice ? bassVoice.level : 0.5;
      var bassSteps = score.style === 'punk' ? [0, 2, 4, 6, 8, 10, 12, 14] : score.style === 'ambient' ? [0] : [0, 6, 8, 14];
      bassSteps.forEach(function (s) { INSTR.bass(note(chord[0]), at(i, s), STEP * 2, bassLevel * (0.5 + 0.5 * Math.max(e, 0.3))); });

      others.forEach(function (v) {
        if (v.voice === 'bass') return;
        if (v.voice === 'pad' || score.style === 'ambient') { chord.forEach(function (d) { INSTR.pad(note(d), at(i, 0), BAR * 0.95, v.level); }); return; }
        if (v.voice === 'bells') { [0, 4, 8, 12].forEach(function (s, k) { if (k === 0 || e > 0.3) INSTR.bells(note(chord[k % 3]), at(i, s), STEP * 3, v.level * 0.8); }); return; }
        [0, 8].concat(e > 0.5 ? [4, 12] : []).forEach(function (s) { chord.forEach(function (d) { INSTR[v.voice](note(d), at(i, s), STEP * 3, v.level * 0.5); }); });
      });

      var density = score.style === 'ambient' ? 0.12 : 0.22 + 0.5 * e;
      for (var s3 = 0; s3 < 16; s3 += score.style === 'punk' ? 1 : 2) {
        if (r() > density && s3 !== 0) continue;
        if (s3 % 4 === 0) { var target = chord[Math.floor(r() * 3)] + 7; pitch += Math.sign(target - pitch); if (r() < 0.5) pitch = target; }
        else pitch += r() < 0.5 ? -1 : 1;
        pitch = Math.max(4, Math.min(16, pitch));
        INSTR[lead.voice](note(pitch), at(i, s3), STEP * 2, lead.level);
      }
    });
    if (score.lofi) {
      for (var c = 0; c < LENGTH * 6; c++) noise(t0 + r() * LENGTH, 0.01, 0.05, 'highpass', 2500);
    }
  }

  var live = null;
  btn.addEventListener('click', function () {
    if (live) { live.close(); live = null; btn.textContent = '▶ play your year'; return; }
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) { btn.textContent = 'no audio in this browser'; return; }
    live = new AC();
    play(live, live.currentTime + 0.1);
    btn.textContent = '■ stop';
    var mine = live;
    setTimeout(function () { if (live === mine) { live.close(); live = null; btn.textContent = '▶ play your year'; } }, LENGTH * 1000);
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
  window.mergetapeRender = function (rate) {
    var OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    var ctx = new OAC(2, Math.ceil(LENGTH * (rate || 44100)), rate || 44100);
    play(ctx, 0.05);
    return ctx.startRendering();
  };
  window.mergetapeWav = wav;
  if (dl) dl.addEventListener('click', function () {
    dl.textContent = 'rendering…';
    window.mergetapeRender().then(function (buf) {
      var a = document.createElement('a'); a.href = URL.createObjectURL(wav(buf)); a.download = dl.getAttribute('data-name');
      document.body.appendChild(a); a.click(); a.remove(); dl.textContent = '↓ download the song';
    });
  });
})();
`;
