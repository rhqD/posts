import Link from "next/link";
import { notFound } from "next/navigation";
import { getPostsByCategory, getAllCategories } from "@/lib/notion";
import PostCard from "@/components/post/PostCard";
import PageWrapper from "@/components/layout/PageWrapper";
import type { Metadata } from "next";

export const dynamicParams = false;

export async function generateStaticParams() {
  const categories = await getAllCategories();
  return categories.map((category) => ({ slug: category.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const posts = await getPostsByCategory(slug);
  const name = posts[0]?.category?.name || slug;
  return { title: `Category: ${name}`, alternates: { canonical: `/categories/${slug}/` } };
}

export default async function CategoryPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const posts = await getPostsByCategory(slug);

  if (posts.length === 0) notFound();

  const name = posts[0].category?.name || slug;

  return (
    <PageWrapper>
      <Link
        href="/posts"
        className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-[0.16em] mb-8 transition-opacity hover:opacity-65"
        style={{ fontFamily: "var(--font-mono)", color: "var(--color-muted)" }}
      >
        ← All writing
      </Link>
      <header className="mb-8 pb-8" style={{ borderBottom: "1px solid var(--color-border)" }}>
        <p
          className="text-xs uppercase tracking-[0.2em] font-medium mb-3"
          style={{ color: "var(--color-accent-warm)" }}
        >
          Category · {posts.length} {posts.length === 1 ? "entry" : "entries"}
        </p>
        <h1
          className="text-4xl font-normal tracking-[-0.025em]"
          style={{ fontFamily: "var(--font-display)", color: "var(--color-text)" }}
        >
          {name}
        </h1>
      </header>
      <div>
        {posts.map((post) => (
          <PostCard key={post.id} post={post} />
        ))}
      </div>
    </PageWrapper>
  );
}
