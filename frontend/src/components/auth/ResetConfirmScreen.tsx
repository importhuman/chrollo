import { useState } from 'react'
import type { FormEvent } from 'react'

type Props = {
  onSubmit: (payload: {
    token: string
    password: string
    confirm_password: string
  }) => Promise<void>
  onNavigate: (route: string) => void
  initialToken?: string
  isLoading?: boolean
  statusMessage?: string
  errorMessage?: string
}

export default function ResetConfirmScreen({
  onSubmit,
  onNavigate,
  initialToken,
  isLoading,
  statusMessage,
  errorMessage,
}: Props) {
  const [token, setToken] = useState(initialToken ?? '')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    await onSubmit({ token, password, confirm_password: confirmPassword })
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {statusMessage && <p className="text-center text-sm text-emerald-600">{statusMessage}</p>}
      {errorMessage && <p className="text-center text-sm text-rose-500">{errorMessage}</p>}
      <label className="block text-[11px] font-semibold uppercase tracking-[0.4em] text-slate-500">
        Reset token
        <input
          value={token}
          onChange={(event) => setToken(event.target.value)}
          required
          className="mt-2 w-full rounded-2xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus-visible:border-blue-500 focus-visible:outline-none"
        />
      </label>
      <label className="block text-[11px] font-semibold uppercase tracking-[0.4em] text-slate-500">
        New password
        <input
          type="password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          required
          minLength={8}
          className="mt-2 w-full rounded-2xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus-visible:border-blue-500 focus-visible:outline-none"
        />
      </label>
      <label className="block text-[11px] font-semibold uppercase tracking-[0.4em] text-slate-500">
        Confirm password
        <input
          type="password"
          value={confirmPassword}
          onChange={(event) => setConfirmPassword(event.target.value)}
          required
          minLength={8}
          className="mt-2 w-full rounded-2xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus-visible:border-blue-500 focus-visible:outline-none"
        />
      </label>
      <button
        type="submit"
        disabled={isLoading}
        className="w-full rounded-2xl bg-slate-900 px-4 py-3 text-sm font-semibold uppercase tracking-[0.4em] text-white transition hover:bg-slate-800 disabled:opacity-50"
      >
        {isLoading ? 'Resetting…' : 'Reset password'}
      </button>
      <p className="text-center text-xs text-slate-500">
        Back to{' '}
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
