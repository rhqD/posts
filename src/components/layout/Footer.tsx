import Link from "next/link";
import { Sprout } from "lucide-react";

export default function Footer() {
  return (
    <footer
      style={{
        borderTop: "1px solid var(--color-border)",
        background: "var(--color-bg)",
        color: "var(--color-muted)",
      }}
    >
      <div className="mx-auto max-w-5xl px-6 py-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs">
        <div className="flex items-center gap-2.5">
          <Sprout size={14} strokeWidth={1.75} style={{ color: "var(--color-accent)" }} />
          <span
            className="text-sm font-medium"
            style={{ color: "var(--color-text)", fontFamily: "var(--font-display)" }}
          >
            Ren Hanquan
          </span>
          <span aria-hidden="true" className="opacity-40">·</span>
          <span>© {new Date().getFullYear()}</span>
        </div>

        <nav aria-label="Footer" className="flex flex-wrap items-center gap-5">
          <Link href="/posts" className="transition-opacity hover:opacity-70">
            Writing
          </Link>
          <a
            href="https://github.com/rhqD"
            target="_blank"
            rel="noopener noreferrer"
            className="transition-opacity hover:opacity-70"
          >
            GitHub
          </a>
          <Link href="/privacy" className="transition-opacity hover:opacity-70">
            Privacy
          </Link>
        </nav>
      </div>
    </footer>
  );
}
