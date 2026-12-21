"use client";
import { BusyMark } from "@/components/busy-mark";
import { formatDate } from "@/components/workspace-format";

import { useState, useEffect, useCallback } from "react";
import { PdfPreview } from "./pdf-preview";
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
import { toast } from "sonner";
import { FileText, Star, Trash2 } from "lucide-react";

import Loading from "../loading";
import {
  Sheet,
  SheetContent,
  SheetTrigger,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  useWorkspaceData,
  workspaceMutation,
} from "@/components/workspace-data";
function Preview({ id }: { id: string }) {
  const [text, show] = useState(false);
  return (
    <>
      <div role="group" aria-label="Resume preview" className="flex gap-2">
        <Button
          variant={text ? "outline" : "default"}
          aria-pressed={!text}
          onClick={() => show(false)}
        >
          Original PDF
        </Button>
        <Button
          variant={text ? "default" : "outline"}
          aria-pressed={text}
          onClick={() => show(true)}
        >
          Extracted text
        </Button>
      </div>
      {text ? <TextPreview id={id} /> : <PdfPreview id={id} />}
    </>
  );
}
function TextPreview({ id }: { id: string }) {
  const { data, error, refresh } = useWorkspaceData<{ extractedText: string }>(
    "/api/resumes/" + id + "?preview=1",
  );
  return error ? (
    <p role="alert">
      {error} <Button onClick={refresh}>Retry</Button>
    </p>
  ) : data ? (
    <p className="whitespace-pre-wrap wrap-anywhere text-sm leading-6">
      {data.extractedText || "No readable text."}
    </p>
  ) : (
    <Loading label="Opening extracted text…" />
  );
}
function Rename({ resume, refresh }: { resume: Resume; refresh: () => void }) {
  const [open, show] = useState(false),
    [busy, save] = useState(false);
  return (
    <Sheet open={open} onOpenChange={show}>
      <SheetTrigger>Rename</SheetTrigger>
      <SheetContent className="peek p-6">
        <SheetTitle>Rename resume</SheetTitle>
        <form
          className="grid gap-4"
          onSubmit={async (e) => {
            e.preventDefault();
            save(true);
            try {
              await workspaceMutation("/api/resumes/" + resume.id, "PUT", {
                name: new FormData(e.currentTarget).get("name"),
              });
              refresh();
              show(false);
              toast.success("Resume renamed");
            } catch {
              toast.error(
                "Could not rename resume. Check the name and try again.",
              );
            } finally {
              save(false);
            }
          }}
        >
          <label>
            Resume name
            <input
              className="block w-full rounded-lg border bg-background p-3"
              name="name"
              defaultValue={resume.name}
              required
              maxLength={150}
            />
          </label>
          <Button disabled={busy} type="submit">
            Save name
          </Button>
        </form>
      </SheetContent>
    </Sheet>
  );
}
type Resume = {
  id: string;
  name: string;
  isDefault: boolean;
  createdAt: string;
};

