const POINTS = 256;

/** Extrae forma de onda del audio embebido (blob/http). Falla silenciosamente si el navegador no decodifica vídeo. */
export async function extractWaveformFromMediaUrl(url: string): Promise<number[] | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const arrayBuffer = await res.arrayBuffer();
    const audioCtx = new AudioContext();
    try {
      const audioBuffer = await audioCtx.decodeAudioData(arrayBuffer.slice(0));
      const channel = audioBuffer.getChannelData(0);
      if (channel.length === 0) return null;
      const blockSize = Math.max(1, Math.floor(channel.length / POINTS));
      const samples: number[] = [];
      for (let i = 0; i < POINTS; i++) {
        let max = 0;
        for (let j = 0; j < blockSize; j++) {
          max = Math.max(max, Math.abs(channel[i * blockSize + j] ?? 0));
        }
        samples.push(Math.min(1, max));
      }
      return samples;
    } finally {
      await audioCtx.close();
    }
  } catch {
    return null;
  }
}

export function waveformCacheKey(src: string): string {
  return src.length > 120 ? src.slice(0, 80) + src.slice(-20) : src;
}
