import { useTheme } from '../theme'

export default function ThemePanel() {
  const { currentTheme, toggleTheme } = useTheme()
  const nextTheme = currentTheme === 'light' ? 'dark' : 'light'

  return (
    <section className="mx-auto flex w-full max-w-4xl flex-col gap-4 rounded-3xl border border-white/10 bg-white/5 p-6 text-slate-200 shadow-[0_30px_60px_-35px_rgba(0,0,0,0.85)] backdrop-blur-2xl">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-[10px] uppercase tracking-[0.4em] text-slate-400">Mood</p>
          <p className="text-lg font-semibold text-white">Editorial Palette</p>
        </div>
        <span className="text-[11px] uppercase tracking-[0.5em] text-slate-400">Active: {currentTheme}</span>
      </div>
      <p className="text-[13px] leading-relaxed text-slate-300">
        {currentTheme === 'light'
          ? 'Warm parchment, ink, and copper foil anchor contrast-rich edits.'
          : 'Deep indigo, steel, and neon cyan highlight intelligence on call.'}
      </p>
      <div className="flex gap-3">
        <span className="h-10 w-10 rounded-3xl border border-white/10 bg-[color:var(--accent)]" />
        <span className="h-10 w-10 rounded-3xl border border-white/10 bg-gradient-to-br from-white/70 via-transparent to-transparent" />
        <span className="h-10 w-10 rounded-3xl border border-white/10 bg-gradient-to-br from-slate-900/40 to-slate-900/10" />
      </div>
      <button
        type="button"
        onClick={toggleTheme}
        className="theme-switcher-button pointer-events-auto rounded-full border px-4 py-2 text-xs font-semibold uppercase tracking-[0.3em]"
        style={{
          borderColor: 'var(--button-border)',
          backgroundColor: 'var(--button-bg)',
          color: 'var(--text-primary)',
        }}
      >
        Switch to {nextTheme} mode
      </button>
    </section>
  )
}
