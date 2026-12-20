import { createRequire } from "node:module";
import assert from "node:assert/strict";
import path from "node:path";
import fs from "node:fs";
export async function review({
  origin,
  admin,
  user,
  application,
  complete,
  post,
  pdf,
}) {
  const root = process.env.VEY_REVIEW;
  const { chromium } = createRequire(path.join(root, "package.json"))(
    "playwright-core",
  );
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const p = await browser.newPage({
      viewport: { width: 1440, height: 900 },
      timezoneId: "Asia/Kolkata",
    });
    p.setDefaultTimeout(60000);
    const out = path.join(root, "workspace-after");
    fs.mkdirSync(out, { recursive: true });
    let errors = 0;
    p.on("console", (m) => {
      if (m.type() === "error") {
        errors++;
        console.log(
          "Review console",
          m
            .text()
            .split("\n")[0]
            .replace(/https?:\/\/\S+/g, "[url]")
            .slice(0, 115),
        );
      }
    });
    p.on("response", (r) => {
      if (r.url().includes("/api/resumes/compare") || r.status() >= 400)
        console.log("Review response", r.status(), new URL(r.url()).pathname);
    });
    p.on("pageerror", (e) => console.log("Review JS", e.message.slice(0, 100)));
    const record = async (name, interact) => {
      const { spawn } = await import("node:child_process");
      const { once } = await import("node:events");
      const cdp = await p.context().newCDPSession(p);
      const video = spawn(
        path.join(root, "node_modules/@ffmpeg-installer/win32-x64/ffmpeg.exe"),
        [
          "-loglevel",
          "error",
          "-f",
          "image2pipe",
          "-framerate",
          "8",
          "-vcodec",
          "mjpeg",
          "-i",
          "-",
          "-c:v",
          "libx264",
          "-preset",
          "veryfast",
          "-threads",
          "2",
          "-vf",
          "scale=1152:720",
          "-pix_fmt",
          "yuv420p",
          "-y",
          path.join(out, name + ".mp4"),
        ],
        { stdio: ["pipe", "ignore", "inherit"] },
      );
      let count = 0,
        frame;
      const timer = setInterval(() => {
        if (frame && !video.stdin.writableNeedDrain) {
          video.stdin.write(frame);
          count++;
        }
      }, 1000 / 8);
      cdp.on("Page.screencastFrame", ({ data, sessionId }) => {
        frame = Buffer.from(data, "base64");
        void cdp.send("Page.screencastFrameAck", { sessionId }).catch(() => {});
      });
      await cdp.send("Page.startScreencast", { format: "jpeg", quality: 88 });
      try {
        await interact();
      } finally {
        clearInterval(timer);
      }
      await p.waitForTimeout(400);
      await cdp.send("Page.stopScreencast");
      video.stdin.end();
      assert.equal((await once(video, "exit"))[0], 0);
      await cdp.detach();
      console.log("Review frames", name, count);
    };
    const go = async (route) => {
      await p.goto(origin + route, { timeout: 60000 });
      await p.waitForTimeout(1200);
    };
    const click = (name) => p.getByRole("button", { name }).first().click();
    const capture = async (label) => {
      console.log("Review", label);
      for (const dark of [false, true]) {
        await p.evaluate(
          (d) => document.documentElement.classList.toggle("dark", d),
          dark,
        );
        for (const width of [1440, 390, 360, 768, 1024, 1280, 1920]) {
          await p.setViewportSize({ width, height: 900 });
          await p.waitForTimeout(110);
          if (
            await p.evaluate(
              () => document.documentElement.scrollWidth > innerWidth + 1,
            )
          )
            console.log("Overflow", label, width, dark);
          if (width === (dark ? 390 : 1440) || width === 768)
            await p.screenshot({
              path: path.join(
                out,
                label +
                  "-" +
                  width +
                  (width === 768 ? (dark ? "-dark" : "-light") : "") +
                  ".png",
              ),
            });
        }
      }
      await p.setViewportSize({ width: 1440, height: 900 });
      await p.evaluate(() => document.documentElement.classList.remove("dark"));
    };
    await admin.cRMApplication.createMany({
      data: Array.from({ length: 105 }, (_, i) => ({
        userId: user.id,
        jobTitle:
          [
            "Frontend Engineer",
            "Senior Platform Developer",
            "Full Stack Developer",
          ][i % 3] +
          " · " +
          i,
        status: ["APPLIED", "NEW", "INTERVIEW", "SHORTLISTED"][i % 4],
        companyId: application.companyId,
        contactId: application.contactId,
      })),
    });
    await admin.cRMContact.createMany({
      data: Array.from({ length: 32 }, (_, i) => ({
        name: "Synthetic contact " + i,
        userId: user.id,
        companyId: application.companyId,
      })),
    });
    await admin.cRMFollowUp.createMany({
      data: Array.from({ length: 30 }, (_, i) => ({
        title: "Prepare for conversation " + i,
        userId: user.id,
        applicationId: application.id,
        dueDate: new Date(Date.now() + i * 86400000),
      })),
    });
    if (process.env.VEY_FIXES === "1") {
      const { checkFixes } = await import("./review-fixes.mjs");
      await checkFixes({ p, admin, user, application, go, root });
      console.log("Review console errors", errors);
      return;
    }
    await go("/");
    await capture("landing");
    await p.locator(".lesson-inner").scrollIntoViewIfNeeded();
    const lessons = p.locator(".choices button");
    assert.equal(await lessons.count(), 4);
    await record("tour", async () => {
      for (let i = 0; i < 4; i++) {
        await lessons.nth(i).press("Enter");
        await p.waitForTimeout(580);
      }
    });
    assert.equal(await lessons.last().getAttribute("aria-pressed"), "true");
    await p.locator("video").scrollIntoViewIfNeeded();
    await p.locator("video").evaluate(async (v) => {
      await v.play();
      v.pause();
      v.currentTime = 0;
      await v.play();
      v.pause();
    });
    await go("/auth/register");
    const auth = async () => {
      await p.fill("#email", "review@example.test");
      await p.fill("#password", "fictional-browser-password");
      await p.press("#password", "Enter");
    };
    await auth();
    await p.getByText("Verify account locally").click();
    await p.waitForURL("**/auth/reset**");
    await p
      .getByText("Use at least 12 characters to secure your account.")
      .waitFor();
    await p.waitForTimeout(1500);
    await p.fill("#password", "fictional-browser-password");
    await p.press("#password", "Enter");
    await p.waitForURL("**/auth/login");
    await p.waitForTimeout(600);
    await auth();
    await p.waitForURL("**/today");
    await p.locator(".guide").waitFor();
    await capture("welcome");
    await p.setViewportSize({ width: 390, height: 844 });
    await p.getByRole("button", { name: "Open navigation" }).press("Enter");
    await p.getByRole("dialog").waitFor();
    await p.waitForTimeout(350);
    await p.keyboard.press("Escape");
    await p.getByRole("dialog").waitFor({ state: "hidden" });
    await p.setViewportSize({ width: 1440, height: 900 });
    await click("Skip for now");
    await click("Show setup guide");
    await p.locator(".fold").press("Enter");
    await p.locator(".compact").waitFor();
    await p.locator(".fold").press("Enter");
    await go("/profile");
    await p.fill("#name", "Avery Example");
    await p.fill("#skills", "TypeScript, PostgreSQL");
    await click("Save Profile");
    await p.getByText("Edit profile").waitFor();
    await p.reload();
    await p.getByText("Avery Example", { exact: false }).first().waitFor();
    await go("/resumes");
    for (let i = 0; i < 3; i++) {
      await p.fill(
        "#name",
        "Resume version " +
          i +
          " — Full Stack Web Development portfolio for enterprise applications",
      );
      await p.setInputFiles("#file", {
        name: "sample.pdf",
        mimeType: "application/pdf",
        buffer: Buffer.from(
          pdf(
            i === 1
              ? "Backend Engineer using Java Spring and SQL databases"
              : "TypeScript Engineer building web services in Node.js",
          ),
          "binary",
        ),
      });
      if (i === 0)
        await p.locator(".dropzone").evaluate((zone) => {
          const transfer = new DataTransfer();
          transfer.items.add(zone.querySelector("#file").files[0]);
          zone.dispatchEvent(
            new DragEvent("drop", {
              bubbles: true,
              cancelable: true,
              dataTransfer: transfer,
            }),
          );
        });
      await p.locator("form button[type=submit]").click();
      await p
        .getByText("Resume version " + i, { exact: false })
        .first()
        .waitFor();
    }
    await capture("documents");
    await click("Preview");
    await p.locator(".resume-preview canvas:visible").waitFor();
    await click("Extracted text");
    await p.locator(".peek p.whitespace-pre-wrap").first().waitFor();
    await p.keyboard.press("Escape");
    await click("Rename");
    await p.locator(".peek input").fill("Review copy");
    await click("Save name");
    await p.getByText("Review copy", { exact: true }).first().waitFor();
    await p.reload();
    await p.getByText("Review copy", { exact: true }).first().waitFor();
    console.log("Review rename persisted");
    await go("/opportunity");
    await p.fill("textarea[aria-label='Job post']", post);
    await record("opportunity", async () => {
      await click("Review job details");
      await click("Choose resume");
      await click("Compare resumes");
      await p.locator(".rank").first().waitFor();
      await p.locator(".rank summary").first().click();
      await p.waitForTimeout(500);
    });
    await capture("comparison");
    await click("Analyze fit and draft outreach");
    await p
      .getByText("Review outreach", { exact: false })
      .first()
      .waitFor({ timeout: 45000 });
    await click("Track opportunity");
    await p.getByText("Tracked", { exact: true }).first().waitFor();
    await go("/crm");
    await p.locator(".entry").first().waitFor();
    await capture("single");
    await p.context().clearCookies();
    await go("/auth/login");
    await p.fill("#email", "first@example.test");
    await p.fill("#password", "fixture-password-for-tests");
    await p.press("#password", "Enter");
    await p.waitForURL("**/today");
    await p.waitForTimeout(1600);
    await capture("home");
    for (const route of [
      "crm",
      "crm/companies",
      "crm/contacts",
      "crm/follow-ups",
      "crm/" + application.id,
      "analytics",
      "resumes",
      "profile",
      "history",
      "settings",
      "feedback",
      "account",
      "demo",
    ]) {
      await go("/" + route);
      await capture(
        route.includes(application.id) ? "detail" : route.split("/").pop(),
      );
      if (route.endsWith(application.id)) {
        await click("Schedule a follow-up");
        await p.getByLabel("Follow-up title").fill("Boundary check");
        await p.getByLabel("Due date and time, local").fill("2030-06-02T00:15");
        await click("Add follow-up");
        await p.getByText("Follow-up added.", { exact: true }).waitFor();
        const f = await admin.cRMFollowUp.findFirstOrThrow({
          where: { title: "Boundary check" },
        });
        assert.equal(f.dueDate.toISOString(), "2030-06-01T18:45:00.000Z");
        console.log("Review midnight UTC check passed");
      }
      if (route === "crm") {
        await p.locator(".entry").first().waitFor();
        await click("Next");
        await p.getByText("Page 2", { exact: true }).waitFor();
        let searches = 0;
        p.on("request", (r) => {
          if (
            new URL(r.url()).pathname === "/api/crm" &&
            new URL(r.url()).searchParams.get("q")
          )
            searches++;
        });
        await p
          .locator("input[type=search]")
          .pressSequentially("Platform Developer", { delay: 50 });
        await p.waitForTimeout(700);
        console.log("Review search calls", searches);
        await p.getByLabel("Sort applications").selectOption("score");
        await p.locator(".entry").first().waitFor();
      }
    }
    await go("/opportunity?outreach=" + complete.outreachId);
    await p.getByText("Review outreach", { exact: false }).first().waitFor();
    await capture("match");
    await click(/Review outreach/);
    await capture("editor");
    await p.fill("#field-body-", "Synthetic message saved from the editor.");
    await click("Save edits");
    await p.getByText("Drafts saved to outreach history.").waitFor();
    await p.reload();
    await click(/Review outreach/);
    assert.equal(
      await p.inputValue("#field-body-"),
      "Synthetic message saved from the editor.",
    );

    await go("/today");
    await record("workspace", async () => {
      const pause = () => p.waitForTimeout(1700);
      await pause();
      await p.locator(".fold").press("Enter");
      await pause();
      await p.screenshot({ path: path.join(out, "compact-1440.png") });
      await p.locator(".fold").press("Enter");
      await go("/crm");
      await pause();
      await p.locator(".jobs button").first().press("Enter");
      await p.locator(".peek").waitFor();
      await pause();
      await p.screenshot({ path: path.join(out, "drawer-1440.png") });
      await p.keyboard.press("Escape");
      await go("/crm/" + application.id);
      await pause();
      for (const route of [
        "crm/follow-ups",
        "crm/companies",
        "crm/contacts",
        "history",
        "profile",
        "resumes",
        "opportunity",
      ]) {
        await go("/" + route);
        await pause();
      }
      await go("/opportunity?outreach=" + complete.outreachId);
      await pause();
      await click(/Review outreach/);
      await pause();
      for (const tab of ["LinkedIn DM", "Connection request", "Follow-up"]) {
        const btn = p
          .locator(".steps")
          .getByRole("button", { name: tab, exact: true });
        if ((await btn.count()) && (await btn.first().isEnabled())) {
          await btn.first().click();
          await pause();
          console.log("Review draft", tab);
        }
      }
      await go("/analytics");
      await pause();
      await p.locator(".theme-key").click();
      await pause();
      for (const route of ["account", "settings", "feedback", "today"]) {
        await go("/" + route);
        await pause();
      }
    });
    console.log("Review console errors", errors);
    console.log("Browser passed");
  } catch (e) {
    await browser
      .contexts()[0]
      .pages()[0]
      .screenshot({ path: path.join(root, "failed.png") });
    throw e;
  } finally {
    await browser.close();
  }
}