const pdfMB = process.env.NEXT_PUBLIC_VERCEL_ENV ? 4 : 5;
export default function ResumesPage() {
  const [failed, fail] = useState(false);
  const [resumes, setResumes] = useState<Resume[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploadError, setUploadError] = useState("");
  const [uploading, setUploading] = useState(false);
  const [name, setName] = useState("");
  const [file, setFile] = useState<File | null>(null);

  const fetchResumes = useCallback(
    () =>
      fetch("/api/resumes")
        .then(async (response) => {
          if (!response.ok) throw new Error();
          const result = await response.json();
          fail(false);
          setResumes(result.resumes ?? []);
        })
        .catch(() => fail(true))
        .finally(() => setLoading(false)),
    [],
  );

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (active) void fetchResumes();
    });
    return () => {
      active = false;
    };
  }, [fetchResumes]);

  async function mutateResume(id: string, method: "PATCH" | "DELETE") {
    if (
      method === "DELETE" &&
      !window.confirm(
        "Delete this resume? Tracked applications and history will stay saved.",
      )
    )
      return;
    try {
      const response = await fetch("/api/resumes/" + id, { method });
      if (!response.ok) throw new Error();
      await fetchResumes();
    } catch {
      toast.error("Resume could not be updated.");
    }
  }

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (uploading) return;
    if (!name.trim() || !file) {
      setUploadError("Enter a resume name and select a PDF.");
      return;
    }

    if (
      file.type !== "application/pdf" ||
      !file.size ||
      file.size > pdfMB * 1024 * 1024
    ) {
      setUploadError("Choose a non-empty PDF up to " + pdfMB + " MB.");
      return;
    }
    setUploadError("");
    setUploading(true);
    const formData = new FormData();
    formData.append("name", name);
    formData.append("file", file);

    try {
      const res = await fetch("/api/resumes", {
        method: "POST",
        body: formData,
      });
      const data = await res.json().catch(() => null);

      if (res.ok && data?.success) {
        toast.success("PDF uploaded and text extracted");
        setName("");
        setFile(null);
        const upload = document.querySelector<HTMLInputElement>("#file");
        if (upload) upload.value = "";
        await fetchResumes();
      } else {
        setUploadError(
          res.status === 413
            ? "Choose a PDF up to " + pdfMB + " MB."
            : res.status === 401
              ? "Sign in again to upload your resume."
              : res.status === 429
                ? "Upload limit reached. Wait one minute before trying again."
                : data?.error ||
                  "Upload failed. Refresh your resume list before retrying.",
        );
      }
    } catch {
      setUploadError(
        "Connection interrupted. Check your resume list before retrying.",
      );
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Resumes</h1>
        <p className="text-muted-foreground mt-2">
          Upload and manage your resumes for AI job matching.
        </p>
      </div>

      <div className="space-y-5 documents">
        <Card
          className="dropzone"
          onDragOver={(e) => {
            e.preventDefault();
            e.currentTarget.dataset.over = "true";
          }}
          onDragLeave={(e) => delete e.currentTarget.dataset.over}
          onDrop={(e) => {
            e.preventDefault();
            delete e.currentTarget.dataset.over;
            if (uploading) return;
            const files = e.dataTransfer.files;
            if (
              files.length !== 1 ||
              files[0].type !== "application/pdf" ||
              files[0].size > pdfMB * 1024 * 1024
            ) {
              toast.error("Choose one PDF up to " + pdfMB + " MB.");
              return;
            }
            const input =
              e.currentTarget.querySelector<HTMLInputElement>("#file");
            if (input) {
              input.files = files;
              setUploadError("");
              setFile(files[0]);
              if (!name)
                setName(files[0].name.replace(/\.pdf$/i, "").slice(0, 150));
            }
          }}
        >
          <CardHeader>
            <CardTitle>Add a resume</CardTitle>
            <CardDescription>
              Drop a PDF here or choose a file below. Up to {pdfMB} MB. Preview
              extracted text before matching.
            </CardDescription>
          </CardHeader>
          <form onSubmit={handleUpload} aria-busy={uploading}>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="name">Resume name</Label>
                <Input
                  id="name"
                  maxLength={150}
                  disabled={uploading}
                  placeholder="e.g. Full Stack Resume"
                  value={name}
                  onChange={(e) => {
                    setUploadError("");
                    setName(e.target.value);
                  }}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="file">PDF file</Label>
                <Input
                  id="file"
                  disabled={uploading}
                  type="file"
                  accept="application/pdf"
                  onChange={(e) => {
                    setUploadError("");
                    setFile(e.target.files?.[0] || null);
                  }}
                  required
                />
              </div>
              {uploadError && (
                <p className="text-sm text-destructive" role="alert">
                  {uploadError}
                </p>
              )}
              <span className="sr-only" role="status">
                {uploading ? "Uploading PDF and extracting text…" : ""}
              </span>
            </CardContent>
            <CardFooter>
              <Button type="submit" disabled={uploading} className="w-full">
                {uploading ? (
                  <>
                    <BusyMark /> Uploading PDF and extracting text…
                  </>
                ) : (
                  "Upload resume"
                )}
              </Button>
            </CardFooter>
          </form>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Your resumes</CardTitle>
            <CardDescription>
              The default version is preselected for new opportunities.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {loading ? (
              <Loading label="Loading resumes…" />
            ) : failed ? (
              <p role="alert">
                Resumes unavailable.{" "}
                <Button onClick={fetchResumes}>Retry</Button>
              </p>
            ) : resumes.length === 0 ? (
              <div className="text-center p-4 text-muted-foreground">
                Start with one resume. Add more versions to compare them against
                the same role.
              </div>
            ) : (
              <div className="space-y-3">
                {resumes.map((resume) => (
                  <div
                    key={resume.id}
                    className="flex flex-wrap gap-3 items-center justify-between border-b py-3"
                  >
                    <div className="flex items-center gap-3 flex-1 min-w-40 document-title">
                      <FileText className="h-5 w-5 text-muted-foreground flex-shrink-0" />
                      <div className="min-w-0">
                        <p className="font-medium wrap-anywhere">
                          {resume.name}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {formatDate(resume.createdAt)}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center flex-wrap gap-2 whitespace-nowrap">
                      <Sheet>
                        <SheetTrigger>Preview</SheetTrigger>
                        <SheetContent className="peek resume-preview overflow-auto p-5">
                          <SheetTitle>
                            Resume preview · {resume.name}
                          </SheetTitle>
                          <Preview id={resume.id} />
                        </SheetContent>
                      </Sheet>
                      <Rename resume={resume} refresh={fetchResumes} />
                      {resume.isDefault ? (
                        <div className="bg-primary/10 text-primary px-2 py-1 rounded text-xs font-medium flex items-center">
                          <Star className="h-3 w-3 mr-1 fill-primary" /> Default
                        </div>
                      ) : (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => void mutateResume(resume.id, "PATCH")}
                        >
                          Set default
                        </Button>
                      )}
                      <a
                        href={"/api/resumes/" + resume.id}
                        className="px-2 py-1 text-sm underline"
                      >
                        Download
                      </a>
                      <Button
                        variant="ghost"
                        size="sm"
                        aria-label="Delete resume"
                        className="text-destructive"
                        onClick={() => void mutateResume(resume.id, "DELETE")}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
