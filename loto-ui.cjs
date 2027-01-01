const { chromium } = require("playwright");
const assert = require("node:assert/strict");
(async () => {
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const a = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    const b = await browser.newPage({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
    });
    const pages = [a, b];
    const errors = [];
    for (const p of pages) {
      p.setDefaultTimeout(12000);
      p.on("pageerror", (e) => errors.push(e.message));
    }
    const btn = (p, name) =>
      p.getByRole("button", { name, exact: true }).last().click();
    await a.goto("http://localhost:5180/GameHub/");
    await a.locator(".tile").nth(1).click();
    await btn(a, "Tạo phòng");
    assert.equal(await a.locator("select").inputValue(), "loto");
    await a.locator("input").fill("QA · Huy");
    await btn(a, "Tạo phòng");
    await a.locator(".code").waitFor();
    assert.equal(
      await a.locator(".waiting select").first().inputValue(),
      "machine",
    );
    await a.locator(".waiting select").first().selectOption("person");
    await a.getByText("Chủ phòng bấm", { exact: false }).waitFor();
    await b.goto(a.url());
    await b.locator("input").last().fill("QA · Minh");
    await btn(b, "Vào phòng");
    await btn(b, "Sẵn sàng");
    await btn(a, "Bắt đầu");
    for (const p of pages) await p.locator(".lottery").waitFor();
    await a.waitForTimeout(500);
    // One full call: the rhyme shows first, the number only when it is heard.
    await btn(a, "Rút số");
    await a.waitForFunction(
      () => document.querySelector(".drawStatus br"),
      null,
      { timeout: 4000 },
    );
    assert.equal((await a.locator(".lotoball").innerText()).trim(), "?");
    await a.screenshot({ path: "artifacts/loto-call.jpg" });
    await a
      .locator(".recent")
      .filter({ hasText: "1/90" })
      .waitFor({ timeout: 9000 });
    assert.match(await a.locator(".lotoball").innerText(), /\d/);
    // The rest checks the table, so skip the calls.
    for (const p of pages) await p.locator(".readOut").click();
    await b.locator(".recent").filter({ hasText: "1/90" }).waitFor();
    for (let i = 1; i < 4; i++) {
      await btn(a, "Rút số");
      await b
        .locator(".recent")
        .filter({ hasText: i + 1 + "/90" })
        .waitFor();
    }
    await a.waitForTimeout(700);
    for (const p of pages) {
      console.log(
        await p.evaluate(() => [
          innerWidth,
          innerHeight,
          document.body.scrollHeight,
        ]),
      );
      await p.screenshot({
        path: "artifacts/loto-" + (p === a ? "desk" : "phone") + ".jpg",
        fullPage: true,
      });
      assert.equal(await p.locator(".strip button").count(), 45);
    }
    const old = await b.locator(".strip button").allTextContents();
    const number = b.locator(".strip button:enabled").first();
    if (await number.count()) {
      await number.click();
      await b.locator(".strip [aria-pressed=true]").waitFor();
    }
    await b.reload();
    await b.locator(".lottery").waitFor();
    assert.deepEqual(old, await b.locator(".strip button").allTextContents());
    await b.locator(".recent").click();
    await b.locator(".numbers[open]").waitFor();
    await btn(b, "Đóng");
    for (const [width, height] of [
      [1366, 768],
      [1024, 600],
      [1194, 540],
      [960, 540],
      [390, 844],
      [1280, 720],
    ]) {
      await a.setViewportSize({ width, height });
      await a.waitForTimeout(350);
      assert(
        await a.evaluate(
          () =>
            document.body.scrollHeight <= innerHeight &&
            document.documentElement.scrollWidth <= innerWidth,
        ),
        `${width}x${height}`,
      );
    }

    for (let i = 4; i < 90; i++) {
      await a.waitForTimeout(85);
      if (!(await a.getByRole("button", { name: "Rút số" }).count())) break;
      await btn(a, "Rút số");
      await a
        .locator(".recent")
        .filter({ hasText: i + 1 + "/90" })
        .waitFor();
    }
    const winner = (await a
      .getByText("Vé bạn đã đủ hàng!", { exact: false })
      .count())
      ? a
      : b;
    await winner.getByText("Vé bạn đã đủ hàng!", { exact: false }).waitFor();
    const line = winner.locator(".strip:not(:has(button:disabled))").first();
    for (const cell of await line.locator("button").all())
      if ((await cell.getAttribute("aria-pressed")) === "false")
        await cell.click();
    await btn(winner, "Báo kinh");
    for (const p of pages) await p.locator(".winningLine").first().waitFor();
    await winner.locator(".reward").click();
    await winner.locator(".career").filter({ hasText: "1 ván" }).waitFor();
    console.log(await winner.locator(".career").innerText());
    await btn(winner, "Đóng");
    await btn(a, "Về phòng chờ");
    for (const p of pages) {
      await p.locator(".waiting").waitFor();
      await btn(p, "Rời phòng");
      await btn(p, "Rời phòng");
    }
    assert.deepEqual(errors, []);
    console.log("Loto UI passed");
  } finally {
    await browser.close();
  }
})();
