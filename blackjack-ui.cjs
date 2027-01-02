const WebSocket = require("ws");
const { once } = require("node:events");
const peers = [];
async function until(test) {
  for (let i = 0; i < 400; i++) {
    if (test()) return;
    await new Promise((r) => setTimeout(r, 15));
  }
  throw Error("Timeout " + test);
}
async function connect(code, name, token) {
  const ws = new WebSocket("ws://127.0.0.1:8787/rooms/" + code);
  const peer = {
    ws,
    send(action, data = {}) {
      ws.send(
        JSON.stringify({
          action,
          version: peer.state?.version,
          round: peer.state?.round,
          ...data,
        }),
      );
    },
  };
  peers.push(peer);
  ws.on("message", (raw) => Object.assign(peer, JSON.parse(raw)));
  await once(ws, "open");
  peer.send(token ? "resume" : "join", {
    name,
    avatar: 1,
    token,
    guest: crypto.randomUUID().replaceAll("-", "").repeat(2),
  });
  await until(() => peer.state || peer.error);
  return peer;
}
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
(async () => {
  const b = await chromium.launch({ channel: "chrome" });
  try {
    const errors = [];
    const btn = (p, name) =>
      p.getByRole("button", { name, exact: true }).last().click();
    const page = async (width, height) => {
      const p = await b.newPage({ viewport: { width, height } });
      p.on("pageerror", (e) => errors.push(e.message));
      p.setDefaultTimeout(6000);
      await p.route("**/solo", (r) =>
        r.fulfill({ json: { wallet: { coins: 123 } } }),
      );
      return p;
    };
    const a = await page(1280, 720);
    await a.goto("http://127.0.0.1:5180/GameHub/");
    await a.locator(".tile").nth(2).click();
    await btn(a, "Tạo phòng");
    assert.equal(await a.locator("select").first().inputValue(), "blackjack");
    assert.equal(await a.getByLabel("Luật chơi").inputValue(), "vn");
    await a.getByLabel("Luật chơi").selectOption("international");
    await a.locator("input").fill("Huy");
    await btn(a, "Tạo phòng");
    await a.locator(".code").waitFor();
    await btn(a, "Bắt đầu");
    await a.locator(".bj").waitFor();
    const check = async (p, width, height, name) => {
      await p.setViewportSize({ width, height });
      await p.waitForTimeout(480);
      const bounds = await p.evaluate(() => [
        document.documentElement.scrollWidth,
        document.documentElement.scrollHeight,
        ...[".bjDock", ".bjFelt"].map((sel) => {
          const el = document.querySelector(sel);
          return [
            el.scrollHeight - el.clientHeight,
            el.scrollWidth - el.clientWidth,
          ];
        }),
      ]);
      if (name)
        await p.screenshot({
          path: "artifacts/bj-" + name + ".jpg",
          fullPage: true,
        });
      console.log(width, height, bounds);
      assert(
        bounds[0] <= width &&
          bounds[1] <= height &&
          bounds
            .slice(2)
            .flat()
            .every((n) => n < 3),
      );
    };
    await check(a, 1280, 720, "chips");
    await check(a, 960, 540, "small");
    await check(a, 390, 844, "phone");
    await check(a, 320, 568, "tiny");
    await btn(a, "Đặt lại");
    await btn(a, "+4");
    await btn(a, "Đặt 4");
    const finish = async (players) => {
      for (let i = 0; i < 100; i++) {
        if (await a.getByText("Về phòng chờ", { exact: true }).count()) return;
        for (const p of players)
          if (await p.locator(".moves").count()) await btn(p, "Dừng");
        await a.waitForTimeout(120);
      }
      throw Error("no result");
    };
    await finish([a]);
    await btn(a, "Ván tiếp");
    await a.locator(".bets").waitFor();
    await btn(a, "Đặt 2");
    await finish([a]);
    await btn(a, "Về phòng chờ");
    const c = await page(390, 844);
    await a.setViewportSize({ width: 1280, height: 720 });
    await c.goto(a.url());
    await c.locator("input").last().fill("Minh");
    await btn(c, "Vào phòng");
    await btn(c, "Sẵn sàng");
    await btn(a, "Bắt đầu");
    await Promise.all([btn(a, "Đặt 2"), btn(c, "Đặt 2")]);
    await a.locator(".bjHand").first().waitFor();
    await check(a, 1280, 720, "board");
    await check(c, 390, 844, "mobile");
    await finish([a, c]);
    await check(a, 1280, 720, "end");
    await btn(c, "Bảng bàn");
    await c.locator(".bjBoard[open]").waitFor();
    await btn(c, "Đóng");
    await btn(a, "Về phòng chờ");
    const code = await a.locator(".code").innerText();
    const guests = [];
    for (let i = 0; i < 5; i++) {
      const g = await connect(code, "Khách " + i);
      guests.push(g);
      g.send("ready", { ready: true });
      await until(() => g.state.players.find((v) => v.id === g.id).ready);
    }
    assert((await connect(code, "Dư")).error);
    await btn(c, "Sẵn sàng");
    await btn(a, "Bắt đầu");
    await a.locator(".bets").waitFor();
    await check(a, 960, 540, "seven");
    await check(c, 320, 568, "seven-phone");
    for (const g of guests) g.send("bet", { amount: 2 });
    await Promise.all([btn(a, "Đặt 2"), btn(c, "Đặt 2")]);
    await until(() =>
      guests.every((g) => !["bets", "funding"].includes(g.state.bj.stage)),
    );
    for (const g of guests) {
      const { state, id } = g;
      assert(!state.shoe);
      if (state.bj.stage === "turn") assert.equal(state.bj.dealer.length, 1);
      for (const [key, seat] of Object.entries(state.bj.seats))
        assert(
          seat.hands[0].cards.every((n) => (key === id ? n >= 0 : n === -1)),
        );
    }
    const last = guests.pop();
    last.ws.close();
    const resumed = await connect(code, "", last.token);
    assert.equal(resumed.id, last.id);
    guests.push(resumed);
    await check(c, 320, 568, "seven-play");
    for (let i = 0; i < 100; i++) {
      const state = resumed.state;
      if (state.phase === "result" && !state.bj.syncing) break;
      const g = guests.find((g) => g.id === state.active);
      if (g) g.send("stand");
      else
        for (const p of [a, c])
          if (await p.locator(".moves").count()) await btn(p, "Dừng");
      await a.waitForTimeout(120);
    }
    assert.equal(resumed.state.phase, "result");
    await check(c, 320, 568, "seven-result");
    await btn(a, "Về phòng chờ");
    await a.locator(".code").waitFor();
    for (const g of guests) g.send("leave");
    for (const p of [c, a]) {
      await btn(p, "Rời phòng");
      await btn(p, "Rời phòng");
    }
    await a.locator(".tile").nth(2).click();
    await btn(a, "Tạo phòng");
    assert.equal(await a.getByLabel("Luật chơi").inputValue(), "vn");
    await btn(a, "Tạo phòng");
    await a.locator(".code").waitFor();
    assert(await a.getByRole("button", { name: "Bắt đầu" }).isDisabled());
    const v = await page(390, 844);
    await v.goto(a.url());
    await v.locator("input").last().fill("Hà");
    await btn(v, "Vào phòng");
    await btn(v, "Sẵn sàng");
    await btn(a, "Bắt đầu");
    for (let round = 1; round <= 3; round++) {
      const [bank, guest] = round % 2 ? [a, v] : [v, a];
      await guest.locator(".bets").waitFor();
      assert.equal(await bank.locator(".bets").count(), 0);
      await btn(guest, "Đặt 2");
      for (let i = 0; i < 15; i++) {
        if (await a.getByText("Về phòng chờ", { exact: true }).count()) break;
        for (const p of [guest, bank]) {
          const moves = p.locator(".moves");
          if (!(await moves.count())) continue;
          const stop = moves.locator("button").last();
          if (await stop.isEnabled()) {
            if (p === bank) {
              await check(p, 390, 844, "vn-bank");
              await p.locator(".inspect").click();
            } else await stop.click();
          } else await btn(p, "Rút");
        }
        await a.waitForTimeout(130);
      }
      await a.getByText("Về phòng chờ", { exact: true }).waitFor();
      if (round < 3) await btn(a, "Ván tiếp");
    }
    await check(a, 1280, 720, "vn-end");
    await btn(a, "Về phòng chờ");
    for (const p of [v, a]) {
      await btn(p, "Rời phòng");
      await btn(p, "Rời phòng");
    }
    assert.deepEqual(errors, []);
    console.log("Blackjack UI OK");
  } finally {
    for (const g of peers) g.ws.close();
    await b.close();
  }
})();
