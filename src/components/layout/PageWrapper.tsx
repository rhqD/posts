export default function PageWrapper({
  children,
  wide = false,
}: {
  children: React.ReactNode;
  wide?: boolean;
}) {
  return (
    <div
      className="min-h-screen transition-colors duration-300"
      style={{
        background: "var(--color-bg)",
        color: "var(--color-text)",
      }}
    >
      <div
        className={`mx-auto ${wide ? "max-w-5xl" : "max-w-3xl"} px-6 pt-28 sm:pt-32 pb-20 sm:pb-24`}
      >
        {children}
      </div>
    </div>
  );
}
