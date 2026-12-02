"use client";

import { motion } from "framer-motion";
import { useMemo } from "react";
import type { Skill } from "@/lib/types";

const ease = [0.22, 1, 0.36, 1] as const;

export default function SkillsSection({ skills }: { skills: Skill[] }) {
  const grouped = useMemo(() => {
    const map = new Map<string, Skill[]>();
    skills.forEach((s) => {
      const list = map.get(s.category) || [];
      list.push(s);
      map.set(s.category, list);
    });
    return Array.from(map.entries());
  }, [skills]);

  if (skills.length === 0) return null;

  return (
    <section
      id="skills"
      className="px-6 py-16 sm:py-24"
      style={{
        background: "var(--color-bg)",
        color: "var(--color-text)",
        borderTop: "1px solid var(--color-border)",
      }}
    >
      <div className="mx-auto max-w-5xl">
        <div className="mb-10 sm:mb-12">
          <p
            className="text-xs uppercase tracking-[0.2em] font-medium mb-3"
            style={{ color: "var(--color-accent-warm)" }}
          >
            Skills
          </p>
          <h2
            className="text-3xl sm:text-4xl font-normal tracking-[-0.025em]"
            style={{ fontFamily: "var(--font-display)" }}
          >
            Tools &amp; craft
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {grouped.map(([category, categorySkills]) => (
            <motion.div
              key={category}
              initial={{ opacity: 0, y: 12 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.4, ease }}
              className="p-6 rounded-xl"
              style={{
                background: "var(--color-surface)",
                border: "1px solid var(--color-border)",
              }}
            >
              <h3
                className="text-[11px] uppercase tracking-[0.16em] mb-5 pb-3"
                style={{
                  fontFamily: "var(--font-mono)",
                  color: "var(--color-muted)",
                  borderBottom: "1px solid var(--color-border)",
                }}
              >
                {category}
              </h3>
              <div className="space-y-4">
                {categorySkills.map((skill) => (
                  <div key={skill.id}>
                    <div className="flex items-center justify-between text-sm mb-1.5">
                      <span style={{ color: "var(--color-text)" }}>{skill.name}</span>
                      <span
                        className="text-[11px] tabular-nums"
                        style={{ fontFamily: "var(--font-mono)", color: "var(--color-muted)" }}
                      >
                        {skill.proficiency}%
                      </span>
                    </div>
                    <div
                      className="h-1 rounded-full overflow-hidden"
                      style={{ background: "var(--color-surface-muted)" }}
                    >
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${skill.proficiency}%`,
                          background: "var(--color-accent)",
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}
