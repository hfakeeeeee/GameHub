const { chromium } = require("playwright");
const assert = require("node:assert/strict");
(async () => {
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const errors = [];
    const pages = await Promise.all(
      [
        { width: 1280, height: 720 },
        { width: 390, height: 844 },
      ].map((viewport) => browser.newPage({ viewport })),
    );
    const [a, b] = pages;
    const btn = (p, name) =>
      p.getByRole("button", { name, exact: true }).last().click();
    for (const p of pages) {
      p.setDefaultTimeout(18000);
      p.on("pageerror", (e) => errors.push(e.message));
    }
    await a.goto("http://127.0.0.1:5180/GameHub/");
    await a.locator(".tile").nth(1).click();
    await btn(a, "Tạo phòng");
    await a.locator("input").fill("QA · Huy");
    await btn(a, "Tạo phòng");
    await a.locator(".waiting select").first().selectOption("person");
    await a.waitForFunction(
      () => document.querySelector(".waiting select").value === "person",
    );
    await a.locator(".modePick button").nth(1).click();
    await a
      .locator(".modePick button[aria-pressed=true]")
      .filter({ hasText: "Đọc số" })
      .waitFor();
    await b.goto(a.url());
    await b.locator("input").last().fill("QA · Minh");
    await btn(b, "Vào phòng");
    await btn(b, "Sẵn sàng");
    await btn(a, "Bắt đầu");
    for (const p of pages) await p.locator(".lottery").waitFor();
    await btn(b, "Thả cảm xúc");
    await btn(b, "🔥");
    await a.locator(".rise").waitFor();
    await btn(b, "Âm lượng");
    assert.equal(await b.locator(".soundMix input").count(), 3);
    await b.locator(".soundMix input").nth(1).fill("45");
    assert.equal(
      await b.evaluate(() => localStorage.getItem("loto.voice")),
      "45",
    );
    await btn(b, "Đóng");
    const mark = async (p, i) => {
      for (const x of await p.locator(".strip").nth(i).locator("button").all())
        await x.click();
    };
    await mark(b, 0);
    await btn(b, "Kinh!");
    await a.locator(".falseCall").waitFor();
    await mark(b, 0);
    console.log("Reaction, mix, miss OK");
    const rows = await Promise.all(
      pages.map((p) =>
        p
          .locator(".strip")
          .evaluateAll((list) =>
            list.map((r) =>
              Array.from(r.querySelectorAll("button"), (x) =>
                Number(x.textContent),
              ),
            ),
          ),
      ),
    );
    let won = false,
      near = false;
    for (let n = 1; n <= 90 && !won; n++) {
      await btn(a, "Rút số");
      for (const p of pages)
        await p
          .locator(".recent")
          .filter({ hasText: n + "/90" })
          .waitFor();
      const called = (await a.locator(".numbers p").textContent())
        .split(" · ")
        .map(Number);
      if (!near && (await a.locator(".onDeck").count())) {
        near = true;
        for (const [j, p] of pages.entries())
          await p.screenshot({
            path: "artifacts/hot" + j + ".jpg",
            fullPage: true,
          });
      }
      for (const [j, p] of pages.entries()) {
        const i = rows[j].findIndex((r) => r.every((x) => called.includes(x)));
        if (i < 0) continue;
        await mark(p, i);
        await btn(p, "Kinh!");
        won = true;
        break;
      }
    }
    assert(near && won);
    for (const p of pages) await p.locator(".winningLine").first().waitFor();
    assert(
      await a
        .getByRole("button", { name: "Chơi tiếp", exact: true })
        .isDisabled(),
    );
    await btn(b, "Sẵn sàng chơi tiếp");
    await btn(a, "Chơi tiếp");
    for (const p of pages) {
      await p.locator(".lottery").waitFor();
      assert.equal(await p.locator(".strip [aria-pressed=true]").count(), 0);
      await btn(p, "Rời phòng");
      await btn(p, "Rời phòng");
    }

    for (const [t, board] of Object.entries({
      Tổng: "all",
      "Lô tô": "loto",
      "Tiến lên": "tien-len",
      "Lật hình Tết": "memory",
    })) {
      const done = a.waitForResponse(
        async (r) =>
          r.url().endsWith("/solo") &&
          JSON.parse(r.request().postData()).board === board,
      );
      if (t === "Tổng") await btn(a, "Bảng xếp hạng");
      else
        await a
          .locator(".standings")
          .getByRole("button", { name: t, exact: true })
          .click();
      const data = await (await done).json();
      assert(Array.isArray(data.ranking));
      assert(
        data.ranking.every(
          (x, i) =>
            !x.guest_hash && (!i || data.ranking[i - 1].coins >= x.coins),
        ),
      );
      if (t === "Lô tô") assert(data.ranking.some((x) => x.mine));
    }
    assert.deepEqual(errors, []);
    console.log("Near, result, replay and rankings OK");
  } finally {
    await browser.close();
  }
})();
