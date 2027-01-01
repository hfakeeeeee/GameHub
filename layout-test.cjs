const { chromium } = require("playwright");
const assert = require("node:assert/strict");
(async () => {
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(4000);
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    const state = {
      players: ["An", "Bình", "Chi", "Dũng"].map((name, i) => ({
        id: String(i),
        name,
        avatar: i,
        frame: i,
        coins: 5,
        owned: [0],
        count: 13,
        total: 0,
      })),
      game: "cards",
      phase: "playing",
      rules: { seconds: 30 },
      host: "0",
      round: 2,
      active: "0",
      last: "1",
      seq: 1,
      event: "Đôi",
      chat: [],
      first: null,
      history: [],
      deadline: Date.now() + 30000,
      table: [48, 49],
      buried: 7,
      trick: [
        [4, 5],
        [8, 9],
        [16, 17],
        [24, 25],
      ],
    };
    let send;
    await page.routeWebSocket("**/rooms/*", (ws) =>
      ws.onMessage((raw) => {
        if (raw === "ping") return ws.send("pong");
        ws.send(JSON.stringify({ id: "0", token: "test" }));
        send = () =>
          ws.send(
            JSON.stringify({
              state,
              hand: [0, 1, 2, 3, 10, 13, 18, 22, 32, 37, 42, 46, 51],
            }),
          );
        send();
      }),
    );
    await page.goto("http://localhost:5180/GameHub/");
    const btn = (name) =>
      page.getByRole("button", { name, exact: true }).last().click();
    await btn("Tạo phòng");
    await page.locator("input").fill("An");
    await btn("Tạo phòng");
    await page.locator(".rack").waitFor();
    await page.waitForTimeout(650);
    for (const [width, height] of [
      [1440, 900],
      [1366, 768],
      [1280, 650],
      [1024, 600],
      [1194, 540],
      [390, 844],
      [1280, 720],
    ]) {
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(150);
      const check = await page.evaluate(() => ({
        bottom: document.querySelector(".controls").getBoundingClientRect()
          .bottom,
        height: document.documentElement.scrollHeight,
        width: document.documentElement.scrollWidth,
      }));
      console.log(width, height, check);
      assert(check.bottom <= height && check.width <= width);
      if (width > 650) assert(check.height <= height);
      if (width === 1280 || width === 390)
        await page.screenshot({ path: "artifacts/" + height + ".jpg" });
    }
    state.cut = {
      id: 1,
      label: "Chặt heo · Tứ quý",
      at: Date.now(),
      from: "An",
      to: "Bình",
    };
    state.seq++;
    send();
    await page.locator(".smash").waitFor();
    await page.waitForTimeout(750);
    await page.screenshot({ path: "artifacts/cut.jpg" });
    await page.locator(".smash").waitFor({ state: "detached" });
    state.buried = 17;
    state.trick = [];
    state.table = [];
    state.seq++;
    send();
    await page.getByTitle("17 lá đã úp").waitFor();
    assert.equal(await page.locator(".trail").count(), 0);
    state.phase = "waiting";
    send();
    await btn("Kho xu");
    await page.locator(".shop").waitFor();
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
})();
