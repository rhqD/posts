"use client";

import { motion } from "framer-motion";
import type { Experience } from "@/lib/types";

const ease = [0.22, 1, 0.36, 1] as const;

function formatDateStr(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString("en-US", { month: "short", year: "numeric" });
}

export default function TimelineSection({ experiences }: { experiences: Experience[] }) {
  if (experiences.length === 0) return null;

  return (
    <section
      id="timeline"
      className="px-6 py-16 sm:py-24"
      style={{
        background: "var(--color-bg)",
        color: "var(--color-text)",
        borderTop: "1px solid var(--color-border)",
      }}
    >
      <div className="mx-auto max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12">
        <div className="lg:col-span-4">
          <p
            className="text-xs uppercase tracking-[0.2em] font-medium mb-3"
            style={{ color: "var(--color-accent-warm)" }}
          >
            Experience
          </p>
          <h2
            className="text-3xl sm:text-4xl font-normal tracking-[-0.025em]"
            style={{ fontFamily: "var(--font-display)" }}
          >
            Selected timeline
          </h2>
        </div>

        <div className="lg:col-span-8 divide-y" style={{ borderColor: "var(--color-border)" }}>
          {experiences.map((exp) => {
            const duration = exp.end_date
              ? `${formatDateStr(exp.start_date)} — ${formatDateStr(exp.end_date)}`
              : `${formatDateStr(exp.start_date)} — Present`;
            return (
              <motion.article
                key={exp.id}
                initial={{ opacity: 0, y: 12 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.4, ease }}
                className="py-7 first:pt-0"
                style={{ borderColor: "var(--color-border)" }}
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2 mb-1.5">
                  <h3 className="text-lg font-medium" style={{ color: "var(--color-text)" }}>
                    {exp.role}
                  </h3>
                  <span
                    className="text-[11px] tracking-wide"
                    style={{ fontFamily: "var(--font-mono)", color: "var(--color-muted)" }}
                  >
                    {duration}
                  </span>
                </div>
                <p className="text-sm mb-3" style={{ color: "var(--color-accent)" }}>
                  {exp.company}
                  {exp.location ? ` · ${exp.location}` : ""}
                </p>
                <p className="text-sm leading-relaxed" style={{ color: "var(--color-muted)" }}>
                  {exp.description}
                </p>
              </motion.article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
