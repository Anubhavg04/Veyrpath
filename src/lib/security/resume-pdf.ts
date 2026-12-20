import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import path from "node:path";

const requireFromProject = createRequire(path.join(process.cwd(), "package.json"));
export const maxPdfBytes = (process.env.VERCEL ? 4 : 5) * 1024 * 1024;

export async function parseResume(data: Uint8Array) {
  const program = `
    const { PDFParse } = require(process.argv[1]);
    const chunks = [];
    process.stdin.on("data", chunk => chunks.push(chunk));
    process.stdin.on("end", async () => {
      let parser;
      try {
        parser = new PDFParse({ data: Buffer.concat(chunks), isEvalSupported: false, verbosity: 0 });
        const info = await parser.getInfo();
        if (info.total > 15) return;
        const result = await parser.getText();
        const text = result.text.trim();
        if (text && text.length <= 40000) process.stdout.write(JSON.stringify(text));
      } catch { process.exitCode = 1; }
      finally { if (parser) await parser.destroy(); }
    });
  `;
  return new Promise<string | null>((resolve) => {
    const child = spawn(process.execPath, ["--max-old-space-size=128", "-e", program,
      requireFromProject.resolve("pdf-parse")], {
      stdio: ["pipe", "pipe", "ignore"], windowsHide: true,
      env: { NODE_ENV: "production", SystemRoot: process.env.SystemRoot, PATH: process.env.PATH },
    });
    const chunks: Buffer[] = [];
    let length = 0;
    const timer = setTimeout(() => { child.kill(); resolve(null); }, 10000);
    child.stdout.on("data", (chunk: Buffer) => {
      length += chunk.length;
      if (length > 160000) child.kill();
      else chunks.push(chunk);
    });
    child.stdin.on("error", () => {});
    child.once("error", () => { clearTimeout(timer); resolve(null); });
    child.once("close", (code) => {
      clearTimeout(timer);
      if (code !== 0) return resolve(null);
      try {
        const parsed: unknown = JSON.parse(Buffer.concat(chunks).toString("utf8"));
        resolve(typeof parsed === "string" ? parsed : null);
      } catch { resolve(null); }
    });
    child.stdin.end(data);
  });
}
