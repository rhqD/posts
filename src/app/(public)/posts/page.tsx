import Link from "next/link";
import { getAllCategories, getPublishedPosts } from "@/lib/notion";
import PostCard from "@/components/post/PostCard";
import PageWrapper from "@/components/layout/PageWrapper";

export const metadata = {
  title: "Writing",
  alternates: { canonical: "/posts/" },
};

export default async function PostsArchivePage() {
  const [posts, categories] = await Promise.all([getPublishedPosts(), getAllCategories()]);
  const published = posts.filter((p) => p.status === "published");

  return (
    <PageWrapper>
      <header className="mb-10 pb-8" style={{ borderBottom: "1px solid var(--color-border)" }}>
        <p
          className="text-xs uppercase tracking-[0.2em] font-medium mb-3"
          style={{ color: "var(--color-accent-warm)" }}
        >
          Field Notes · {published.length} {published.length === 1 ? "entry" : "entries"}
        </p>
        <h1
          className="text-4xl sm:text-5xl font-normal tracking-[-0.025em] leading-[1.1] mb-4"
          style={{ color: "var(--color-text)", fontFamily: "var(--font-display)" }}
        >
          Writing
        </h1>
        <p className="text-sm sm:text-[15px] leading-relaxed" style={{ color: "var(--color-muted)" }}>
          Essays and field notes on frontend architecture, machine learning, hardware, and gardening.
        </p>

        {categories.length > 0 && (
          <nav aria-label="Categories" className="flex flex-wrap gap-2 mt-6">
            <span
              className="text-[11px] uppercase tracking-[0.12em] px-3 py-1 rounded-full font-medium"
              style={{
                fontFamily: "var(--font-mono)",
                background: "var(--color-accent)",
                color: "var(--color-bg)",
              }}
            >
              All
            </span>
            {categories.map((cat) => (
              <Link
                key={cat.id}
                href={`/categories/${cat.slug}`}
                className="text-[11px] uppercase tracking-[0.12em] px-3 py-1 rounded-full transition-opacity hover:opacity-70"
                style={{
                  fontFamily: "var(--font-mono)",
                  background: "var(--color-surface)",
                  color: "var(--color-muted)",
                  border: "1px solid var(--color-border)",
                }}
              >
                {cat.name}
              </Link>
            ))}
          </nav>
        )}
      </header>

      {published.length === 0 ? (
        <div className="py-24 text-center text-sm" style={{ color: "var(--color-muted)" }}>
          No posts yet.
        </div>
      ) : (
        <div>
          {published.map((post) => (
            <PostCard key={post.id} post={post} />
          ))}
        </div>
      )}
    </PageWrapper>
  );
}
