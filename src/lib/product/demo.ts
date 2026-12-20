export const demoCandidate = {
  name: "Avery Example",
  skills: "TypeScript, Node.js, PostgreSQL, React",
  experience: "3 years of professional experience in web application development",
  education: "Bachelor of Computer Science",
  projects: "Built a PostgreSQL-backed scheduling service for a fictional organization",
};

export const demoJob = {
  jobTitle: "Backend Engineer", company: "Example Orchard",
  experienceRequirement: "2+ years of professional experience", requiredSkills: "TypeScript, Node.js, PostgreSQL",
  preferredSkills: "Docker, REST APIs", educationRequirement: "Bachelor of Computer Science",
  jobDescription: "Build reliable booking APIs and maintain the service database.",
};

export const demoPost =
  "Example Orchard is hiring a Backend Engineer. The role builds booking APIs and maintains the service database. "
  + "Requirements: 2+ years of professional experience, TypeScript, Node.js, PostgreSQL, and a Bachelor of Computer Science. "
  + "Docker and REST APIs are preferred.";

export const demoResumes = [
  { id: "backend", name: "Avery · Backend", extractedText: [
    "Backend Engineer · TypeScript and Node.js", "3 years of professional experience",
    "Built booking REST APIs with PostgreSQL", "Maintained Docker development environments", "Bachelor of Computer Science",
  ].join("\n") },
  { id: "frontend", name: "Avery · Frontend", extractedText: [
    "Frontend Engineer · React and TypeScript", "3 years of professional experience",
    "Built accessible booking interfaces", "Bachelor of Computer Science",
  ].join("\n") },
  { id: "general", name: "Avery · General", extractedText: [
    "Software Engineer · TypeScript", "1 year of professional experience", "Built small REST APIs",
  ].join("\n") },
] as const;

export const demoTracking = [
  { role: "Backend Engineer", company: "Example Orchard", status: "Shortlisted", next: "Review a sample email before contacting the recruiter" },
  { role: "Platform Engineer", company: "Example Workshop", status: "Applied", next: "Prepare a sample follow-up" },
] as const;
