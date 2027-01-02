const { chromium } = require("playwright");
(async () => {
  const b = await chromium.launch({ channel: "chrome" });
  try {
    const a = await b.newPage({ viewport: { width: 1350, height: 860 } }),
      m = await b.newPage({ viewport: { width: 390, height: 844 } });
    for (const p of [a, m]) {
      p.setDefaultTimeout(4000);
      p.on("pageerror", console.error);
      await p.goto("http://127.0.0.1:5180/GameHub/");
      await p.waitForTimeout(1000);
      await p.screenshot({
        path: p === a ? "artifacts/ui-desk.jpg" : "artifacts/ui-mobile.jpg",
        fullPage: true,
      });
    }
    const btn = (p, name) =>
      p.getByRole("button", { name, exact: true }).last().click();
    await btn(a, "Tạo phòng");
    await a.locator("input").fill("Hfake");
    await btn(a, "Tạo phòng");
    await a.locator(".code").waitFor();
    console.log(a.url());
    const invite = a
      .url()
      .replace("127.0.0.1", process.env.TEST_HOST || "127.0.0.1");
    await m.goto(invite);
    await m.reload();
    await m.locator("input").last().fill("Minh");
    await btn(m, "Vào phòng");
    await btn(m, "Sẵn sàng");
    await btn(a, "Bắt đầu");
    await m.locator(".hand button").first().waitFor();
    const cards = await m.locator(".hand button").allTextContents();
    await m.reload();
    await m.locator(".hand button").first().waitFor();
    require("node:assert/strict").deepEqual(
      cards,
      await m.locator(".hand button").allTextContents(),
    );
    await m.waitForTimeout(1200);
    await m.screenshot({ path: "artifacts/ui-game.jpg", fullPage: true });
    const first = (await a.locator(".console h2").innerText()).includes("bạn")
      ? a
      : m;
    await btn(first, "Gợi ý");
    await btn(first, "Đánh bài");
    await btn(first === a ? m : a, "Bỏ lượt");
    console.log("UI pass");
  } finally {
    await b.close();
  }
})();
