import { FILTRO_PARAMS, pico, type AjustesAudio } from "./audio";

/** Aplica os ajustes (corte, reverso, filtro, ganho, fades, velocidade) e devolve o trecho pronto. Só roda no navegador. */
export async function renderizarAudio(buf: AudioBuffer, a: AjustesAudio): Promise<AudioBuffer> {
  const taxa = buf.sampleRate;
  const nc = Math.min(2, buf.numberOfChannels);
  const i0 = Math.max(0, Math.floor(a.ini * taxa));
  const i1 = Math.min(buf.length, Math.max(i0 + 1, Math.ceil(a.fim * taxa)));
  const len = i1 - i0;
  const trecho = new AudioBuffer({ numberOfChannels: nc, length: len, sampleRate: taxa });
  const dados: Float32Array[] = [];
  for (let c = 0; c < nc; c++) {
    const d = buf.getChannelData(c).slice(i0, i1);
    if (a.reverso) d.reverse();
    trecho.copyToChannel(d, c);
    dados.push(d);
  }
  let ganho = a.ganho;
  if (a.normalizar) {
    const p = pico(dados);
    if (p > 0.0001) ganho *= 0.95 / p;
  }
  const dur = len / taxa / a.velocidade;
  const ctx = new OfflineAudioContext(nc, Math.max(1, Math.ceil(dur * taxa)), taxa);
  const src = ctx.createBufferSource();
  src.buffer = trecho;
  src.playbackRate.value = a.velocidade;
  let no: AudioNode = src;
  if (a.filtro !== "nenhum") {
    for (const f of FILTRO_PARAMS[a.filtro]) {
      const bq = ctx.createBiquadFilter();
      bq.type = f.tipo;
      bq.frequency.value = f.freq;
      bq.Q.value = f.q;
      if (f.ganhoDb !== undefined) bq.gain.value = f.ganhoDb;
      no.connect(bq);
      no = bq;
    }
  }
  const g = ctx.createGain();
  g.gain.setValueAtTime(a.fadeIn > 0 ? 0 : ganho, 0);
  if (a.fadeIn > 0) g.gain.linearRampToValueAtTime(ganho, a.fadeIn);
  if (a.fadeOut > 0) {
    g.gain.setValueAtTime(ganho, Math.max(a.fadeIn, dur - a.fadeOut));
    g.gain.linearRampToValueAtTime(0, dur);
  }
  no.connect(g);
  g.connect(ctx.destination);
  src.start();
  return ctx.startRendering();
}

export function canaisDe(buf: AudioBuffer): Float32Array[] {
  return Array.from({ length: Math.min(2, buf.numberOfChannels) }, (_, c) => buf.getChannelData(c));
}
