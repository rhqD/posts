"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { House } from "lucide-react";
import ThemeToggle from "./ThemeToggle";
import BGMPlayer from "./BGMPlayer";
import LoginControl from "./LoginControl";

const navLinks = [
  { href: "/posts", label: "Writing" },
  { href: "/#about", label: "About" },
  { href: "/#contact", label: "Contact" },
];

export default function Header() {
  const pathname = usePathname();
  const isYard = pathname === "/home" || pathname === "/home/";
  const [yardSky, setYardSky] = useState("#86c7ee");
  const [scrolled, setScrolled] = useState(false);
  const [isDark, setIsDark] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 48);
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();

    const checkDark = () => setIsDark(document.documentElement.classList.contains("dark"));
    checkDark();
    const observer = new MutationObserver(checkDark);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => {
      window.removeEventListener("scroll", onScroll);
      observer.disconnect();
    };
  }, []);

  useEffect(() => {
    const updateSky = () => setYardSky(document.documentElement.style.getPropertyValue("--yard-sky").trim() || "#86c7ee");
    updateSky();
    window.addEventListener("yard-sky-change", updateSky);
    return () => window.removeEventListener("yard-sky-change", updateSky);
  }, []);

  const overHero = pathname === "/" && !scrolled;
  const chromeColor = isYard ? yardSky : overHero ? "#162119" : isDark ? "#0E1310" : "#F7F4EC";
  useEffect(() => {
    document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]').forEach(meta => { meta.content = chromeColor; });
    document.documentElement.style.setProperty("--browser-chrome-color", chromeColor);
  }, [chromeColor, pathname]);

  const headerBg = isYard
    ? yardSky
    : scrolled
      ? isDark ? "rgba(14,19,16,0.84)" : "rgba(247,244,236,0.88)"
      : overHero
        ? "linear-gradient(180deg, rgba(12,18,14,0.42) 0%, rgba(12,18,14,0) 100%)"
        : "transparent";
  const headerBorder = scrolled && !isYard
    ? isDark ? "1px solid #253129" : "1px solid #E3DCCB"
    : "1px solid transparent";

  const skyRgb = Number.parseInt(yardSky.slice(1), 16);
  const skyLuminance = (((skyRgb >> 16) & 255) * 0.2126 + ((skyRgb >> 8) & 255) * 0.7152 + (skyRgb & 255) * 0.0722) / 255;
  const headerDark = isYard ? skyLuminance < 0.45 : isDark || overHero;
  const textColor = headerDark ? "#F5F2EA" : "#1D241C";
  const textMuted = headerDark ? "rgba(245,242,234,0.78)" : "rgba(29,36,28,0.68)";

  return (
    <header
      className={`site-header fixed top-0 left-0 right-0 z-50 transition-all duration-300 ${isYard ? "select-none" : ""}`}
      style={{
        background: headerBg,
        backdropFilter: scrolled && !isYard ? "blur(18px) saturate(140%)" : "none",
        borderBottom: headerBorder,
        WebkitTouchCallout: isYard ? "none" : undefined,
      }}
    >
      <div className="site-header-inner mx-auto max-w-5xl px-6 h-[var(--site-header-height)] flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5 min-w-0">
          <Link
            href="/home"
            aria-label="Home"
            title="Home"
            className="p-1.5 -ml-1.5 rounded-full transition-opacity hover:opacity-65"
            style={{ color: textColor }}
          >
            <House size={15} strokeWidth={1.75} />
          </Link>
          <Link
            href="/"
            className="tracking-tight text-base sm:text-[17px] font-medium transition-opacity hover:opacity-75 whitespace-nowrap"
            style={{ color: textColor, fontFamily: "var(--font-display)" }}
          >
            Ren Hanquan
          </Link>
        </div>

        <div className="flex items-center gap-1 min-w-0">
          <nav
            aria-label="Primary"
            className="flex items-center gap-0.5 sm:gap-1 text-[13px] overflow-x-auto"
            style={{ scrollbarWidth: "none", msOverflowStyle: "none" }}
          >
            {navLinks.map((link) => {
              const active = link.href === "/posts" && pathname?.startsWith("/posts");
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  className="px-3 py-1.5 rounded-full transition-colors duration-150 whitespace-nowrap hover:opacity-100"
                  style={{
                    color: active ? textColor : textMuted,
                    fontWeight: active ? 500 : 400,
                    background: active
                      ? headerDark ? "rgba(255,255,255,0.1)" : "rgba(46,90,62,0.08)"
                      : "transparent",
                  }}
                >
                  {link.label}
                </Link>
              );
            })}
            <BGMPlayer color={textMuted} />
            <ThemeToggle color={textMuted} />
          </nav>
          <LoginControl color={textColor} muted={textMuted} />
        </div>
      </div>
    </header>
  );
}
