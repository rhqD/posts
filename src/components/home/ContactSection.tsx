"use client";

import { motion } from "framer-motion";
import { useState } from "react";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, Check, Copy, Download, Github, Linkedin, Mail, Sprout, Twitter } from "lucide-react";
import type { Profile } from "@/lib/types";

const ease = [0.22, 1, 0.36, 1] as const;

const socials = [
  { key: "github", label: "GitHub", icon: Github },
  { key: "linkedin", label: "LinkedIn", icon: Linkedin },
  { key: "twitter", label: "Twitter", icon: Twitter },
] as const;

export default function ContactSection({ profile }: { profile: Profile | null }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    if (profile?.email) {
      await navigator.clipboard.writeText(profile.email);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <section
      id="contact"
      className="px-6 py-16 sm:py-24"
      style={{ background: "var(--color-bg)", color: "var(--color-text)" }}
    >
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.25 }}
        transition={{ duration: 0.5, ease }}
        className="mx-auto max-w-4xl rounded-3xl px-7 py-12 sm:px-14 sm:py-16 text-center relative overflow-hidden"
        style={{
          background: "var(--color-surface)",
          border: "1px solid var(--color-border)",
        }}
      >
        {/* Soft ambient conservatory glow */}
        <div
          aria-hidden="true"
          className="absolute -top-24 -right-24 w-72 h-72 rounded-full pointer-events-none opacity-45 blur-3xl"
          style={{ background: "var(--color-accent-soft)" }}
        />

        <div className="relative z-10">
          <div
            className="w-10 h-10 rounded-full mx-auto mb-5 flex items-center justify-center"
            style={{ background: "var(--color-accent-soft)", color: "var(--color-accent)" }}
          >
            <Sprout size={18} strokeWidth={1.75} />
          </div>

          <p
            className="text-xs uppercase tracking-[0.2em] font-medium mb-3"
            style={{ color: "var(--color-accent-warm)" }}
          >
            Correspondence
          </p>
          <h2
            className="text-3xl sm:text-5xl font-normal tracking-[-0.025em] mb-4"
            style={{ fontFamily: "var(--font-display)", color: "var(--color-text)" }}
          >
            Let&apos;s stay in touch.
          </h2>
          <p
            className="text-sm sm:text-base leading-relaxed max-w-lg mx-auto mb-8"
            style={{ color: "var(--color-muted)" }}
          >
            Always glad to talk about frontend architecture, web performance, small hardware experiments, or plants.
          </p>

          <div className="flex flex-wrap items-center justify-center gap-3">
            {socials.map(({ key, label, icon: Icon }) => {
              const url = profile?.social_links?.[key];
              if (!url) return null;
              return (
                <a
                  key={key}
                  href={url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-sm font-medium transition-opacity hover:opacity-80"
                  style={{
                    background: "var(--color-accent)",
                    color: "var(--color-bg)",
                  }}
                >
                  <Icon size={15} strokeWidth={1.8} />
                  {label}
                  <ArrowUpRight size={14} />
                </a>
              );
            })}

            {profile?.email && (
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-sm font-medium transition-opacity hover:opacity-75 cursor-pointer"
                style={{
                  background: "var(--color-bg)",
                  color: "var(--color-text)",
                  border: "1px solid var(--color-border)",
                }}
              >
                {copied ? <Check size={14} style={{ color: "var(--color-accent)" }} /> : <Mail size={14} />}
                {copied ? "Email copied" : profile.email}
                {!copied && <Copy size={13} className="opacity-60" />}
              </button>
            )}

            {profile?.resume_url && (
              <a
                href={profile.resume_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-sm font-medium transition-opacity hover:opacity-75"
                style={{
                  background: "var(--color-bg)",
                  color: "var(--color-text)",
                  border: "1px solid var(--color-border)",
                }}
              >
                <Download size={14} />
                Resume
              </a>
            )}

            <Link
              href="/posts"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-sm font-medium transition-opacity hover:opacity-75"
              style={{
                background: "var(--color-bg)",
                color: "var(--color-text)",
                border: "1px solid var(--color-border)",
              }}
            >
              Browse Writing
              <ArrowRight size={14} />
            </Link>
          </div>

          <p
            className="mt-10 pt-8 text-sm italic max-w-md mx-auto"
            style={{
              fontFamily: "var(--font-serif)",
              color: "var(--color-muted)",
              borderTop: "1px solid var(--color-border)",
            }}
          >
            &ldquo;The best time to plant a tree was 20 years ago. The second best time is now.&rdquo;
          </p>
        </div>
      </motion.div>
    </section>
  );
}
