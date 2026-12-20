"use client";
import { useState, useRef, useEffect } from "react";
import { motion, AnimatePresence, useReducedMotion } from "motion/react";
import {
  Play,
  RotateCcw,
  FileText,
  Check,
  Send,
  CalendarDays,
  ClipboardPaste,
  ScanLine,
  PenLine,
  Flag,
} from "lucide-react";
const steps = [
  [
    "Bring a job post",
    "Paste a listing. Check the role, requirements and application instructions before going further.",
    ClipboardPaste,
  ],
  [
    "Understand your fit",
    "Compare resume versions. Look for the work that backs up each requirement.",
    ScanLine,
  ],
  [
    "Make it personal",
    "Turn one concrete example into a message you can edit before sending.",
    PenLine,
  ],
  [
    "Plan the follow-up",
    "Track a role now. Record a submission only after you apply.",
    Flag,
  ],
] as const;
export function Journey() {
  const [step, set] = useState(0),
    [parsed, parse] = useState(false),
    [selected, pick] = useState(0),
    [personal, write] = useState(false),
    [saved, save] = useState(false);
  const reduced = useReducedMotion();
  const actions = [
    <div key="job" className="listing">
      <small>Studio Linden · Remote</small>
      <h3>Product designer</h3>
      {parsed ? (
        <dl>
          <dt>Required</dt>
          <dd>Prototyping, research, Figma</dd>
          <dt>Include</dt>
          <dd>One case study</dd>
        </dl>
      ) : (
        <p>
          “We’re looking for a designer who can turn research into prototypes in
          Figma. Please include a case study.”
        </p>
      )}
      <button onClick={() => parse(!parsed)}>
        <ScanLine />
        {parsed ? "View original" : "Extract details"}
      </button>
    </div>,
    <div key="fit">
      <small>Choose a resume</small>
      {["Visual design", "Product design"].map((name, i) => (
        <button
          key={name}
          aria-pressed={selected === i}
          className="cvline"
          onClick={() => pick(i)}
        >
          <FileText />
          {name}
          <b>{i ? 3 : 1} of 3</b>
        </button>
      ))}
      <p>
        {selected
          ? "“Interviewed 12 readers and tested a Figma prototype.”"
          : "Figma is documented. Research and prototyping still need evidence."}
      </p>
    </div>,
    <div key="mail">
      <small>
        <Send /> Email draft
      </small>
      <h3>Studio Linden</h3>
      <p>
        {personal
          ? "Hi Linden team, I interviewed 12 readers and tested a Figma prototype for a library app. May I walk you through the case study?"
          : "Hi team, I’m interested in the designer role. I think my skills could be a good fit."}
      </p>
      <button onClick={() => write(!personal)}>
        <PenLine />
        {personal ? "Compare original" : "Use project evidence"}
      </button>
    </div>,
    <div key="track">
      <small>Studio Linden · Saved</small>
      <h3>Product designer</h3>
      <p>
        <CalendarDays />{" "}
        {saved ? "Friday at 10:00 AM" : "No reminder scheduled"}
      </p>
      <button onClick={() => save(!saved)}>
        {saved ? <Check /> : <CalendarDays />}
        {saved ? "Scheduled · Undo" : "Remind me Friday"}
      </button>
      <p>Submission unconfirmed</p>
    </div>,
  ];
  return (
    <div className="lesson-inner">
      <div className="choices">
        {steps.map(([label, hint, Icon], i) => (
          <button
            key={label}
            aria-pressed={step === i}
            aria-controls="try-stage"
            onClick={() => set(i)}
          >
            <Icon />
            <span>
              {label}
              {step === i && <small>{hint}</small>}
            </span>
          </button>
        ))}
      </div>
      <div id="try-stage" className={"try-stage state" + step}>
        <div className="slip" aria-live="polite">
          <AnimatePresence initial={false} mode="wait">
            <motion.div
              key={step}
              initial={reduced ? false : { opacity: 0, y: 20, rotate: 2 }}
              animate={{ opacity: 1, y: 0, rotate: 0 }}
              exit={{ opacity: 0, y: reduced ? 0 : -12 }}
              transition={{ duration: reduced ? 0 : 0.22 }}
            >
              {actions[step]}
            </motion.div>
          </AnimatePresence>
        </div>
        <span>Fictional example · No AI credits used</span>
      </div>
    </div>
  );
}
// The footer has its own navigation. Keep the floating bar clear of the final CTA.
function useLandingNavigation() {
  useEffect(() => {
    const header = document.querySelector(".public .mast");
    const faq = document.getElementById("faq");
    const lesson = document.getElementById("experience");
    if (!header || !faq || !lesson) return;

    const sections = [lesson, faq];
    const links = sections.map((section) =>
      header.querySelector(`a[href="/#${section.id}"]`),
    );
    const update = () => {
      const edge = header.clientHeight + 36;
      const bounds = sections.map((section) => section.getBoundingClientRect());
      header.classList.toggle("past-content", bounds[1].bottom <= edge);
      links.forEach((link, index) => {
        const { top, bottom } = bounds[index];
        if (top <= edge && bottom > edge)
          link?.setAttribute("aria-current", "location");
        else link?.removeAttribute("aria-current");
      });
    };
    // Observe a thin strip below the header instead of measuring on every scroll.
    let observer: IntersectionObserver;
    const watch = () => {
      observer?.disconnect();
      const edge = header.clientHeight + 36;
      const bottom = Math.max(
        0,
        document.documentElement.clientHeight - edge - 1,
      );
      observer = new IntersectionObserver(update, {
        rootMargin: `-${edge}px 0px -${bottom}px 0px`,
      });
      sections.forEach((section) => observer.observe(section));
      // A large keyboard jump can skip the FAQ entirely.
      if (faq.nextElementSibling) observer.observe(faq.nextElementSibling);
      update();
    };
    watch();
    window.addEventListener("resize", watch);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", watch);
      header.classList.remove("past-content");
      links.forEach((link) => link?.removeAttribute("aria-current"));
    };
  }, []);
}

