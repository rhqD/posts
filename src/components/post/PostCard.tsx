import Link from "next/link";
import Image from "next/image";
import { formatDate, readingTime } from "@/lib/utils";
import type { Post } from "@/lib/types";

function hasRealCover(url?: string | null): url is string {
  return Boolean(url && !url.includes("app.notion.com/images/page-cover/solid_"));
}

export default function PostCard({ post, featured = false }: { post: Post; featured?: boolean }) {
  const coverUrl = hasRealCover(post.cover_url) ? post.cover_url : null;

  if (featured) {
    return (
      <article
        className="group mb-10 rounded-3xl p-6 sm:p-8 transition-transform duration-200 hover:-translate-y-0.5"
        style={{
          background: "var(--color-surface)",
          border: "1px solid var(--color-border)",
        }}
      >
        {coverUrl && (
          <Link
            href={`/posts/${post.slug}`}
            className="block mb-6 rounded-2xl overflow-hidden aspect-[2/1]"
            style={{ background: "var(--color-surface-muted)" }}
          >
            <Image
              src={coverUrl}
              alt={post.title}
              width={900}
              height={450}
              className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-500"
            />
          </Link>
        )}
        <div
          className="flex flex-wrap items-center gap-2 text-[11px] uppercase tracking-[0.14em] mb-3"
          style={{ fontFamily: "var(--font-mono)", color: "var(--color-muted)" }}
        >
          {post.category && (
            <Link
              href={`/categories/${post.category.slug}`}
              className="px-2.5 py-0.5 rounded-full transition-opacity hover:opacity-75"
              style={{ background: "var(--color-accent-soft)", color: "var(--color-accent)" }}
            >
              {post.category.name}
            </Link>
          )}
          {post.published_at && <time>{formatDate(post.published_at)}</time>}
          {post.content && (
            <>
              <span className="opacity-40">·</span>
              <span>{readingTime(post.content)}</span>
            </>
          )}
        </div>
        <h2
          className="text-2xl sm:text-3xl font-normal leading-snug mb-3 tracking-[-0.02em]"
          style={{ fontFamily: "var(--font-display)", color: "var(--color-text)" }}
        >
          <Link href={`/posts/${post.slug}`} className="transition-opacity hover:opacity-75">
            {post.title}
          </Link>
        </h2>
        {post.excerpt && (
          <p className="text-sm sm:text-[15px] leading-relaxed mb-4 line-clamp-3" style={{ color: "var(--color-muted)" }}>
            {post.excerpt}
          </p>
        )}
        {post.tags && post.tags.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {post.tags.map((tag) => (
              <Link
                key={tag.id}
                href={`/tags/${tag.slug}`}
                className="text-[11px] px-2.5 py-0.5 rounded-full transition-opacity hover:opacity-75"
                style={{
                  fontFamily: "var(--font-mono)",
                  background: "var(--color-bg)",
                  color: "var(--color-muted)",
                  border: "1px solid var(--color-border)",
                }}
              >
                {tag.name}
              </Link>
            ))}
          </div>
        )}
      </article>
    );
  }

  return (
    <article
      className="group mb-4 rounded-2xl p-5 sm:p-6 flex gap-5 items-start transition-transform duration-200 hover:-translate-y-0.5"
      style={{
        background: "var(--color-surface)",
        border: "1px solid var(--color-border)",
      }}
    >
      <div className="flex-1 min-w-0">
        <div
          className="flex flex-wrap items-center gap-2 text-[11px] uppercase tracking-[0.14em] mb-2"
          style={{ fontFamily: "var(--font-mono)", color: "var(--color-muted)" }}
        >
          {post.category && (
            <Link
              href={`/categories/${post.category.slug}`}
              className="transition-opacity hover:opacity-75"
              style={{ color: "var(--color-accent-warm)" }}
            >
              {post.category.name}
            </Link>
          )}
          {post.category && post.published_at && <span className="opacity-40">·</span>}
          {post.published_at && <time>{formatDate(post.published_at)}</time>}
          {post.content && (
            <>
              <span className="opacity-40">·</span>
              <span>{readingTime(post.content)}</span>
            </>
          )}
        </div>
        <h2
          className="text-xl sm:text-[22px] font-normal leading-snug mb-1.5 tracking-[-0.015em]"
          style={{ fontFamily: "var(--font-display)", color: "var(--color-text)" }}
        >
          <Link href={`/posts/${post.slug}`} className="transition-opacity hover:opacity-75">
            {post.title}
          </Link>
        </h2>
        {post.excerpt && (
          <p className="text-sm leading-relaxed line-clamp-2" style={{ color: "var(--color-muted)" }}>
            {post.excerpt}
          </p>
        )}
      </div>
      {coverUrl && (
        <Link
          href={`/posts/${post.slug}`}
          className="flex-shrink-0 w-24 h-16 sm:w-28 sm:h-[74px] rounded-xl overflow-hidden"
          style={{
            background: "var(--color-surface-muted)",
            border: "1px solid var(--color-border)",
          }}
        >
          <Image
            src={coverUrl}
            alt={post.title}
            width={112}
            height={74}
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
          />
        </Link>
      )}
    </article>
  );
}
