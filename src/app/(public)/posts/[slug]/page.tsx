import { notFound } from "next/navigation";
import { getPostBySlug, getPostBlocks, getPublishedPosts } from "@/lib/notion";
import NotionRenderer from "@/components/post/NotionRenderer";
import { formatDate, readingTime } from "@/lib/utils";
import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import PageWrapper from "@/components/layout/PageWrapper";

export async function generateStaticParams() {
  const posts = await getPublishedPosts();
  return posts.map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const post = await getPostBySlug(slug);
  if (!post) return {};
  return {
    title: post.title,
    description: post.excerpt ?? undefined,
    alternates: { canonical: `/posts/${slug}/` },
    openGraph: post.cover_url ? { images: [post.cover_url] } : undefined,
  };
}

export default async function PostPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const post = await getPostBySlug(slug);

  if (!post) notFound();

  const blocks = await getPostBlocks(post);
  const plainText = blocks
    .map((b) => {
      const rt = b[b.type]?.rich_text;
      return rt?.map((t: { plain_text?: string }) => t.plain_text || "").join(" ") || "";
    })
    .join(" ");
  const mins = plainText ? readingTime(plainText) : null;

  return (
    <PageWrapper>
      <Link
        href="/posts"
        className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-[0.16em] mb-10 transition-opacity hover:opacity-65"
        style={{ fontFamily: "var(--font-mono)", color: "var(--color-muted)" }}
      >
        ← Writing
      </Link>

      <header className="mb-10 pb-10" style={{ borderBottom: "1px solid var(--color-border)" }}>
        <div
          className="flex flex-wrap items-center gap-2 text-[11px] uppercase tracking-[0.15em] mb-5"
          style={{ fontFamily: "var(--font-mono)", color: "var(--color-muted)" }}
        >
          {post.category && (
            <Link
              href={`/categories/${post.category.slug}`}
              className="transition-opacity hover:opacity-70"
              style={{ color: "var(--color-accent)" }}
            >
              {post.category.name}
            </Link>
          )}
          {post.category && post.published_at && <span className="opacity-40">·</span>}
          {post.published_at && <time>{formatDate(post.published_at)}</time>}
          {mins && (
            <>
              <span className="opacity-40">·</span>
              <span>{mins}</span>
            </>
          )}
        </div>

        <h1
          className="text-3xl sm:text-5xl font-normal leading-[1.12] tracking-[-0.025em] mb-5"
          style={{ color: "var(--color-text)", fontFamily: "var(--font-display)" }}
        >
          {post.title}
        </h1>

        {post.excerpt && (
          <p
            className="text-lg leading-relaxed mb-6 italic"
            style={{ color: "var(--color-muted)", fontFamily: "var(--font-serif)" }}
          >
            {post.excerpt}
          </p>
        )}

        {post.tags && post.tags.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {post.tags.map((tag) => (
              <Link
                key={tag.id}
                href={`/tags/${tag.slug}`}
                className="text-[11px] px-2.5 py-0.5 rounded-full transition-opacity hover:opacity-70"
                style={{
                  fontFamily: "var(--font-mono)",
                  background: "var(--color-surface)",
                  color: "var(--color-muted)",
                  border: "1px solid var(--color-border)",
                }}
              >
                {tag.name}
              </Link>
            ))}
          </div>
        )}
      </header>

      {post.cover_url && !post.cover_url.includes("app.notion.com/images/page-cover/solid_") && (
        <div
          className="mb-12 rounded-xl overflow-hidden"
          style={{
            background: "var(--color-surface-muted)",
            border: "1px solid var(--color-border)",
          }}
        >
          <Image src={post.cover_url} alt={post.title} width={900} height={500} className="w-full object-cover" unoptimized />
        </div>
      )}

      <NotionRenderer blocks={blocks} />

      <div className="mt-20 pt-8" style={{ borderTop: "1px solid var(--color-border)" }}>
        <Link
          href="/posts"
          className="inline-flex items-center gap-1.5 text-xs uppercase tracking-[0.15em] transition-opacity hover:opacity-65"
          style={{ fontFamily: "var(--font-mono)", color: "var(--color-muted)" }}
        >
          ← All writing
        </Link>
      </div>
    </PageWrapper>
  );
}
