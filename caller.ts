import { openers, timeline, type Loto } from "./loto";

const beat = 60 / 145;
// The loops carry one spare bar on each side, so codec padding stays inaudible.
const loop = { from: beat * 4, to: beat * 68 };
const url = (name: string) =>
  import.meta.env.BASE_URL + "loto/" + name + ".mp3?v=2";

export const defaultMix = { music: 75, voice: 100, effects: 70 };
export type Mix = typeof defaultMix;
export function getMix(): Mix {
  const mix = { ...defaultMix };
  for (const k of Object.keys(mix) as (keyof Mix)[]) {
    const n = localStorage.getItem("loto." + k);
    if (n !== null && Number(n) >= 0 && Number(n) <= 100) mix[k] = Number(n);
  }
  return mix;
}
export function createCaller(mode: Loto["mode"]) {
  const ctx = new AudioContext();
  const music = ctx.createGain(),
    lead = ctx.createGain(),
    effects = ctx.createGain(),
    voice = ctx.createGain();
  music.gain.value = 0;
  lead.connect(music);
  music.connect(ctx.destination);
  voice.connect(ctx.destination);
  effects.connect(ctx.destination);
  let talking: AudioBufferSourceNode | null = null;
  let pending = 0;
  function stopComment() {
    pending++;
    talking?.stop();
    talking = null;
  }
  // Short, non-musical stage effects through an independent volume bus.
  function effect(kind: "miss" | "win" | "roll") {
    if (ctx.state !== "running") return;
    const roll = kind === "roll";
    const count = roll ? 9 : kind === "win" ? 6 : 2;
    for (let i = 0; i < count; i++) {
      const start =
        ctx.currentTime + i * (roll ? 0.066 : kind === "win" ? 0.082 : 0.27);
      const gain = ctx.createGain();
      gain.connect(effects);
      const osc = ctx.createOscillator();
      osc.type = kind === "miss" ? "triangle" : "sine";
      const freq = roll
        ? 170
        : kind === "win"
          ? 850 + Math.random() * 1350
          : 350 - i * 110;
      osc.frequency.setValueAtTime(freq, start);
      osc.frequency.exponentialRampToValueAtTime(
        roll ? 65 : kind === "win" ? freq * 1.6 : freq * 0.46,
        start + (roll ? 0.06 : 0.24),
      );
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(
        roll ? 0.028 + i * 0.013 : kind === "win" ? 0.075 : 0.18,
        start + 0.005,
      );
      gain.gain.exponentialRampToValueAtTime(
        0.0001,
        start + (roll ? 0.075 : 0.31),
      );
      osc.connect(gain);
      osc.start(start);
      osc.stop(start + 0.33);
    }
  }
  let current: AudioBufferSourceNode[] = [];
  let started = 0;
  const cache = new Map<string, Promise<AudioBuffer>>();
  async function load(name: string) {
    const res = await fetch(url(name));
    if (!res.ok) throw Error("Missing " + name);
    return ctx.decodeAudioData(await res.arrayBuffer());
  }
  // The openers repeat all game long.
  function opener(name: string) {
    let clip = cache.get(name);
    if (!clip) {
      clip = load(name);
      cache.set(name, clip);
      clip.catch(() => cache.delete(name));
    }
    return clip;
  }
  const resume = () => void ctx.resume().catch(() => {});
  resume();
  addEventListener("pointerdown", resume);
  if (mode === "ho") {
    Promise.all([load("beat"), load("lead")])
      .then((buffers) => {
        if (ctx.state === "closed") return;
        started = ctx.currentTime + 0.1;
        buffers.forEach((buffer, i) => {
          const src = new AudioBufferSourceNode(ctx, {
            buffer,
            loop: true,
            loopStart: loop.from,
            loopEnd: loop.to,
          });
          src.connect(i ? lead : music);
          src.start(started, loop.from);
        });
      })
      .catch(() => {});
    for (const key of ["close", "crowd", "long", "oops", "miss"])
      void opener("mc-" + key).catch(() => {});
    openers.forEach((_, i) => void opener("o" + i).catch(() => {}));
  }
  // Plays clips back to back. Each pair holds a clip and its start in seconds.
  function say(clips: [AudioBuffer, number][], length: number, elapsed = 0) {
    hush();
    // Lines were cut against the beat, so they must also start on one.
    const now = ctx.currentTime + 0.04;
    const target = now - elapsed;
    const at = started
      ? started + Math.ceil((target - started) / beat) * beat
      : target;
    current = clips.flatMap(([buffer, from]) => {
      // Catch up within the opening phrase instead of delaying every clip.
      const skip = Math.max(0, now - at - from);
      if (skip >= buffer.duration) return [];
      const src = new AudioBufferSourceNode(ctx, { buffer });
      src.connect(voice);
      src.start(Math.max(now, at + from), skip);
      return [src];
    });
    lead.gain.cancelScheduledValues(0);
    lead.gain.setTargetAtTime(0.16, Math.max(now - 0.02, at - 0.02), 0.05);
    lead.gain.setTargetAtTime(1, at + length, 0.12);
  }
  function hush() {
    stopComment();
    for (const src of current) src.stop();
    current = [];
    lead.gain.cancelScheduledValues(0);
    lead.gain.setTargetAtTime(1, ctx.currentTime, 0.12);
  }
  return {
    effect,
    async comment(kind: string, available = Infinity) {
      const id = ++pending,
        now = performance.now();
      const clip = await opener("mc-" + kind).catch(() => null);
      if (
        !clip ||
        pending !== id ||
        ctx.state !== "running" ||
        performance.now() - now + clip.duration * 1000 > available
      )
        return;
      talking?.stop();
      talking = new AudioBufferSourceNode(ctx, { buffer: clip });
      talking.connect(voice);
      talking.start();
    },
    volume(on: boolean, playing: boolean, mix: Mix, hot = false) {
      music.gain.setTargetAtTime(
        on && playing ? (mix.music / 100) * (hot ? 0.88 : 0.73) : 0,
        ctx.currentTime,
        0.1,
      );
      voice.gain.setTargetAtTime(
        on ? mix.voice / 100 : 0,
        ctx.currentTime,
        0.02,
      );
      effects.gain.setTargetAtTime(
        on ? mix.effects / 100 : 0,
        ctx.currentTime,
        0.02,
      );
    },
    hush,
    async intro() {
      const buffer = await load("intro").catch(() => null);
      if (buffer && !current.length && ctx.state === "running")
        say([[buffer, 0]], buffer.duration);
    },
    async call(l: Loto, wanted: () => boolean, late: number) {
      const began = performance.now();
      const n = l.called[l.called.length - 1],
        name = String(n).padStart(2, "0"),
        t = timeline(l);
      const names: [Promise<AudioBuffer>, number][] =
        l.mode === "doc"
          ? [[load(name + "p"), 0]]
          : [
              [opener("o" + (l.called.length % openers.length)), 0],
              [load(name + "-" + (l.verse + 1)), t.verse],
              [load(name), t.call],
            ];
      const clips = await Promise.race([
        Promise.all(
          names.map(async ([clip, from]): Promise<[AudioBuffer, number]> => [
            await clip,
            from,
          ]),
        ).catch(() => null),
        new Promise<null>((done) => setTimeout(done, 1800, null)),
      ]);
      if (!clips || !wanted() || ctx.state !== "running") return;
      const elapsed = late + (performance.now() - began) / 1000;
      // Never start a plain number halfway through a word.
      if (l.mode === "doc") {
        const available = l.auto ? l.seconds : t.end + 0.5;
        if (elapsed + clips[0][0].duration + 0.04 > available) return;
        say(clips, t.end);
      } else say(clips, t.end, elapsed);
    },
    close() {
      removeEventListener("pointerdown", resume);
      hush();
      void ctx.close();
    },
  };
}
export type Caller = ReturnType<typeof createCaller>;