export function Film() {
  const ref = useRef<HTMLVideoElement>(null);
  const [state, set] = useState("ready");
  const [near, show] = useState(false);
  useEffect(() => {
    const v = ref.current!;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) show(true);
        else if (!v.paused && !document.fullscreenElement) v.pause();
      },
      { rootMargin: "240px" },
    );
    observer.observe(v);
    const privacy = document.getElementById("privacy") as HTMLDetailsElement;
    const reveal = () => {
      if (location.hash === "#privacy") privacy.open = true;
    };
    reveal();
    window.addEventListener("hashchange", reveal);
    return () => {
      observer.disconnect();
      window.removeEventListener("hashchange", reveal);
    };
  }, []);
  return (
    <figure>
      <div className="theater">
        <video
          ref={ref}
          poster={near ? "/journey-preview.jpg" : undefined}
          controls={state === "playing"}
          muted
          playsInline
          preload="none"
          aria-label="Mira’s job search, silent product film"
          onPlay={() => set("playing")}
          onEnded={() => set("ended")}
          src="/veyrpath-journey.mp4"
        />
        {state !== "playing" && (
          <button
            onClick={() => {
              const v = ref.current!;
              v.currentTime = 0;
              void v.play().catch(() => set("error"));
            }}
          >
            {state === "ready" ? (
              <>
                <Play fill="currentColor" />
                Play film · 0:42
              </>
            ) : (
              <>
                <RotateCcw />
                Replay film
              </>
            )}
          </button>
        )}
      </div>
      <figcaption>
        <span>Mira’s next move · A fictional story</span>
        <details>
          <summary>Read transcript</summary>
          <p>
            Mira finds a full stack developer opening at Northline. Her platform
            resume documents Node.js, PostgreSQL and REST APIs. Redis is still
            unverified. She uses the requested subject FS–27 and describes how
            her booking project cut failed reservations by 18%. Saving a draft
            sends nothing. She tracks the job, confirms she applied and adds a
            Friday follow-up.
          </p>
        </details>
      </figcaption>
    </figure>
  );
}
export function Arrival() {
  useLandingNavigation();
  const reduce = useReducedMotion();
  return (
    <motion.div
      className="imprint"
      aria-hidden="true"
      initial={false}
      whileInView={reduce ? {} : { y: [28, 0] }}
      viewport={{ once: true }}
      transition={{ duration: 0.9, ease: [0.18, 0.75, 0.17, 1] }}
    >
      Veyrpath
    </motion.div>
  );
}
