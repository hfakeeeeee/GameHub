// Needs a local Worker and Vite.
const assert = require("node:assert/strict");
const { chromium } = require("playwright");
(async () => {
  const b = await chromium.launch({ channel: "chrome" });
  const errors = [];
  try {
    const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
    p.on("pageerror", (e) => errors.push(e.message));
    p.setDefaultTimeout(9000);
    const btn = (name) =>
      p.getByRole("button", { name, exact: true }).last().click();
    await p.goto("http://127.0.0.1:5180/GameHub/");
    await p.locator(".tile").nth(3).click();
    await btn("Tạo phòng");
    assert.equal(await p.locator("select").first().inputValue(), "horse");
    await p.locator("input").fill("Huy");
    await btn("Tạo phòng");
    await p.locator(".code").waitFor();
    await p.locator(".waiting select").selectOption("4");
    await p.waitForTimeout(500);
    for (let i = 1; i <= 3; i++) {
      await btn("Thêm máy");
      await p.getByRole("button", { name: `Mời Máy ${i} ra` }).waitFor();
    }
    await p.getByText("Có máy chơi cùng", { exact: false }).waitFor();
    const fits = async (selectors, name) => {
      for (const [width, height] of [
        [1280, 720],
        [960, 540],
        [390, 844],
        [320, 568],
      ]) {
        await p.setViewportSize({ width, height });
        await p.waitForTimeout(250);
        const r = await p.evaluate((list) => {
          const d = document.documentElement;
          return [
            d.scrollWidth - innerWidth,
            d.scrollHeight - innerHeight,
            ...list.map((s) => {
              const e = document.querySelector(s),
                x = e.getBoundingClientRect();
              return Math.round(
                Math.max(
                  e.scrollHeight - e.clientHeight,
                  e.scrollWidth - e.clientWidth,
                  x.bottom - innerHeight,
                ),
              );
            }),
          ];
        }, selectors);
        await p.screenshot({ path: `artifacts/hs-${name}-${width}.jpg` });
        console.log(name, width, height, JSON.stringify(r));
        if (name !== "lobby" && r.some((n) => n > 1))
          errors.push("Layout " + name + width);
        if (r[0] > 0) errors.push("Wide " + name + width);
      }
    };
    await fits([".gLobby", ".gText"], "lobby");
    await p.setViewportSize({ width: 1280, height: 720 });
    await btn("Bắt đầu");
    await p.locator(".hs").waitFor();
    assert.equal(await p.locator(".hsToken").count(), 16);
    await fits([".hs", ".hsPanel"], "start");
    await p.setViewportSize({ width: 1280, height: 720 });
    const roll = p.getByRole("button", { name: "Tung xúc xắc" });
    let rolled = 0,
      chosen = 0;
    const where = () =>
      p
        .locator(".hsToken")
        .evaluateAll((l) => l.map((e) => e.style.transform).join());
    const before = await where();
    for (
      const end = Date.now() + 30000;
      Date.now() < end && !(chosen && rolled > 2);
    ) {
      const choice = p.locator(".hsActions button:has(small)");
      if (await choice.count()) {
        if (!chosen++) await fits([".hs", ".hsPanel"], "pick");
        await choice
          .first()
          .click({ timeout: 800 })
          .catch(() => {});
      } else if (await roll.isEnabled().catch(() => false)) {
        await roll.click({ timeout: 800 }).catch(() => {});
        rolled++;
      }
      await p.waitForTimeout(120);
    }
    assert(rolled > 2, "rolled " + rolled);
    assert.notEqual(await where(), before);
    await fits([".hs", ".hsPanel"], "later");
    await p.reload();
    await p.locator(".hs").waitFor();
    // A set position: a pair, with four horses able to move.
    const sent = [];
    await p.routeWebSocket(/\/rooms\//, (ws) => {
      const server = ws.connectToServer();
      ws.onMessage((m) => {
        if (m.includes('"move"')) sent.push(JSON.parse(m));
        else server.send(m);
      });
      server.onMessage((raw) => {
        const m = raw[0] === "{" ? JSON.parse(raw) : {};
        if (m.state?.horse) {
          const id = m.state.players[0].id,
            at = [4, 12, 20, 30];
          m.state.active = id;
          m.state.deadline = Date.now() + 15000;
          Object.assign(m.state.horse, {
            stage: "pick",
            dice: [3, 3],
            moves: [6, 3].flatMap((n, i) =>
              at.map((v, piece) => ({ piece, to: v + n, use: 2 - i })),
            ),
          });
          delete m.state.horse.used;
          for (const k in m.state.horse.pieces)
            m.state.horse.pieces[k] = k === id ? at : [-1, -1, -1, -1];
          raw = JSON.stringify(m);
        }
        ws.send(raw);
      });
    });
    await p.reload();
    const ways = p.locator(".hsWays button");
    await ways.nth(1).waitFor();
    await fits([".hs", ".hsPanel", ".hsTurn", ".hsActions"], "split");
    await ways.nth(1).click();
    assert.equal(await ways.nth(1).getAttribute("aria-pressed"), "true");
    await p.screenshot({ path: "artifacts/hs-one-320.jpg" });
    await p.getByRole("button", { name: "Ngựa 3 Đi 3 ô" }).click();
    await p.waitForTimeout(300);
    assert.equal(sent.length, 1);
    assert.deepEqual([sent[0].piece, sent[0].use], [2, 1]);
    assert.deepEqual(errors, []);
    console.log("Horse UI OK", rolled, "rolls,", chosen, "choices");
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.log(e.message);
  process.exit(1);
});
