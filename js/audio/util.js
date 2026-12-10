// Small audio helpers shared by voices and layers.

export const midiToHz = m => 440 * 2 ** ((m - 69) / 12);

// Smooth parameter change. tc = time constant in seconds.
export function glide(param, value, ctx, tc = 0.06) {
  param.cancelScheduledValues(ctx.currentTime);
  param.setTargetAtTime(value, ctx.currentTime, tc);
}

const noiseCache = new WeakMap();

// Seamlessly looping stereo noise buffer: brown, pink or white.
export function noiseBuffer(ctx, color = 'white', seconds = 6) {
  let byCtx = noiseCache.get(ctx);
  if (!byCtx) noiseCache.set(ctx, (byCtx = {}));
  if (byCtx[color]) return byCtx[color];

  const sr = ctx.sampleRate, len = Math.floor(sr * seconds), xf = Math.floor(sr * 0.5);
  const buf = ctx.createBuffer(2, len, sr);
  for (let ch = 0; ch < 2; ch++) {
    const src = new Float32Array(len + xf);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, last = 0;
    for (let i = 0; i < src.length; i++) {
      const w = Math.random() * 2 - 1;
      if (color === 'pink') {
        b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759;
        b2 = 0.969 * b2 + w * 0.153852; b3 = 0.8665 * b3 + w * 0.3104856;
        b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
        src[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11; b6 = w * 0.115926;
      } else if (color === 'brown') {
        last = (last + 0.02 * w) / 1.02; src[i] = last * 3.5;
      } else src[i] = w * 0.4;
    }
    const d = buf.getChannelData(ch);
    for (let i = 0; i < len; i++) d[i] = src[i];
    // crossfade the tail into the head so the loop has no seam
    for (let i = 0; i < xf; i++) { const a = i / xf; d[i] = src[i] * a + src[len + i] * (1 - a); }
  }
  return (byCtx[color] = buf);
}

// Synthetic reverb impulse: decaying stereo noise.
export function impulse(ctx, seconds = 5, decay = 2.5) {
  const len = Math.floor(ctx.sampleRate * seconds), buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** decay;
  }
  return buf;
}

// Short decaying noise burst used by grain layers.
export function grainBuffer(ctx, seconds = 0.02) {
  const len = Math.max(32, Math.floor(ctx.sampleRate * seconds)), buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-6 * i / len);
  return buf;
}

// Exponential gap for Poisson-like random timing.
export const randGap = perSecond => -Math.log(1 - Math.random()) / perSecond;
