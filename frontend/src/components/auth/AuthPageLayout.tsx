import type { ReactNode } from 'react'

type Props = {
  children: ReactNode
}

export default function AuthPageLayout({ children }: Props) {
  return (
    <div className="fixed inset-0 flex items-center justify-center bg-gradient-to-br from-slate-950 via-slate-900 to-slate-800 px-4 py-8">
      <div className="w-full max-w-lg rounded-[32px] border border-white/10 bg-white/80 p-8 shadow-2xl backdrop-blur-xl">
        <header className="mb-6 text-center">
          <p className="text-4xl font-semibold tracking-[0.2em] text-slate-900">Chrollo</p>
          <p className="mt-2 text-sm uppercase tracking-[0.35em] text-slate-500">
            AI-powered library assistant
          </p>
        </header>
        <div className="space-y-6">{children}</div>
      </div>
    </div>
  )
}
