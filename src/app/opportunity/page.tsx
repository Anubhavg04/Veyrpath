"use client";
import {BusyMark} from "@/components/busy-mark";
import Link from "next/link";
import {
  MatchDetails,
  OutreachSettings,
  ResumeComparison,
} from "@/components/outreach-intelligence";
import type { OutreachPreferences } from "@/lib/product/outreach";
import type { evidenceBreakdown } from "@/lib/product/match";
import Loading from "../loading";
import { useState, useEffect } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  CardFooter,
} from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Sparkles,
  Copy,
  Send,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  BriefcaseBusiness,
} from "lucide-react";
import { toast } from "sonner";

type EditableJob = Record<string, string | null | undefined>;
type GenerationResult = {
  draftVersion?:string;
  usedResumeId?: string | null;
  recipientType?: OutreachPreferences["recipient"] | null;
  connection?: string;
  followUp?: string;
  outreachId: string;
  skippedOutreach: boolean;
  warning?: string;
  email: { subject: string; body: string } | null;
  dm: { body: string } | null;
  matchAnalysis: Partial<ReturnType<typeof evidenceBreakdown>> & {
    outreachNotes?: string[];
    overallMatchPercentage: number;
    recommendation: "APPLY" | "CONSIDER" | "SKIP";
    strengths: string[];
    gaps: string[];
    hardMismatches: string[];
    experienceFit: string;
    experienceRequired: string;
    candidateExperience: string;
    requiredSkillsMatched: string[];
    requiredSkillsMissing: string[];
    preferredSkillsMatched: string[];
    skillMatchPercentage: number;
  };
};
export default function NewOutreachPage() {
  const [resumes, setResumes] = useState<
    { id: string; name: string; isDefault: boolean }[]
  >([]);
  const [postContent, setPostContent] = useState("");
  const [selectedResumeId, setSelectedResumeId] = useState<string>("default");
  const [additionalContext, setAdditionalContext] = useState("");

  // Extraction
  const [isExtracting, setIsExtracting] = useState(false);
  const [extractedJob, setExtractedJob] = useState<EditableJob | null>(null);

  // Generation
  const [isGenerating, setIsGenerating] = useState(false);
  const [results, setResults] = useState<GenerationResult | null>(null);

  // Editable outreach
  const [draftRecipient, setDraftRecipient] = useState<string | null>(null);
  const [emailSubject, setEmailSubject] = useState("");
  const [emailBody, setEmailBody] = useState("");
  const [dmBody, setDmBody] = useState("");
  const [connectionDraft, setConnectionDraft] = useState("");
  const [followUpDraft, setFollowUpDraft] = useState("");
  const [useRecommendation, setUseRecommendation] = useState(false);
  const [preferences, setPreferences] = useState<OutreachPreferences>({
    recipient: "RECRUITER",
    tone: "WARM",
    length: "STANDARD",
    priorContact: false,
  });
  const [analyzed, setAnalyzed] = useState<EditableJob | null>(null);
  const [addedToHub, setAddedToHub] = useState(false);
  const [step, show] = useState(0);
  const [channel, choose] = useState(0);
  const [saving, setSaving] = useState(false);
  function go(index: number) {
    show(index);
    window.scrollTo({ top: 0 });
  }
  async function saveEdits() {
    if (!results) return;
    setSaving(true);
    try {
      const response = await fetch("/api/history/" + results.outreachId, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          version:results.draftVersion,
          emailSubject,
          emailBody,
          linkedinDm: dmBody,
          connectionDraft,
          followUpDraft,
        }),
      });
      if(response.status===409){toast.error("This draft changed elsewhere. Review the saved version before replacing it.");return}
      if (!response.ok) throw Error();
      const {draftVersion}=await response.json()
      setResults(current=>current?.outreachId===results.outreachId&&current?{...current,draftVersion}:current)
      toast.success("Drafts saved to outreach history.");
    } catch {
      toast.error("Drafts could not be saved. Check lengths and retry.");
    } finally {
      setSaving(false);
    }
  }
  // Applications
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("outreach");
    if (!id || !/^[0-9a-f-]{36}$/i.test(id)) return;
    const controller = new AbortController();
    void fetch("/api/history/" + id, { signal: controller.signal })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error);
        const item = data.item;
        if (!controller.signal.aborted) {
          setPostContent(item.originalPost);
          const matchAnalysis = JSON.parse(item.matchAnalysis ?? "{}");
          const saved = matchAnalysis.generationContext;
          setExtractedJob(
            saved?.jobInfo ?? {
              recruiterName: item.recruiterName,
              recruiterDesignation: item.recruiterDesignation,
              recruiterEmail: item.recruiterEmail,
              company: item.company,
              jobTitle: item.jobTitle,
              experienceRequirement: item.experienceRequirement,
              location: item.location,
              workMode: item.workMode,
              joiningRequirement: item.joiningRequirement,
              requiredSkills: item.requiredSkills,
              preferredSkills: item.preferredSkills,
              jobDescription: item.jobDescription,
              applicationInstruction: item.applicationInstruction,
            },
          );
          if (item.resumeId) setSelectedResumeId(item.resumeId);
          if (saved?.preferences) setPreferences(saved.preferences);
          else if (item.recipientType)
            setPreferences((current) => ({
              ...current,
              recipient: item.recipientType,
            }));
          setAdditionalContext(saved?.additionalContext ?? "");
          choose(
            item.emailBody
              ? 0
              : item.linkedinDm
                ? 1
                : item.connectionDraft
                  ? 2
                  : 3,
          );
          setResults({
            outreachId: item.id,
            draftVersion:data.draftVersion,
            usedResumeId: item.resumeId,
            recipientType:
              item.recipientType ??
              saved?.preferences?.recipient ??
              "RECRUITER",
            skippedOutreach: matchAnalysis.recommendation === "SKIP",
            matchAnalysis,
            email: item.emailBody
              ? { subject: item.emailSubject ?? "", body: item.emailBody }
              : null,
            dm: item.linkedinDm ? { body: item.linkedinDm } : null,
            connection: item.connectionDraft,
            followUp: item.followUpDraft,
          });
          setEmailSubject(item.emailSubject ?? "");
          setEmailBody(item.emailBody ?? "");
          setDmBody(item.linkedinDm ?? "");
          setConnectionDraft(item.connectionDraft ?? "");
          setFollowUpDraft(item.followUpDraft ?? "");
          setAnalyzed(saved?.jobInfo ?? null);
          setAddedToHub(!!item.crmApplication);
          show(3);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted)
          toast.error("Could not open saved outreach.");
      });
    return () => controller.abort();
  }, []);

  const [isAddingToHub, setIsAddingToHub] = useState(false);

  // ============================================================
  // LOAD RESUMES
  // ============================================================

  useEffect(() => {
    const loadResumes = async () => {
      try {
        const res = await fetch("/api/resumes");

        if (!res.ok) {
          throw new Error("Failed to fetch resumes");
        }

        const data = await res.json();

        if (data.resumes) {
          setResumes(data.resumes);

          const defaultResume = data.resumes.find(
            (r: { isDefault: boolean }) => r.isDefault,
          );

          if (new URLSearchParams(window.location.search).has("outreach"))
            return;
          if (defaultResume) {
            setSelectedResumeId(defaultResume.id);
          } else if (data.resumes.length > 0) {
            setSelectedResumeId(data.resumes[0].id);
          }
        }
      } catch (error) {
        console.error("Failed to load resumes:", error);

        toast.error("Failed to load resumes.");
      }
    };

    loadResumes();
  }, []);

  // ============================================================
  // EXTRACT JOB INFORMATION
  // ============================================================

  const handleExtract = async () => {
    if (!postContent.trim()) {
      toast.error("Please paste a LinkedIn job post first.");
      return;
    }

    setIsExtracting(true);

    try {
      const res = await fetch("/api/extract", {
        method: "POST",
        signal: AbortSignal.timeout(90000),
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          postContent: postContent.trim(),
        }),
      });

      const data = await res.json();

      if (data.success) {
        window.history.replaceState(null, "", "/opportunity");
        setAnalyzed(null);
        setExtractedJob(data.job);
        setResults(null);
        setAddedToHub(false);
        go(1);

        toast.success("Job information extracted successfully.");
      } else {
        toast.error(data.error || "Failed to extract job info.");
      }
    } catch (error) {
      console.error("Extraction error:", error);

      toast.error("An error occurred during extraction.");
    } finally {
      setIsExtracting(false);
    }
  };

  // ============================================================
  // EDIT EXTRACTED JOB
  // ============================================================

  const handleJobFieldChange = (field: string, value: string) => {
    setExtractedJob((prev) => ({
      ...prev,
      [field]: value,
    }));

    // If user edits the JD information after
    // adding to Hub, allow them to add the
    // corrected version again.
  };

  // ============================================================
  // ANALYZE + GENERATE OUTREACH
  // ============================================================

  const handleGenerate = async () => {
    if (!extractedJob) {
      toast.error("Please extract the job information first.");
      return;
    }

    setIsGenerating(true);

    try {
      const res = await fetch("/api/generate", {
        method: "POST",
        signal: AbortSignal.timeout(150000),
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          originalPost: postContent,
          jobInfo: extractedJob,
          resumeId: selectedResumeId !== "default" ? selectedResumeId : null,
          preferences,
          recommendedResume: useRecommendation,
          additionalContext: additionalContext.trim() || null,
        }),
      });

      const data = await res.json();

      if (!res.ok || !data.success) {
        toast.error(data.error || "Failed to analyze job.");
        return;
      }

      // Save complete result
      setAnalyzed(extractedJob);
      setResults(data);
      setAddedToHub(false);
      go(3);
      choose(data.email ? 0 : data.dm ? 1 : data.connection ? 2 : 3);
      window.history.replaceState(
        null,
        "",
        "/opportunity?outreach=" + data.outreachId,
      );
      setDraftRecipient(null);
      setConnectionDraft(data.connection ?? "");
      setFollowUpDraft(data.followUp ?? "");

      // SKIP means no email / DM generated
      if (
        data.skippedOutreach ||
        data.matchAnalysis?.recommendation === "SKIP"
      ) {
        setEmailSubject("");
        setEmailBody("");
        setDmBody("");

        toast.warning(
          `Job analyzed: ${
            data.matchAnalysis?.overallMatchPercentage ?? 0
          }% match. Skipping outreach.`,
        );

        return;
      }

      // APPLY / CONSIDER
      // A partial retry must never inherit another opportunity's text.
      setEmailSubject(data.email?.subject ?? "");
      setEmailBody(data.email?.body ?? "");
      setDmBody(data.dm?.body ?? "");

      if (data.warning) toast.warning(data.warning);
      else toast.success("Match analyzed and outreach generated!");
    } catch (error) {
      console.error("Generation error:", error);

      toast.error("An error occurred during generation.");
    } finally {
      setIsGenerating(false);
    }
  };

  // ============================================================
  // ADD TO APPLICATION HUB
  // ============================================================

  const handleAddToHub = async () => {
    const trackedJob = analyzed ?? extractedJob;
    if (!trackedJob || !results) {
      toast.error("Please analyze the job before adding it to Applications.");
      return;
    }

    if (addedToHub) {
      toast.info("This job is already in your Applications.");
      return;
    }

    setIsAddingToHub(true);

    try {
      const res = await fetch("/api/crm", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          // Keep full extracted job data
          jobInfo: trackedJob,

          // Also send important fields at top-level
          jobTitle:
            trackedJob.jobTitle ||
            trackedJob.title ||
            trackedJob.position ||
            "",

          company: trackedJob.company || "",

          recruiterName: trackedJob.recruiterName || null,

          recruiterDesignation: trackedJob.recruiterDesignation || null,

          recruiterEmail: trackedJob.recruiterEmail || null,

          location: trackedJob.location || null,

          workMode: trackedJob.workMode || null,

          experienceRequirement: trackedJob.experienceRequirement || null,

          requiredSkills: trackedJob.requiredSkills || null,

          preferredSkills: trackedJob.preferredSkills || null,

          jobDescription: trackedJob.jobDescription || null,

          jobUrl: trackedJob.jobUrl || null,

          originalPost: postContent,

          resumeId: results.usedResumeId ?? null,

          matchScore: results.matchAnalysis?.overallMatchPercentage ?? 0,

          matchAnalysis: results.matchAnalysis,

          outreachId: results.outreachId ?? null,
        }),
      });

      const data = await res.json();

      if (!res.ok || !data.success) {
        toast.error(data.error || "Failed to add job to Applications.");
        return;
      }

      setAddedToHub(true);

      toast.success("Added to Applications!");
    } catch (error) {
      console.error("Add to Applications error:", error);

      toast.error("Something went wrong while adding the job.");
    } finally {
      setIsAddingToHub(false);
    }
  };

  // ============================================================
  // CREATE GMAIL DRAFT
  // ============================================================

  const resolvedRecipient =
    draftRecipient ??
    (results?.recipientType === "RECRUITER"
      ? ((analyzed ?? extractedJob)?.recruiterEmail ?? "")
      : "");

  const handleCreateDraft = async () => {
    if (!results || !results.outreachId) {
      toast.error("No outreach found.");
      return;
    }

    // Safety check
    if (results.matchAnalysis?.recommendation === "SKIP") {
      toast.error("This job is marked SKIP. Gmail draft will not be created.");
      return;
    }

    if (!resolvedRecipient.trim()) {
      toast.error(
        "Add the recipient’s email address before creating the Gmail draft.",
      );
      return;
    }

    if (!emailSubject.trim()) {
      toast.error("Email subject is empty.");
      return;
    }

    if (!emailBody.trim()) {
      toast.error("Email body is empty.");
      return;
    }

    try {
      if (
        !window.confirm(
          "Save this reviewed message as a Gmail draft for " +
            resolvedRecipient +
            "? Nothing will be sent.",
        )
      )
        return;
      const res = await fetch("/api/gmail/draft", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          to: resolvedRecipient,
          subject: emailSubject,
          body: emailBody,
          outreachId: results.outreachId,
        }),
      });

      const data = await res.json();

      if (data.success) {
        toast.success("Gmail draft created successfully!");
      } else {
        toast.error(data.error || "Failed to create draft.");
      }
    } catch (error) {
      console.error("Gmail draft error:", error);

      toast.error("An error occurred while creating the draft.");
    }
  };

  // ============================================================
  // COPY
  // ============================================================

  const copyToClipboard = async (text: string) => {
    if (!text) {
      toast.error("Nothing to copy.");
      return;
    }

    try {
      await navigator.clipboard.writeText(text);

      toast.success("Copied to clipboard!");
    } catch {
      toast.error("Failed to copy.");
    }
  };

  // ============================================================
  // HELPERS
  // ============================================================

  const recommendation = results?.matchAnalysis?.recommendation;

  const isSkipped =
    recommendation === "SKIP" || results?.skippedOutreach === true;

  const isApply = recommendation === "APPLY";

  const isConsider = recommendation === "CONSIDER";

  const score = results?.matchAnalysis?.overallMatchPercentage ?? 0;

  // ============================================================
  // UI
  // ============================================================

  return (
    <div className="max-w-4xl mx-auto space-y-6 pb-24">
      {/* ====================================================== */}
      {/* HEADER */}
      {/* ====================================================== */}

      <div>
        <h1 className="text-3xl font-bold tracking-tight">New opportunity</h1>
        <Link className="text-sm underline" href="/account">
          View AI usage limits
        </Link>

        {extractedJob && (
          <p>
            {[
              step >= 3 && analyzed ? analyzed.jobTitle : extractedJob.jobTitle,
              step >= 3 && analyzed ? analyzed.company : extractedJob.company,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        )}
      </div>
      <div className="steps journey-steps" aria-label="Opportunity progress">
        {["Job post", "Review", "Resumes", "Match", "Outreach"].map(
          (title, i) => (
            <button
              key={title}
              aria-current={i === step ? "step" : undefined}
              disabled={
                isGenerating ||
                isExtracting ||
                (i > 0 && !extractedJob) ||
                (i > 2 && !results) ||
                (i === 4 && (isSkipped || !(results?.email || results?.dm || results?.connection || results?.followUp)))
              }
              onClick={() => go(i)}
            >
              <span>{i + 1}</span> {title}
            </button>
          ),
        )}
      </div>
      <p className="instruction">
        Step {step + 1} of 5 ·{" "}
        {
          [
            "Paste the full listing, including application instructions.",
            "Correct missing details before choosing a resume.",
            "Compare versions or use your default resume.",
            "Check the evidence and gaps before deciding whether to apply.",
            "Review each draft and save edits. Creating a Gmail draft does not send it.",
          ][step]
        }
      </p>
      {(isGenerating || isExtracting) && (
        <Loading
          label={
            isGenerating
              ? "Checking evidence and preparing outreach…"
              : "Reading the job post…"
          }
        />
      )}
      {step === 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Job post</CardTitle>

            <CardDescription>
              Include the role, responsibilities and requirements.
            </CardDescription>
          </CardHeader>

          <CardContent>
            <Textarea
              aria-label="Job post"
              placeholder={`We're Hiring | Full Stack Developer...

Location: Gurugram
Experience: 2-3 Years...`}
              className="min-h-[250px] resize-y"
              value={postContent}
              onChange={(e) => setPostContent(e.target.value)}
              disabled={isExtracting || isGenerating}
            />
          </CardContent>

          <CardFooter>
            <Button
              onClick={handleExtract}
              disabled={isExtracting || isGenerating}
              className="w-full sm:w-auto"
            >
              {isExtracting ? (
                <>
                  <BusyMark/>
                  Extracting Info...
                </>
              ) : (
                <>
                  <Sparkles className="mr-2 h-4 w-4" />
                  Review job details
                </>
              )}
            </Button>
          </CardFooter>
        </Card>
      )}
      {/* ====================================================== */}
      {/* 2. EXTRACTED JOB */}
      {/* ====================================================== */}

      {extractedJob && (
        <div hidden={step !== 1 && step !== 2}>
          <Card>
            <div hidden={step !== 1}>
              <CardHeader>
                <CardTitle>Check the job details</CardTitle>

                <CardDescription>
                  Review and edit the extracted details before generating your
                  outreach.
                </CardDescription>
              </CardHeader>

              <CardContent className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  {/* Recruiter */}
                  <div className="space-y-2">
                    <Label htmlFor="field-recruiter-name">Recruiter Name</Label>

                    <Input
                      id="field-recruiter-name"
                      value={extractedJob.recruiterName || ""}
                      onChange={(e) =>
                        handleJobFieldChange("recruiterName", e.target.value)
                      }
                      placeholder="Unknown"
                    />
                  </div>

                  {/* Email */}
                  <div className="space-y-2">
                    <Label htmlFor="field-recruiter-email">
                      Recruiter Email
                    </Label>

                    <Input
                      id="field-recruiter-email"
                      value={extractedJob.recruiterEmail || ""}
                      onChange={(e) =>
                        handleJobFieldChange("recruiterEmail", e.target.value)
                      }
                      placeholder="Unknown"
                    />
                  </div>

                  {/* Company */}
                  <div className="space-y-2">
                    <Label htmlFor="field-company">Company</Label>

                    <Input
                      id="field-company"
                      value={extractedJob.company || ""}
                      onChange={(e) =>
                        handleJobFieldChange("company", e.target.value)
                      }
                      placeholder="Unknown"
                    />
                  </div>

                  {/* Job Title */}
                  <div className="space-y-2">
                    <Label htmlFor="field-job-title">Job Title</Label>

                    <Input
                      id="field-job-title"
                      value={extractedJob.jobTitle || ""}
                      onChange={(e) =>
                        handleJobFieldChange("jobTitle", e.target.value)
                      }
                      placeholder="Unknown"
                    />
                  </div>

                  {/* Experience */}
                  <div className="space-y-2">
                    <Label htmlFor="field-experience">Experience</Label>

                    <Input
                      id="field-experience"
                      value={extractedJob.experienceRequirement || ""}
                      onChange={(e) =>
                        handleJobFieldChange(
                          "experienceRequirement",
                          e.target.value,
                        )
                      }
                      placeholder="Unknown"
                    />
                  </div>

                  {/* Location */}
                  <div className="space-y-2">
                    <Label htmlFor="field-location">Location</Label>

                    <Input
                      id="field-location"
                      value={extractedJob.location || ""}
                      onChange={(e) =>
                        handleJobFieldChange("location", e.target.value)
                      }
                      placeholder="Unknown"
                    />
                  </div>
                </div>

                {/* Required Skills */}
                <div className="space-y-2">
                  <Label htmlFor="field-required-skills">Required Skills</Label>

                  <Input
                    id="field-required-skills"
                    value={extractedJob.requiredSkills || ""}
                    onChange={(e) =>
                      handleJobFieldChange("requiredSkills", e.target.value)
                    }
                    placeholder="None mentioned"
                  />
                </div>
                <Label htmlFor="instructions">
                  Application instructions and requested subject
                </Label>
                <Textarea
                  id="instructions"
                  value={extractedJob.applicationInstruction ?? ""}
                  onChange={(e) =>
                    handleJobFieldChange(
                      "applicationInstruction",
                      e.target.value,
                    )
                  }
                  placeholder="Subject: Application for Full Stack Developer"
                />
                <Button onClick={() => go(2)}>Choose resume →</Button>
              </CardContent>
            </div>
            <div hidden={step !== 2}>
              <CardContent className="space-y-4">
                <ResumeComparison
                  key={JSON.stringify(extractedJob)}
                  job={extractedJob}
                  selected={selectedResumeId}
                  recommend={(id, automatic) => {
                    setSelectedResumeId(id);
                    setUseRecommendation(automatic);
                  }}
                />
                <OutreachSettings value={preferences} update={setPreferences} />

                {/* Resume + Context */}
                <div className="pt-4 mt-4 border-t border-dashed grid gap-6 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label>Resume for analysis</Label>

                    <Select
                      value={selectedResumeId}
                      onValueChange={(val) => {
                        setSelectedResumeId(val || "default");
                        setUseRecommendation(false);
                      }}
                    >
                      <SelectTrigger aria-label="Resume for analysis">
                        <SelectValue>
                          {resumes.find(
                            (resume) => resume.id === selectedResumeId,
                          )?.name ??
                            (resumes.length
                              ? "Select a resume"
                              : "Use profile only")}
                        </SelectValue>
                      </SelectTrigger>

                      <SelectContent>
                        {resumes.map((resume) => (
                          <SelectItem key={resume.id} value={resume.id}>
                            {resume.name} {resume.isDefault && "(Default)"}
                          </SelectItem>
                        ))}

                        {resumes.length === 0 && (
                          <SelectItem value="default">
                            No resumes found
                          </SelectItem>
                        )}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="field-additional-context-optional-">
                      Additional Context (Optional)
                    </Label>

                    <Input
                      id="field-additional-context-optional-"
                      value={additionalContext}
                      onChange={(e) => setAdditionalContext(e.target.value)}
                      placeholder="e.g. Prioritize my scheduling project"
                    />
                  </div>
                </div>
              </CardContent>

              <CardFooter>
                <Button
                  onClick={handleGenerate}
                  disabled={isGenerating || !extractedJob}
                  size="lg"
                  className="w-full"
                >
                  {isGenerating ? (
                    <>
                      <BusyMark/>
                      Analyzing...
                    </>
                  ) : (
                    <>
                      <Sparkles className="mr-2 h-4 w-4" />
                      Analyze fit and draft outreach
                    </>
                  )}
                </Button>
              </CardFooter>
            </div>
          </Card>
        </div>
      )}

      {/* ====================================================== */}
      {/* RESULTS */}
      {/* ====================================================== */}

      {results && (
        <div className="space-y-6">
          {/* ================================================== */}
          {/* MATCH ANALYSIS */}
          {/* ================================================== */}

          {step === 3 && (
            <>
              <Card>
                <CardHeader className="bg-muted/50 border-b">
                  <CardTitle className="flex items-center justify-between">
                    <span>Your fit</span>

                    <Badge
                      variant={score >= 70 ? "default" : "secondary"}
                      className="text-sm"
                    >
                      {score}% {results.matchAnalysis.reason ? "documented alignment" : "overall fit"}
                    </Badge>
                  </CardTitle>
                </CardHeader>

                <CardContent className="pt-6 space-y-5">
                  {/* ============================= */}
                  {/* RECOMMENDATION */}
                  {/* ============================= */}

                  <div
                    className={`rounded-lg border p-4 ${
                      isApply
                        ? "border-green-500/30 bg-green-500/5"
                        : isConsider
                          ? "border-amber-500/30 bg-amber-500/5"
                          : "border-red-500/30 bg-red-500/5"
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      {isApply ? (
                        <CheckCircle2 className="h-5 w-5 text-green-600" />
                      ) : isConsider ? (
                        <AlertTriangle className="h-5 w-5 text-amber-600" />
                      ) : (
                        <XCircle className="h-5 w-5 text-red-600" />
                      )}

                      <span className="font-semibold">Recommendation</span>

                      <Badge variant={isApply ? "default" : "secondary"}>
                        {recommendation}
                      </Badge>
                    </div>

                    {results.matchAnalysis.experienceFit && (
                      <p className="text-sm text-muted-foreground mt-2">
                        {results.matchAnalysis.experienceFit}
                      </p>
                    )}

                    {/* ================================================= */}
                    {/* APPLICATION HUB */}
                    {/* ================================================= */}

                    <div className="mt-4 pt-4 border-t flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                      <div>
                        <p className="text-sm font-medium">
                          Track this opportunity
                        </p>

                        <p className="text-xs text-muted-foreground">
                          Save for later. No application or message is sent.
                        </p>
                      </div>

                      <Button
                        onClick={handleAddToHub}
                        disabled={isAddingToHub || addedToHub}
                        variant={addedToHub ? "secondary" : "default"}
                      >
                        {isAddingToHub ? (
                          <>
                            <BusyMark/>
                            Adding...
                          </>
                        ) : addedToHub ? (
                          <>
                            <CheckCircle2 className="mr-2 h-4 w-4" />
                            Tracked
                          </>
                        ) : (
                          <>
                            <BriefcaseBusiness className="mr-2 h-4 w-4" />
                            Track opportunity
                          </>
                        )}
                      </Button>
                    </div>
                  </div>

                  {!isSkipped && (results.email || results.dm || results.connection || results.followUp) && (
                    <Button onClick={() => go(4)}>Review outreach →</Button>
                  )}
                  <details>
                    <summary>Strengths, gaps and experience</summary>

                    <div>
                      <h4 className="font-semibold text-sm mb-2 flex items-center text-green-600 dark:text-green-400">
                        <CheckCircle2 className="mr-2 h-4 w-4" />
                        Strengths
                      </h4>

                      {results.matchAnalysis.strengths?.length > 0 ? (
                        <ul className="list-disc pl-5 text-sm text-muted-foreground space-y-1">
                          {results.matchAnalysis.strengths.map(
                            (strength: string, i: number) => (
                              <li key={i}>{strength}</li>
                            ),
                          )}
                        </ul>
                      ) : (
                        <p className="text-sm text-muted-foreground">
                          No strong matches identified.
                        </p>
                      )}
                    </div>

                    {/* ============================= */}
                    {/* POTENTIAL GAPS */}
                    {/* ============================= */}

                    <div>
                      <h4 className="font-semibold text-sm mb-2 flex items-center text-amber-600 dark:text-amber-500">
                        <AlertTriangle className="mr-2 h-4 w-4" />
                        Potential Gaps
                      </h4>

                      {results.matchAnalysis.gaps?.length > 0 ? (
                        <ul className="list-disc pl-5 text-sm text-muted-foreground space-y-1">
                          {results.matchAnalysis.gaps.map(
                            (gap: string, i: number) => (
                              <li key={i}>{gap}</li>
                            ),
                          )}
                        </ul>
                      ) : (
                        <p className="text-sm text-muted-foreground">
                          No major gaps identified.
                        </p>
                      )}
                    </div>

                    {/* ============================= */}
                    {/* EXPERIENCE */}
                    {/* ============================= */}

                    {results.matchAnalysis.experienceRequired && (
                      <div className="border-t pt-4">
                        <div className="grid gap-3 sm:grid-cols-2">
                          <div>
                            <p className="text-xs text-muted-foreground">
                              Required Experience
                            </p>

                            <p className="text-sm font-medium">
                              {results.matchAnalysis.experienceRequired}
                            </p>
                          </div>

                          <div>
                            <p className="text-xs text-muted-foreground">
                              Candidate Experience
                            </p>

                            <p className="text-sm font-medium">
                              {results.matchAnalysis.candidateExperience}
                            </p>
                          </div>
                        </div>
                      </div>
                    )}
                  </details>
                  {/* ============================= */}
                  {/* SKIP MESSAGE */}
                  {/* ============================= */}

                  {isSkipped && (
                    <div className="rounded-lg border border-red-500/30 bg-red-500/5 p-4">
                      <div className="flex items-center gap-2 font-semibold text-red-600">
                        <XCircle className="h-5 w-5" />
                        Outreach skipped
                      </div>

                      <p className="text-sm text-muted-foreground mt-2">
                        This job does not meet the minimum match criteria. No
                        email, LinkedIn DM, or Gmail draft was generated.
                      </p>
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* ================================================== */}
              <MatchDetails value={results.matchAnalysis} />
            </>
          )}
          {step >= 3 && results.matchAnalysis.outreachNotes?.map(note=><p key={note} className="text-sm" role="status">{note}</p>)}
          {step === 4 && (
            <>
              <p>
                Check the employer’s instructions before using these drafts. Nothing has been sent or attached.
                Review the facts, then save edits to history.
              </p>
              {extractedJob?.applicationInstruction && (
                <p className="whitespace-pre-line">
                  {extractedJob.applicationInstruction}
                </p>
              )}
              <div className="steps" role="group" aria-label="Outreach draft">
                {[
                  "Email",
                  "LinkedIn DM",
                  "Connection request",
                  preferences.priorContact ? "Follow-up" : "Alternative opener",
                ].map((name, i) => (
                  <button
                    key={name}
                    disabled={
                      i === 0
                        ? !results.email
                        : i === 1
                          ? !results.dm
                          : i === 2
                            ? !results.connection
                            : !results.followUp
                    }
                    aria-pressed={channel === i}
                    onClick={() => choose(i)}
                  >
                    {name}
                  </button>
                ))}
              </div>
              {(channel === 2 || channel === 3) && (
                <>
                  {!!(results.connection || results.followUp) && (
                    <Card>
                      <CardHeader>
                        <CardTitle>
                          {channel === 2 ? "Connection request" : preferences.priorContact ? "Follow-up" : "Alternative opener"}
                        </CardTitle>
                      </CardHeader>
                      <CardContent className="space-y-3">
                        {channel === 2 ? (
                          <>
                            <Label htmlFor="linkedin-connection-draft">
                              LinkedIn connection request
                            </Label>
                            <Textarea
                              id="linkedin-connection-draft"
                              maxLength={200} value={connectionDraft}
                              onChange={(e) =>
                                setConnectionDraft(e.target.value)
                              }
                            />
                            <Button
                              variant="outline"
                              onClick={() =>
                                void copyToClipboard(connectionDraft)
                              }
                            >
                              Copy connection request · {connectionDraft.length}/200
                            </Button>
                          </>
                        ) : (
                          <>
                            <Label className="block" htmlFor="follow-up-draft">
                              {preferences.priorContact ? "Follow-up draft" : "First contact · no earlier contact confirmed"}
                            </Label>
                            <Textarea
                              id="follow-up-draft"
                              value={followUpDraft}
                              onChange={(e) => setFollowUpDraft(e.target.value)}
                            />
                            <Button
                              variant="outline"
                              onClick={() =>
                                void copyToClipboard(followUpDraft)
                              }
                            >
                              {preferences.priorContact ? "Copy follow-up" : "Copy opener"}
                            </Button>
                          </>
                        )}
                      </CardContent>
                    </Card>
                  )}
                </>
              )}
              {/* ================================================== */}

              {channel === 0 && !isSkipped && results.email && (
                <Card>
                  <CardHeader>
                    <CardTitle>Email</CardTitle>
                  </CardHeader>

                  <CardContent className="space-y-4">
                    {/* To */}
                    <div className="space-y-2">
                      <Label htmlFor="field-to-">To:</Label>

                      <Input
                        id="field-to-"
                        type="email"
                        aria-label="Draft recipient"
                        placeholder="Recipient email"
                        value={resolvedRecipient}
                        onChange={(event) =>
                          setDraftRecipient(event.target.value)
                        }
                      />
                    </div>

                    {/* Subject */}
                    <div className="space-y-2">
                      <Label htmlFor="field-subject-">Subject:</Label>

                      <Input
                        id="field-subject-"
                        value={emailSubject}
                        onChange={(e) => setEmailSubject(e.target.value)}
                      />
                    </div>

                    {/* Body */}
                    <div className="space-y-2">
                      <Label htmlFor="field-body-">Body:</Label>

                      <Textarea
                        id="field-body-"
                        value={emailBody}
                        onChange={(e) => setEmailBody(e.target.value)}
                        className="min-h-[200px]"
                      />
                    </div>
                  </CardContent>

                  <CardFooter className="flex gap-2">
                    <Button
                      variant="outline"
                      onClick={() => copyToClipboard(emailBody)}
                    >
                      <Copy className="mr-2 h-4 w-4" />
                      Copy Body
                    </Button>

                    <Button onClick={handleCreateDraft}>
                      <Send className="mr-2 h-4 w-4" />
                      Create Gmail draft
                    </Button>
                  </CardFooter>
                </Card>
              )}

              {/* ================================================== */}
              {/* LinkedIn DM */}
              {/* ================================================== */}

              {channel === 1 && !isSkipped && results.dm && (
                <Card>
                  <CardHeader>
                    <CardTitle>LINKEDIN DM</CardTitle>

                    <CardDescription>
                      Keep it short and conversational.
                    </CardDescription>
                  </CardHeader>

                  <CardContent>
                    <Textarea
                      value={dmBody}
                      onChange={(e) => setDmBody(e.target.value)}
                      className="min-h-[120px]"
                    />
                  </CardContent>

                  <CardFooter>
                    <Button
                      variant="outline"
                      onClick={() => copyToClipboard(dmBody)}
                    >
                      <Copy className="mr-2 h-4 w-4" />
                      Copy DM
                    </Button>
                  </CardFooter>
                </Card>
              )}
              <div className="flex flex-wrap gap-3">
                <Button disabled={saving} onClick={saveEdits}>
                  {saving ? "Saving…" : "Save edits"}
                </Button>
                <Button
                  variant="outline"
                  disabled={addedToHub || isAddingToHub}
                  onClick={handleAddToHub}
                >
                  {addedToHub ? "Tracked" : "Track opportunity"}
                </Button>
                <Link href="/crm">Applications ↗</Link>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}

