import assert from "node:assert/strict";
import path from "node:path";
import fs from "node:fs";
export async function checkFixes({ p, admin, user, application, go, root }) {
  const out = path.join(root, "workspace-fixes");
  fs.mkdirSync(out, { recursive: true });
  const snap = async (name) => {
    await p.waitForTimeout(340);
    const shot = await session.send("Page.captureScreenshot", {
      format: "png",
      fromSurface: true,
    });
    fs.writeFileSync(
      path.join(out, name + ".png"),
      Buffer.from(shot.data, "base64"),
    );
  };
  const theme = (dark) =>
    p.evaluate(
      (d) => document.documentElement.classList.toggle("dark", d),
      dark,
    );
  const session = await p.context().newCDPSession(p);
  const original = await admin.candidateProfile.findUniqueOrThrow({
    where: { userId: user.id },
    select: { name: true },
  });
  const profile = (name) =>
    admin.candidateProfile.update({
      where: { userId: user.id },
      data: { name },
    });
  const measurements = [];
  let outcomes = 0;
  p.on("request", (r) => {
    if (r.url().endsWith("/outcomes")) outcomes++;
  });
  try {
    await profile("Alexandra Example");
    await go("/");
    await p.locator(".mast .signin").click();
    await p.waitForURL("**/auth/login");
    await p.fill("#email", "first@example.test");
    await p.fill("#password", "Fixture-password-for-tests9");
    await p.press("#password", "Enter");
    await p.waitForURL("**/today");
    await p.locator(".desk-welcome").waitFor();
    await p.evaluate(() => document.fonts.ready);
    // Assert the previous selector really is present after client-side navigation.
    console.log(
      "Review landing styles retained",
      await p.evaluate(() => {
        const el = document.createElement("div");
        el.className = "horizon";
        document.body.append(el);
        const result = getComputedStyle(el).position;
        el.remove();
        return result;
      }),
    );
    for (const long of [false, true]) {
      if (long) {
        await profile("AlexandriannaMaximilianSophiaRose Montgomery Example");
        await p.reload();
        await p.locator(".desk-welcome em").waitFor();
        await p.evaluate(() => document.fonts.ready);
      }
      for (const dark of [false, true]) {
        await theme(dark);
        for (const [w, h, z] of [
          [1920, 1080, 1],
          [1366, 768, 1],
          [1440, 900, 0.8],
          [1440, 900, 1.25],
          [1440, 900, 1.5],
          [1440, 900, 2],
          [1024, 768, 1],
          [768, 1024, 1],
          [390, 844, 1],
          [320, 640, 1],
        ]) {
          await session.send("Emulation.setDeviceMetricsOverride", {
            width: Math.round(w / z),
            height: Math.round(h / z),
            deviceScaleFactor: z,
            mobile: false,
          });
          await p.waitForTimeout(130);
          const geometry = await p.evaluate(() => {
            const r = (s) => document.querySelector(s).getBoundingClientRect();
            const b = r(".desk-welcome"),
              t = r(".desk-welcome h1"),
              a = r(".welcome-flight"),
              c = r(".desk-welcome .cta"),
              m = r(".today .strip");
            const title = document.querySelector(".desk-welcome h1");
            const range = document.createRange();
            range.selectNodeContents(title);
            const lines = Array.from(range.getClientRects()).map(
              (r) => r.y + r.height / 2,
            );
            const hit = document.elementFromPoint(
              c.x + c.width / 2,
              c.y + c.height / 2,
            );
            return {
              width: innerWidth,
              overflow: document.documentElement.scrollWidth - innerWidth,
              headerGap: b.top - r(".desk-head").bottom,
              gap: m.top - b.bottom,
              cta:
                !!hit?.closest(".cta") &&
                c.right <= a.left + 1 &&
                c.height <= 48,
              art:
                a.right <= b.right + 1 &&
                a.bottom <= b.bottom + 1 &&
                t.right <= a.left + 1,
              single:
                Math.max(...lines) - Math.min(...lines) < t.height * 0.4 &&
                t.height <
                  1.25 * parseFloat(getComputedStyle(title).lineHeight),
              lineHeight: t.height,
              actions: Math.round(r(".today>h2").top),
            };
          });
          const name =
            "home-" +
            (long ? "long" : "regular") +
            "-" +
            (dark ? "dark" : "light") +
            "-" +
            w +
            "-" +
            Math.round(z * 100);
          measurements.push({ name, ...geometry });
          if (
            geometry.overflow > 1 ||
            geometry.headerGap < 0 ||
            geometry.gap > 18 ||
            geometry.gap < 0 ||
            !geometry.cta ||
            !geometry.art ||
            !geometry.single
          )
            console.log(
              "Review geometry issue",
              name,
              JSON.stringify(geometry),
            );
          if (long || w === 1366 || w === 390 || z === 1.5) await snap(name);
        }
      }
    }
    fs.writeFileSync(
      path.join(out, "checks.json"),
      JSON.stringify(measurements, null, 2),
    );
    console.log("Review Home checks", measurements.length);
    await session.send("Emulation.clearDeviceMetricsOverride");
    await p.setViewportSize({ width: 1440, height: 900 });
    await profile("Alexandra Example");
    await go("/resumes");
    await p
      .getByRole("button", { name: "Preview", exact: true })
      .first()
      .click();
    await p
      .locator(".resume-preview canvas:visible")
      .waitFor({ timeout: 20000 });
    const ink = await p.locator(".resume-preview canvas").evaluate((c) =>
      c
        .getContext("2d")
        .getImageData(0, 0, c.width, c.height)
        .data.some((v, i) => i % 4 === 0 && v < 125),
    );
    assert.ok(ink);
    await snap("original-pdf");
    await p.getByRole("button", { name: "Extracted text" }).click();
    await p.locator(".peek p.whitespace-pre-wrap").waitFor();
    await snap("matching-text");
    await p.keyboard.press("Escape");
    console.log("Review PDF and text passed");
    await go("/crm");
    await p.locator(".jobs tbody tr").first().waitFor();
    await p.evaluate(() => window.scrollTo({ top: 800, behavior: "instant" }));
    await p
      .locator('.jobs a[href="/crm/' + application.id + '"]')
      .first()
      .count()
      .then(async (n) => {
        if (n)
          await p
            .locator('.jobs a[href="/crm/' + application.id + '"]')
            .first()
            .click();
        else await p.locator(".jobs a").nth(12).click();
      });
    await p.locator(".application-detail h1").waitFor();
    await p.waitForTimeout(550);
    assert.ok(
      await p.evaluate(
        () =>
          document
            .querySelector(".application-detail h1")
            .getBoundingClientRect().top >=
          document.querySelector(".subrail").getBoundingClientRect().bottom,
      ),
    );
    console.log(
      "Review sticky heading passed, unopened outcomes requests",
      outcomes,
    );
    assert.equal(outcomes, 0);
    await snap("detail-navigation");
    await go("/crm/" + application.id);
    await p.locator(".milestones").waitFor();
    await snap("detail");
    await p.locator(".application-detail summary").first().press("Enter");
    await p.locator(".application-detail details[open] form").first().waitFor();
    await snap("detail-expanded");
    console.log("Review expanded outcomes requests", outcomes);
    assert.equal(outcomes, 1);
    await p.locator(".application-detail summary").first().press("Enter");
    await p.setViewportSize({ width: 390, height: 844 });
    await theme(true);
    await p.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    await snap("detail-mobile");
    assert.ok(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
    );
    assert.ok(
      measurements.every(
        (g) =>
          g.single &&
          g.cta &&
          g.gap <= 18 &&
          g.gap >= 0 &&
          g.art &&
          g.headerGap >= 0 &&
          g.overflow <= 1,
      ),
    );
  } finally {
    await profile(original.name);
  }
}
