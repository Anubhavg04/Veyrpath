import { z } from "zod";

export const outreachPreferences = z.object({
  recipient: z
    .enum(["RECRUITER", "FOUNDER", "HIRING_MANAGER", "EMPLOYEE_REFERRAL"])
    .default("RECRUITER"),
  tone: z.enum(["DIRECT", "WARM"]).default("WARM"),
  length: z.enum(["SHORT", "STANDARD"]).default("STANDARD"),
  priorContact: z.boolean().default(false),
});
export type OutreachPreferences = z.infer<typeof outreachPreferences>;

export const recipients: Record<OutreachPreferences["recipient"], string> = {
  RECRUITER: "Recruiter or HR",
  FOUNDER: "Founder or co-founder",
  HIRING_MANAGER: "CTO or hiring manager",
  EMPLOYEE_REFERRAL: "Employee referral",
};

import {
  applicationRules,
  connectionLimit,
  unsafe,
} from "@/lib/product/applicationRules";
import { actionSentence, type Selection } from "@/lib/product/outreachEvidence";

const draftSchema = z.object({
  email: z.object({
    subject: z
      .string()
      .min(1)
      .max(200)
      .regex(/^[^\r\n]+$/),
    body: z.string().max(1050),
  }),
  dm: z.object({ body: z.string().max(600) }),
  connection: z.string().max(connectionLimit),
  followUp: z.string().max(600),
});
function field(value: string | null | undefined, max: number) {
  const text = value?.trim() ?? "";
  return text.length <= max &&
    !unsafe.test(text) &&
    !/[\r\n@{}[\]?!]|https?:|\b(?:send|contact|click|call me|write|you are|say|add|reply|email me)\b/i.test(
      text,
    )
    ? text
    : "";
}
const join = (...parts: (string | undefined | false)[]) =>
  parts.filter(Boolean).join(" ");
