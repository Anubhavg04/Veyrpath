import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { createServer } from "node:http";
import { spawn, spawnSync } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import { PrismaClient } from "@prisma/client";

const neon = process.env.JOBPILOT_TEST_NEON === "1";
const testRuntime = new URL(process.env.DATABASE_URL);
const testMigrator = new URL(process.env.DIRECT_URL);
assert.equal(testRuntime.pathname,testMigrator.pathname);
if (neon) {
  assert.match(testMigrator.hostname,/\.neon\.tech$/);
  assert.equal(testRuntime.hostname.replace("-pooler.", "."),testMigrator.hostname);
  assert.match(testRuntime.pathname,/^\/jobpilot_verify_[0-9a-f]{12}$/);
} else {
  assert.equal(testRuntime.hostname,"127.0.0.1");
  assert.equal(testMigrator.hostname,"127.0.0.1");
  assert.equal(testRuntime.pathname,"/jobpilot_workspace_test");
  assert.equal(testMigrator.username,"jobpilot_admin");
}
assert.equal(testRuntime.username,"jobpilot_app");
const admin = new PrismaClient({ datasourceUrl: process.env.DIRECT_URL });
const port = Number(process.env.JOBPILOT_TEST_PORT ?? 43179);
assert.ok(Number.isInteger(port) && port >= 43179 && port <= 43189);
const origin = `http://127.0.0.1:${port}`;

function prisma(...options) {
  const result = spawnSync(process.execPath, ["node_modules/prisma/build/index.js", ...options],
    { env: { ...process.env, DATABASE_URL: process.env.DIRECT_URL }, ...(neon ? { encoding: "utf8" } : { stdio: "inherit" }) });
  if (neon) console.log("Neon fixture Prisma " + options.slice(0,2).join(" ") + " exit " + result.status);
  assert.equal(result.status, 0, `Prisma ${options[0]} failed.`);
}

const jobFields = {
  recruiterName: "Riya", recruiterDesignation: null, recruiterEmail: "incorrect@example.test",
  company: "Fixture Studio", jobTitle: "Junior Engineer", experienceRequirement: "0-1 years",
  location: "Remote", workMode: "Remote", joiningRequirement: null, requiredSkills: "TypeScript",
  preferredSkills: null, educationRequirement: null, jobDescription: "Build TypeScript interfaces",
  applicationInstruction: null, linkedinUrl: null, otherRequirements: null,
};

const calls = { extract: 0, match: 0, draft: 0, gmail: 0, revoke: 0 };
let failOneMatch = true;
let failAfterGmailWrite = true;
let savedMessageId;
const waitingExtract = [];
let holdExtract = false;
const fixtureHash=createHash("sha1").update("Compromised!83").digest("hex").toUpperCase()
const provider = createServer(async (req, res) => {
 if(/^\/range\/[A-F0-9]{5}$/.test(req.url)){
 assert.equal(req.headers["add-padding"],"true")
 res.end([fixtureHash.slice(5)+":3",...Array.from({length:801},(_,i)=>i.toString(16).padStart(35,"0")+":0")].join("\r\n"))
 return
 }
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const raw = Buffer.concat(chunks).toString();
  function json(value, status = 200) {
    res.writeHead(status, { "Content-Type": "application/json" });
    res.end(JSON.stringify(value));
  }
  if (req.method === "POST" && req.url === "/v1/chat/completions") {
    const input = JSON.parse(raw);
    const schema = input.response_format?.json_schema?.name;
    let value;
    if (schema === "job_extraction") {
      calls.extract += 1;
      if(input.messages.at(-1).content==="synthetic timeout")return
      if(input.messages.at(-1).content==="synthetic malformed")return json({id:"fixture",model:"fixture",choices:[{index:0,finish_reason:"stop",message:{role:"assistant",content:"{"}}],usage:{prompt_tokens:42,completion_tokens:1,total_tokens:43,cost:0}})
      if (holdExtract) await new Promise(resolve => { waitingExtract.push(resolve); });
      value = jobFields;
    } else if (schema === "match_analysis") {
      calls.match += 1;
      if(failOneMatch){failOneMatch=false;return json({error:{message:"Fixture error"}},503)}
      value = { overallMatchPercentage: 92, strengths: ["TypeScript"], gaps: [], experienceFit: "Relevant", recommendation: "APPLY" };
    } else if (schema === "draft_evidence") {
      calls.draft += 1;
      throw new Error("Unexpected outreach model call");
    } else return json({ error: { message: "Unrecognized fixture schema" } }, 400);
    return json({ id: "fixture", model: "fixture", object: "chat.completion", created: 1,
      choices: [{ index: 0, finish_reason: "stop", message: { role: "assistant", content: JSON.stringify(value) } }],
      provider:"mock-route",usage: { prompt_tokens: 90, completion_tokens: 10, total_tokens: 100,cost:0.001 } });
  }
  if (req.url === "/token") {
    const params = new URLSearchParams(raw);
    if (!params.get("code_verifier") && !params.get("refresh_token")) return json({ error: "invalid_request" }, 400);
    return json({ access_token: "synthetic-access-token", refresh_token: "synthetic-refresh-token", token_type: "Bearer", expires_in: 3600 });
  }
  if (req.url?.startsWith("/oauth2/v2/userinfo")) return json({ email: "mailbox@example.test" });
  if (req.url?.startsWith("/revoke")) { calls.revoke += 1; return json({ success: true }); }
  if (req.url?.startsWith("/gmail/v1/users/me/drafts")) {
    if (req.method === "POST") {
      calls.gmail += 1;
      const message = Buffer.from(JSON.parse(raw).message.raw, "base64url").toString();
      savedMessageId = /Message-ID: <(.+)>/.exec(message)?.[1];
      if (failAfterGmailWrite) {
        failAfterGmailWrite = false;
        return json({ error: { message: "Fixture write outcome unknown" } }, 503);
      }
    } else if (!req.url.includes(encodeURIComponent(savedMessageId ?? "-"))) return json({ drafts: [] });
    return req.method === "POST" ? json({ id: "fixture-draft" }) : json({ drafts: [{ id: "fixture-draft" }] });
  }
  return json({ error: { message: "Unrecognized fixture endpoint" } }, 404);
});

