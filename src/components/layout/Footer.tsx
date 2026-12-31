import { Check, Copy, Mail, Star } from 'lucide-react'
import { useState } from 'react'
import { useT } from '../../core/preferences'
import { TOOL_SUITES } from '../../core/registry'
import { SITE_HOST } from '../../core/site'

const GITHUB_URL = 'https://github.com/juna-xyz/JunTools'
const CONTACT_EMAIL = 'achmadarjunanursyahid@gmail.com'
const INSTAGRAM_URL = 'https://instagram.com/overvoid_2'

export function Footer() {
  const { pick } = useT()
  const [copiedEmail, setCopiedEmail] = useState(false)

  const handleCopyEmail = async () => {
    try {
      await navigator.clipboard.writeText(CONTACT_EMAIL)
      setCopiedEmail(true)
      window.setTimeout(() => setCopiedEmail(false), 2000)
    } catch {
      // Clipboard API unavailable in restricted contexts; mailto link still works
    }
  }

  return (
    <footer
      data-testid="site-footer"
      className="relative z-10 mt-auto border-t border-white/[0.08] bg-[#0A0A0C]"
    >
      <div className="mx-auto max-w-6xl space-y-5 px-4 py-7 sm:px-6">
        {/* Warm minimalist interactive community & feedback panel */}
        <div className="surface-panel rounded-lg p-5 sm:p-6">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
            <div className="max-w-2xl space-y-2.5">
              <p
                data-testid="footer-star-copy"
                className="text-sm font-medium leading-relaxed text-[#F4F4F5]"
              >
                {pick(
                  'kalo tools ini bermanfaat tolong kasih star/bintang di repo github saya ya😆, thankyouu!',
                  'if you find these tools helpful, please drop a star on my GitHub repo😆, thankyouu!',
                )}
              </p>

              <p
                data-testid="footer-feedback-copy"
                className="text-xs leading-relaxed text-[#A1A1AA] sm:text-[13px]"
              >
                {pick(
                  'jika mengalami masalah/kendala atau ingin menyampaikan saran&kritik, bisa ke email ini ya: ',
                  'if you run into any issues or want to share suggestions & feedback, you can email me at: ',
                )}
                <a
                  href={`mailto:${CONTACT_EMAIL}`}
                  className="font-mono font-medium text-[#38BDF8] underline decoration-[#38BDF8]/35 underline-offset-2 transition-colors hover:decoration-[#38BDF8]"
                >
                  {CONTACT_EMAIL}
                </a>
                {pick(' atau dm aja ke ig: ', ' or just DM me on IG: ')}
                <a
                  href={INSTAGRAM_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-mono font-medium text-[#38BDF8] underline decoration-[#38BDF8]/35 underline-offset-2 transition-colors hover:decoration-[#38BDF8]"
                >
                  @overvoid_2
                </a>
                {pick(
                  ', kritik&saran kalian akan sangat membantu perkembangan web ini kok😃🙏',
                  ', your feedback really helps improve this site😃🙏',
                )}
              </p>
            </div>

            {/* Tactile interactive contact & GitHub Star action bar */}
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <a
                href={GITHUB_URL}
                target="_blank"
                rel="noopener noreferrer"
                data-testid="footer-github-star-btn"
                className="group inline-flex min-h-[44px] items-center gap-2 rounded-md border border-amber-500/30 bg-amber-500/10 px-3.5 text-xs font-semibold text-amber-200 transition-all hover:-translate-y-0.5 hover:border-amber-500/50 sm:min-h-[36px]"
              >
                <Star
                  className="h-3.5 w-3.5 text-amber-300 transition-transform duration-200 group-hover:scale-110 group-hover:fill-current"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <span>{pick('Kasih Star di GitHub', 'Star on GitHub')}</span>
              </a>

              <div className="inline-flex items-center overflow-hidden rounded-md border border-white/[0.10] bg-[#17191F]">
                <a
                  href={`mailto:${CONTACT_EMAIL}`}
                  data-testid="footer-email-btn"
                  className="inline-flex min-h-[44px] items-center gap-1.5 px-3 text-xs font-medium text-[#F4F4F5] transition-colors hover:bg-[#1E2028] sm:min-h-[36px]"
                >
                  <Mail className="h-3.5 w-3.5 text-[#38BDF8]" strokeWidth={1.6} aria-hidden="true" />
                  <span>Email</span>
                </a>
                <button
                  type="button"
                  data-testid="footer-copy-email-btn"
                  onClick={handleCopyEmail}
                  aria-label={pick('Salin alamat email', 'Copy email address')}
                  title={pick('Salin alamat email', 'Copy email address')}
                  className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center border-l border-white/[0.08] px-2.5 text-[#A1A1AA] transition-colors hover:bg-[#1E2028] hover:text-[#F4F4F5] sm:min-h-[36px] sm:min-w-[34px]"
                >
                  {copiedEmail ? (
                    <Check className="h-3.5 w-3.5 text-emerald-400" strokeWidth={2} aria-hidden="true" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" strokeWidth={1.6} aria-hidden="true" />
                  )}
                </button>
              </div>

              <a
                href={INSTAGRAM_URL}
                target="_blank"
                rel="noopener noreferrer"
                data-testid="footer-instagram-btn"
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-white/[0.10] bg-[#17191F] px-3 text-xs font-medium text-[#F4F4F5] transition-all hover:-translate-y-0.5 hover:border-[#38BDF8]/50 hover:text-[#38BDF8] sm:min-h-[36px]"
              >
                <svg
                  viewBox="0 0 24 24"
                  className="h-3.5 w-3.5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
                  <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
                  <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
                </svg>
                <span>@overvoid_2</span>
              </a>
            </div>
          </div>
        </div>

        {/* Bottom colophon strip */}
        <div className="flex flex-col items-start justify-between gap-2 text-xs text-[#71717A] sm:flex-row sm:items-center">
          <p>
            <span className="font-medium text-[#A1A1AA]">JunTools v{import.meta.env.VITE_APP_VERSION}</span> ·{' '}
            <span className="font-mono">{SITE_HOST}</span> —{' '}
            {pick(`${TOOL_SUITES.length} Sub-Suite · 100% lokal di browser.`, `${TOOL_SUITES.length} Sub-Suites · 100% client-side in your browser.`)}
          </p>
          <div className="flex flex-wrap items-center gap-x-4">
            <a
              href={`${GITHUB_URL}/blob/main/NOTICE.md`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[44px] items-center text-[#A1A1AA] transition-colors hover:text-[#F4F4F5] sm:min-h-0"
            >
              © 2026 Achmad Arjuna Nur Syahid · GPL-3.0
            </a>
            <a
              href="/licenses/THIRD-PARTY-NOTICES.txt"
              target="_blank"
              rel="noopener"
              className="inline-flex min-h-[44px] items-center text-[#A1A1AA] transition-colors hover:text-[#F4F4F5] sm:min-h-0"
            >
              {pick('Lisensi pihak ketiga', 'Third-party licences')}
            </a>
            <a
              href={GITHUB_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[44px] items-center font-mono text-[#A1A1AA] transition-colors hover:text-[#F4F4F5] sm:min-h-0"
            >
              juna-xyz/JunTools
            </a>
          </div>
        </div>
      </div>
    </footer>
  )
}

