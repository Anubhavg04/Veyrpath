import Image from "next/image";
import Link from "next/link";
import { ArrowRight, ArrowUp, Play, Sparkle } from "lucide-react";
import { Film, Journey, Arrival } from "@/components/journey";
import "./flight.css";

const questions = [
  [
    "Is Veyrpath free?",
    "Yes. AI requests have limits. You can check your allowance in Account & usage and keep tracking jobs, editing saved work and comparing resumes when you reach it.",
  ],
  [
    "Can I try it without an account?",
    "Yes. The live demo uses a fictional candidate and job. It uses no AI credits and won’t save anything to your workspace.",
  ],
  [
    "How does resume matching work?",
    "Veyrpath compares the job’s requirements with evidence in each resume. You can inspect the excerpts and choose a different version. A match score can’t tell you whether you’ll get an interview.",
  ],
  [
    "Will Veyrpath contact anyone for me?",
    "No. You can edit or copy your outreach. Connecting Gmail is optional and lets you save a draft there. You decide whether to send it.",
  ],
  [
    "What can I track?",
    "Save roles, link people and companies, and schedule follow-ups. Confirm submissions, replies and interviews as they happen to compare outcomes by source and resume.",
  ],
  [
    "How is my data used?",
    "When enabled, Vercel measures page performance and PostHog receives pseudonymous product events. A short-lived cookie connects visits to signup. Analytics excludes your documents and message content. Your account stores your profile, resume files, extracted text, saved outreach and application activity. If you request AI analysis, relevant job and candidate information may go to the configured AI provider. You can disconnect Gmail, export application history and delete your account in the workspace.",
  ],
];
export default function Landing() {
  return (
    <main id="top" className="flight">
      <section className="takeoff">
        <div className="horizon">
          <Image
            src="/flight.webp"
            width={1536}
            height={1024}
            priority
            alt="A folded paper plane takes flight over a violet valley towards a sunlit city."
          />
          <svg viewBox="0 0 1536 1024" aria-hidden="true">
            <defs>
              <mask id="unfold">
                <path className="ink-path" pathLength="1" stroke="white" strokeWidth="14" fill="none" d="M120 748 C470 728 460 493 345 554 S353 735 601 528" />
              </mask>
            </defs>
            <path
              mask="url(#unfold)"
              d="M120 748 C470 728 460 493 345 554 S353 735 601 528"
              stroke="currentColor"
              fill="none"
              strokeWidth="4"
              strokeDasharray="11 13"
            />
            {[0, 1, 2].map((i) => (
              <g
                key={i}
                transform={
                  "translate(" + (464 + i * 42) + " " + (260 - i * 20) + ")"
                }
              >
                <path
                  className={"glint star" + i}
                  d="M0 -20 Q1 0 16 0 Q1 0 0 20 Q-1 0 -16 0 Q-1 0 0 -20"
                  fill="white"
                />
              </g>
            ))}
          </svg>
        </div>
        <div className="wrap">
          <div className="pitch">
            <h1>
              Your next move,
              <br />
              <em>reimagined.</em>
            </h1>
            <p>
              Find the right resume, understand where you fit, and reach out
              with confidence. Your entire job search, finally in one place.
            </p>
            <div className="launch">
              <Link className="cta" href="/auth/register">
                Get started free <ArrowRight size={18} />
              </Link>
              <a href="#film">
                <Play size={15} fill="currentColor" />
                Watch the film
              </a>
            </div>
          </div>
        </div>
      </section>
      <section className="screening wrap" id="film">
        <div className="question">
          <h2>
            Job hunting is hard enough.
            <br />
            <em>Organizing it shouldn’t be.</em>
          </h2>
          <p>
            Three resumes named “final.” A job post in yesterday’s tabs. A
            follow-up you meant to send on Friday. See how Mira brings it all
            together.
          </p>
        </div>
        <Film />
      </section>
      <section id="experience" className="lesson">
        <div className="wrap">
          <h2>
            How <em>Veyrpath</em> works
          </h2>
          <Journey />
          <Link className="testdrive" href="/demo" prefetch={false}>
            Try the full interactive demo <ArrowRight size={18} />
          </Link>
        </div>
      </section>
      <section id="faq" className="answers wrap">
        <div>
          <Sparkle size={32} fill="currentColor" />
          <h2>
            Good to <em>know.</em>
          </h2>
          <p>Free to use. You control what goes out.</p>
        </div>
        <div>
          {questions.map(([q, a], i) => (
            <details key={q} id={i === 5 ? "privacy" : undefined}>
              <summary>{q}</summary>
              <p>{a}</p>
            </details>
          ))}
        </div>
      </section>
      <footer className="arrival">
        <div className="wrap">
          <div className="last">
            <h2>
              Good things start
              <br />
              with <em>a move.</em>
            </h2>
            <Link className="cta" href="/auth/register">
              Get started free <ArrowRight size={19} />
            </Link>
          </div>
          <nav aria-label="Footer">
            <div>
              <Link className="brand" href="/">
                <span aria-hidden="true" />
                Veyrpath
              </Link>
              <p>Your career workspace.</p>
            </div>
            <div>
              <strong>Product</strong>
              <a href="#film">Product film</a>
              <a href="#experience">How it works</a>
              <Link href="/demo">Live demo</Link>
            </div>
            <div>
              <strong>Account</strong>
              <Link href="/auth/login">Sign in</Link>
              <Link href="/auth/register">Create account</Link>
            </div>
            <div>
              <strong>Help</strong>
              <a href="#faq">FAQ</a>
              <a href="#privacy">Data & privacy</a>
              <Link href="/feedback" prefetch={false}>
                Feedback (sign in)
              </Link>
            </div>
            <a href="#top" aria-label="Back to top">
              <ArrowUp />
            </a>
          </nav>
          <Arrival />
        </div>
      </footer>
    </main>
  );
}
