"use client";

import { motion } from "framer-motion";
import { MapPin, Building2, GraduationCap, Sprout } from "lucide-react";
import type { Profile } from "@/lib/types";

const ease = [0.22, 1, 0.36, 1] as const;

const highlights = [
  { icon: MapPin, k: "Journey", v: "Xi'an → Beijing → Hangzhou", warm: false },
  { icon: GraduationCap, k: "Foundation", v: "B.Eng. Software Engineering", warm: true },
  { icon: Building2, k: "Craft", v: "Frontend Architecture & Performance", warm: false },
  { icon: Sprout, k: "Curiosity", v: "ML fundamentals & home gardening", warm: true },
];

export default function AboutSection({ profile }: { profile: Profile | null }) {
  const bio =
    profile?.bio ||
    "Senior frontend engineer specializing in large-scale application architecture and full-lifecycle performance optimization. From Xi'an, Shaanxi. Career spans collaborative tools, Web3, and low-code platforms. Avid gardener.";

  return (
    <section
      id="about"
      className="px-6 py-16 sm:py-24"
      style={{ background: "var(--color-bg)", color: "var(--color-text)" }}
    >
      <div className="mx-auto max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
        {/* Editorial intro */}
        <motion.div
          className="lg:col-span-6 space-y-6"
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.25 }}
          transition={{ duration: 0.5, ease }}
        >
          <p
            className="text-xs uppercase tracking-[0.2em] font-medium"
            style={{ color: "var(--color-accent-warm)" }}
          >
            About
          </p>
          <h2
            className="text-3xl sm:text-5xl font-normal tracking-[-0.025em] leading-[1.12]"
            style={{ fontFamily: "var(--font-display)", color: "var(--color-text)" }}
          >
            A developer who{" "}
            <em className="italic" style={{ color: "var(--color-accent)" }}>
              grows things.
            </em>
          </h2>
          <p
            className="text-base sm:text-[18px] leading-[1.85]"
            style={{ fontFamily: "var(--font-serif)", color: "var(--color-muted)" }}
          >
            {bio}
          </p>
        </motion.div>

        {/* Botanical highlight cards */}
        <motion.dl
          className="lg:col-span-6 grid grid-cols-1 sm:grid-cols-2 gap-4"
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.55, delay: 0.08, ease }}
        >
          {highlights.map((item) => (
            <div
              key={item.k}
              className="p-5 rounded-2xl transition-transform duration-200 hover:-translate-y-0.5"
              style={{
                background: "var(--color-surface)",
                border: "1px solid var(--color-border)",
              }}
            >
              <div
                className="w-9 h-9 rounded-xl flex items-center justify-center mb-4"
                style={{
                  background: item.warm
                    ? "color-mix(in srgb, var(--color-accent-warm) 12%, transparent)"
                    : "var(--color-accent-soft)",
                  color: item.warm ? "var(--color-accent-warm)" : "var(--color-accent)",
                }}
              >
                <item.icon size={16} strokeWidth={1.75} />
              </div>
              <dt
                className="text-[11px] uppercase tracking-[0.14em] mb-1.5"
                style={{ fontFamily: "var(--font-mono)", color: "var(--color-muted)" }}
              >
                {item.k}
              </dt>
              <dd className="text-sm font-medium leading-snug" style={{ color: "var(--color-text)" }}>
                {item.v}
              </dd>
            </div>
          ))}
        </motion.dl>
      </div>
    </section>
  );
}
