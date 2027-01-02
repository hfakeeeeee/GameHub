// Short effects made on the spot, so there is nothing to download.
type Tone = [at: number, hz: number, ms: number, type: OscillatorType];
export const tunes: Record<string, Tone[]> = {
  coin: [
    [0, 988, 90, "sine"],
    [0.08, 1319, 230, "sine"],
  ],
  pay: [
    [0, 620, 110, "triangle"],
    [0.1, 415, 190, "triangle"],
  ],
  // Wood on wood, then a bright finish.
  build: [
    [0.3, 190, 70, "square"],
    [0.45, 190, 70, "square"],
    [0.6, 523, 110, "triangle"],
    [0.7, 784, 240, "triangle"],
  ],
  dice: [0, 0.13, 0.24, 0.38, 0.55, 0.78, 0.98].map((at, i) => [
    at,
    250 + ((i * 137) % 190),
    45,
    "square",
  ]),
  steps: [[0, 360, 70, "triangle"]],
};
export function tune(a: AudioContext, kind: string, count: number) {
  const gap = count > 12 ? 0.09 : 0.19;
  for (let i = 0; i < count; i++)
    for (const [at, hz, ms, type] of tunes[kind]) {
      const from = a.currentTime + at + (i + 1) * gap * +(kind === "steps"),
        osc = a.createOscillator(),
        g = a.createGain();
      osc.type = type;
      // The steps climb a pentatonic scale, like a monochord.
      osc.frequency.value =
        kind === "steps" ? hz * 2 ** ([0, 2, 4, 7, 9][i % 5] / 12) : hz;
      g.gain.setValueAtTime(type === "square" ? 0.016 : 0.045, from);
      g.gain.exponentialRampToValueAtTime(0.0001, from + ms / 1000);
      osc.connect(g).connect(a.destination);
      osc.start(from);
      osc.stop(from + ms / 1000 + 0.02);
    }
}
