const { chromium } = require("playwright");
const assert = require("node:assert/strict");
(async () => {
  const b = await chromium.launch({ channel: "chrome" });
  try {
    const p = await b.newPage({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
    });
    p.on("pageerror", console.error);
    p.setDefaultTimeout(8500);
    const btn = (name) =>
      p.getByRole("button", { name, exact: true }).last().click();
    await p.goto("http://127.0.0.1:5180/GameHub/");
    await btn("Tạo phòng");
    await p.locator("input").fill("Hfake");
    await btn("Tạo phòng");
    for (let i = 2; i <= 4; i++) {
      await btn("Thêm máy");
      await p
        .locator(".guest")
        .nth(i - 1)
        .waitFor();
    }
    await p.getByLabel("Tới trắng").click();
    await p.waitForTimeout(300);
    assert.equal(await p.getByLabel("Tới trắng").isChecked(), false);
    await btn("Trò chuyện");
    await p.locator(".drawer input").fill("Chào cả bàn");
    await btn("Gửi");
    await p.getByText("Chào cả bàn", { exact: false }).first().waitFor();
    await btn("Đóng");
    await btn("Bắt đầu");
    await p.locator(".hand").waitFor();
    await p.waitForTimeout(1300);
    await p.screenshot({ path: "artifacts/solo-game.jpg" });
    const cards = p.locator(".rack button");
    await cards.first().dragTo(cards.nth(3));
    assert.equal(await p.locator("[aria-pressed=true]").count(), 4);
    await btn("Xếp theo bộ");
    await p.setViewportSize({ width: 1360, height: 900 });
    await p.waitForTimeout(1200);
    await p.screenshot({ path: "artifacts/solo-table.jpg", fullPage: true });
    for (let i = 0; i < 360; i++) {
      if (await p.locator(".finale").count()) break;
      if (await p.locator(".controls button:first-child:enabled").count()) {
        await btn("Gợi ý");
        await btn("Đánh bài");
      } else if (
        await p.locator(".controls button:nth-child(2):enabled").count()
      )
        await btn("Bỏ lượt");
      await p.waitForTimeout(600);
    }
    await p.locator(".finale").waitFor();
    assert.equal(await p.locator(".scores details").count(), 4);
    await btn("Về phòng chờ");
    await btn("Lịch sử");
    await p.locator(".drawer .scores").waitFor();
    console.log("Solo, 3 bots, drag, chat, scores and history OK");
  } finally {
    await b.close();
  }
})();
