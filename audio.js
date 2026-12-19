// Original procedural score and one-shots. No audio context until a user gesture.
(() => {
  'use strict';
  let ctx, noise, fx, score, timer, nextBeat, beat = 0;
  let soundOn = true, musicOn = false, paused = false;
  const last = new Map();
  const cooldown = { hit: .052, hurt: .14, slash: .084, collect: .063, epic: .48, drop: .09 };
  const pitch = n => 440 * 2 ** ((n - 69) / 12);

  function channel(output, reverb, level, wet, enabled) {
    const bus = ctx.createGain(), send = ctx.createGain();
    bus.gain.value = enabled ? level : 0;
    bus.connect(output);
    send.gain.value = wet;
    bus.connect(send).connect(reverb);
    return { bus, level, voices: new Set() };
  }

  function init() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try { ctx = new AC({ latencyHint: 'interactive' }); } catch { return; }
    const rate = ctx.sampleRate;
    noise = ctx.createBuffer(1, Math.ceil(rate * 2), rate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

    // A short pre-delay keeps the dry attack distinct from the diffuse stereo tail.
    const room = ctx.createBuffer(2, Math.ceil(rate * 1.8), rate);
    for (let c = 0; c < 2; c++) {
      const samples = room.getChannelData(c);
      let filtered = 0;
      for (let i = Math.ceil(rate * .022); i < samples.length; i++) {
        filtered = .63 * filtered + .37 * (Math.random() * 2 - 1);
        samples[i] = filtered * (1 - i / samples.length) ** 3;
      }
    }
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -14;
    compressor.knee.value = 12;
    compressor.ratio.value = 6;
    compressor.attack.value = .003;
    compressor.release.value = .18;
    const master = ctx.createGain(), reverb = ctx.createConvolver();
    master.gain.value = .8;
    compressor.connect(master).connect(ctx.destination);
    reverb.buffer = room;
    reverb.connect(compressor);
    fx = channel(compressor, reverb, .72, .19, soundOn);
    score = channel(compressor, reverb, .32, .52, musicOn);
  }

  // Each voice has a scheduled end, including those scheduled ahead of the beat.
  function voice(ch, type, t, hz, end, duration, level, attack = .005, q = 1) {
    if (ch.voices.size >= 96) return;
    const wind = type === 'bandpass' || type === 'lowpass';
    const source = wind ? ctx.createBufferSource() : ctx.createOscillator();
    const tone = wind ? ctx.createBiquadFilter() : source;
    if (wind) {
      source.buffer = noise;
      source.connect(tone);
      tone.Q.value = q;
    }
    tone.type = type;
    tone.frequency.setValueAtTime(hz, t);
    tone.frequency.exponentialRampToValueAtTime(end, t + duration * .85);
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0, t);
    amp.gain.linearRampToValueAtTime(level, t + attack);
    amp.gain.exponentialRampToValueAtTime(.00005, t + duration);
    tone.connect(amp).connect(ch.bus);
    ch.voices.add(source);
    source.onended = () => {
      source.disconnect();
      if (wind) tone.disconnect();
      amp.disconnect();
      ch.voices.delete(source);
    };
    if (wind) source.start(t, Math.random() * .5);
    else source.start(t);
    source.stop(t + duration + .01);
  }

  // A struck bell with short, slightly inharmonic overtones.
  function bell(ch, t, note, level, duration) {
    const f = pitch(note);
    voice(ch, 'sine', t, f, f, duration, level, .009);
    voice(ch, 'sine', t, f * 2.005, f * 2, duration * .59, level * .26);
    voice(ch, 'sine', t, f * 3.013, f * 3, duration * .23, level * .11);
  }

  function play(name) {
    if (!ctx || !soundOn || paused || !Object.hasOwn(sounds, name)) return;
    const t = ctx.currentTime + .004;
    if (t - (last.get(name) ?? -1) < (cooldown[name] || .075)) return;
    last.set(name, t);
    sounds[name](t);
  }
  const thud = (t, volume = .4) => {
    voice(fx, 'sine', t, 153, 42, .23, volume, .002);
    voice(fx, 'lowpass', t, 1800, 135, .23, volume * .9, .002);
  };
  const sweep = (t, speed = 1, volume = .36) => {
    const hz = 2800 + Math.random() * 950;
    voice(fx, 'bandpass', t, hz, 350, .28 * speed, volume, .053 * speed, 1.1);
    voice(fx, 'bandpass', t, 490, 2400, .13 * speed, volume * .6, .042 * speed, .7);
    voice(fx, 'triangle', t + .03, 510, 90, .17 * speed, volume * .23, .02);
  };
  const chime = (t, notes, step, duration = 1, level = .15) =>
    notes.forEach((n, i) => bell(fx, t + step * i, n, level * .92 ** i, duration));

  const sounds = {
    click(t) {
      voice(fx, 'triangle', t, 915, 510, .075, .105, .002);
      voice(fx, 'bandpass', t, 2800, 1600, .045, .095, .001);
    },
    cast(t) {
      voice(fx,'sine',t,570,1440,.125,.145,.009);
      voice(fx,'bandpass',t,1350,450,.2,.24,.016,.72);
      voice(fx,'sine',t+.03,1890,1510,.26,.062,.004);
    },
    gunshot(t) {
      voice(fx,'bandpass',t,5200,360,.105,.42,.001,.62);
      voice(fx,'triangle',t,235,48,.13,.32,.002);
      voice(fx,'sine',t+.055,1850,1150,.14,.045,.003);
    },
    slash(t) {
      sweep(t);
      const f = 1420 + Math.random() * 320;
      voice(fx, 'sine', t + .036, f, f * .96, .28, .054);
      voice(fx, 'sine', t + .036, f * 1.53, f * 1.5, .21, .031);
    },
    dash(t) {
      voice(fx, 'bandpass', t, 220, 2800, .36, .42, .034, .55);
      voice(fx, 'sine', t, 75, 330, .23, .17, .02);
    },
    spin(t) {
      voice(fx, 'bandpass', t, 270, 1950, .134, .32, .039);
    },
    spinCut(t) {
      sweep(t, .69, .34);
    },
    spinEnd(t) {
      sweep(t, 1.12, .46);
      thud(t + .022, .41);
    },
    ultimate(t) {
      voice(fx, 'triangle', t, 105, 490, .46, .15, .26);
      voice(fx, 'bandpass', t, 450, 5520, .53, .48, .345, .8);
      sweep(t + .31, 1.8, .51);
      thud(t + .4, .63);
      voice(fx, 'sine', t + .42, 90, 31, 1.1, .45);
      chime(t + .42, [62, 69, 74], .044, 1.55, .109);
    },
    hit(t) {
      thud(t, .31);
      voice(fx, 'triangle', t, 310 + Math.random() * 90, 75, .13, .19, .001);
      voice(fx, 'bandpass', t, 3800, 1150, .1, .29, .002, .87);
    },
    break(t) {
      thud(t, .54);
      voice(fx, 'lowpass', t, 6500, 115, .87, .32);
      for (let i = 0; i < 9; i++) {
        const f = 720 + Math.random() * 2300;
        voice(fx, 'sine', t + .05 * i, f, f * .97, .28, .057 / (1 + .2 * i));
      }
    },
    boss(t) {
      voice(fx, 'lowpass', t, 130, 600, 1.18, .54, .44);
      for (const f of [73.42, 109.99, 147.31])
        voice(fx, 'triangle', t, f, f * .88, 1.9, .145, .29);
      thud(t + .4);
    },
    hurt(t) {
      voice(fx, 'triangle', t, 205, 54, .31, .26, .006);
      voice(fx, 'bandpass', t, 960, 230, .25, .34, .015, .52);
    },
    drop: t => chime(t, [76, 83], .069, .62, .096),
    epic(t) {
      voice(fx, 'bandpass', t, 760, 6200, 1.1, .16, .18, .72);
      chime(t, [62, 69, 74, 78, 81, 86], .062, 2.25, .19);
      chime(t + .47, [81, 86, 90], .095, 1.8, .081);
    },
    collect: t => chime(t, [79, 83, 86], .045, .46, .087),
    equip(t) {
      thud(t, .16);
      chime(t, [69, 76], .049, .75, .118);
    },
    fail: t => chime(t, [62, 57, 53, 50], .232, 1.7, .155),
    clear: t => chime(t, [62, 65, 69, 72, 77, 81], .112, 1.55, .153),
    upgrade: t => chime(t, [67, 71, 74, 79], .078, 1.45, .153)
  };

  // 16 bars in 6/8. Bass and slowly beating fifths under a sparse bell melody.
  const bars = [
    [38, 53, 57, 64], [34, 53, 57, 62], [41, 53, 60, 69], [36, 52, 55, 62],
    [31, 50, 58, 65], [38, 53, 57, 64], [34, 53, 60, 62], [33, 52, 55, 61],
    [38, 53, 60, 65], [41, 57, 60, 67], [36, 52, 55, 64], [31, 50, 57, 62],
    [34, 53, 57, 65], [36, 55, 60, 64], [33, 52, 57, 62], [33, 52, 57, 61]
  ];
  const melody = [
    [74, 0, 0, 76, 77], [72], [69, 0, 72, 76], [67],
    [70, 0, 0, 69], [65, 0, 0, 64, 65], [62], [0, 0, 64, 69],
    [77, 0, 76, 74], [72, 0, 0, 69], [67, 0, 0, 72, 76], [74],
    [70, 0, 0, 69, 65], [67, 0, 69, 72], [69, 0, 0, 64], [61]
  ];
  function schedule() {
    if (!ctx || !musicOn || paused) return;
    if (!nextBeat || nextBeat < ctx.currentTime) nextBeat = ctx.currentTime + .04;
    while (nextBeat < ctx.currentTime + .23) {
      const bar = Math.floor(beat / 6), step = beat % 6, t = nextBeat;
      const chord = bars[bar], note = melody[bar][step];
      if (step === 0) {
        const root = pitch(chord[0]);
        voice(score, 'sine', t, root, root, 3.6, .165, .31);
        for (const n of chord.slice(1)) {
          const f = pitch(n);
          voice(score, 'triangle', t, f, f, 3.8, .05, .62);
          voice(score, 'sine', t, f * 1.004, f * 1.002, 3.6, .046, .76);
        }
      }
      if (step === 1 || step === 3 || step === 5)
        bell(score, t, chord[(step + 1) / 2] + 12, .036, 1.26);
      if (note) bell(score, t, note, .086, 2.1);
      beat = (beat + 1) % (bars.length * 6);
      nextBeat += .395;
    }
  }
  function sync() {
    if (!ctx) return;
    if (musicOn && !paused && !timer) {
      schedule();
      timer = setInterval(schedule, 95);
    } else if (!musicOn || paused) {
      clearInterval(timer);
      timer = null;
    }
    if (paused) ctx.suspend().catch(() => {});
    else if (ctx.state !== 'running') ctx.resume().catch(() => {});
  }
  function toggle(ch, enabled) {
    const t = ctx.currentTime;
    ch.bus.gain.setTargetAtTime(enabled ? ch.level : 0, t, .015);
    if (!enabled) for (const source of ch.voices) source.stop(t + .08);
  }
  window.sfx = {
    play,
    unlock() {
      if (!ctx) init();
      if (ctx && !paused && (ctx.state !== 'running' || (musicOn && !timer))) sync();
    },
    set(sound, music) {
      soundOn = !!sound;
      musicOn = !!music;
      if (!musicOn) { beat = 0; nextBeat = 0; }
      if (!ctx) return;
      toggle(fx, soundOn);
      toggle(score, musicOn);
      sync();
    },
    pause(value) {
      paused = !!value;
      sync();
    }
  };
})();
