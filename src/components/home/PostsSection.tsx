"use client";

import { motion } from "framer-motion";
import Link from "next/link";
import Image from "next/image";
import { ArrowRight } from "lucide-react";
import { formatDate } from "@/lib/utils";
import type { Post } from "@/lib/types";

const ease = [0.22, 1, 0.36, 1] as const;

function hasRealCover(url?: string | null): url is string {
  return Boolean(url && !url.includes("app.notion.com/images/page-cover/solid_"));
}

export default function PostsSection({ posts }: { posts: Post[] }) {
  const [lead, ...rest] = posts;

  return (
    <section
      id="posts"
      className="px-6 py-16 sm:py-24"
      style={{
        background: "var(--color-surface-muted)",
        color: "var(--color-text)",
        borderTop: "1px solid var(--color-border)",
        borderBottom: "1px solid var(--color-border)",
      }}
    >
      <div className="mx-auto max-w-5xl">
        <motion.div
          className="flex flex-wrap items-end justify-between gap-4 mb-10 sm:mb-12"
          initial={{ opacity: 0, y: 14 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.3 }}
          transition={{ duration: 0.45, ease }}
        >
          <div>
            <p
              className="text-xs uppercase tracking-[0.2em] font-medium mb-3"
              style={{ color: "var(--color-accent-warm)" }}
            >
              Field Notes
            </p>
            <h2
              className="text-3xl sm:text-5xl font-normal tracking-[-0.025em] leading-[1.12]"
              style={{ fontFamily: "var(--font-display)", color: "var(--color-text)" }}
            >
              Recent{" "}
              <em className="italic" style={{ color: "var(--color-accent)" }}>
                writing
              </em>
            </h2>
          </div>

          <Link
            href="/posts"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-medium transition-opacity hover:opacity-75"
            style={{
              background: "var(--color-surface)",
              color: "var(--color-text)",
              border: "1px solid var(--color-border)",
            }}
          >
            All essays
            <ArrowRight size={13} />
          </Link>
        </motion.div>

        {posts.length === 0 ? (
          <p className="py-12 text-sm text-center" style={{ color: "var(--color-muted)" }}>
            Seeds planted. Waiting to bloom.
          </p>
        ) : (
          <div className="space-y-5">
            {/* Lead essay card */}
            {lead && (
              <motion.article
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.5, ease }}
                className="group rounded-3xl overflow-hidden transition-transform duration-200 hover:-translate-y-0.5"
                style={{
                  background: "var(--color-surface)",
                  border: "1px solid var(--color-border)",
                }}
              >
                <Link
                  href={`/posts/${lead.slug}`}
                  className="grid grid-cols-1 md:grid-cols-12 gap-6 p-6 sm:p-8 items-center"
                >
                  <div className={hasRealCover(lead.cover_url) ? "md:col-span-7" : "md:col-span-12"}>
                    <div
                      className="flex flex-wrap items-center gap-2.5 text-[11px] uppercase tracking-[0.14em] mb-3"
                      style={{ fontFamily: "var(--font-mono)", color: "var(--color-muted)" }}
                    >
                      {lead.category && (
                        <span
                          className="px-2.5 py-0.5 rounded-full"
                          style={{
                            background: "var(--color-accent-soft)",
                            color: "var(--color-accent)",
                          }}
                        >
                          {lead.category.name}
                        </span>
                      )}
                      {lead.published_at && <time>{formatDate(lead.published_at)}</time>}
                    </div>

                    <h3
                      className="text-2xl sm:text-3xl font-normal leading-snug tracking-[-0.02em] mb-3 transition-opacity group-hover:opacity-75"
                      style={{ fontFamily: "var(--font-display)", color: "var(--color-text)" }}
                    >
                      {lead.title}
                    </h3>

                    {lead.excerpt && (
                      <p
                        className="text-sm sm:text-[15px] leading-relaxed line-clamp-3 mb-4"
                        style={{ color: "var(--color-muted)" }}
                      >
                        {lead.excerpt}
                      </p>
                    )}

                    <span
                      className="inline-flex items-center gap-1.5 text-xs font-medium"
                      style={{ color: "var(--color-accent)" }}
                    >
                      Read essay <ArrowRight size={13} />
                    </span>
                  </div>

                  {hasRealCover(lead.cover_url) && (
                    <div
                      className="md:col-span-5 relative aspect-[16/10] rounded-2xl overflow-hidden"
                      style={{ background: "var(--color-surface-muted)" }}
                    >
                      <Image
                        src={lead.cover_url}
                        alt={lead.title}
                        fill
                        className="object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                      />
                    </div>
                  )}
                </Link>
              </motion.article>
            )}

            {/* Secondary 2-column grid */}
            {rest.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {rest.map((post, i) => (
                  <motion.article
                    key={post.id}
                    initial={{ opacity: 0, y: 14 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, amount: 0.15 }}
                    transition={{ duration: 0.45, delay: i * 0.05, ease }}
                    className="group rounded-2xl transition-transform duration-200 hover:-translate-y-0.5 flex flex-col"
                    style={{
                      background: "var(--color-surface)",
                      border: "1px solid var(--color-border)",
                    }}
                  >
                    <Link href={`/posts/${post.slug}`} className="p-6 flex flex-col flex-1">
                      <div
                        className="flex flex-wrap items-center gap-2 text-[11px] uppercase tracking-[0.14em] mb-3"
                        style={{ fontFamily: "var(--font-mono)", color: "var(--color-muted)" }}
                      >
                        {post.category && (
                          <span style={{ color: "var(--color-accent-warm)" }}>
                            {post.category.name}
                          </span>
                        )}
                        {post.category && post.published_at && <span className="opacity-40">·</span>}
                        {post.published_at && <time>{formatDate(post.published_at)}</time>}
                      </div>

                      <h3
                        className="text-xl font-normal leading-snug tracking-[-0.015em] mb-2 transition-opacity group-hover:opacity-75"
                        style={{ fontFamily: "var(--font-display)", color: "var(--color-text)" }}
                      >
                        {post.title}
                      </h3>

                      {post.excerpt && (
                        <p
                          className="text-sm leading-relaxed line-clamp-2 mt-auto pt-1"
                          style={{ color: "var(--color-muted)" }}
                        >
                          {post.excerpt}
                        </p>
                      )}
                    </Link>
                  </motion.article>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
