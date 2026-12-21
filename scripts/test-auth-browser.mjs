import { createRequire } from "node:module";
import path from "node:path";
import assert from "node:assert/strict";
const req = createRequire(path.join(process.env.VEY_REVIEW, "package.json"));
const { chromium } = req("playwright-core");
export async function run(origin, expireCooldown) {
  const browser = await chromium.launch({
    channel: "chrome",
    headless: true,
    args: ["--disable-background-networking"],
  });
  try {
    const p = await browser.newPage({ reducedMotion: "reduce" });
    await p.route("**/*", (r) =>
      r
        .request()
        .url()
        .startsWith(origin + "/")
        ? r.continue()
        : r.abort(),
    );
    const errors = [];
    p.on("pageerror", () => errors.push("page"));
    p.on("console", (m) => {
      if (
        m.type() === "error" &&
        !m.text().includes("410") &&
        !m.text().includes("400 (Bad Request)")
      )
        errors.push("console");
    });
    let theme = "light";
    async function shot(id) {
      await p.evaluate(() => document.fonts.ready);
      await p.waitForTimeout(260);
      for (const [width, height] of [
        [1440, 900],
        [390, 844],
        [320, 720],
        [768, 1024],
      ]) {
        await p.setViewportSize({ width, height });
        await p.waitForTimeout(80);
        if (
          await p.evaluate(
            () => document.documentElement.scrollWidth > innerWidth,
          )
        )
          throw Error("overflow " + id + width);
        if (width === 1440 || width === 390) {
          await p.evaluate(() => scrollTo(0, 0));
          await p.screenshot({
            path: "review/auth/" + theme + "-" + id + "-" + width + ".png",
            fullPage: true,
          });
          if (!(await p.evaluate(() => !!window.axe)))
            await p.addScriptTag({ path: req.resolve("axe-core/axe.min.js") });
          const issues = await p.evaluate(async () =>
            (
              await window.axe.run({
                runOnly: ["wcag2a", "wcag2aa", "wcag21aa"],
              })
            ).violations.map((v) => [v.id, v.nodes.map((n) => n.target)]),
          );
          if (issues.length)
            throw Error(JSON.stringify({ theme, id, width, issues }));
        }
      }
      console.log("capture", id, theme);
    }
    for (theme of ["light", "dark"]) {
      const email = theme + "@example.test";
      const pass = "Synthetic-$9-Flower";
      const go = async (mode) => {
        await p.goto(origin + "/auth/" + mode);
        await p.locator(".vp-page").waitFor();
        await p.waitForTimeout(450);
      };
      await go("login");
      if (theme === "dark") {
        await p.locator(".theme-key").click();
        await p.waitForSelector("html.dark", { state: "attached" });
      }
      await shot("login");
      await p.locator("#email").focus();
      await p.keyboard.press("Tab");
      assert.equal(
        await p.evaluate(() => document.activeElement.pathname),
        "/auth/recover",
      );
      await go("register");
      await shot("register");
      await p.fill("#email", email);
      await p.press("#email", "Enter");
      await p.getByText("Use local code").waitFor();
      await shot("inbox");
      await p.getByText("Use local code").click();
      await p.locator("#password").waitFor();
      await shot("create");
      await p.fill("#password", pass);
      await p.press("#password", "Enter");
      await p.getByText("Set up my workspace").waitFor();
      await shot("active");
      await p.getByText("Set up my workspace").click();
      await p.waitForURL("**/today");
      await p.locator(".guide").waitFor();
      await p.evaluate(() => fetch("/api/account/logout", { method: "POST" }));
      await go("verify");
      await shot("verify");
      await p.fill("#email", email);
      await p.fill("#code", "012");
      await p.press("#code", "Enter");
      await p.locator("#otp-error").waitFor();
      await p.locator("#code").evaluate((el) => {
        const d = new DataTransfer();
        d.setData("text/plain", "012 345");
        el.dispatchEvent(
          new ClipboardEvent("paste", {
            clipboardData: d,
            bubbles: true,
            cancelable: true,
          }),
        );
      });
      assert.equal(await p.inputValue("#code"), "012345");
      await p.waitForFunction(()=>document.getElementById("code").selectionStart===6);await p.press("#code", "ArrowLeft");
      assert.equal(
        await p.locator("#code").evaluate((el) => el.selectionStart),
        5,
      );
      await p.press("#code", "Enter");
      await p.locator("#otp-error").waitFor();
      await p.goto(origin + "/auth/reset#token=retired");
      await p.getByRole("link", { name: "Request a new code" }).waitFor();
      await shot("expired");
      await expireCooldown(email);await go("recover");
      await shot("recover");
      await p.fill("#email", email);
      await p.press("#email", "Enter");
      await p.getByText("Use local code").click();
      await p.locator("#password").waitFor();
      await shot("reset");
      await p.fill("#password", pass + "N");
      await p.press("#password", "Enter");
      await p.locator("h1 em").filter({ hasText: "updated." }).waitFor();
      await shot("done");
      await go("login");
      await p.fill("#email", email);
      await p.fill("#password", pass + "N");
      await p.press("#password", "Enter");
      await p.waitForURL("**/today");
      await p.locator(".guide").waitFor();
      await p.evaluate(() => fetch("/api/account/logout", { method: "POST" }));
    }
    console.log("browser errors", errors);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
}
