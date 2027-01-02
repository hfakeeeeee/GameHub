// Needs a local Worker and Vite, and the same database as the Worker.
const WebSocket = require("ws");
const { once } = require("node:events");
const assert = require("node:assert/strict");
const { chromium } = require("playwright");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(test, ms = 15000) {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(20))
    if (await test()) return;
  throw Error("Timeout " + test);
}
const names = [
  "Hà",
  "Minh",
  "Nguyễn Hoàng Thị Anh",
  "Lan",
  "Tuấn",
  "Khánh",
  "Vy",
  "Quốc Bảo",
];
(async () => {
  const { guest } = await import("./qa-wallet.mjs");
  const b = await chromium.launch({ channel: "chrome" });
  const errors = [];
  const open = async (coins, width, height) => {
    const g = await guest(coins);
    const c = await b.newContext({ viewport: { width, height } });
    await c.addInitScript(
      (k) => localStorage.setItem("gamehub.guest.v1", k),
      g.key,
    );
    const p = await c.newPage();
    p.on("pageerror", (e) => errors.push(e.message));
    p.setDefaultTimeout(9000);
    return p;
  };
  const btn = (p, name) =>
    p.getByRole("button", { name, exact: true }).last().click();
  const peer = async (code, name, avatar, coins) => {
    const g = await guest(coins),
      ws = new WebSocket("ws://127.0.0.1:8787/rooms/" + code);
    const c = {
      ws,
      send(action, data = {}) {
        ws.send(JSON.stringify({ action, version: c.state?.version, ...data }));
      },
    };
    ws.on("message", (raw) => {
      Object.assign(c, JSON.parse(raw));
      const s = c.state;
      if (!s?.pk || s.active !== c.id || c.sent === s.version || c.hold) return;
      c.sent = s.version;
      const v = s.pk.seats[c.id];
      if (c.push && v.faced === undefined && v.bet + v.stack > s.pk.bet)
        c.send("raise", { amount: v.bet + v.stack });
      else c.send(s.pk.bet > v.bet ? "call" : "check");
    });
    await once(ws, "open");
    c.send("join", { name, avatar, guest: g.key });
    await until(() => c.state || c.error);
    assert(c.state, c.error);
    return c;
  };
  const check = async (p, width, height, name) => {
    await p.setViewportSize({ width, height });
    await p.waitForTimeout(420);
    const r = await p.evaluate(() => {
      const box = (s) => document.querySelector(s).getBoundingClientRect();
      const felt = document.querySelector(".pkFelt"),
        dock = document.querySelector(".pkDock");
      return {
        page: [
          document.documentElement.scrollWidth,
          document.documentElement.scrollHeight,
        ],
        over: [felt, dock].flatMap((e) => [
          e.scrollHeight - e.clientHeight,
          e.scrollWidth - e.clientWidth,
        ]),
        gaps: [
          Math.round(box(".pkMiddle").top - box(".pkSeats").bottom),
          Math.round(box(".pkMine").top - box(".pkMiddle").bottom),
        ],
      };
    });
    await p.screenshot({ path: "artifacts/pk-" + name + ".jpg" });
    console.log(name, width, height, JSON.stringify(r));
    if (
      r.page[0] > width ||
      r.page[1] > height ||
      r.over.some((n) => n > 2) ||
      r.gaps.some((n) => n < 0)
    )
      errors.push("Layout " + name);
  };
  const sizes = [
    [1280, 720],
    [960, 540],
    [390, 844],
    [320, 568],
  ];
  const all = async (p, name) => {
    for (const [w, h] of sizes) await check(p, w, h, name + "-" + w);
  };
  const create = async (coins) => {
    const a = await open(coins, 1280, 720);
    await a.goto("http://127.0.0.1:5180/GameHub/");
    await a.locator(".tile").nth(4).click();
    await btn(a, "Tạo phòng");
    assert.equal(await a.locator("select").first().inputValue(), "poker");
    await a.locator("input").fill("Huy");
    await btn(a, "Tạo phòng");
    const code = (await a.locator(".code").innerText()).replace(/\s/g, "");
    return { a, code: code.match(/[A-Z2-9]{6}/)[0] };
  };
  // Starts once the last ready player is shown.
  const begin = async (a, peers) => {
    for (const c of peers) {
      await until(() => c.state.version === peers.at(-1).state.version);
      c.send("ready");
      await until(() =>
        peers.every((o) => o.state.players.find((p) => p.id === c.id).ready),
      );
    }
    await a.getByText("Cả bàn đã sẵn sàng.").waitFor();
    await btn(a, "Bắt đầu");
    await a.locator(".pk").waitFor();
  };
  try {
    await Promise.all([
      (async () => {
        // A full table, a raise with the slider buttons, and a result.
        const { a, code } = await create(200);
        const peers = [];
        for (const [i, name] of names.entries())
          peers.push(await peer(code, name, i % 8, 200));
        await begin(a, peers);
        await a.getByRole("button", { name: "Bỏ bài" }).waitFor();
        await all(a, "turn");
        await btn(a, "Chọn Pot");
        await a.getByRole("button", { name: /^Tố lên \d+$/ }).click();
        const calls = async () => {
          const x = a.getByRole("button", { name: /^(Xem|Theo \d+)$/ });
          if (await x.count()) await x.click().catch(() => {});
          return a.locator(".pkFelt.shown").count();
        };
        await until(calls, 30000);
        await all(a, "result");
        // The next hand starts alone. Leaving the page keeps the seat.
        await a.getByText("Ván 2/15").first().waitFor({ timeout: 15000 });
        await a.reload();
        await a.locator(".pk").waitFor();
        peers.forEach((c) => c.send("leave"));
        await a.getByText("Hết trận").first().waitFor({ timeout: 40000 });
        await btn(a, "Tổng kết");
        await a.locator(".bjBoard[open]").waitFor();
      })(),
      (async () => {
        // Unequal stacks all-in: side pots, hands shown, then the last cards.
        const { a, code } = await create(60);
        const peers = [
          await peer(code, "Hà", 1, 12),
          await peer(code, "Minh", 2, 30),
          await peer(code, "Lan", 3, 60),
        ];
        peers.forEach((c) => (c.push = true));
        await begin(a, peers);
        for (let i = 0; i < 3; i++) {
          await a
            .getByRole("button", { name: /^(Tất tay|Theo) ?\d+$/ })
            .first()
            .click({ timeout: 4000 })
            .catch(() => {});
          if (await a.getByText("Tất tay · Lật bài").count()) break;
        }
        await a.getByText("Tất tay · Lật bài").waitFor();
        await a.getByText("Pot phụ").first().waitFor();
        await a.screenshot({ path: "artifacts/pk-runout.jpg" });
        await a.locator(".pkFelt.shown").waitFor({ timeout: 12000 });
        await all(a, "allin");
        peers.forEach((c) => c.send("leave"));
      })(),
    ]);
    assert.deepEqual(errors, []);
    console.log("Poker UI OK");
  } finally {
    await b.close();
  }
  process.exit(0);
})().catch((e) => {
  console.log(e);
  process.exit(1);
});
