"use client";

import React from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  ArrowRight,
  BookOpen,
  Compass,
  FileSearch,
  FlaskConical,
  GitBranch,
  GraduationCap,
  Layers,
  Play,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { ClarivoLogo } from "@/components/shared/ClarivoLogo";
import { ThemeToggle } from "@/components/shared/ThemeToggle";

const fadeUp = {
  initial: { opacity: 0, y: 18 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, amount: 0.2 },
  transition: { duration: 0.5, ease: [0.22, 1, 0.36, 1] },
};

const FEATURES = [
  {
    icon: Play,
    title: "Live Context Mode",
    description:
      "Ask while watching. CLARIVO tracks your playback timestamp, highlights the live transcript, and anchors retrieval to what the speaker just said.",
  },
  {
    icon: FileSearch,
    title: "Evidence-First Answers",
    description:
      "Every grounded claim maps back to a verified transcript chunk with clickable timestamps linking directly to the exact moment on YouTube.",
  },
  {
    icon: Layers,
    title: "Multi-Video Research",
    description:
      "Query across an entire collection of lectures or talks. Surface shared agreements, meaningful differences, and evidence gaps with source attribution.",
  },
  {
    icon: GitBranch,
    title: "Interactive Knowledge Graph",
    description:
      "Extract core concepts, prerequisites, and grounded relationships into an explorable graph that connects ideas across your video library.",
  },
  {
    icon: GraduationCap,
    title: "Adaptive Learning Studio",
    description:
      "Generate quizzes, SM-2 spaced-repetition flashcards, structured notes, and multi-style explanations driven by your actual mastery history.",
  },
  {
    icon: FlaskConical,
    title: "Agentic Research Workflows",
    description:
      "Run bounded, auditable multi-step research agents that plan sub-queries, inspect transcripts and concepts, verify citations, and write cited reports.",
  },
];

