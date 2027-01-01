import calls from "./loto-calls.json";

// [first line, second line, start of the closing call, number heard, repeat, length].
type Call = [string, string, number, number, number, number];
const beat = 60 / 145;
// The loops carry one spare bar on each side, so codec padding stays inaudible.
const loop = { from: beat * 4, to: beat * 68 };
const url = (name: string) =>
  import.meta.env.BASE_URL + "loto/" + name + ".mp3?v=1";

export function createCaller() {
  const ctx = new AudioContext();
  const music = ctx.createGain(),
    lead = ctx.createGain(),
    voice = ctx.createGain();
  music.gain.value = 0;
  lead.connect(music);
  music.connect(ctx.destination);
  voice.connect(ctx.destination);
  let current: AudioBufferSourceNode | undefined;
  let started = 0;
  async function load(name: string) {
    const res = await fetch(url(name));
    if (!res.ok) throw Error("Missing " + name);
    return ctx.decodeAudioData(await res.arrayBuffer());
  }
  const resume = () => void ctx.resume().catch(() => {});
  resume();
  addEventListener("pointerdown", resume);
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
  function say(buffer: AudioBuffer, offset = 0, until = buffer.duration) {
    hush();
    // Lines were cut against the beat, so they must also start on one.
    const now = ctx.currentTime + 0.04;
    const at = started
      ? started + Math.ceil((now - started) / beat) * beat
      : now;
    current = new AudioBufferSourceNode(ctx, { buffer });
    current.connect(voice);
    current.start(at, offset);
    const end = at + until - offset;
    current.stop(end);
    lead.gain.cancelScheduledValues(0);
    lead.gain.setTargetAtTime(0.16, at - 0.02, 0.05);
    lead.gain.setTargetAtTime(1, end, 0.12);
    return at - ctx.currentTime;
  }
  function hush() {
    try {
      current?.stop();
    } catch {
      // Not started yet.
    }
    current = undefined;
  }
  return {
    volume(on: boolean, playing: boolean) {
      music.gain.setTargetAtTime(
        on && playing ? 0.55 : 0,
        ctx.currentTime,
        0.1,
      );
      voice.gain.setTargetAtTime(on ? 1 : 0, ctx.currentTime, 0.02);
      if (!on) hush();
    },
    async intro() {
      const buffer = await load("intro").catch(() => null);
      if (buffer && !current && ctx.state === "running") say(buffer);
    },
    // Resolves to null when nothing will be heard, so the number can show now.
    async call(
      n: number,
      verse: boolean,
      seconds: number,
      wanted: () => boolean,
    ) {
      const [first, second, cut, heard, again, length] = (calls as Call[])[
        n - 1
      ];
      const buffer = await Promise.race([
        load(String(n).padStart(2, "0")).catch(() => null),
        new Promise<null>((done) => setTimeout(done, 1800, null)),
      ]);
      if (!buffer || !wanted() || ctx.state !== "running") return null;
      const skip = verse ? 0 : cut;
      // Call the number once when the next draw would cut off the repeat.
      const until = !verse && length - cut > seconds - 0.4 ? again : length;
      const wait = say(buffer, skip, until);
      return {
        lines: verse ? [first, second] : [],
        reveal: wait + heard - skip,
        end: wait + until - skip,
      };
    },
    close() {
      removeEventListener("pointerdown", resume);
      hush();
      void ctx.close();
    },
  };
}
export type Caller = ReturnType<typeof createCaller>;
