import { Link } from "react-router-dom";
import {
  ArrowRight,
  Cloud,
  MessagesSquare,
  Sparkles,
  GitBranch,
  Layers,
  ShieldCheck,
} from "lucide-react";
import { Brand } from "./ui";
import { motion } from "framer-motion";
const features = [
  [
    Cloud,
    "Private cloud",
    "Organize files, recover versions and share temporary access.",
  ],
  [Sparkles, "Nest AI", "Ask questions and inspect the source passages."],
  [
    MessagesSquare,
    "Team chat",
    "Discuss a release and turn messages into tasks.",
  ],
  [
    GitBranch,
    "Build history",
    "Review GitHub Actions failures alongside project updates.",
  ],
  [Layers, "Knowledge Center", "Compare requirements before they drift apart."],
  [ShieldCheck, "Workspace roles", "Choose who can manage, edit or read."],
];
export default function Landing({ theme, preview }) {
  return (
    <div className="max-w-6xl mx-auto p-5">
      <nav className="flex gap-3 md:gap-6 items-center flex-wrap">
        <Brand />
        <div className="grow" />
        {["Features", "How it works", "Integrations", "FAQ"].map((x) => (
          <a
            key={x}
            className="hidden md:block hover:text-violet-400"
            href={"#" + x.replaceAll(" ", "-")}
          >
            {x}
          </a>
        ))}
        {theme}
        <Link to="/login">Login</Link>
        <Link className="btn primary" to="/register">
          Get Started
        </Link>
      </nav>
      <section className="relative text-center py-20 md:pt-28 overflow-hidden">
        <div
          className="absolute inset-0 -z-10 opacity-40"
          style={{
            background:
              "radial-gradient(ellipse at bottom,#7039dc77,transparent 68%),linear-gradient(#8273cc20 1px,transparent 1px),linear-gradient(90deg,#8273cc20 1px,transparent 1px)",
            backgroundSize: "100% 100%,48px 48px,48px 48px",
            maskImage: "radial-gradient(ellipse,black,transparent 75%)",
          }}
        />
        <div className="inline-flex gap-2 border border-violet-400/30 rounded-full px-4 py-1 accent text-xs mb-6">
          <Sparkles size={16} /> Built for engineering teams
        </div>
        <h1 className="text-4xl sm:text-6xl lg:text-7xl leading-[1.12] tracking-[-.055em]">
          Your Cloud. Your Team.
          <br />
          <span className="accent">One Intelligent Workspace.</span>
        </h1>
        <p className="max-w-xl mx-auto text-lg my-7">
          Store files, collaborate in real time and get AI-powered answers from
          your team's knowledge.
        </p>
        <div className="flex gap-3 justify-center">
          <Link to="/register" className="btn primary">
            Get Started Free <ArrowRight size={16} />
          </Link>
          <a href="#demo" className="btn">
            Explore Demo
          </a>
        </div>
      </section>
      <motion.div
        id="demo"
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="card shadow-2xl shadow-violet-700/10"
      >
        <small>INTERACTIVE PREVIEW · FICTIONAL PROJECT</small>
        {preview}
      </motion.div>
      <div id="Features" className="grid md:grid-cols-3 gap-4 py-16">
        {features.map(([Icon, label, desc]) => (
          <article className="card" key={label}>
            <Icon className="accent mb-4" />
            <h2>{label}</h2>
            <p>{desc}</p>
          </article>
        ))}
      </div>
      <div className="grid md:grid-cols-2 gap-5">
        <section id="How-it-works" className="card">
          <h2>How it works</h2>
          <p>01 Create a workspace and invite your team.</p>
          <p>02 Upload the release guide and ask Nest AI.</p>
          <p>03 Discuss the evidence and assign next steps.</p>
        </section>
        <section id="Integrations" className="card">
          <h2>Integrations</h2>
          <p>
            AWS S3 for private objects · MongoDB Atlas for retrieval · Gemini
            for answers · GitHub Actions for builds
          </p>
        </section>
      </div>
      <section id="FAQ" className="my-16">
        <h1>Frequently asked questions</h1>
        {[
          [
            "Can I run locally?",
            "Yes. Use MongoDB, filesystem storage and keyword search.",
          ],
          [
            "Does Nest AI change files?",
            "No. Review suggestions and choose what to change.",
          ],
          [
            "Who can read files?",
            "Workspace members and anyone holding a valid share link.",
          ],
        ].map(([q, a]) => (
          <details key={q} className="border-b border-slate-600 py-4">
            <summary className="cursor-pointer">{q}</summary>
            <p>{a}</p>
          </details>
        ))}
      </section>
      <footer className="flex justify-between py-6">
        <Brand />
        <Link to="/register" className="btn primary">
          Create your workspace
        </Link>
      </footer>
    </div>
  );
}
