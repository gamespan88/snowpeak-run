// audio.js — SNOWPEAK RUN tiny WebAudio synth: engine hum, ring chime,
// touchdown thud, crash. Everything is guarded — no AudioContext, no sound,
// no errors.

let ac = null;
let engOsc = null;
let engGain = null;
let noiseBuf = null;

export function unlock() {
  try {
    if (!ac) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ac = new AC();
      const filter = ac.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 420;
      engGain = ac.createGain();
      engGain.gain.value = 0;
      engOsc = ac.createOscillator();
      engOsc.type = 'sawtooth';
      engOsc.frequency.value = 58;
      engOsc.connect(filter);
      filter.connect(engGain);
      engGain.connect(ac.destination);
      engOsc.start();
      // Shared noise buffer for thuds and crashes.
      noiseBuf = ac.createBuffer(1, ac.sampleRate * 0.5, ac.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    if (ac.state === 'suspended') ac.resume();
  } catch (err) { /* audio is optional */ }
}

export function engine(throttle) {
  try {
    if (!ac || !engOsc || !engGain) return;
    const t = ac.currentTime;
    engOsc.frequency.setTargetAtTime(52 + throttle * 82, t, 0.12);
    engGain.gain.setTargetAtTime(0.012 + throttle * 0.045, t, 0.12);
  } catch (err) { /* ignore */ }
}

export function engineStop() {
  try {
    if (!ac || !engGain) return;
    engGain.gain.setTargetAtTime(0, ac.currentTime, 0.08);
  } catch (err) { /* ignore */ }
}

function blip(freq, delay, dur, type = 'sine', vol = 0.11) {
  if (!ac) return;
  try {
    const t0 = ac.currentTime + delay;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  } catch (err) { /* ignore */ }
}

function noiseBurst(dur, freq, vol) {
  if (!ac || !noiseBuf) return;
  try {
    const src = ac.createBufferSource();
    src.buffer = noiseBuf;
    const filter = ac.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = freq;
    const gain = ac.createGain();
    const t0 = ac.currentTime;
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ac.destination);
    src.start(t0);
    src.stop(t0 + dur + 0.05);
  } catch (err) { /* ignore */ }
}

export function ringChime() {
  blip(880, 0, 0.14);
  blip(1318, 0.09, 0.22);
}

export function ringMiss() {
  blip(196, 0, 0.26, 'square', 0.05);
}

export function touchdown() {
  noiseBurst(0.22, 300, 0.16);
  blip(72, 0, 0.25, 'sine', 0.14);
}

export function crashSfx() {
  noiseBurst(0.5, 500, 0.22);
  blip(120, 0, 0.5, 'sawtooth', 0.06);
  blip(48, 0.05, 0.6, 'sine', 0.16);
}
