// Run after next build. Only the files packaged for the upload parser are visible.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import ts from "typescript";
const trace = path.resolve(".next/server/app/api/resumes/route.js.nft.json");
const { files } = JSON.parse(fs.readFileSync(trace, "utf8"));
const root = fs.mkdtempSync(path.join(os.tmpdir(), "veyrpath-pdf-trace-"));
try {
  for (const name of files) {
    const source = path.resolve(path.dirname(trace), name);
    const relative = path.relative(process.cwd(), source).replaceAll("\\", "/");
    if (
      !/^node_modules\/(pdf-parse|@napi-rs\/canvas[^/]*|pdfjs-dist)\//.test(
        relative,
      )
    )
      continue;
    const target = path.join(root, relative);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.copyFileSync(source, target);
  }
  const source = fs.readFileSync("src/lib/security/resume-pdf.ts", "utf8");
  fs.writeFileSync(
    path.join(root, "parser.cjs"),
    ts.transpile(source, {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.CommonJS,
      esModuleInterop: true,
    }),
  );
  const fixture = fs.readFileSync("scripts/test-workspace.mjs", "utf8");
  const pdf = fixture.slice(
    fixture.indexOf("function pdf("),
    fixture.indexOf("function session()"),
  );
  assert.ok(pdf.startsWith("function pdf("));
  const program =
    pdf +
    String.raw`
const assert=require("node:assert/strict")
const {parseResume}=require("./parser.cjs")
;(async()=>{
 const entry=require.resolve("pdf-parse")
 assert.ok(require("@napi-rs/canvas").createCanvas,"native canvas")
 assert.ok(entry.startsWith(process.cwd()),"entry")
 const marker="Trace test only"
 assert.ok((await parseResume(Buffer.from(pdf(marker))))?.includes(marker),"marker")
 assert.equal(await parseResume(Buffer.from("%PDF-1.7\nnot a document")),null,"invalid")
 assert.equal(await parseResume(Buffer.from(pdf("X".repeat(50)+(") Tj ET BT /F1 12 Tf 36 740 Td ("+"X".repeat(50)).repeat(850)))),null,"length")
})().catch(e=>{console.error(e.code||e.name,e.message?.split('\n')[0]?.slice(0,32));process.exitCode=1})
`;
  const result = spawnSync(process.execPath, ["-e", program], {
    cwd: root,
    encoding: "utf8",
    timeout: 45000,
    env: {
      SystemRoot: process.env.SystemRoot,
      PATH: process.env.PATH,
      NODE_ENV: "production",
    },
  });
  assert.equal(result.status, 0, result.stderr);
  console.log(
    "Traced PDF subprocess passed on",
    process.platform,
    process.arch,
  );
} finally {
  fs.rmSync(root, { recursive: true, force: true });
}
