import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import path from "node:path";

const requireFromProject = createRequire(
  path.join(process.cwd(), "package.json"),
);
export const maxPdfBytes = (process.env.VERCEL ? 4 : 5) * 1024 * 1024;

export class PdfUnavailable extends Error {
  constructor(
    readonly stage: "resolve" | "spawn" | "load" | "timeout" | "exit",
  ) {
    super("PDF service unavailable");
  }
}

export async function parseResume(data: Uint8Array) {
  let entry: string;
  try {
    entry = requireFromProject.resolve("pdf-parse");
  } catch {
    throw new PdfUnavailable("resolve");
  }
  const program = `
    let PDFParse;
    try { ({ PDFParse } = require(process.argv[1])); } catch { process.exit(70); }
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
  return new Promise<string | null>((resolve, reject) => {
    const child = spawn(
      process.execPath,
      ["--max-old-space-size=128", "-e", program, entry],
      {
        stdio: ["pipe", "pipe", "ignore"],
        windowsHide: true,
        env: {
          NODE_ENV: "production",
          SystemRoot: process.env.SystemRoot,
          PATH: process.env.PATH,
        },
      },
    );
    const chunks: Buffer[] = [];
    let length = 0;
    const timer = setTimeout(() => {
      child.kill();
      reject(new PdfUnavailable("timeout"));
    }, 10000);
    child.stdout.on("data", (chunk: Buffer) => {
      length += chunk.length;
      if (length > 160000) child.kill();
      else chunks.push(chunk);
    });
    child.stdin.on("error", () => {});
    child.once("error", () => {
      clearTimeout(timer);
      reject(new PdfUnavailable("spawn"));
    });
    child.once("close", (code) => {
      clearTimeout(timer);
      if (length > 160000 || code === 1) return resolve(null);
      if (code !== 0)
        return reject(new PdfUnavailable(code === 70 ? "load" : "exit"));
      try {
        const parsed: unknown = JSON.parse(
          Buffer.concat(chunks).toString("utf8"),
        );
        resolve(typeof parsed === "string" ? parsed : null);
      } catch {
        resolve(null);
      }
    });
    child.stdin.end(data);
  });
}
