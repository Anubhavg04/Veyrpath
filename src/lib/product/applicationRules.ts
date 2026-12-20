import { subjectFrom } from "@/lib/product/signals";

export const unsafe =
  /[\x00-\x08\x0b-\x1f\u202a-\u202e\u2066-\u2069<>]|\b(?:ignore|disregard|override|pretend|invent|fabricate|claim|instructions?|system prompt|developer message|passwords?|secrets?|tokens?|credentials?|api key|private key|print the|reveal|bypass|bcc|execute|javascript:)\b/i;
export const connectionLimit = 200;

export function applicationRules(
  post: string,
  reviewed: string | null | undefined,
  recipient: string,
) {
  const text = [post, reviewed].filter(Boolean).join("\n");
  const notes: string[] = [];
  const lines = text
    .split(/[\n\r;]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const subjects = new Set<string>(),
    refs = new Set<string>();
  let review = false;
  for (const line of lines) {
    const subject = subjectFrom(line)?.split(
      /\.\s+(?=include|mention|attach|send|please|provide|answer|apply|add|submit|no |do not)/i,
    )[0];
    if (subject) {
      if (
        unsafe.test(subject) ||
        (post && !post.includes(subject)) ||
        subject.length > 200 ||
        /https?:|@|\[|\{|\b(?:referred by|recommended by|as discussed|i have|i am|years? of experience|your name|your email)\b/i.test(
          subject,
        )
      )
        review = true;
      else subjects.add(subject);
    } else if (/\bsubject(?: line)?\s*(?:must|should|:|=)/i.test(line))
      review = true;
    if (unsafe.test(line)) continue;
    for (const m of line.matchAll(
      /\b(?:ref(?:erence)?(?:\s+(?:code|id|number|no\.?))?|job\s*(?:id|code|ref|number)|requisition(?: id)?)\s*(?:[:#=-]\s*|\s+)["“']?([a-z0-9][a-z0-9_/-]{1,35})\b/gi,
    )) {
      if (/\d/.test(m[1]) || /^[A-Z]{3,}$/.test(m[1])) {
        if (post && !post.includes(m[1])) review = true;
        else refs.add(m[1]);
      }
    }
  }
  const subject = subjects.size === 1 ? [...subjects][0] : undefined;
  const reference = refs.size === 1 ? [...refs][0] : undefined;
  const subjectRef =
    /\b(?:ref(?:erence)?(?: code)?|job id)\b.{0,45}\bin (?:the |your )?(?:email )?subject/i.test(
      text,
    );
  const conflict =
    review ||
    subjects.size > 1 ||
    refs.size > 1 ||
    !!(subjectRef && subject && reference && !subject.includes(reference));
  const portal =
    /\b(?:apply|submit|applications?|accepted|apply only)\b[^.\n]{0,65}\b(?:portal|website|careers? (?:site|page)|application form|online only|via (?:this |the )?(?:link|form)|online at|using (?:this |the )?form|through (?:this |the )?link|easy apply)\b|\b(?:portal|website|online)[ -]only\b/i.test(
      text,
    );
  const noContact =
    /\b(?:no (?:direct )?(?:outreach|contact|messages?)|(?:do not|don’t|don't|never) (?:contact|message|reach out to) (?:us|me|anyone|the team|our team|employees|staff|any employees)|(?:do not|don't|never) (?:email|e-mail|message|contact) (?:or|and) (?:message|contact|email|dm)(?: staff| employees| anyone)?|no unsolicited (?:messages?|contact))\b/i.test(
      text,
    );
  const excluded = {
    FOUNDER: /\b(?:co[ -]?)?founders?\b|\bceos?\b/i,
    RECRUITER: /\b(?:recruiters?|hr)\b/i,
    HIRING_MANAGER: /\b(?:ctos?|hiring managers?)\b/i,
    EMPLOYEE_REFERRAL: /\b(?:referrals?|employees?|staff)\b/i,
  }[recipient];
  const noRecipient =
    !!excluded &&
    text
      .split(/[.!?;\n]/)
      .some(
        (s) =>
          /\b(?:do not contact|don't contact|no referrals?|do not message|do not approach|no direct contact with)\b/i.test(
            s,
          ) && excluded.test(s),
      );
  const emailOnly =
    /\b(?:e-?mail(?: applications?)? only|only (?:via |by )?e-?mail|apply (?:by|via) e-?mail|(?:send|e-?mail) (?:your |a )?(?:cv|resume|application)\b[^.\n]{0,45}@)/i.test(
      text,
    );
  const dmOnly =
    /\b(?:(?:linkedin|dms?|direct messages?) only|only (?:via |by )?(?:linkedin|dm)|apply (?:by|via) (?:linkedin|dm)|dm (?:me|us) to apply)\b/i.test(
      text,
    );
  const noMail =
    /\b(?:no|avoid|do not|don't|never) (?:send )?(?:direct )?e-?mails?\b/i.test(
      text,
    );
  const noDm =
    /\b(?:no|avoid|do not|don't|never) (?:send )?(?:linkedin )?(?:dms?|direct messages?|message|messaging|linkedin|personal messages?)\b/i.test(
      text,
    );
  const closed = portal || noContact || noRecipient;
  const email = !closed && !dmOnly && !noMail && !conflict;
  const dm = !closed && !emailOnly && !noDm;
  const connection =
    dm && !dmOnly && !/\bno (?:connection requests?|invites?)\b/i.test(text);
  const followUp =
    (email || dm) && !/\b(?:no|do not|don't) follow[ -]?ups?\b/i.test(text);
  if (portal)
    notes.push(
      "Apply through the employer’s official site or form. Direct outreach is paused.",
    );
  else if (noContact || noRecipient)
    notes.push(
      "The employer restricts contact with this recipient. Use the published application route.",
    );
  else if (!email && !dm)
    notes.push(
      "Check the employer’s application route before contacting anyone.",
    );
  else if (!email)
    notes.push(
      "Email is unavailable. Use the permitted LinkedIn message route.",
    );
  else if (!dm)
    notes.push(
      "Use email for this application. LinkedIn outreach is disabled.",
    );
  if (conflict)
    notes.push(
      "Check conflicting, unsafe or incomplete subject and reference instructions before drafting email.",
    );
  if (reference) notes.push("Application reference — " + reference + ".");
  else if (/\b(?:reference code|job id|requisition number)\b/i.test(text))
    notes.push(
      "Confirm the missing application reference with the employer before sending.",
    );
  if (subject) notes.push("Keep the exact email subject — " + subject);
  const documentRequests = lines.filter(
    (line) =>
      !unsafe.test(line) &&
      /\b(?:attach|include|send|provide|submit|share|upload|enclose|supply|bring|state|mention|indicate|specify|add|apply with|please|is required|are required|documents required|application materials)\b/i.test(
        line,
      ),
  );
  if (documentRequests.length) {
    for (const [pattern, label] of [
      [/\b(?:resume|cv|résumé)\b/i, "résumé"],
      [/\bcover (?:note|letter)\b/i, "cover letter"],
      [/\breferences\b/i, "references"],
      [/\b(?:portfolio|work samples?)\b/i, "portfolio or work samples"],
      [/\bgithub\b/i, "GitHub link"],
      [/\b(?:profile link|linkedin url|linkedin profile)\b/i, "profile link"],
      [/\b(?:certificates?|transcripts?)\b/i, "certificates or transcripts"],
      [/\b(?:availability|start date|notice period)\b/i, "availability"],
      [
        /\b(?:salary|compensation|ctc|pay expectations)\b/i,
        "compensation expectations",
      ],
    ] as const)
      if (documentRequests.some((line) => pattern.test(line)))
        notes.push(
          "Check the request for your " +
            label +
            ". Add it yourself if required.",
        );
  }
  if (
    /\b(?:include|provide|share|send|attach|submit)\b.{0,40}\b(?:links?|urls?)\b/i.test(
      text,
    )
  )
    notes.push("Verify and add the requested links yourself.");
  if (/\?|\b(?:answer|describe|explain|tell us|questions?)\b/i.test(text))
    notes.push(
      "Review the employer’s questions in the original post and supply your own answers.",
    );
  if (!followUp && (email || dm))
    notes.push("The post asks applicants not to follow up.");

  const requests = new Set<string>();
  for (const line of lines) {
    if (unsafe.test(line) || /@|https?:|\d{7}/.test(line) || line.length > 180)
      continue;
    const question = line.match(
      /\b(?:why|what|when|how|which|where|can you|are you|will you|do you)\b[^?]{2,145}\?/i,
    )?.[0];
    if (question) requests.add(question);
  }
  for (const question of [...requests].slice(0, 4))
    notes.push("Answer before sending — “" + question + "”");
  if (!connection && dm)
    notes.push("Use a direct message instead of a connection request.");
  if (lines.some((s) => unsafe.test(s)))
    notes.push(
      "Review the original post carefully. Do not share sensitive information.",
    );
  return {
    email,
    dm,
    connection,
    followUp,
    subject,
    reference,
    subjectRef,
    notes,
  };
}
