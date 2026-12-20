"use client";
import {BusyMark} from "@/components/busy-mark";

import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  CardFooter,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { Save } from "lucide-react";

import Loading from "../loading";
const sections = [
  ["targetRoles", "Target roles"],
  ["skills", "Skills"],
  ["experience", "Experience"],
  ["projects", "Projects"],
  ["education", "Education"],
  ["internships", "Internships"],
  ["achievements", "Achievements"],
  ["preferredLocations", "Preferred locations"],
  ["otherInformation", "Other information"],
];
export default function ProfilePage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [profile, setProfile] = useState<Record<string, string | null> | null>(
    null,
  );
  const [saved, setSaved] = useState<typeof profile>(null);
  const [editing, edit] = useState(false);
  const [hint, suggest] = useState<{ skills: string; source: string }>();
  const dirty = JSON.stringify(saved) !== JSON.stringify(profile);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = true;
    };
    const leave = (e: MouseEvent) => {
      if (
        e.target instanceof Element &&
        e.target.closest("a") &&
        !confirm("Discard unsaved profile changes?")
      )
        e.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    document.addEventListener("click", leave, true);
    return () => {
      window.removeEventListener("beforeunload", warn);
      document.removeEventListener("click", leave, true);
    };
  }, [dirty]);
  useEffect(() => {
    const controller = new AbortController();
    void fetch("/api/profile", { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error();
        const data = await response.json();
        if (!controller.signal.aborted) {
          setProfile(data.profile);
          setSaved(data.profile);
          suggest(data.suggestion);
          edit(!Object.keys(data.profile).length);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) toast.error("Failed to fetch profile");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, []);

  const handleChange = (field: string, value: string) => {
    setProfile({ ...profile, [field]: value });
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await fetch("/api/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(profile),
      });
      const data = await res.json();
      if (data.success) {
        toast.success("Profile saved successfully");
        setProfile(data.profile);
        setSaved(data.profile);
        window.dispatchEvent(
          new CustomEvent("profile-saved", { detail: data.profile.name }),
        );
        edit(false);
        window.scrollTo(0, 0);
      } else {
        toast.error(data.error || "Failed to save profile");
      }
    } catch {
      toast.error("An error occurred while saving");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <Loading label="Opening your profile…" />;
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Profile</h1>
        <p className="text-muted-foreground mt-2">
          This information will be used to analyze job matches and personalize
          outreach.
        </p>
      </div>

      {!profile ? (
        <p role="alert">Profile unavailable. Reload to retry.</p>
      ) : !editing ? (
        <div className="space-y-3">
          <h2 className="text-2xl font-semibold">
            {profile.name || "Your career"}
          </h2>
          <p>
            {sections.filter(([key]) => profile[key]?.trim()).length} of{" "}
            {sections.length} optional sections filled. Add only experience you
            can support.
          </p>
          <progress
            aria-label="Profile sections filled"
            max={sections.length}
            value={sections.filter(([key]) => profile[key]?.trim()).length}
          />
          <Button onClick={() => edit(true)}>Edit profile</Button>
          <dl className="bio">
            {sections.map(([key, label]) => (
              <div key={key}>
                <dt>{label}</dt>
                <dd>{profile[key] || <small>Not provided</small>}</dd>
              </div>
            ))}
          </dl>
        </div>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>
              {dirty ? "Unsaved changes" : "Profile details"}
            </CardTitle>
            {hint && !profile.skills && (
              <div>
                <p>
                  From {hint.source} · {hint.skills}
                </p>
                <Button
                  variant="outline"
                  onClick={() => handleChange("skills", hint.skills)}
                >
                  Use these skills
                </Button>
              </div>
            )}
            <CardDescription>
              Edit your profile manually. The AI will use this alongside your
              resume to generate better emails.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="name">Full Name</Label>
                <Input
                  id="name"
                  value={profile?.name || ""}
                  onChange={(e) => handleChange("name", e.target.value)}
                  placeholder="e.g. Jane Doe"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="targetRoles">Target Roles</Label>
                <Input
                  id="targetRoles"
                  value={profile?.targetRoles || ""}
                  onChange={(e) => handleChange("targetRoles", e.target.value)}
                  placeholder="e.g. Full Stack Developer, Frontend Engineer"
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="skills">Skills</Label>
              <Textarea
                id="skills"
                value={profile?.skills || ""}
                onChange={(e) => handleChange("skills", e.target.value)}
                placeholder="e.g. React, Node.js, MongoDB, TypeScript"
                className="h-20"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="experience">Professional Experience</Label>
                <Textarea
                  id="experience"
                  value={profile?.experience || ""}
                  onChange={(e) => handleChange("experience", e.target.value)}
                  placeholder="Brief summary of professional experience (leave empty if fresher)"
                  className="h-24"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="internships">Internships</Label>
                <Textarea
                  id="internships"
                  value={profile?.internships || ""}
                  onChange={(e) => handleChange("internships", e.target.value)}
                  placeholder="Details of internships"
                  className="h-24"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="projects">Projects</Label>
                <Textarea
                  id="projects"
                  value={profile?.projects || ""}
                  onChange={(e) => handleChange("projects", e.target.value)}
                  placeholder="Key projects with technologies used"
                  className="h-24"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="education">Education</Label>
                <Textarea
                  id="education"
                  value={profile?.education || ""}
                  onChange={(e) => handleChange("education", e.target.value)}
                  placeholder="Degrees and universities"
                  className="h-24"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="achievements">Achievements</Label>
                <Textarea
                  id="achievements"
                  value={profile?.achievements || ""}
                  onChange={(e) => handleChange("achievements", e.target.value)}
                  placeholder="Certifications, hackathons, open source contributions"
                  className="h-24"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="preferredLocations">Preferred Locations</Label>
                <Textarea
                  id="preferredLocations"
                  value={profile?.preferredLocations || ""}
                  onChange={(e) =>
                    handleChange("preferredLocations", e.target.value)
                  }
                  placeholder="e.g. Remote, Gurugram, Bengaluru"
                  className="h-24"
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="otherInformation">Other Information</Label>
              <Textarea
                id="otherInformation"
                value={profile?.otherInformation || ""}
                onChange={(e) =>
                  handleChange("otherInformation", e.target.value)
                }
                placeholder="Any other context you want the AI to know (e.g. 'I require sponsorship', 'Immediate joiner')"
                className="h-20"
              />
            </div>
          </CardContent>
          <CardFooter className="flex justify-end gap-3">
            <Button
              variant="outline"
              onClick={() => {
                if (dirty && !confirm("Discard unsaved profile changes?"))
                  return;
                setProfile(saved);
                edit(false);
              }}
            >
              Cancel
            </Button>
            <Button onClick={handleSave} disabled={saving} size="lg">
              {saving ? (
                <>
                  <BusyMark/> Saving…
                </>
              ) : (
                <>
                  <Save className="mr-2 h-4 w-4" /> Save Profile
                </>
              )}
            </Button>
          </CardFooter>
        </Card>
      )}
    </div>
  );
}
