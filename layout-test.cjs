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
        const msg = JSON.parse(raw);
        if (msg.action === "create") {
          assert.equal(msg.name, "An");
          assert.equal(msg.avatar, 2);
        }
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
    await page.route("**/solo", (route) =>
      route.fulfill({
        json: { wallet: { coins: 125, checkin: 1, memory: 4 } },
      }),
    );
    await page.goto("http://localhost:5180/GameHub/");
    const btn = (name) =>
      page.getByRole("button", { name, exact: true }).last().click();
    await page.locator(".tile").first().waitFor();
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(800);
    for (const [width, height] of [
      [320, 568],
      [360, 640],
      [375, 667],
      [390, 844],
      [412, 915],
      [640, 720],
      [667, 375],
      [844, 390],
      [915, 412],
      [1280, 480],
      [768, 1024],
      [820, 720],
      [912, 680],
      [1536, 738],
      [1440, 900],
      [1366, 768],
      [1280, 720],
      [1280, 540],
      [1024, 600],
      [960, 540],
      [1194, 540],
    ]) {
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(240);
      const home = await page.evaluate(() => {
        const tiles = [...document.querySelectorAll(".tile")];
        return {
          clipped: [
            ...document.querySelectorAll(
              ".hero .actions button,.tile,.bonus button",
            ),
          ].some(
            (b) =>
              b.getBoundingClientRect().bottom > innerHeight + 0.5 ||
              b.scrollWidth > b.clientWidth + 1,
          ),
          rows: new Set(tiles.map((t) => t.offsetTop)).size,
          height: document.documentElement.scrollHeight,
          width: document.documentElement.scrollWidth,
        };
      });
      console.log("home", width, height, home);
      assert(
        !home.clipped &&
          home.height <= height &&
          home.width <= width &&
          home.rows === (width >= 960 ? 1 : width <= 640 ? 3 : 2),
      );
      if ([320, 390, 768, 960, 1536, 1280].includes(width))
        await page.screenshot({ path: "artifacts/home-" + width + ".jpg" });
    }
    await page.setViewportSize({ width: 1194, height: 540 });
    const more = await page.evaluate(() => {
      const extra = document.querySelector(".tile").cloneNode(true);
      document.querySelector(".grid").append(extra);
      const scrolls =
        extra.getBoundingClientRect().bottom > innerHeight &&
        document.documentElement.scrollHeight > innerHeight;
      extra.remove();
      return scrolls;
    });
    assert(more);
    await btn("Tạo phòng");
    await page.locator("input").fill("An");
    await btn("Đóng");
    await btn("Hồ sơ");
    await page.locator("input").fill("An");
    await page.locator(".avatars button").nth(2).click();
    await btn("Lưu");
    await page.reload();
    await btn("Nhập mã phòng");
    await page.locator(".roomProfile").filter({ hasText: "An" }).waitFor();
    assert.equal(await page.locator("form input").count(), 1);
    await page.locator(".roomProfile").click();
    await page.getByPlaceholder("Nhập tên của bạn").fill("Đổi thử");
    await btn("Đóng");
    await btn("Tạo phòng");
    await page.locator(".roomProfile").filter({ hasText: "An" }).waitFor();
    assert.equal(await page.locator("form input").count(), 0);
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
    const sizes = [
      [1536, 738],
      [1366, 768],
      [1280, 720],
      [1024, 600],
      [1194, 540],
    ];
    async function checkRoom(selector) {
      await page.locator(selector).waitFor();
      for (const [width, height] of sizes) {
        await page.setViewportSize({ width, height });
        const bounds = await page.locator(selector).evaluate((el) => ({
          bottom: el.getBoundingClientRect().bottom,
          pageHeight: document.documentElement.scrollHeight,
          clipped: Array.from(
            document.querySelectorAll(".finale .scores"),
          ).some((v) => v.scrollHeight > v.clientHeight + 1),
        }));
        console.log(selector, width, height, bounds);
        assert(
          bounds.bottom <= height &&
            bounds.pageHeight <= height &&
            !bounds.clipped,
        );
      }
    }
    state.phase = "result";
    state.players[0].earned = 7;
    state.history = [
      {
        number: 2,
        rows: state.players.map((p, i) => ({
          name: p.name,
          place: i + 1,
          total: i ? -i : 6,
          delta: i ? -i : 6,
          notes: ["Hạng 1"],
        })),
      },
    ];
    send();
    await page.locator(".finale").waitFor();
    await page.waitForTimeout(700);
    await checkRoom(".finale .primary");
    await page.locator(".scores summary").first().click();
    assert(
      (await page.locator(".finale .primary").boundingBox()).y + 46 <= 540,
    );
    state.phase = "waiting";
    state.players[1].bot = state.players[2].bot = true;
    state.players[3].name = "Nguyễn Hoàng Minh Anh";
    send();
    await page.locator(".guest").first().waitFor();
    await checkRoom(".waiting .primary");
    for (const width of [1366, 390, 320]) {
      await page.setViewportSize({ width, height: 800 });
      const rows = await page.locator(".guest").evaluateAll((nodes) =>
        nodes.map((row) => {
          const info = row.querySelector(".guest-info").getBoundingClientRect();
          const icon = row.lastElementChild.getBoundingClientRect();
          return [info.left, icon.left + icon.width / 2];
        }),
      );
      assert.equal(rows.length, 4);
      for (const row of rows) assert.deepEqual(row, rows[0]);
    }
    await btn("Kho xu");
    await page.locator(".shop").waitFor();
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
})();
