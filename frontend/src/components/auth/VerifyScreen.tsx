import { useState } from 'react'
import type { FormEvent } from 'react'

type Props = {
  onVerify: (token: string) => Promise<void>
  onNavigate: (route: string) => void
  initialToken?: string
  isLoading?: boolean
  statusMessage?: string
  errorMessage?: string
}

export default function VerifyScreen({
  onVerify,
  onNavigate,
  initialToken,
  isLoading,
  statusMessage,
  errorMessage,
}: Props) {
  const [token, setToken] = useState(initialToken ?? '')

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    await onVerify(token)
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {statusMessage && <p className="text-center text-sm text-emerald-600">{statusMessage}</p>}
      {errorMessage && <p className="text-center text-sm text-rose-500">{errorMessage}</p>}
      <label className="block text-[11px] font-semibold uppercase tracking-[0.4em] text-slate-500">
        Verification token
        <input
          value={token}
          onChange={(event) => setToken(event.target.value)}
          required
          className="mt-2 w-full rounded-2xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus-visible:border-blue-500 focus-visible:outline-none"
        />
      </label>
      <button
        type="submit"
        disabled={isLoading}
        className="w-full rounded-2xl bg-slate-900 px-4 py-3 text-sm font-semibold uppercase tracking-[0.4em] text-white transition hover:bg-slate-800 disabled:opacity-50"
      >
        {isLoading ? 'Verifying…' : 'Verify account'}
      </button>
      <p className="text-center text-xs text-slate-500">
        Need to log in instead?{' '}
        <button
          type="button"
          onClick={() => onNavigate('/auth/login')}
          className="underline-offset-4 hover:underline"
        >
          Sign in
        </button>
      </p>
    </form>
  )
}
