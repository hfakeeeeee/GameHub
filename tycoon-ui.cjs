// Needs a local Worker and Vite. The three parts run side by side.
const assert = require("node:assert/strict");
const { chromium } = require("playwright");
const part = process.argv[2];
if (!part) {
  const { spawn } = require("node:child_process");
  for (const v of ["play", "moments", "extras"])
    spawn(process.execPath, [__filename, v], { stdio: "inherit" }).on(
      "exit",
      (code) => code && (process.exitCode = 1),
    );
  return;
}
const sizes = [
  [1280, 720],
  [1024, 600],
  [960, 540],
  [390, 844],
  [320, 568],
];
(async () => {
  const b = await chromium.launch({
    channel: "chrome",
    args: ["--enable-gpu", "--use-angle=d3d11"],
  });
  const errors = [];
  try {
    const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("console", (m) => {
      if (/THREE|WebGL/.test(m.text())) errors.push(m.text());
    });
    p.setDefaultTimeout(9000);
    const btn = (name) =>
      p.getByRole("button", { name, exact: true }).last().click();
    // Changes what the page is told, to reach rare moments quickly.
    let change = null;
    const sent = [];
    await p.routeWebSocket(/\/rooms\//, (ws) => {
      const server = ws.connectToServer();
      ws.onMessage((m) => {
        if (change && m[0] === "{") sent.push(JSON.parse(m));
        if (!change || m[0] !== "{" || /"(join|resume|chat)"/.test(m))
          server.send(m);
      });
      server.onMessage((raw) => {
        const m = raw[0] === "{" ? JSON.parse(raw) : {};
        if (change && m.state?.ty) {
          m.state.deadline = Date.now() + 15000;
          change(m.state.ty, m.state);
          raw = JSON.stringify(m);
        }
        ws.send(raw);
      });
    });
    await p.goto("http://127.0.0.1:5180/GameHub/");
    await p.locator(".tile").nth(5).click();
    await p.screenshot({ path: "artifacts/ty/preview.jpg" });
    await btn("Tạo phòng");
    assert.equal(await p.locator("select").first().inputValue(), "tycoon");
    await p.locator("input").fill("Nguyễn Thị Phương Th");
    await btn("Tạo phòng");
    await p.locator(".code").waitFor();
    await p.locator(".waiting select").selectOption("15");
    await p.waitForTimeout(400);
    for (let i = 1; i <= 5; i++) {
      await btn("Thêm máy");
      await p.getByRole("button", { name: `Mời Máy ${i} ra` }).waitFor();
    }
    assert.equal(await p.getByRole("button", { name: "Thêm máy" }).count(), 0);
    assert.equal(await p.locator(".waiting select").inputValue(), "15");
    await p.getByText("Có máy chơi cùng", { exact: false }).waitFor();
    const fits = async (name) => {
      for (const [width, height] of sizes) {
        await p.setViewportSize({ width, height });
        await p.waitForTimeout(350);
        const r = await p.evaluate(() => {
          const d = document.documentElement,
            bad = [];
          for (const e of document.querySelectorAll(
            ".ty, .tyPanel, .tyTurn, .tyActions, .tyActions button, .tyPlayer",
          )) {
            const x = e.getBoundingClientRect();
            if (
              e.scrollHeight - e.clientHeight > 1 ||
              e.scrollWidth - e.clientWidth > 1 ||
              x.bottom - innerHeight > 1 ||
              x.right - innerWidth > 1
            )
              bad.push(e.className || e.innerText);
          }
          for (const e of document.querySelectorAll(
            ".tyActions button, .tyView button",
          ))
            if (e.offsetHeight && e.offsetHeight < 43) bad.push("Small button");
          const f = document.querySelector(".tyField")?.getBoundingClientRect();
          return {
            page: [d.scrollWidth - innerWidth, d.scrollHeight - innerHeight],
            field: f && [Math.round(f.width), Math.round(f.height)],
            bad,
          };
        });
        await p.screenshot({ path: `artifacts/ty/${name}-${width}.jpg` });
        if (r.page[0] > 0) errors.push("Wide " + name + width);
        if (name !== "lobby" && (r.page[1] > 1 || r.bad.length))
          errors.push(`Layout ${name} ${width} ${JSON.stringify(r)}`);
        if (r.field && Math.min(...r.field) < (name === "asked" ? 150 : 175))
          errors.push(`Small board ${name} ${width} ${r.field}`);
      }
      await p.setViewportSize({ width: 1280, height: 720 });
    };
    if (part === "play") await fits("lobby");
    await btn("Bắt đầu");
    await p.locator(".tyCanvas").waitFor();
    await p.waitForTimeout(700);
    if (part === "play") {
      await fits("start");
      // Play on for a while and take every choice that comes up.
      const seen = new Set();
      const end = Date.now() + 22000;
      while (Date.now() < end) {
        const main = p.locator(".tyActions .primary").first();
        if (await main.isEnabled({ timeout: 300 }).catch(() => false)) {
          seen.add((await main.innerText()).split(/\s/)[0]);
          await main.click({ timeout: 800 }).catch(() => {});
        }
        await p.waitForTimeout(150);
      }
      console.log(
        "Chosen",
        [...seen],
        "frame ms",
        await p.locator(".tyHost").getAttribute("data-ms"),
      );
      assert(seen.has("Tung"));
      await p.screenshot({ path: "artifacts/ty/played.jpg" });
    }
    // Rare moments, one after another.
    const ids = (s) => s.players.map((v) => v.id);
    const base = (t, s) => {
      const [me, a, c, d, e, f] = ids(s);
      s.phase = "playing";
      s.active = me;
      t.ends = Date.now() + 600000;
      t.own = {
        17: { id: me, level: 3 },
        18: { id: me, level: 0 },
        21: { id: me, level: 5 },
        2: { id: a, level: 0 },
        5: { id: a, level: 0 },
        25: { id: c, level: 4 },
        29: { id: d, level: 2 },
        31: { id: d, level: 5 },
        4: { id: e, level: 0 },
        12: { id: f, level: 0 },
      };
      for (const id of ids(s))
        Object.assign(t.seats[id], { cash: 1235, out: 0, jam: 0, passes: 0 });
      // Nothing left to replay.
      t.events = [];
      t.seq = 1;
      delete t.trade;
      delete t.debt;
    };
    const moments = {
      build: (t, s) => {
        base(t, s);
        t.stage = "build";
        t.own[18].level = 0;
        t.seats[s.active].at = 18;
      },
      buy: (t, s) => {
        base(t, s);
        t.stage = "buy";
        t.seats[s.active].at = 27;
      },
      jam: (t, s) => {
        base(t, s);
        t.stage = "roll";
        Object.assign(t.seats[s.active], { at: 8, jam: 2 });
      },
      asked: (t, s) => {
        base(t, s);
        const [me, a] = ids(s);
        s.active = a;
        t.stage = "trade";
        t.trade = { from: a, to: me, give: [2, 5], get: [18], cash: 150 };
      },
      debt: (t, s) => {
        base(t, s);
        t.stage = "debt";
        t.seats[s.active].cash = 35;
        t.debt = { to: ids(s)[3], amount: 840, why: "Hồ Gươm" };
      },
      deal: (t, s) => {
        base(t, s);
        t.stage = "roll";
        t.offers = 0;
      },
    };
    if (part === "moments")
      for (const [name, f] of Object.entries(moments)) {
        change = f;
        await p.reload();
        await p.locator(".tyCanvas").waitFor();
        await p.waitForTimeout(500);
        if (name === "debt") {
          await p.locator(".tyDrawer").waitFor();
          for (const [width, height] of [
            [320, 568],
            [1280, 720],
          ]) {
            await p.setViewportSize({ width, height });
            await p.screenshot({ path: `artifacts/ty/sell-${width}.jpg` });
          }
          await p
            .getByRole("button", { name: /^Bán 1 nhà/ })
            .first()
            .click();
          assert.equal(sent.at(-1).action, "sell");
          await p.keyboard.press("Escape");
          if (await p.locator(".tyDrawer").count()) await btn("Đóng");
        }
        if (name === "deal") {
          await btn("Trao đổi");
          await p.getByRole("button", { name: "Phú Quốc" }).click();
          await p.getByRole("button", { name: "Cầu Vàng" }).click();
          await btn("Thêm 50 triệu");
          for (const [width, height] of [
            [320, 568],
            [1280, 720],
          ]) {
            await p.setViewportSize({ width, height });
            await p.screenshot({ path: `artifacts/ty/trade-${width}.jpg` });
          }
          await btn("Gửi đề nghị");
          const m = sent.at(-1);
          assert.deepEqual(
            [m.action, m.give, m.get, m.cash],
            ["offer", [18], [5], 50],
          );
        } else await fits(name);
      }
    if (part === "extras") {
      change = moments.deal;
      await p.reload();
      await p.locator(".tyCanvas").waitFor();
      await p.waitForTimeout(500);
      // Cell cards, by tapping the board and from the book.
      await p.locator(".tyCanvas").click({ position: { x: 420, y: 300 } });
      await btn("Sổ đất");
      await p.screenshot({ path: "artifacts/ty/book.jpg" });
      await p.getByRole("button", { name: /^Vịnh Hạ Long/ }).click();
      await p.locator(".tyPeek").waitFor();
      await fits("peek");
      await btn("Đóng thông tin ô");
      await btn("Xem phẳng");
      await p.locator(".tySheet").waitFor();
      await fits("flat");
      assert.equal(await p.locator(".tyCanvas").count(), 0);
      await p.locator(".tySheet").click({ position: { x: 20, y: 200 } });
      await p.locator(".tyPeek").waitFor();
      await btn("Xem 3D");
      await p.locator(".tyCanvas").waitFor();
      // A card, then the end of the game with the winner on the drum.
      const again = async (f) => {
        change = f;
        await btn("Trò chuyện");
        await p.locator(".reactions button").first().click();
      };
      const note = (t, s, events) => {
        base(t, s);
        t.stage = "roll";
        t.events = events.map((e, i) => ({ id: s.active, seq: 2 + i, ...e }));
        t.seq = 1 + events.length;
      };
      await p.setViewportSize({ width: 320, height: 568 });
      await p.waitForTimeout(300);
      await again((t, s) => note(t, s, [{ kind: "card", deck: 1, card: 7 }]));
      await p.locator(".tyCard").waitFor();
      await p.waitForTimeout(600);
      await p.screenshot({ path: "artifacts/ty/card-320.jpg" });
      await p.setViewportSize({ width: 1280, height: 720 });
      await again((t, s) => {
        note(t, s, [
          { kind: "card", deck: 1, card: 7 },
          { kind: "walk", from: 24, steps: 7 },
        ]);
        s.phase = "result";
        s.winner = s.active;
        s.active = "";
        t.over = true;
        s.history = [
          {
            number: 1,
            reason: "Cờ tỉ phú",
            rows: s.players.map((v, i) => ({
              name: v.name,
              place: i + 1,
              delta: 0,
              total: 0,
              notes: ["3,2 tỉ · 5 ô đất"],
            })),
          },
        ];
      });
      await p.getByRole("button", { name: "Xem kết quả" }).waitFor();
      await p.waitForTimeout(2300);
      await p.screenshot({ path: "artifacts/ty/win.jpg" });
      await p.locator(".finale").waitFor();
      await p.screenshot({ path: "artifacts/ty/finale.jpg" });
    }
    assert.deepEqual(errors, []);
    console.log("Tycoon UI OK", part);
  } finally {
    console.log(errors);
    await b.close();
  }
})().catch((e) => {
  console.log(e.message);
  process.exit(1);
});
