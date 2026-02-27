import { useState } from 'react'
import type { FormEvent } from 'react'

type Props = {
  onSubmit: (payload: { email: string; password: string }) => Promise<void>
  onNavigate: (route: string) => void
  isLoading?: boolean
  statusMessage?: string
  errorMessage?: string
}

export default function LoginScreen({
  onSubmit,
  onNavigate,
  isLoading,
  statusMessage,
  errorMessage,
}: Props) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    await onSubmit({ email, password })
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {statusMessage && <p className="text-center text-sm text-emerald-600">{statusMessage}</p>}
      {errorMessage && <p className="text-center text-sm text-rose-500">{errorMessage}</p>}
      <label className="block text-[11px] font-semibold uppercase tracking-[0.4em] text-slate-500">
        Email address
        <input
          type="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          required
          className="mt-2 w-full rounded-2xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus-visible:border-blue-500 focus-visible:outline-none"
        />
      </label>
      <label className="block text-[11px] font-semibold uppercase tracking-[0.4em] text-slate-500">
        Password
        <input
          type="password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          required
          className="mt-2 w-full rounded-2xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus-visible:border-blue-500 focus-visible:outline-none"
        />
      </label>
      <button
        type="submit"
        disabled={isLoading}
        className="w-full rounded-2xl bg-slate-900 px-4 py-3 text-sm font-semibold uppercase tracking-[0.4em] text-white transition hover:bg-slate-800 disabled:opacity-50"
      >
        {isLoading ? 'Signing in…' : 'Sign in'}
      </button>
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
        <button
          type="button"
          onClick={() => onNavigate('/auth/signup')}
          className="underline-offset-4 hover:underline"
        >
          Create account
        </button>
        <button
          type="button"
          onClick={() => onNavigate('/auth/reset')}
          className="underline-offset-4 hover:underline"
        >
          Forgot password
        </button>
      </div>
      <button
        type="button"
        onClick={() => onNavigate('/auth/password-change')}
        className="w-full rounded-2xl border border-slate-200 px-4 py-3 text-center text-xs font-semibold uppercase tracking-[0.4em] text-slate-600"
      >
        Change password
      </button>
    </form>
  )
}
