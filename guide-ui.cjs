// Every guide step has to fit without scrolling, on laptops and phones.
const assert = require("node:assert/strict");
const { chromium } = require("playwright");
const sizes = [
  [1280, 720],
  [1024, 600],
  [390, 844],
  [360, 640],
  [320, 568],
];
(async () => {
  const b = await chromium.launch({ channel: "chrome" });
  const problems = [];
  let steps = 0;
  const visit = async ([width, height]) => {
    const p = await b.newPage({ viewport: { width, height } });
    p.setDefaultTimeout(8000);
    p.on("pageerror", (e) => problems.push(e.message));
    await p.route("**/solo", (r) =>
      r.fulfill({ json: { wallet: { coins: 50 } } }),
    );
    await p.clock.install();
    await p.goto("http://127.0.0.1:5180/GameHub/");
    await p.addStyleTag({
      content: "*{animation:none!important;transition:none!important}",
    });
    const walk = async (name) => {
      const dots = p.locator(".gNav div button");
      const n = await dots.count();
      for (let i = 0; i < n; i++) {
        if (i) await p.getByRole("button", { name: "Bước tiếp" }).click();
        steps++;
        for (let f = 0; f < 9; f++) {
          const bad = await p.evaluate(() => {
            const el = (s) => document.querySelector("dialog[open] " + s);
            const box = (s) => el(s).getBoundingClientRect();
            const over = (e) =>
              Math.max(
                e.scrollHeight - e.clientHeight,
                e.scrollWidth - e.clientWidth,
              );
            const out = [];
            const d = document.querySelector("dialog[open]");
            if (over(d) > 1) out.push("dialog " + over(d));
            if (over(el("section")) > 1) out.push("section");
            if (box(".gText p").bottom > box(".gText").bottom + 1)
              out.push(
                "text " + (box(".gText p").bottom - box(".gText").bottom),
              );
            if (box(".gNav").bottom > d.getBoundingClientRect().bottom)
              out.push("nav");
            if (box(".gScene").height < 120)
              out.push("scene " + box(".gScene").height);
            const s = box(".gStage");
            for (const c of el(".gStage").querySelectorAll(
              ".gCards > div, .gTag, .gSeats > div, .gTicket, .gPress, .gRow > small, .gBall, .hsBoard, .hsDie, .tyFlat",
            )) {
              const r = c.getBoundingClientRect();
              if (
                r.left < s.left - 1 ||
                r.right > s.right + 1 ||
                r.top < s.top - 1 ||
                r.bottom > s.bottom + 1
              ) {
                out.push("picture " + c.className);
                break;
              }
            }
            return out;
          });
          for (const v of bad)
            problems.push([width + "x" + height, name, i + 1, f, v].join(" "));
          await p.clock.runFor(800);
        }
        if (width === 1280 || width === 320) {
          await p.screenshot({
            path: `artifacts/guide-${width}-${name}-${i + 1}.jpg`,
            type: "jpeg",
            quality: 60,
          });
        }
      }
    };
    const games = ["cards", "loto", "vn", "horse", "poker", "tycoon"];
    for (const [i, name] of games.entries()) {
      await p.locator(".tile").nth(i).click();
      const box = await p
        .getByRole("button", { name: "Tạo phòng" })
        .last()
        .boundingBox();
      if (box.y + box.height > height) problems.push("create " + name);
      await walk(name);
      await p.getByRole("button", { name: "Đóng" }).click();
    }
    await p.getByRole("button", { name: "Hướng dẫn" }).first().click();
    for (const [label, name] of [
      ["Blackjack", "international"],
      ["Lật hình", "memory"],
    ]) {
      await p
        .locator("dialog[open]")
        .getByRole("button", { name: label, exact: true })
        .click();
      await walk(name);
    }
    await p.close();
  };
  try {
    await Promise.all(sizes.map(visit));
  } finally {
    await b.close();
  }
  assert.deepEqual(problems, []);
  console.log("Guides fit without scrolling:", steps, "steps OK");
})().catch((e) => {
  console.log(e.message);
  process.exit(1);
});