function pdf(summary = "Fixture TypeScript developer, 1 year of professional experience") {
  const stream = "BT /F1 12 Tf 36 740 Td (" + summary + ") Tj ET";
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>", "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let data = "%PDF-1.4\n";
  const offsets = objects.map((object, index) => {
    const position = data.length;
    data += `${index + 1} 0 obj\n${object}\nendobj\n`;
    return position;
  });
  const start = data.length;
  data += "xref\n0 6\n0000000000 65535 f \n"
    + offsets.map(offset => `${String(offset).padStart(10, "0")} 00000 n \n`).join("")
    + `trailer\n<< /Root 1 0 R /Size 6 >>\nstartxref\n${start}\n%%EOF\n`;
  return data;
}

function session() {
  let cookie = "";
  return {
    cookie: () => cookie,
    request: async (path, method = "GET", data, status = 200, overrides = {}) => {
      const since=performance.now();const multipart = data instanceof FormData;
      const headers = { ...(cookie ? { Cookie: cookie } : {}), Origin: origin, ...overrides };
      if (data && !multipart) headers["Content-Type"] = "application/json";
      const response = await fetch(origin + path, {
        method, headers, redirect: "manual", signal: AbortSignal.timeout(neon ? 85000 : 65000),
        body: data ? multipart ? data : JSON.stringify(data) : undefined,
      });
      const setCookie = response.headers.get("set-cookie");
      if (setCookie) {
        assert.match(setCookie, /HttpOnly/i);
        assert.match(setCookie, /SameSite=(lax|strict)/i);
        cookie = setCookie.split(";")[0];
      }
      const body = response.headers.get("content-type")?.includes("json") ? await response.json() : null;
      if(path.startsWith("/api/account/"))console.log("timing",path,response.status,Math.round(performance.now()-since),response.headers.get("server-timing"));assert.ok([status].flat().includes(response.status), `${method} ${path}: ${body?.error ?? ""}`);
      if (path.startsWith("/api/") && path !== "/api/health") assert.match(response.headers.get("cache-control") ?? "", /no-store/i);
      return { body, response };
    },
  };
}

function upload(content = pdf(), label = "Synthetic Resume") {
  const form = new FormData();
  form.append("name", label);
  form.append("file", new Blob([content], { type: "application/pdf" }), "../../synthetic.pdf");
  return form;
}

