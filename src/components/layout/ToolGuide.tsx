import { getLocalizedTool } from '../../core/i18n'
import { useT } from '../../core/preferences'
import { getActiveTools } from '../../core/registry'
import { TOOL_GUIDES } from '../../core/tool-guides'

/** How to use the tool above, and what people ask about it. The build writes the same text into the page. */
export default function ToolGuide({ toolId }: { toolId: string }) {
  const { locale, pick } = useT()
  const tool = getActiveTools().find((entry) => entry.id === toolId)
  const guide = TOOL_GUIDES[toolId]?.[locale]
  if (!tool || !guide) return null
  const { name } = getLocalizedTool(tool, locale)

  return (
    <div data-testid="tool-guide" className="mt-14 space-y-9 border-t border-white/[0.08] pt-8">
      <section className="space-y-4">
        <h2 className="text-base font-semibold tracking-[-0.01em] text-zinc-50">{pick(`Cara pakai ${name}`, `How to use ${name}`)}</h2>
        <ol className="grid gap-4 sm:grid-cols-3 sm:gap-6">
          {guide.steps.map((step, index) => (
            <li key={step} className="flex gap-3 text-sm leading-relaxed text-zinc-400">
              <span aria-hidden="true" className="font-mono text-[#38BDF8]">{index + 1}</span>
              <span>{step}</span>
            </li>
          ))}
        </ol>
      </section>
      <section className="space-y-4">
        <h2 className="text-base font-semibold tracking-[-0.01em] text-zinc-50">{pick('Pertanyaan umum', 'Common questions')}</h2>
        <div className="grid gap-5 sm:grid-cols-2 sm:gap-6 lg:grid-cols-3">
          {guide.questions.map(({ q, a }) => (
            <div key={q} className="space-y-1.5">
              <h3 className="text-sm font-medium text-zinc-200">{q}</h3>
              <p className="text-sm leading-relaxed text-zinc-400">{a}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  )
}
