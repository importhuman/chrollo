import type { ReactNode } from 'react'

type Props = {
  title: string
  subtitle?: string
  children: ReactNode
  footer?: ReactNode
}

export default function AuthPageLayout({ title, subtitle, children, footer }: Props) {
  return (
    <div className="fixed inset-0 flex items-center justify-center bg-gradient-to-br from-slate-950 via-slate-900 to-slate-800 px-4 py-8">
      <div className="w-full max-w-lg rounded-[32px] border border-white/10 bg-white/80 p-8 shadow-2xl backdrop-blur-xl">
        <header className="mb-6 text-center">
          <p className="text-sm uppercase tracking-[0.4em] text-slate-500">Chrollo</p>
          <h1 className="mt-2 text-3xl font-semibold text-slate-900">{title}</h1>
          {subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}
        </header>
        <div className="space-y-6">{children}</div>
        {footer && <div className="mt-6 text-center text-xs text-slate-500">{footer}</div>}
      </div>
    </div>
  )
}
