import { useEffect, useState } from 'react'
import { fetchWithCredentials } from '../api'

type AppConfigStatus = 'loading' | 'ready' | 'error'
type AuthMode = 'enabled' | 'disabled'

type ConfigPayload = {
  auth_mode?: string
  auth_verification_required?: boolean
}

export default function useAppConfig() {
  const [status, setStatus] = useState<AppConfigStatus>('loading')
  const [authMode, setAuthMode] = useState<AuthMode>('disabled')
  const [verificationRequired, setVerificationRequired] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    // Prevent state updates after unmount to avoid react warnings in fast reload/test flows.
    let isActive = true

    const loadConfig = async () => {
      try {
        const response = await fetchWithCredentials('/api/config')
        if (!response.ok) {
          throw new Error('Failed to load app configuration')
        }
        const payload = (await response.json()) as ConfigPayload
        // Normalize payloads so the UI has a predictable default even if the response is partial.
        const normalizedMode: AuthMode = payload.auth_mode === 'enabled' ? 'enabled' : 'disabled'
        const normalizedVerification = payload.auth_verification_required === true

        if (!isActive) return
        setAuthMode(normalizedMode)
        setVerificationRequired(normalizedVerification)
        setStatus('ready')
        setError(null)
      } catch (err) {
        if (!isActive) return
        setStatus('error')
        setError(err instanceof Error ? err.message : 'Failed to load app configuration')
      }
    }

    void loadConfig()
    return () => {
      isActive = false
    }
  }, [])

  return {
    status,
    authMode,
    verificationRequired,
    error,
  }
}