export function createOutreachDrafts(input: {
  instructions?: string | null;
  post?: string;
  title?: string | null;
  company?: string | null;
  candidateName?: string | null;
  recruiterName?: string | null;
  preferences: OutreachPreferences;
  facts?: Selection;
  // Fixed local example and audit fixtures only. The API supplies verified facts.
  emailEvidence?: string;
  supportingEvidence?: string;
  dmEvidence?: string;
}) {
  const { recipient, tone, length, priorContact } = input.preferences;
  const warm = tone === "WARM",
    full = length === "STANDARD";
  const policy = applicationRules(
    input.post ?? "",
    input.instructions,
    recipient,
  );
  const role = field(input.title, 65) || "the open position",
    company = field(input.company, 44);
  const target = role + (company ? " at " + company : "");
  const name = field(input.candidateName, 50);
  const contact =
    recipient === "RECRUITER" ? field(input.recruiterName, 34) : "";
  const hi = join(warm ? "Hi" : "Hello", contact) + ",";
  const sign = warm ? "Thanks" : "Best";
  const end = name ? sign + ",\n" + name : "Thank you.";
  const first =
    input.facts?.[0]?.sentence ?? actionSentence(input.emailEvidence);
  const second =
    input.facts?.[1]?.sentence ?? actionSentence(input.supportingEvidence);
  const dmFact = input.facts
    ? first
    : actionSentence(input.dmEvidence) || first;
  const ref = policy.reference;
  const refLine = ref ? "Reference " + ref + "." : "";

  const openingTitle =
    role === "the open position"
      ? target
      : "the " + role + " role" + (company ? " at " + company : "");
  const copy = {
    RECRUITER: {
      subject: role + " application",
      open: warm
        ? "I’d like to be considered for " + openingTitle + "."
        : "I’m applying for " + openingTitle + ".",
      ask: warm
        ? "Would you be open to a short screening call?"
        : "Is the team scheduling interviews?",
      dm: "Are you recruiting for " + openingTitle + "?",
      request: "Could we connect about hiring for " + openingTitle + "?",
      next: "Is there anything else you need to assess my fit?",
      fresh:
        "Is the team still accepting applications for " + openingTitle + "?",
    },
    FOUNDER: {
      subject: role + " — first priorities",
      open: warm
        ? "I’d love to learn where " + openingTitle + " fits into your plans."
        : "I’m exploring " +
          openingTitle +
          " with a question about your product.",
      ask: warm
        ? "What would you most like this hire to ship first?"
        : "Which customer problem would this hire tackle first?",
      dm:
        "What’s the first problem you’d hand to the next " +
        (role === "the open position" ? "person you hire" : role) +
        (company ? " at " + company : "") +
        "?",
      request: "Could we connect about your plans for " + openingTitle + "?",
      next: "Which customer need is shaping the hire?",
      fresh: "What would a good first month look like in " + openingTitle + "?",
    },
    HIRING_MANAGER: {
      subject: role + " — team priorities",
      open: warm
        ? "I’d like to join your team in " + openingTitle + "."
        : "I’m considering " + openingTitle + ".",
      ask: actionSentence(first)
        ? warm
          ? "Would it help to walk through the decisions behind that work?"
          : "Which part of that work would be useful to discuss?"
        : "Which skills matter most on your team right now?",
      dm: "What would I work on first in " + openingTitle + "?",
      request:
        "Could we connect about the work your team has planned for " +
        openingTitle +
        "?",
      next: "Would a short example of my work help your review?",
      fresh:
        "What would your team want to see in a work sample for " +
        openingTitle +
        "?",
    },
    EMPLOYEE_REFERRAL: {
      subject: "Your perspective on " + role,
      open: warm
        ? "I’m considering " +
          openingTitle +
          " and would value an employee’s perspective."
        : "I have a question about " + openingTitle + ".",
      ask: warm
        ? "If you’re comfortable, could you share how referrals work there?"
        : "Could you tell me how referrals work there? No pressure if you’re unsure.",
      dm: "Do you know how referrals work for " + openingTitle + "?",
      request:
        "I’m exploring " +
        openingTitle +
        ". Could we connect about your experience there?",
      next: "If a referral isn’t a fit, is there a public application route you recommend?",
      fresh: "Is " + openingTitle + " open to employee referrals?",
    },
  }[recipient];
  const opening = priorContact
    ? "I’m checking back about " + openingTitle + "."
    : copy.open;
  const proof = join(first, full && second !== first && second);
  const body = [hi, join(opening, refLine), proof, copy.ask, end]
    .filter(Boolean)
    .join("\n\n");
  const chatGreeting = hi.slice(0, -1) + (warm ? "!" : ",");
  const checkIn = {
    RECRUITER: "Is the search still open?",
    FOUNDER: "Are you still hiring for this priority?",
    HIRING_MANAGER: "Is there a particular project you’d like to hear about?",
    EMPLOYEE_REFERRAL: "Is there a better person to ask about referrals?",
  }[recipient];
  const dm = join(
    priorContact && "I’m checking back about " + openingTitle + ".",
    dmFact,
    priorContact ? checkIn : copy.dm,
    refLine,
  );
  const chat = (text: string) => chatGreeting + (warm ? " " : "\n") + text;
  const briefInvitation = chat(join(copy.request, refLine));
  const withProof = chat(join(actionSentence(first), copy.request, refLine));
  const invitation =
    full && withProof.length <= connectionLimit ? withProof : briefInvitation;
  const connection =
    invitation.length <= connectionLimit
      ? invitation
      : chat(join("Could we connect about " + role + "?", refLine));
  const follow = priorContact
    ? join("I’m following up about " + openingTitle + ".", copy.next)
    : copy.fresh;
  const followUp = [hi, join(follow, refLine), end].join("\n\n");
  const subject = policy.subject || join(copy.subject, ref && "· " + ref);
  const draft = draftSchema.parse({
    email: { subject, body },
    dm: { body: chat(dm) },
    connection,
    followUp,
  });
  return { ...draft, policy };
}
