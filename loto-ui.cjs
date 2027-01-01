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
    await b.goto(a.url());
    await b.locator("input").last().fill("QA · Minh");
    await btn(b, "Vào phòng");
    await btn(b, "2 tờ");
    await a.getByText("2 tờ · 0 điểm", { exact: false }).waitFor();
    await btn(b, "Sẵn sàng");
    await btn(a, "Bắt đầu");
    for (const p of pages) await p.locator(".lottery").waitFor();
    await a.waitForTimeout(500);
    const sheets = (p) => p.locator(".sheet").count();
    assert.deepEqual([await sheets(a), await sheets(b)], [1, 2]);
    // One full call: the opener, the rhyme, then the number. A muted phone
    // shows the number at the same moment as a device with sound.
    await b.locator(".readOut").click();
    await btn(a, "Rút số");
    for (const p of pages)
      await p
        .locator(".drawStatus")
        .filter({ hasText: /số gì (ra|đây)!/ })
        .waitFor({ timeout: 2500 });
    for (const p of pages)
      await p.locator(".drawStatus br").waitFor({ state: "attached" });
    assert.equal((await a.locator(".lotoball").innerText()).trim(), "?");
    await a.screenshot({ path: "artifacts/loto-call.jpg" });
    const heard = await Promise.all(
      pages.map(async (p) => {
        await p.locator(".recent").filter({ hasText: "1/90" }).waitFor();
        return Date.now();
      }),
    );
    console.log("Reveal gap ms", heard[0] - heard[1]);
    // Loading a clip may hold back the device with sound for a moment.
    assert(Math.abs(heard[0] - heard[1]) < 2000);
    assert.match(await a.locator(".lotoball").innerText(), /\d/);
    // Nothing on the ticket may point at a called number.
    for (const p of pages) {
      assert.equal(await p.locator(".strip .lit").count(), 0);
      assert.equal(await p.locator(".strip button:disabled").count(), 0);
    }
    // A new draw replaces the call of the one before, which shows at once.
    for (let i = 1; i < 4; i++) {
      await btn(a, "Rút số");
      // A second press before the answer arrives would be refused.
      await a.waitForTimeout(300);
      for (const p of pages)
        await p
          .locator(".recent")
          .filter({ hasText: i + "/90" })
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
      assert.equal(await p.locator(".strip button").count(), p === a ? 45 : 90);
    }
    const old = await b.locator(".strip button").allTextContents();
    const number = b.locator(".strip button").first();
    await number.click();
    await b.locator(".strip [aria-pressed=true]").waitFor();
    await b.reload();
    await b.locator(".lottery").waitFor();
    assert.deepEqual(old, await b.locator(".strip button").allTextContents());
    await b.locator(".strip [aria-pressed=true]").waitFor();
    await number.click();
    await b
      .locator(".strip [aria-pressed=true]")
      .waitFor({ state: "detached" });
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

    const calledOn = async (p) =>
      (await p.locator(".numbers p").textContent()).split(" · ").map(Number);
    // Strips as lists of numbers, in reading order.
    const rows = (p) =>
      p
        .locator(".strip")
        .evaluateAll((v) =>
          v.map((s) =>
            [...s.querySelectorAll("button")].map((b) => Number(b.textContent)),
          ),
        );
    const fill = async (p, i) => {
      for (const cell of await p
        .locator(".strip")
        .nth(i)
        .locator("button")
        .all())
        if ((await cell.getAttribute("aria-pressed")) === "false")
          await cell.click();
      await p.locator(".strip.bingo").first().waitFor();
    };
    // A row with an uncalled number is a wrong claim and locks the button.
    {
      const called = await calledOn(a);
      const list = await rows(a);
      const i = list.findIndex((row) => row.some((n) => !called.includes(n)));
      await fill(a, i);
      await btn(a, "Kinh!");
      for (const p of pages)
        await p.getByText("QA · Huy kinh hụt!", { exact: false }).waitFor();
      await a.getByText("Chờ thêm 3 số", { exact: false }).waitFor();
      assert(await a.getByRole("button", { name: "Kinh!" }).isDisabled());
      for (const cell of await a
        .locator(".strip")
        .nth(i)
        .locator("button")
        .all())
        await cell.click();
    }
    let winner,
      line = -1;
    for (let i = 4; i < 90 && !winner; i++) {
      await btn(a, "Rút số");
      // A second press before the answer arrives would be refused.
      await a.waitForTimeout(300);
      for (const p of pages)
        await p
          .locator(".recent")
          .filter({ hasText: i + "/90" })
          .waitFor();
      const called = await calledOn(b);
      for (const p of pages) {
        line = (await rows(p)).findIndex((row) =>
          row.every((n) => called.includes(n)),
        );
        if (line >= 0) {
          winner = p;
          break;
        }
      }
    }
    await fill(winner, line);
    await btn(winner, "Kinh!");
    for (const p of pages) await p.locator(".winningLine").first().waitFor();
    await winner.locator(".reward").click();
    await winner.locator(".career").filter({ hasText: "1 ván" }).waitFor();
    console.log(await winner.locator(".career").innerText());
    await btn(winner, "Đóng");
    await btn(a, "Về phòng chờ");
    for (const p of pages) await p.locator(".waiting").waitFor();
    // Plain reading with the machine pointing out numbers.
    // Each setting must come back from the server before the next one.
    await a.locator(".modePick button").nth(1).click();
    await a
      .locator(".modePick button[aria-pressed=true]")
      .filter({ hasText: "Đọc số" })
      .waitFor();
    await a.locator(".waiting select").first().selectOption("machine");
    await a.locator(".waiting select").nth(1).selectOption("3");
    await a.waitForFunction(
      () => document.querySelectorAll(".waiting select")[1].value === "3",
    );
    await a.locator(".waiting input[type=checkbox]").click();
    await b.getByText("Số đã gọi sáng lên", { exact: false }).waitFor();
    await btn(b, "3 tờ");
    await a.getByText("3 tờ", { exact: false }).first().waitFor();
    await btn(b, "Sẵn sàng");
    await btn(a, "Bắt đầu");
    await b.locator(".strip .lit").first().click({ timeout: 25000 });
    await b.locator(".strip [aria-pressed=true]").waitFor();
    assert.equal(await sheets(b), 3);
    for (const p of pages) {
      await btn(p, "Rời phòng");
      await btn(p, "Rời phòng");
    }
    assert.deepEqual(errors, []);
    console.log("Loto UI passed");
  } finally {
    await browser.close();
  }
})();
