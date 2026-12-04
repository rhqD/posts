"use client";

import { motion } from "framer-motion";
import { useEffect, useRef } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowDown, ArrowRight, Sprout } from "lucide-react";
import type { Profile } from "@/lib/types";

const ease = [0.22, 1, 0.36, 1] as const;

// Subtle drifting pollen / firefly motes over the garden scene.
function AtmosphereCanvas() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const motes = Array.from({ length: 24 }, () => ({
      x: Math.random(),
      y: 0.12 + Math.random() * 0.72,
      r: 1.2 + Math.random() * 2.1,
      vx: (Math.random() - 0.5) * 0.18,
      vy: (Math.random() - 0.5) * 0.14,
      phase: Math.random() * Math.PI * 2,
    }));

    let w = 0;
    let h = 0;
    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.parentElement?.getBoundingClientRect();
      if (!rect) return;
      w = rect.width;
      h = rect.height;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      ctx.clearRect(0, 0, w, h);
      const t = (now - start) / 1000;
      const dark = document.documentElement.classList.contains("dark");
      for (const m of motes) {
        m.x = (m.x + Math.sin(t * m.vx + m.phase) * 0.0007 + 1) % 1;
        m.y = (m.y + Math.cos(t * m.vy + m.phase) * 0.0005 + 1) % 1;
        const pulse = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(t * 1.6 + m.phase));
        const px = m.x * w;
        const py = m.y * h;
        const grad = ctx.createRadialGradient(px, py, 0, px, py, m.r * 5);
        if (dark) {
          grad.addColorStop(0, `rgba(246, 232, 170, ${pulse * 0.85})`);
          grad.addColorStop(0.4, `rgba(176, 224, 188, ${pulse * 0.25})`);
        } else {
          grad.addColorStop(0, `rgba(255, 250, 232, ${pulse * 0.7})`);
          grad.addColorStop(0.4, `rgba(255, 245, 210, ${pulse * 0.22})`);
        }
        grad.addColorStop(1, "transparent");
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(px, py, m.r * 5, 0, Math.PI * 2);
        ctx.fill();
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    window.addEventListener("resize", resize);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
    };
  }, []);

  return <canvas ref={canvasRef} className="absolute inset-0 pointer-events-none z-[2]" />;
}

export default function HeroSection({ profile }: { profile: Profile | null }) {
  const name = profile?.full_name || "Ren Hanquan";
  const headline =
    profile?.headline ||
    "Senior Frontend Engineer — Frontend Performance, Low-Code Platforms, and Gardening";

  return (
    <section
      id="hero"
      className="relative min-h-[92dvh] sm:min-h-screen flex items-center justify-center overflow-hidden px-6 pt-24 pb-28"
      style={{ background: "#141d16" }}
    >
      {/* Sunlit attic studio illustration (light mode) */}
      <div className="absolute inset-0 z-0 block dark:hidden">
        <Image
          src="/attic-day-v1.jpg"
          alt="Sunlit 3rd-floor attic studio"
          fill
          className="object-cover"
          priority
        />
      </div>
      {/* Evening attic studio illustration (dark mode) */}
      <div className="absolute inset-0 z-0 hidden dark:block">
        <Image
          src="/attic-night-v1.jpg"
          alt="3rd-floor attic studio at night"
          fill
          className="object-cover"
          priority
        />
      </div>

      {/* Gentle readability vignette */}
      <div
        className="absolute inset-0 z-[1] pointer-events-none"
        style={{
          background:
            "radial-gradient(ellipse at 50% 44%, rgba(15,24,18,0.44) 0%, rgba(12,20,15,0.22) 55%, rgba(12,18,14,0.38) 100%)",
        }}
      />

      {/* Seamless organic melt into the parchment / twilight page ground */}
      <div
        className="absolute inset-x-0 bottom-0 h-36 sm:h-44 z-[3] pointer-events-none"
        style={{
          background:
            "linear-gradient(180deg, transparent 0%, color-mix(in srgb, var(--color-bg) 55%, transparent) 58%, var(--color-bg) 100%)",
        }}
      />

      <AtmosphereCanvas />

      {/* Center hero plaque */}
      <motion.div
        className="relative z-10 text-center max-w-3xl mx-auto"
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.75, ease }}
      >
        <div
          className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full mb-7 text-xs tracking-wide backdrop-blur-md"
          style={{
            background: "rgba(20, 30, 23, 0.38)",
            border: "1px solid rgba(255, 252, 244, 0.24)",
            color: "rgba(255, 252, 244, 0.92)",
          }}
        >
          <Sprout size={13} strokeWidth={1.8} />
          <span>Xi&apos;an · Beijing · Hangzhou</span>
        </div>

        <h1
          className="text-5xl sm:text-7xl md:text-8xl font-normal tracking-[-0.03em] leading-[1.03] mb-6"
          style={{
            fontFamily: "var(--font-display)",
            color: "#FFFDF8",
            textShadow: "0 4px 32px rgba(10, 18, 13, 0.45)",
          }}
        >
          {name}
        </h1>

        <p
          className="text-base sm:text-xl leading-relaxed max-w-2xl mx-auto mb-9"
          style={{
            fontFamily: "var(--font-serif)",
            color: "rgba(255, 252, 244, 0.92)",
            textShadow: "0 2px 18px rgba(10, 18, 13, 0.55)",
          }}
        >
          {headline}
        </p>

        <div className="flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/posts"
            className="inline-flex items-center gap-2 px-6 py-3 rounded-full text-sm font-medium transition-transform duration-200 hover:-translate-y-0.5"
            style={{
              background: "#FFFDF9",
              color: "#1D241C",
              boxShadow: "0 8px 28px rgba(12, 20, 15, 0.25)",
            }}
          >
            Read Writing
            <ArrowRight size={15} strokeWidth={1.8} />
          </Link>
          <button
            type="button"
            onClick={() => document.getElementById("about")?.scrollIntoView({ behavior: "smooth" })}
            className="inline-flex items-center gap-2 px-5 py-3 rounded-full text-sm font-medium backdrop-blur-md transition-colors hover:bg-white/20 cursor-pointer"
            style={{
              background: "rgba(20, 30, 23, 0.36)",
              color: "#FFFDF8",
              border: "1px solid rgba(255, 252, 244, 0.28)",
            }}
          >
            Explore
            <ArrowDown size={14} strokeWidth={1.8} />
          </button>
        </div>
      </motion.div>
    </section>
  );
}
