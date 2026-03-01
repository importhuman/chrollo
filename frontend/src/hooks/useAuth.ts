import { useCallback, useEffect, useState } from 'react'
import { fetchWithCredentials } from '../api'

export type AuthStatusState = 'checking' | 'authenticated' | 'unauthenticated'

export type AuthPayload = {
  status: string
  message?: string
  verification_token?: string
  verification_url?: string
  reset_token?: string
  reset_url?: string
  revoke_token?: string
}

export type UseAuthOptions = {
  enabled?: boolean
}

export default function useAuth(options?: UseAuthOptions) {
  // Allow callers (like no-auth mode) to skip the session check entirely.
  const enabled = options?.enabled ?? true
  const [status, setStatus] = useState<AuthStatusState>('checking')
  const [error, setError] = useState<string | null>(null)

  const checkSession = useCallback(async () => {
    if (!enabled) return
    setStatus('checking')
    try {
      const response = await fetchWithCredentials('/api/auth/me')
      if (response.ok) {
        setStatus('authenticated')
      } else {
        setStatus('unauthenticated')
      }
    } catch {
      setStatus('unauthenticated')
    }
  }, [enabled])

  useEffect(() => {
    if (!enabled) return
    const handle = window.setTimeout(() => {
      void checkSession()
    }, 0)
    return () => window.clearTimeout(handle)
  }, [checkSession, enabled])

  const createPayload = useCallback(async (response: Response) => {
    const payload = (await response.json()) as AuthPayload
    return payload
  }, [])

  const login = useCallback(
    async (credentials: { email: string; password: string }) => {
      setError(null)
      const response = await fetchWithCredentials('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(credentials),
      })
      const payload = await createPayload(response)
      if (payload.status === 'authenticated') {
        setStatus('authenticated')
      }
      return payload
    },
    [createPayload],
  )

  const signup = useCallback(
    async (credentials: { email: string; password: string }) => {
      setError(null)
      const response = await fetchWithCredentials('/api/auth/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(credentials),
      })
      return createPayload(response)
    },
    [createPayload],
  )

  const verify = useCallback(
    async (token: string) => {
      const response = await fetchWithCredentials('/api/auth/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token }),
      })
      const payload = await createPayload(response)
      if (payload.status === 'authenticated') {
        setStatus('authenticated')
      }
      return payload
    },
    [createPayload],
  )

  const requestPasswordReset = useCallback(
    async (email: string) => {
      const response = await fetchWithCredentials('/api/auth/password-reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      })
      return createPayload(response)
    },
    [createPayload],
  )

  const confirmPasswordReset = useCallback(
    async (payload: { token: string; password: string; confirm_password: string }) => {
      const response = await fetchWithCredentials('/api/auth/password-reset/confirm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const result = await createPayload(response)
      if (result.status === 'authenticated') {
        setStatus('authenticated')
      }
      return result
    },
    [createPayload],
  )

  const changePassword = useCallback(
    async (payload: {
      current_password: string
      new_password: string
      confirm_password: string
    }) => {
      const response = await fetchWithCredentials('/api/auth/password-change', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const result = await createPayload(response)
      if (result.status === 'authenticated') {
        setStatus('authenticated')
      }
      return result
    },
    [createPayload],
  )

  const logout = useCallback(async () => {
    await fetchWithCredentials('/api/auth/logout', { method: 'POST' })
    setStatus('unauthenticated')
  }, [])

  return {
    status,
    error,
    checkSession,
    login,
    signup,
    verify,
    requestPasswordReset,
    confirmPasswordReset,
    changePassword,
    logout,
  }
}