const PIPELINE_STEPS = [
  { num: "01", title: "Ingest & Identify", desc: "URL validation, metadata extraction, duplicate detection, and transcript cleaning." },
  { num: "02", title: "Chunk & Embed", desc: "Timestamp-preserving semantic chunks with parent-document windows indexed in ChromaDB." },
  { num: "03", title: "Hybrid Retrieve", desc: "Vector similarity + BM25 keyword search fused with Reciprocal Rank Fusion and reranking." },
  { num: "04", title: "Verify & Synthesize", desc: "Prompt-injection-safe context fed to Gemini with citation verification and telemetry." },
];

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-canvas text-ink">
      {/* Navigation */}
      <header className="sticky top-0 z-40 border-b border-hairline bg-canvas/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-6 lg:px-10">
          <Link href="/">
            <ClarivoLogo />
          </Link>
          <nav className="hidden md:flex items-center gap-8 text-[13.5px] text-muted">
            <a href="#how-it-works" className="hover:text-ink transition">How it works</a>
            <a href="#features" className="hover:text-ink transition">Capabilities</a>
            <a href="#architecture" className="hover:text-ink transition">Architecture</a>
            <a href="#learning" className="hover:text-ink transition">Learning</a>
          </nav>
          <div className="flex items-center gap-3">
            <ThemeToggle />
            <Link
              href="/login"
              className="rounded-lg px-3.5 py-2 text-[13.5px] font-medium text-ink hover:bg-surface-muted transition"
            >
              Sign in
            </Link>
            <Link
              href="/signup"
              className="inline-flex items-center gap-1.5 rounded-lg bg-ink px-4 py-2 text-[13.5px] font-medium text-canvas hover:bg-forest transition"
            >
              Start exploring
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </header>

      {/* 1. Hero */}
      <section className="relative overflow-hidden border-b border-hairline editorial-grid-bg">
        <div className="mx-auto max-w-7xl px-6 py-20 lg:px-10 lg:py-28">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
            className="max-w-4xl"
          >
            <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-hairline bg-surface px-3.5 py-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-forest" />
              <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-muted">
                The next way to learn from video
              </span>
            </div>

            <h1 className="font-serif text-[clamp(3.1rem,7vw,5.8rem)] leading-[0.98] tracking-[-0.02em] text-ink">
              Don&apos;t just watch.
              <br />
              <span className="italic text-forest">Understand everything.</span>
            </h1>

            <p className="mt-7 max-w-2xl text-lg leading-relaxed text-muted">
              Transform YouTube videos into searchable knowledge, intelligent insights
              and personalized learning experiences—backed by verified transcript
              evidence and hybrid retrieval.
            </p>

            <div className="mt-9 flex flex-wrap items-center gap-4">
              <Link
                href="/signup"
                className="inline-flex items-center gap-2 rounded-lg bg-ink px-6 py-3.5 text-sm font-medium text-canvas hover:bg-forest transition"
              >
                Start exploring
                <ArrowRight className="h-4 w-4" />
              </Link>
              <a
                href="#preview"
                className="inline-flex items-center gap-2 rounded-lg border border-hairline bg-surface px-6 py-3.5 text-sm font-medium text-ink hover:border-ink/30 hover:bg-surface-muted transition"
              >
                Discover CLARIVO
              </a>
            </div>
          </motion.div>

          {/* Workflow Strip */}
          <div className="mt-16 flex flex-wrap items-center gap-3 font-mono text-[11px] uppercase tracking-[0.14em] text-muted">
            {["Watch", "Understand", "Explore", "Learn", "Master"].map((stage, i) => (
              <React.Fragment key={stage}>
                <span className={i === 1 ? "text-forest font-semibold" : ""}>
                  {stage}
                </span>
                {i < 4 && <span className="text-hairline">→</span>}
              </React.Fragment>
            ))}
          </div>
        </div>
      </section>

      {/* 2. Product Preview */}
      <section id="preview" className="border-b border-hairline bg-surface-muted/60 py-20">
        <div className="mx-auto max-w-7xl px-6 lg:px-10">
          <motion.div
            {...fadeUp}
            className="rounded-2xl border border-hairline bg-surface shadow-lift overflow-hidden"
          >
            <div className="flex items-center justify-between border-b border-hairline bg-surface-elevated px-5 py-3">
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full bg-hairline" />
                <span className="h-2.5 w-2.5 rounded-full bg-hairline" />
                <span className="h-2.5 w-2.5 rounded-full bg-hairline" />
                <span className="ml-3 font-mono text-[11px] text-muted">
                  clarivo / watch-and-ask / live-context-mode
                </span>
              </div>
              <span className="rounded-full bg-lime-accent/40 px-2.5 py-0.5 font-mono text-[10px] font-medium text-forest">
                Grounded RAG Active
              </span>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-hairline">
              {/* Video Pane */}
              <div className="lg:col-span-5 p-6">
                <div className="aspect-video rounded-xl bg-obsidian text-canvas p-6 flex flex-col justify-between relative overflow-hidden">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[10px] uppercase tracking-widest text-lime-accent">
                      Live Playback • 12:34
                    </span>
                    <span className="rounded bg-white/10 px-2 py-0.5 font-mono text-[10px]">
                      1080p
                    </span>
                  </div>
                  <div>
                    <p className="font-serif text-2xl leading-tight">
                      Hybrid Retrieval &amp; Reciprocal Rank Fusion Explained
                    </p>
                    <p className="mt-2 text-xs text-canvas/65">
                      Vector similarity meets BM25 lexical precision for citation-safe RAG.
                    </p>
                  </div>
                  <div className="h-1 w-full rounded-full bg-white/15 overflow-hidden">
                    <div className="h-full w-2/5 bg-lime-accent" />
                  </div>
                </div>
                <div className="mt-4 flex items-center justify-between text-xs text-muted">
                  <span>Timestamp-synchronized player</span>
                  <span className="font-mono">Chunks indexed: 42</span>
                </div>
              </div>

              {/* Transcript Pane */}
              <div className="lg:col-span-3 p-5 space-y-3 bg-surface-elevated">
                <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted">
                  Synchronized Transcript
                </p>
                {[
                  { t: "12:18", text: "Dense embeddings capture semantic meaning well, yet miss exact acronyms or IDs.", active: false },
                  { t: "12:30", text: "Reciprocal Rank Fusion combines BM25 and vector rankings without fragile score scaling.", active: true },
                  { t: "12:48", text: "Each top chunk retains its original start time so answers can be audited instantly.", active: false },
                ].map((seg) => (
                  <div
                    key={seg.t}
                    className={`rounded-lg border p-3 text-xs leading-relaxed transition ${
                      seg.active
                        ? "border-forest/30 bg-lime-accent/25 text-ink"
                        : "border-hairline bg-surface text-muted"
                    }`}
                  >
                    <span className="font-mono text-[10px] font-medium text-forest">
                      {seg.t}
                    </span>
                    <p className="mt-1">{seg.text}</p>
                  </div>
                ))}
              </div>

              {/* AI Answer Pane */}
              <div className="lg:col-span-4 p-6 space-y-4">
                <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted">
                  Evidence-Based Assistant
                </p>
                <div className="rounded-lg bg-surface-muted px-3.5 py-2.5 text-xs text-ink">
                  Explain what the instructor just said about combining retrieval methods.
                </div>
                <div className="space-y-2.5 text-[13px] leading-relaxed text-ink">
                  <p>
                    The instructor explains that combining <strong>dense vector search</strong> with
                    <strong> BM25 keyword retrieval</strong> via Reciprocal Rank Fusion avoids brittle
                    score normalization while capturing both semantics and exact terminology{" "}
                    <span className="rounded bg-lime-accent/45 px-1 font-mono text-[10px] text-forest">
                      [1]
                    </span>.
                  </p>
                  <div className="rounded-lg border border-hairline bg-surface-elevated p-3">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-medium text-forest">Verified Citation [1]</span>
                      <span className="font-mono text-muted">12:30</span>
                    </div>
                    <p className="mt-1 text-[11.5px] text-muted">
                      &ldquo;Reciprocal Rank Fusion combines BM25 and vector rankings without fragile score scaling.&rdquo;
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* 3. How CLARIVO Works */}
      <section id="how-it-works" className="border-b border-hairline py-24">
        <div className="mx-auto max-w-7xl px-6 lg:px-10">
          <motion.div {...fadeUp} className="max-w-2xl">
            <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-muted">
              Pipeline Architecture
            </p>
            <h2 className="mt-3 font-serif text-4xl sm:text-5xl text-ink leading-tight">
              From passive URL to verified knowledge graph.
            </h2>
          </motion.div>

          <div className="mt-14 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 border-t border-hairline">
            {PIPELINE_STEPS.map((step) => (
              <div
                key={step.num}
                className="border-b md:border-r last:border-r-0 border-hairline p-6 lg:p-8"
              >
                <span className="font-mono text-xs text-forest">{step.num}</span>
                <h3 className="mt-4 font-serif text-2xl text-ink">{step.title}</h3>
                <p className="mt-2.5 text-sm leading-relaxed text-muted">{step.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 4. Feature Showcase */}
      <section id="features" className="border-b border-hairline bg-surface-elevated py-24">
        <div className="mx-auto max-w-7xl px-6 lg:px-10">
          <motion.div {...fadeUp} className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="max-w-2xl">
              <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-muted">
                Platform Capabilities
              </p>
              <h2 className="mt-3 font-serif text-4xl sm:text-5xl text-ink">
                Engineered for serious learners and researchers.
              </h2>
            </div>
            <p className="max-w-sm text-sm leading-relaxed text-muted">
              No vague summaries. Every workflow preserves source provenance, user isolation, and measurable retrieval quality.
            </p>
          </motion.div>

          <div className="mt-14 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {FEATURES.map((feat) => {
              const Icon = feat.icon;
              return (
                <div
                  key={feat.title}
                  className="group rounded-xl border border-hairline bg-canvas p-7 transition hover:border-forest/40 hover:bg-surface"
                >
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-hairline bg-surface text-forest group-hover:bg-lime-accent/40 transition">
                    <Icon className="h-4.5 w-4.5" />
                  </div>
                  <h3 className="mt-5 font-serif text-2xl text-ink">{feat.title}</h3>
                  <p className="mt-2.5 text-sm leading-relaxed text-muted">
                    {feat.description}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 5. RAG Architecture (Dark Editorial Band) */}
      <section id="architecture" className="bg-obsidian text-canvas py-24 border-b border-white/10">
        <div className="mx-auto max-w-7xl px-6 lg:px-10 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-5">
            <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-lime-accent">
              Advanced RAG Core
            </p>
            <h2 className="mt-3 font-serif text-4xl sm:text-5xl leading-tight">
              Retrieval you can inspect, measure, and trust.
            </h2>
            <p className="mt-5 text-sm leading-relaxed text-canvas/70">
              CLARIVO avoids dumping full transcripts into a single prompt. Instead, it combines
              query rewriting, multi-query expansion, hybrid vector + BM25 search, Reciprocal
              Rank Fusion, contextual compression, and self-reflective retry checks.
            </p>
            <div className="mt-8 flex items-center gap-3 text-xs text-canvas/75">
              <ShieldCheck className="h-4 w-4 text-lime-accent shrink-0" />
              <span>Untrusted transcript sanitization protects against prompt injection.</span>
            </div>
          </div>

          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
            {[
              { title: "Hybrid Search + RRF", desc: "ChromaDB cosine similarity fused with BM25 lexical matching." },
              { title: "Parent-Document Context", desc: "Retrieves precise chunks while preserving surrounding explanation." },
              { title: "Citation Verification", desc: "Checks every referenced chunk ID and timestamp against PostgreSQL." },
              { title: "Live RAG Telemetry", desc: "Tracks relevance score, retrieval latency, cache hits, and evidence status." },
            ].map((item) => (
              <div
                key={item.title}
                className="rounded-xl border border-white/10 bg-white/[0.03] p-5"
              >
                <p className="font-mono text-[11px] uppercase tracking-wider text-lime-accent">
                  {item.title}
                </p>
                <p className="mt-2 text-sm text-canvas/75 leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 6, 7, 8. Knowledge Discovery, Learning & Research */}
      <section id="learning" className="border-b border-hairline py-24">
        <div className="mx-auto max-w-7xl px-6 lg:px-10 grid grid-cols-1 lg:grid-cols-3 gap-10">
          <div>
            <Compass className="h-5 w-5 text-forest" />
            <h3 className="mt-4 font-serif text-3xl text-ink">Knowledge Discovery</h3>
            <p className="mt-3 text-sm leading-relaxed text-muted">
              Navigate concepts across dozens of videos. Click any node to read grounded explanations,
              jump to source timestamps, and inspect prerequisite links.
            </p>
          </div>
          <div>
            <BookOpen className="h-5 w-5 text-forest" />
            <h3 className="mt-4 font-serif text-3xl text-ink">Learning Experience</h3>
            <p className="mt-3 text-sm leading-relaxed text-muted">
              Reinforce retention with generated MCQs, SM-2 spaced-repetition flashcards,
              structured notes, and adaptive weak-topic revision schedules.
            </p>
          </div>
          <div>
            <Sparkles className="h-5 w-5 text-forest" />
            <h3 className="mt-4 font-serif text-3xl text-ink">Research Capabilities</h3>
            <p className="mt-3 text-sm leading-relaxed text-muted">
              Compare how multiple instructors explain the same topic side by side,
              or launch a bounded multi-step research agent with full tool-call traces.
            </p>
          </div>
        </div>
      </section>

      {/* 9. Product Benefits */}
      <section className="border-b border-hairline bg-surface-muted/50 py-20">
        <div className="mx-auto max-w-7xl px-6 lg:px-10 grid grid-cols-1 md:grid-cols-3 gap-8">
          {[
            { label: "For Students & Learners", text: "Turn long lectures into structured study guides, quizzes, and spaced-repetition flashcards." },
            { label: "For Developers", text: "Search across technical talks and tutorials for exact explanations, APIs, and trade-offs." },
            { label: "For Researchers", text: "Synthesize evidence across multiple videos with verifiable timestamps and gap analysis." },
          ].map((b) => (
            <div key={b.label} className="border-l-2 border-forest pl-5">
              <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-forest">
                {b.label}
              </p>
              <p className="mt-2 text-sm leading-relaxed text-ink/80">{b.text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* 10. Final CTA */}
      <section className="py-24">
        <div className="mx-auto max-w-4xl px-6 text-center">
          <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-muted">
            Ready to build lasting knowledge?
          </p>
          <h2 className="mt-4 font-serif text-5xl sm:text-6xl leading-[1.02] text-ink">
            Your video library, finally searchable.
          </h2>
          <p className="mx-auto mt-5 max-w-xl text-base text-muted">
            Add your first YouTube video and experience synchronized transcripts, grounded RAG answers, and adaptive learning in one editorial workspace.
          </p>
          <div className="mt-9 flex justify-center gap-4">
            <Link
              href="/signup"
              className="inline-flex items-center gap-2 rounded-lg bg-ink px-7 py-3.5 text-sm font-medium text-canvas hover:bg-forest transition"
            >
              Create your workspace
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>

      {/* 11. Footer */}
      <footer className="border-t border-hairline bg-surface-elevated py-12">
        <div className="mx-auto max-w-7xl px-6 lg:px-10 flex flex-col sm:flex-row items-center justify-between gap-4">
          <ClarivoLogo />
          <p className="text-xs text-muted">
            CLARIVO — AI-Powered Video Intelligence, Research &amp; Learning Platform.
          </p>
          <div className="flex items-center gap-6 text-xs text-muted">
            <Link href="/login" className="hover:text-ink transition">Sign in</Link>
            <Link href="/signup" className="hover:text-ink transition">Get started</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
