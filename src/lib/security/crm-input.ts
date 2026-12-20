import { z } from "zod";
import { ApplicationSource, CRMApplicationStatus, CRMActivityType, CRMFollowUpStatus } from "@prisma/client";
import { emailSchema } from "@/lib/security/auth";
import { optionalUrl, readJson } from "@/lib/security/input";

const field = z.string().trim().max(255).nullish();
const text = z.string().max(24000).nullish();
const nullableUrl = optionalUrl.or(z.literal("")).transform(value => value === "" ? null : value);
const id = z.uuid().or(z.literal("")).nullish();
const date = z.iso.datetime({ offset: true }).nullish();

export const contactFields = z.object({
  name: field, designation: field, email: emailSchema.or(z.literal("")).nullish(),
  linkedinUrl: nullableUrl, phone: field, notes: text, companyId: id,
});
const company = z.object({ name: field, website: nullableUrl, industry: field, location: field, description: text, notes: text });
const job = z.object({
  jobTitle: field, title: field, jobUrl: nullableUrl, url: nullableUrl, jobDescription: text, description: text,
  location: field, workMode: field, workType: field, experience: field, experienceRequirement: field,
  requiredSkills: text, skills: text, preferredSkills: text, company: z.union([field, company]),
  companyName: field, organization: field, employer: field, recruiterName: field, contactName: field,
  recruiter: field, recruiterFullName: field, contact: field, recruiterEmail: emailSchema.or(z.literal("")).nullish(),
  contactEmail: emailSchema.or(z.literal("")).nullish(), email: emailSchema.or(z.literal("")).nullish(),
  linkedinUrl: nullableUrl, recruiterLinkedin: nullableUrl, linkedin: nullableUrl, linkedinProfile: nullableUrl,
  phone: field, recruiterPhone: field, contactPhone: field, recruiterDesignation: field, designation: field,
  contactDesignation: field,
});
export const createApplication = job.extend({
  jobInfo: job.optional(), companyName: field, company: z.union([field, company]),
  contact: contactFields.nullish(), outreachId: id, resumeId: id, notes: text,
  originalPost: text, source: z.nativeEnum(ApplicationSource).nullish(), matchScore: z.number().int().min(0).max(100).nullish(),
  priority: z.number().int().min(0).max(10).optional(), status: z.nativeEnum(CRMApplicationStatus).optional(),
});
export const applicationUpdate = z.object({
  status: z.nativeEnum(CRMApplicationStatus).optional(), notes: text, jobTitle: field,
  jobUrl: optionalUrl.or(z.literal("")), jobDescription: text, location: field, workMode: field,
  experienceRequirement: field, requiredSkills: text, preferredSkills: text,
  priority: z.number().int().min(0).max(10).optional(),
});
export const activityInput = z.object({ type: z.nativeEnum(CRMActivityType), title: field, description: text, activityDate: date, applicationId: id });
export const followUpInput = z.object({
  followUpId: id, id, title: field, description: text, dueDate: date, status: z.nativeEnum(CRMFollowUpStatus).optional(),
});
export const companyNotes = z.object({ notes: text });
export async function parseInput<T>(req: Request, schema: z.ZodType<T>) {
  try {
    const result = schema.safeParse(await readJson(req));
    return result.success ? result.data : null;
  } catch { return null; }
}
