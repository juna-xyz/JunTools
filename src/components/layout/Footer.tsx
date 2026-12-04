export function Footer() {
  return (
    <footer className="mt-auto border-t border-white/[0.08] bg-[#0A0A0C]">
      <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-2 px-4 py-4 text-xs text-[#71717A] sm:flex-row sm:items-center sm:px-6">
        <p>
          <span className="font-medium text-[#A1A1AA]">JunTools v2</span> ·{' '}
          <span className="font-mono">tools.junspace.dev</span> — 4 Sub-Suite · Berjalan 100% lokal di browser.
        </p>
        <a
          href="https://github.com/juna-xyz/JunTools"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-[44px] items-center font-mono text-[#71717A] transition-colors hover:text-[#F4F4F5] sm:min-h-0"
        >
          juna-xyz/JunTools
        </a>
      </div>
    </footer>
  )
}