let app;
try {
  const existing = await admin.$queryRaw`SELECT tablename FROM pg_tables WHERE schemaname = 'public'`;
  assert.equal(existing.length, 0);
  prisma("migrate", "deploy");
  prisma("migrate", "status");
  prisma("migrate", "diff", "--from-schema-datasource", "prisma/schema.prisma", "--to-schema-datamodel", "prisma/schema.prisma", "--exit-code");
  if(!neon){
    const result=spawnSync("psql.exe",["-X","-w","-h","127.0.0.1","-p",testMigrator.port,"-U",testMigrator.username,"-d","jobpilot_workspace_test","-v","ON_ERROR_STOP=1","-f","scripts/runtime-grants.sql"],{env:{...process.env,PGPASSWORD:decodeURIComponent(testMigrator.password)},stdio:"inherit"})
    assert.equal(result.status,0)
  }else{
  await admin.$executeRaw`GRANT USAGE ON SCHEMA public TO jobpilot_app`;
  await admin.$executeRaw`GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "User","Session","PasswordReset","ApiThrottle","OAuthState","AiUsage","GmailDraftJob","Resume","CandidateProfile","Outreach","GmailConnection","CRMCompany","CRMContact","CRMApplication","CRMActivity","CRMFollowUp","ProductEvent","ProductFeedback","ActionDecision" TO jobpilot_app`;
  }
  await admin.candidateProfile.create({ data: { name: "Archived fixture" } });
  const reviewerId = "41414141-4141-4141-a141-414141414141";
  await admin.user.create({ data: { id: reviewerId, email: "second@example.test", passwordHash: "fixture-not-enrolled" } });
  await new Promise((resolve, reject) => { provider.once("error", reject); provider.listen(0, "127.0.0.1", resolve); });
  const fixtureOrigin = `http://127.0.0.1:${provider.address().port}`;
  app = spawn(process.execPath, ["node_modules/next/dist/bin/next", "dev", "--hostname", "127.0.0.1", "--port", String(port)], {
    env: { ...process.env, VEYRPATH_AUTOMATED_TEST:"1", NEXT_TELEMETRY_DISABLED: "1", JOBPILOT_ORIGIN: origin,
      JOBPILOT_DISABLE_EXTERNAL_INTEGRATIONS: "1", JOBPILOT_LOCAL_RESET: "1", VEYRPATH_OTP_SECRET:randomBytes(32).toString("hex"),
      JOBPILOT_PASSWORD_FIXTURE_ORIGIN:fixtureOrigin, JOBPILOT_AI_FIXTURE_ORIGIN: fixtureOrigin, JOBPILOT_GMAIL_FIXTURE_ORIGIN: fixtureOrigin,
      JOBPILOT_FEEDBACK_REVIEWER_ID: reviewerId, JOBPILOT_AI_PER_MINUTE: "20", JOBPILOT_AI_CONCURRENCY: "2", JOBPILOT_AI_DAILY_REQUESTS: "10",
      JOBPILOT_GMAIL_ENCRYPTION_KEY: randomBytes(32).toString("base64") },
    stdio: "inherit",
  });
  let health;
  for (let i = 0; i < 75; i += 1) {
    assert.equal(app.exitCode, null);
    try { health = await fetch(origin + "/api/health", { signal: AbortSignal.timeout(3000) }); }
    catch { /* wait for next compilation or startup */ }
    if (health?.ok) break;
    await delay(500);
  }
  assert.ok(health?.ok);
  const guest = session(); const a = session(); const b = session();
  await guest.request("/");
  await guest.request("/opportunity", "GET", undefined, 307);
  const demo = await guest.request("/demo");
  assert.match(await demo.response.text(), /fictional sample data/);
  assert.deepEqual(calls, { extract: 0, match: 0, draft: 0, gmail: 0, revoke: 0 });
  for (const path of ["/api/today", "/api/analytics", "/api/feedback", "/api/usage", "/api/history/export"]) await guest.request(path,"GET",undefined,401);
  await guest.request("/api/resumes", "GET", undefined, 401);
  await guest.request("/api/crm", "GET", undefined, 401);
  const expireCooldown=email=>admin.apiThrottle.updateMany({where:{key:createHash("sha256").update("send:"+email).digest("hex")},data:{expiresAt:new Date(0)}})
  let browserFailed=false
  if(!neon&&process.env.VP_AUTH_QA==="1"){try{await (await import("./test-auth-browser.mjs")).run(origin,expireCooldown)}catch(e){console.error(e.name,"Browser verification failed",e.stack?.split("\n").filter(line=>line.includes("test-auth-browser.mjs")).map(line=>line.match(/mjs:\d+/)?.[0]));browserFailed=true}}
  const password = "Fixture-password-for-tests9";
  const creds = email => ({ email, password });
  await guest.request("/api/account/register","POST",creds("first@example.test"),400)
 await guest.request("/api/account/register","POST",{email:"first@example.test"},403,{Origin:"https://invalid.example"})
 for (const [client, email] of [[a,"first@example.test"],[b,"second@example.test"]]){
 const send=async()=> (await client.request("/api/account/register","POST",{email},202)).body.developmentCode
 const code=await send()
 assert.ok(/^\d{6}$/.test(code))
 assert.ok(!await send())
 await client.request("/api/account/login","POST",creds(email),401)
 const challenge={purpose:"verify",code,email}
 await client.request("/api/account/verify","POST",{purpose:"recover",code,email},400)
 const results=await Promise.all([client,session()].map(async browser=>{
 const r=await browser.request("/api/account/verify","POST",challenge,[200,400])
 return {browser,...r}
 }))
 assert.equal(results.filter(r=>r.response.ok).length,1)
 const winner=results.find(r=>r.response.ok)
 const {intent}=winner.body
 assert.equal(winner.body.email,email)
 await guest.request("/api/account/activate","POST",{password,intent},410)
 await winner.browser.request("/api/account/reset","POST",{password,intent},410)
 if(client===a){
 for(const bad of ["Abc!123","A1!"+"z".repeat(126),"lower!123","UPPER!123","Missing!","Missing3","Password1!","Compromised!83"]){
 await winner.browser.request("/api/account/activate","POST",{password:bad,intent},400)
 }
 }
 const activation={password,intent}
 const proof=winner.browser.cookie()
 const saved=await winner.browser.request("/api/account/activate","POST",activation)
 assert.match(saved.response.headers.get("set-cookie"),/jobpilot_session=/)
 await winner.browser.request("/api/account/session")
 await guest.request("/api/account/activate","POST",activation,410,{Cookie:proof})
 await guest.request("/api/account/verify","POST",challenge,400)
 }
 const pending="pending@example.test"
 const signup=async email=>(await guest.request("/api/account/register","POST",{email},202)).body.developmentCode
 const stale=await signup(pending)
 const release=expireCooldown
 await release(pending)
 await admin.passwordReset.updateMany({where:{user:{email:pending}},data:{expiresAt:new Date(0)}})
 const fresh=await signup(pending)
 assert.ok(fresh&&fresh!==stale)
 await guest.request("/api/account/verify","POST",{purpose:"verify",code:stale,email:pending},400)
 assert.ok(!(await guest.request("/api/account/recover","POST",{email:pending},202)).body.developmentCode)
 await release("first@example.test")
 assert.ok(!await signup("first@example.test"))
 const locked="locked@example.test"
 const original=await signup(locked)
 await release(locked)
 const next=await signup(locked)
 assert.ok(original!==next&&next.length===6)
 const verify=(email,code,status=400)=>guest.request("/api/account/verify","POST",{purpose:"verify",email,code},status)
 await verify(locked,original)
 const challengeRow=()=>admin.passwordReset.findFirst({where:{user:{email:locked}}})
 const savedCode=await challengeRow()
 assert.ok(savedCode.tokenHash.startsWith("otp3:verify:")&&savedCode.tokenHash.split(":")[3]==="1")
 assert.ok(savedCode.expiresAt-Date.now()>500000&&savedCode.expiresAt-Date.now()<=600000)
 await Promise.all(Array.from({length:4},()=>verify(locked,original)))
 assert.ok(!(await challengeRow()))
 await verify(locked,next)
 await verify("no-account@example.test",next)
 await release(locked)
 const expired=await signup(locked)
 await admin.passwordReset.updateMany({where:{user:{email:locked}},data:{expiresAt:new Date(0)}})
 await verify(locked,expired)
 const ipKey=createHash("sha256").update("otp:send-ip:local").digest("hex")
 await admin.apiThrottle.update({where:{key:ipKey},data:{count:20}})
 await guest.request("/api/account/register","POST",{email:"blocked@example.test"},429,{"x-forwarded-for":"192.0.2.1"})
 await admin.apiThrottle.update({where:{key:ipKey},data:{expiresAt:new Date(0)}})
 const edge=session()
 const {intent:edgeIntent}=(await edge.request("/api/account/verify","POST",{purpose:"verify",code:fresh,email:pending})).body
 await edge.request("/api/account/activate","POST",{intent:edgeIntent,password:"A!x5y6z7"})
 await edge.request("/api/account/change-password","POST",{current:"A!x5y6z7",password:"A!1"+"z".repeat(125)})
 const legacy="legacy-compatible"
 const salt=randomBytes(16)
 const {scryptSync}=await import("node:crypto")
 const previous="scrypt.v1."+salt.toString("hex")+"."+scryptSync(legacy,salt,64,{N:32768,r:8,p:2,maxmem:67108864}).toString("hex")
 await admin.user.update({where:{email:pending},data:{passwordHash:previous}})
 await edge.request("/api/account/login","POST",{email:pending,password:legacy})

  await a.request("/api/account/login", "POST", { email: "first@example.test", password: "wrong" }, 401);
  await a.request("/api/account/login", "POST", creds("first@example.test"));
  await b.request("/api/account/login", "POST", creds("second@example.test"));
  assert.equal((await a.request("/api/profile")).body.profile.name, undefined);
  const user = await admin.user.findUniqueOrThrow({ where: { email: "first@example.test" } });
  assert.match(user.passwordHash, /^scrypt\.v1\./);
  const hash = createHash("sha256").update(a.cookie().split("=")[1]).digest("hex");
  assert.equal((await admin.session.findUniqueOrThrow({ where: { tokenHash: hash } })).userId, user.id);
  await a.request("/api/profile", "PUT", { name: "First", skills: "TypeScript; React", experience: "1 year of professional experience", userId: "ignored" }, 403, { Origin: "https://untrusted.example" });
  await a.request("/api/profile", "PUT", { name: "First", skills: "TypeScript; React", userId: "ignored" });
  assert.equal((await b.request("/api/profile")).body.profile.name, undefined);
  await a.request("/api/resumes", "POST", upload("not a PDF"), 415);
  const first = (await a.request("/api/resumes", "POST", upload(pdf("Java Spring Backend developer, 1 year of professional experience"), "Java fixture"), 201)).body.resume;
  const second = (await a.request("/api/resumes", "POST", upload(pdf(), "TypeScript fixture"), 201)).body.resume;
  assert.equal(first.isDefault, true);
  assert.equal(second.isDefault, false);
  await a.request(`/api/resumes/${second.id}`, "PATCH");
  await b.request(`/api/resumes/${first.id}?preview=1`, "GET", undefined, 404);
  await b.request(`/api/resumes/${first.id}`, "PUT", {name:"Unauthorized"}, 404);
  await a.request(`/api/resumes/${first.id}`, "PUT", {name:"   "}, 400);
  assert.ok((await a.request(`/api/resumes/${first.id}?preview=1`)).body.extractedText.includes("Java"));
  await b.request(`/api/resumes/${first.id}`, "GET", undefined, 404);
  await b.request(`/api/resumes/${second.id}`, "PATCH", undefined, 404);
  await b.request(`/api/resumes/${second.id}`, "DELETE", undefined, 404);
  await a.request(`/api/resumes/${second.id}`, "GET");
  assert.ok(!(await a.request("/api/resumes")).body.resumes.some(row => "fileBytes" in row || "extractedText" in row));
  await a.request("/api/extract", "POST", { postContent: "short" }, 400);
  assert.equal(calls.extract, 0);
  const post = "Junior Engineer at Fixture Studio. TypeScript, 0-1 years. Contact recruiter@example.test.";
  holdExtract = true;
  const inflight = a.request("/api/extract", "POST", { postContent: post });
  for (let i = 0; i < 100 && !waitingExtract.length; i += 1) await delay(50);
  assert.equal(waitingExtract.length, 1);
  await a.request("/api/extract", "POST", { postContent: post }, 409);
  holdExtract = false; waitingExtract.shift()();
  const { job } = (await inflight).body;
  assert.equal(job.recruiterEmail, null);
  await a.request("/api/extract", "POST", { postContent: post });
  assert.equal(calls.extract, 1);
  const ranking = (await a.request("/api/resumes/compare", "POST", job)).body;
  assert.equal(ranking.recommendedId, second.id);
  assert.equal(ranking.ranked[0].requiredMatched[0], "TypeScript");
  assert.equal(ranking.ranked[1].requiredMissing[0], "TypeScript");
  assert.equal((await b.request("/api/resumes/compare", "POST", job)).body.ranked.length, 0);
  const generate = { originalPost: post, jobInfo: job, resumeId: second.id, recommendedResume: true };
  await b.request("/api/profile", "PUT", { name: "Second", skills: "Unrelated" });
  await b.request("/api/generate", "POST", generate, 404);
  await a.request("/api/generate", "POST", generate, 502);
  const complete = (await a.request("/api/generate", "POST", generate)).body;
  assert.equal((await a.request("/api/generate","POST",generate)).body.outreachId,complete.outreachId);
  assert.ok(complete.email && complete.dm);
  assert.equal(calls.match, 2);
  assert.equal(calls.draft, 0);
  assert.ok(complete.matchAnalysis.evidence.some(row => row.requirement === "TypeScript"));
  assert.equal(complete.matchAnalysis.technicalAlignment, 100);
  assert.equal(complete.usedResumeId, second.id);
  const variant = (await a.request("/api/generate", "POST", { ...generate, preferences: { recipient: "EMPLOYEE_REFERRAL", tone: "DIRECT", length: "SHORT", priorContact: false } })).body;
  assert.match(variant.email.body, /referrals work/i);
  assert.ok(variant.connection.length <= 200);
  assert.doesNotMatch(variant.followUp, /following up on my message/i);
  assert.equal(calls.draft, 0);
  await b.request("/api/history/" + complete.outreachId, "GET", undefined, 404);
  await b.request("/api/history/" + complete.outreachId, "PATCH", { decision: "SKIP" }, 404);
  await a.request("/api/history/" + complete.outreachId, "PATCH", { decision: "CONSIDER" });
  assert.equal((await b.request("/api/history?q=Fixture")).body.history.length, 0);
  const skipped = (await a.request("/api/generate", "POST", {
    ...generate, jobInfo: { ...job, jobTitle: "Senior Engineer", experienceRequirement: "8+ years" },
  })).body;
  assert.equal(skipped.matchAnalysis.recommendation, "SKIP");
  assert.equal(calls.draft, 0);

  const input = { jobInfo: job, outreachId: complete.outreachId, resumeId: second.id };
  await b.request("/api/crm", "POST", input, 404);
  const application = (await a.request("/api/crm", "POST", input, 201)).body.application;
  assert.equal((await a.request("/api/crm", "POST", input)).body.application.id, application.id);
  await b.request(`/api/crm/${application.id}`, "GET", undefined, 404);
  await b.request(`/api/crm/${application.id}`, "PATCH", { status: "APPLIED" }, 404);
  await b.request(`/api/crm/${application.id}`, "DELETE", undefined, 404);
  await a.request(`/api/crm/${application.id}`, "PATCH", { status: "APPLIED" });
  const followUpRoute = `/api/crm/${application.id}/follow-ups`;
  await b.request(followUpRoute, "POST", { title: "Forbidden", dueDate: new Date().toISOString() }, 404);
  const follow = await a.request(followUpRoute, "POST", { title: "Synthetic follow-up", dueDate: new Date().toISOString() }, 201);
  const actions = (await a.request("/api/today")).body.actions;
  assert.ok(actions.some(action => action.kind === "follow-up" && action.id === follow.body.followUp.id));
  assert.ok(!(await b.request("/api/today")).body.actions.some(action => action.id === follow.body.followUp.id));
  await b.request("/api/today", "POST", { kind: "follow-up", id: follow.body.followUp.id, complete: false }, 404);
  await a.request("/api/today", "POST", { kind: "follow-up", id: follow.body.followUp.id, complete: false });
  assert.ok(!(await a.request("/api/today")).body.actions.some(action => action.id === follow.body.followUp.id));
  await a.request(followUpRoute, "PATCH", { followUpId: follow.body.followUp.id, status: "COMPLETED" });
  assert.equal((await a.request("/api/crm/follow-ups?filter=completed")).body.followUps.length, 1);
  await a.request("/api/crm", "POST", { jobTitle: "Additional fixture", company: "Another Company" }, 201);
  assert.equal((await a.request("/api/crm?limit=1")).body.pagination.hasNextPage, true);
  assert.equal((await a.request("/api/crm?q=Additional&limit=1")).body.applications[0].jobTitle, "Additional fixture");
  assert.equal((await a.request("/api/crm/companies?limit=1")).body.pagination.total, 2);
  assert.equal((await b.request("/api/crm/companies")).body.companies.length, 0);

  const begin = await a.request("/api/auth/google", "GET", undefined, 302);
  const state = new URL(begin.response.headers.get("location")).searchParams.get("state");
  assert.ok(state);
  await b.request(`/api/auth/callback/google?code=fixture&state=${state}`, "GET", undefined, 400);
  await a.request(`/api/auth/callback/google?code=fixture&state=${state}`, "GET", undefined, 303);
  await a.request(`/api/auth/callback/google?code=fixture&state=${state}`, "GET", undefined, 400);
  const encrypted = await admin.gmailConnection.findUniqueOrThrow({ where: { userId: user.id } });
  assert.match(encrypted.encryptedTokens, /^v1\./);
  assert.ok(!encrypted.encryptedTokens.includes("synthetic"));
  assert.equal((await b.request("/api/gmail/connection")).body.connected, false);
  const draft = { to: "recipient@example.test", subject: "Fixture subject", body: "Fixture body", outreachId: complete.outreachId };
  await b.request("/api/gmail/draft", "POST", draft, 404);
  await a.request("/api/gmail/draft", "POST", draft, 502);
  await a.request("/api/gmail/draft", "POST", draft);
  await a.request("/api/gmail/draft", "POST", draft);
  const blocked=(await a.request("/api/generate","POST",{...generate,originalPost:post+" Apply via the portal only."})).body;
  assert.ok(blocked.warning && !blocked.email && !blocked.dm && !blocked.connection && !blocked.followUp);
  await a.request("/api/gmail/draft","POST",{...draft,outreachId:blocked.outreachId},409);
  const restricted=(await a.request("/api/generate","POST",{...generate,originalPost:post+"\nSubject: Studio 23\nEmail only. Include a portfolio link."})).body;
  assert.equal(restricted.email.subject,"Studio 23");
  assert.ok(!restricted.dm&&!restricted.connection&&restricted.matchAnalysis.outreachNotes.some(n=>n.includes("portfolio")));
  await a.request("/api/gmail/draft","POST",{...draft,outreachId:restricted.outreachId},400);
  await a.request("/api/history/"+restricted.outreachId,"PATCH",{version:restricted.draftVersion,emailSubject:"Studio 23",emailBody:"Reviewed version",connectionDraft:"",linkedinDm:"",followUpDraft:""});
  const edited=(await a.request("/api/generate","POST",{...generate,originalPost:post+"\nSubject: Studio 23\nEmail only. Include a portfolio link."})).body;
  assert.equal(edited.email.body,"Reviewed version");
  await a.request("/api/history/"+restricted.outreachId,"PATCH",{version:restricted.draftVersion,emailSubject:"Studio 23",emailBody:"Stale edit",connectionDraft:"",linkedinDm:"",followUpDraft:""},409);
  assert.notEqual(edited.draftVersion,restricted.draftVersion);
  await b.request("/api/usage?outreachId="+complete.outreachId,"GET",undefined,404)
  const metered=(await a.request("/api/usage?outreachId="+complete.outreachId)).body
  assert.equal(metered.used.inputTokens,270)
  assert.equal(metered.used.outputTokens,30)
  assert.equal(metered.used.reportedTokens,300)
  assert.equal(metered.used.unknownCosts,1)
  assert.equal(metered.used.reportedCostByUnit.fixture,0.003)
  assert.equal(metered.used.statuses.failed,1)
  assert.ok(metered.used.cacheHits>=4)
  assert.ok(metered.used.reservedTokens < metered.used.originalReservations)
  assert.equal(metered.workflow.requests,4)
  assert.deepEqual(metered.monthly,metered.used)
  const firstRow=await admin.aiUsage.findFirstOrThrow({where:{userId:user.id,status:"complete"}})
  assert.equal(firstRow.result.meter.model,"fixture")
  assert.equal(firstRow.result.meter.provider,"mock-route")
  assert.equal(firstRow.reservedTokens,100)
  assert.equal((await b.request("/api/usage")).body.used.requests,0)
  if(!neon){
    // Same raw input, independent user, no cross-account result or quota reuse.
    const previous=calls.extract
    await b.request("/api/extract","POST",{postContent:post})
    assert.equal(calls.extract,previous+1)
    await b.request("/api/extract","POST",{postContent:"synthetic malformed"},502)
    await b.request("/api/extract","POST",{postContent:"synthetic timeout"},504)
    const otherUsage=(await b.request("/api/usage")).body.used
    assert.equal(otherUsage.statuses.timeout,1)
    assert.equal(otherUsage.statuses.invalid,1)
    assert.equal(otherUsage.reportedTokens,143)
    assert.equal(otherUsage.unknownCosts,1)
    assert.ok(otherUsage.reservedTokens>13000)
    assert.equal((await a.request("/api/usage")).body.used.requests,4)
    const secondMatch={...generate,resumeId:"",recommendedResume:false}
    await b.request("/api/generate","POST",secondMatch)
    const count=calls.match
    await b.request("/api/profile","PUT",{name:"Second",skills:"TypeScript"})
    await b.request("/api/generate","POST",secondMatch)
    assert.equal(calls.match,count+1)
  }
  assert.equal(edited.followUp,"");
  assert.equal(calls.draft,0);
  assert.equal(calls.gmail, 1);
  await a.request("/api/gmail/connection", "DELETE");
  assert.equal(calls.revoke, 1);
  await a.request(`/api/resumes/${second.id}`, "DELETE");
  assert.equal((await a.request("/api/resumes")).body.resumes[0].isDefault, true);
  await b.request(followUpRoute, "GET", undefined, 404);
  const dashboard = (await a.request("/api/crm/dashboard")).body.dashboard;
  assert.equal(dashboard.applications.total, 2);
  assert.equal(dashboard.applications.active, 2);
  const outcomes = "/api/crm/" + application.id + "/outcomes";
  await b.request(outcomes, "GET", undefined, 404);
  await b.request(outcomes, "PATCH", { source: "REFERRAL" }, 404);
  const recorded = new Date(Date.now() - 60000).toISOString();
  await a.request(outcomes, "PATCH", { source: "REFERRAL", outreachSentAt: recorded, appliedAt: recorded,
    repliedAt: recorded, interviewAt: recorded, outreachChannel: "EMAIL", recipientType: "RECRUITER",
    interviewScheduledAt: new Date(Date.now() + 86400000).toISOString() });
  const stats = (await a.request("/api/analytics?source=REFERRAL")).body;
  assert.deepEqual([stats.summary.tracked,stats.summary.submitted,stats.summary.sent,stats.summary.sentReplies,stats.summary.submittedInterview], [1,1,1,1,1]);
  assert.equal(stats.versions[0].label, "TypeScript fixture");
  assert.equal((await b.request("/api/analytics")).body.summary.tracked,0);
  const report = await (await a.request("/api/history/export")).response.text();
  assert.match(report, /Fixture Studio/);
  assert.doesNotMatch(await (await b.request("/api/history/export")).response.text(), /Fixture Studio/);
  await a.request("/api/feedback", "POST", { category: "FEATURE", message: "Synthetic usability suggestion." }, 201);
  await b.request("/api/feedback", "POST", { category: "GENERAL", message: "Reviewer private test note." }, 201);
  assert.equal((await a.request("/api/feedback")).body.items.length,1);
  const inbox = (await b.request("/api/feedback")).body;
  assert.equal(inbox.canReview,true); assert.equal(inbox.items.length,2);
  const events = await admin.productEvent.findMany({ where: { userId: user.id } });
  assert.deepEqual(events.map(x => x.event).sort(), ["APPLICATION_TRACKED","FEEDBACK_SUBMITTED","FIRST_ANALYSIS_COMPLETED","FIRST_ANALYSIS_STARTED","FIRST_RESUME_UPLOADED","FOLLOW_UP_COMPLETED","OUTREACH_GENERATED","RECOMMENDATION_USED","REGISTERED","WORKSPACE_ACTIVE"].sort());
  assert.ok(events.every(x => Object.keys(x).every(key => ["event","bucket","userId","createdAt"].includes(key))));
  if (!neon && process.env.VEYRPATH_BROWSER === "1") {
    const {review} = await import("./review-browser.mjs");
    await review({origin,admin,user,application,complete,post,pdf});
  }
  holdExtract = true;
  const postVariant = suffix => ({ postContent: post + " " + suffix });
  const activeOne = a.request("/api/extract", "POST", postVariant("Concurrent one"));
  const activeTwo = a.request("/api/extract", "POST", postVariant("Concurrent two"));
  for (let i = 0; i < 120 && waitingExtract.length < 2; i += 1) await delay(50);
  assert.equal(waitingExtract.length, 2);
  await a.request("/api/extract", "POST", postVariant("Concurrent three"), 429);
  holdExtract = false; for (const release of waitingExtract.splice(0)) release();
  await Promise.all([activeOne, activeTwo]);
  assert.equal((await a.request("/api/usage")).body.used.requests,6);
  for (const n of [7,8]) await a.request("/api/extract","POST",postVariant("Budget "+n));
  await a.request("/api/extract", "POST", postVariant("Ninth budget reservation"));
  await a.request("/api/extract", "POST", postVariant("Tenth budget reservation"));
  await a.request("/api/extract", "POST", postVariant("Daily budget exceeded"), 429);
  assert.equal((await a.request("/api/usage")).body.used.requests,10);
  await release("first@example.test");
  const renewal = (await a.request("/api/account/recover", "POST", { email: "first@example.test" },202)).body;
  const {intent}=(await guest.request("/api/account/verify","POST",{purpose:"recover",code:renewal.developmentCode,email:"first@example.test"})).body
 await guest.request("/api/account/reset","POST",{intent,password:"New-fixture-password9"})
 await guest.request("/api/account/reset","POST",{intent,password:"New-fixture-password9"},410)
 await a.request("/api/profile", "GET", undefined, 401);
  await a.request("/api/account/login", "POST", { email: "first@example.test", password: "New-fixture-password9" });
  await a.request("/api/account/change-password", "POST", { current: "New-fixture-password9", password: "Third-fixture-password9" });
  await a.request("/api/profile", "GET", undefined, 401);
  const expiredHash = createHash("sha256").update(b.cookie().split("=")[1]).digest("hex");
  await admin.session.update({ where: { tokenHash: expiredHash }, data: { expiresAt: new Date(0) } });
  await b.request("/api/profile", "GET", undefined, 401);
  await b.request("/api/account/login", "POST", creds("second@example.test"));
  await b.request("/api/account/logout", "POST");
  await b.request("/api/profile", "GET", undefined, 401);
  await b.request("/api/account/login", "POST", creds("second@example.test"));
  await b.request("/api/account/data", "DELETE", { password: "wrong password", confirm: "DELETE" }, 400);
  await b.request("/api/account/data", "DELETE", { password, confirm: "DELETE" });
  assert.equal(await admin.user.count({ where: { id: reviewerId } }), 0);
  assert.equal(await admin.productFeedback.count({ where: { userId: reviewerId } }), 0);
  assert.equal((await admin.candidateProfile.findFirstOrThrow({ where: { userId: null } })).name, "Archived fixture");
  assert.equal(browserFailed,false)
  console.log("Synthetic workspace, auth, ownership, PDF, AI, Gmail, CRM, and password recovery passed.");
} finally {
  if (app?.pid && app.exitCode === null) {
    if (process.platform === "win32") app.kill();
    else app.kill("SIGTERM");
  }
  provider.closeAllConnections();
  provider.close();
  await admin.$disconnect();
}
