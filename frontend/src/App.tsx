import { useCallback, useEffect, useState } from 'react'
import Sidebar from './components/Sidebar'
import UnifiedChat from './components/UnifiedChat'
import LibraryGrid from './components/LibraryGrid'
import LibraryList from './components/LibraryList'
import EditBookModal from './components/EditBookModal'
import SplitResizer from './components/SplitResizer'
import EditDraftModal from './components/EditDraftModal'
import BulkEditModal from './components/BulkEditModal'
import AuthPageLayout from './components/auth/AuthPageLayout'
import LoginScreen from './components/auth/LoginScreen'
import SignupScreen from './components/auth/SignupScreen'
import VerifyScreen from './components/auth/VerifyScreen'
import ResetRequestScreen from './components/auth/ResetRequestScreen'
import ResetConfirmScreen from './components/auth/ResetConfirmScreen'
import ChangePasswordScreen from './components/auth/ChangePasswordScreen'
import { Agentation } from 'agentation'
import './App.css'
import { fetchWithCredentials } from './api'
import useBooks from './hooks/useBooks'
import useAssistantSession from './hooks/useAssistantSession'
import useAuth from './hooks/useAuth'
import type { AuthPayload } from './hooks/useAuth'
import useMetadataVocabulary from './hooks/useMetadataVocabulary'
import useAppConfig from './hooks/useAppConfig'
import type { BulkMetadataOperations } from './api'

const getInitialPath = () => (typeof window === 'undefined' ? '/' : window.location.pathname)

const getSearchParams = () =>
  typeof window === 'undefined'
    ? new URLSearchParams()
    : new URLSearchParams(window.location.search)

type ViewMode = 'unified' | 'assistant' | 'library'
type LibraryLayout = 'grid' | 'list'

function App() {
  // Load runtime configuration first so the UI can gate auth routes consistently.
  const appConfig = useAppConfig()
  // When auth is disabled, treat the app as authenticated to skip auth-only screens.
  const isAuthDisabled = appConfig.status === 'ready' && appConfig.authMode === 'disabled'
  // Track when the backend has issued the no-auth session cookie.
  const [noAuthBootstrapped, setNoAuthBootstrapped] = useState(false)
  // Only check sessions when auth is enabled to avoid pointless auth calls in no-auth mode.
  const auth = useAuth({
    enabled: appConfig.status === 'ready' && appConfig.authMode === 'enabled',
  })
  // Ensure no-auth mode always requests /api/auth/me once before protected calls.
  useEffect(() => {
    if (!isAuthDisabled || noAuthBootstrapped) return
    const handle = window.setTimeout(() => {
      void fetchWithCredentials('/api/auth/me').finally(() => {
        setNoAuthBootstrapped(true)
      })
    }, 0)
    return () => window.clearTimeout(handle)
  }, [isAuthDisabled, noAuthBootstrapped])
  const authStatus = isAuthDisabled
    ? noAuthBootstrapped
      ? 'authenticated'
      : 'checking'
    : auth.status
  const { books, status, error, reload } = useBooks({ enabled: authStatus === 'authenticated' })
  const {
    pendingDraft,
    scanError,
    persistError,
    isScanning,
    isPersisting,
    assistantMessages,
    conversations,
    selectedConversationId,
    isModalOpen,
    setIsModalOpen,
    setSelectedConversationId,
    handleScan,
    handleSaveDraft,
    handleQuickSaveDraft,
    handleNewConversation,
    onDraftFieldChange,
    onDraftRemove,
    updateDraftMetadata,
    handleCancelDraft,
  } = useAssistantSession({
    reloadBooks: reload,
    isAuthenticated: authStatus === 'authenticated',
  })
  const {
    vocabulary,
    isLoading: metadataLoading,
    error: metadataError,
  } = useMetadataVocabulary(authStatus === 'authenticated')

  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(true)
  const [viewMode, setViewMode] = useState<ViewMode>(() => {
    const saved = localStorage.getItem('chrollo-view-mode')
    if (saved === 'assistant' || saved === 'library') return saved
    return 'unified'
  })

  const [splitPosition, setSplitPosition] = useState<number>(() => {
    const saved = localStorage.getItem('chrollo-split-position')
    const parsed = saved ? parseInt(saved, 10) : 60
    if (parsed >= 30 && parsed <= 70) return parsed
    return 60
  })

  const [isMobile, setIsMobile] = useState(() => {
    return typeof window !== 'undefined' && window.innerWidth < 768
  })

  useEffect(() => {
    localStorage.setItem('chrollo-view-mode', viewMode)
  }, [viewMode])

  useEffect(() => {
    localStorage.setItem('chrollo-split-position', String(splitPosition))
  }, [splitPosition])

  useEffect(() => {
    const handleResize = () => {
      setIsMobile(window.innerWidth < 768)
    }
    handleResize()
    window.addEventListener('resize', handleResize)
    return () => window.removeEventListener('resize', handleResize)
  }, [])
  // Library layout is scoped to the library view to switch between list and grid tiles.
  // Library UI state: layout choice, edit mode, and bulk selection tracking.
  const [libraryLayout, setLibraryLayout] = useState<LibraryLayout>('grid')
  const [isLibraryEditing, setIsLibraryEditing] = useState(false)
  const [selectedBookIds, setSelectedBookIds] = useState<Set<number>>(new Set())
  const [hasUnsavedEdits, setHasUnsavedEdits] = useState(false)
  const [isBulkEditOpen, setIsBulkEditOpen] = useState(false)
  // Add-book modal state for manual library entries.
  const [isAddBookOpen, setIsAddBookOpen] = useState(false)
  const [currentPath, setCurrentPath] = useState(getInitialPath)
  const [authMessage, setAuthMessage] = useState<string | null>(null)
  const [authError, setAuthError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  useEffect(() => {
    const onPop = () => {
      setCurrentPath(getInitialPath())
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  const navigate = useCallback((path: string) => {
    window.history.pushState(null, '', path)
    setCurrentPath(path)
  }, [])

  const resetAuthFeedback = useCallback(() => {
    setAuthMessage(null)
    setAuthError(null)
  }, [])

  useEffect(() => {
    resetAuthFeedback()
  }, [currentPath, resetAuthFeedback])

  const submitAuthForm = useCallback(async (action: () => Promise<AuthPayload>) => {
    setIsSubmitting(true)
    try {
      return await action()
    } finally {
      setIsSubmitting(false)
    }
  }, [])

  const handleLogin = useCallback(
    async (payload: { email: string; password: string }) => {
      const result = await submitAuthForm(() => auth.login(payload))
      if (result.status === 'authenticated') {
        setAuthMessage(result.message ?? 'Signed in successfully')
        setAuthError(null)
        navigate('/')
        return
      }
      if (result.status === 'invalid_credentials') {
        setAuthError(result.message ?? 'Invalid credentials')
        return
      }
      setAuthMessage(result.message ?? 'Unable to sign in')
    },
    [auth, navigate, submitAuthForm],
  )

  const handleSignup = useCallback(
    async (payload: { email: string; password: string }) => {
      const result = await submitAuthForm(() => auth.signup(payload))
      setAuthError(null)
      setAuthMessage(result.message ?? 'Check your inbox for a verification link')
    },
    [auth, submitAuthForm],
  )

  const handleVerify = useCallback(
    async (token: string) => {
      const result = await submitAuthForm(() => auth.verify(token))
      if (result.status === 'authenticated') {
        setAuthMessage(result.message ?? 'Email verified')
        setAuthError(null)
        navigate('/')
        return
      }
      setAuthError(result.message ?? 'Unable to verify token')
    },
    [auth, navigate, submitAuthForm],
  )

  const handleResetRequest = useCallback(
    async (email: string) => {
      const result = await submitAuthForm(() => auth.requestPasswordReset(email))
      setAuthError(null)
      setAuthMessage(result.message ?? 'If the account exists, check your email for instructions')
    },
    [auth, submitAuthForm],
  )

  const handleResetConfirm = useCallback(
    async (payload: { token: string; password: string; confirm_password: string }) => {
      const result = await submitAuthForm(() => auth.confirmPasswordReset(payload))
      if (result.status === 'authenticated') {
        setAuthMessage(result.message ?? 'Password updated')
        setAuthError(null)
        navigate('/')
        return
      }
      setAuthError(result.message ?? 'Unable to reset password')
    },
    [auth, navigate, submitAuthForm],
  )

  const handleChangePassword = useCallback(
    async (payload: {
      current_password: string
      new_password: string
      confirm_password: string
    }) => {
      const result = await submitAuthForm(() => auth.changePassword(payload))
      if (result.status === 'authenticated') {
        setAuthMessage(result.message ?? 'Password updated')
        setAuthError(null)
        return
      }
      setAuthError(result.message ?? 'Unable to update password')
    },
    [auth, submitAuthForm],
  )

  // Toggle edit mode and reset selections when leaving edit mode.
  const handleLibraryEditingChange = useCallback(
    (editing: boolean) => {
      if (!editing && hasUnsavedEdits) {
        const confirmed = confirm('You have unsaved changes. Discard them?')
        if (!confirmed) return
        setHasUnsavedEdits(false)
      }
      setIsLibraryEditing(editing)
      if (!editing) {
        // Clear selection when exiting edit mode to avoid accidental bulk deletes.
        setSelectedBookIds(new Set())
        // Close bulk edit when edit mode is disabled to avoid stale selection.
        setIsBulkEditOpen(false)
      }
    },
    [hasUnsavedEdits],
  )

  // Delete selected books in bulk and refresh the library list.
  const handleDeleteSelected = useCallback(() => {
    const ids = Array.from(selectedBookIds)
    if (ids.length === 0) return
    if (confirm(`Delete ${ids.length} book(s)?`)) {
      import('./api').then(({ deleteBooks }) => {
        deleteBooks(ids).then(() => {
          setSelectedBookIds(new Set())
          reload()
        })
      })
    }
  }, [reload, selectedBookIds])

  const handleBulkEditOpen = useCallback(() => {
    if (selectedBookIds.size === 0) return
    setIsBulkEditOpen(true)
  }, [selectedBookIds])

  const handleBulkEditApply = useCallback(
    async (operations: BulkMetadataOperations) => {
      const ids = Array.from(selectedBookIds)
      if (ids.length === 0) return
      const { updateBooksMetadata } = await import('./api')
      // Send bulk metadata operations for the current selection and refresh the library list.
      await updateBooksMetadata(ids, operations)
      // Reset selection after bulk updates so the UI reflects the new metadata.
      setSelectedBookIds(new Set())
      setIsBulkEditOpen(false)
      await reload()
    },
    [reload, selectedBookIds],
  )

  // Create a new book via API then refresh the library list.
  const handleAddBook = useCallback(
    async (book: Parameters<(typeof import('./api'))['createBook']>[0]) => {
      const { createBook } = await import('./api')
      await createBook(book)
      setIsAddBookOpen(false)
      reload()
    },
    [reload],
  )

  const pathSegments = currentPath.replace(/^\//, '').split('/')
  const isAuthRoute = pathSegments[0] === 'auth'
  const authAction = pathSegments[1] ?? 'login'
  const authSubAction = pathSegments[2] ?? ''
  const searchParams = getSearchParams()
  const tokenParam = searchParams.get('token') ?? ''

  useEffect(() => {
    if (!isAuthDisabled && authAction === 'password-change' && authStatus !== 'authenticated') {
      navigate('/auth/login')
    }
  }, [authAction, authStatus, isAuthDisabled, navigate])

  if (appConfig.status === 'loading') {
    return (
      <div className="flex h-screen items-center justify-center bg-slate-950 text-center text-sm text-white">
        Loading app configuration…
      </div>
    )
  }

  if (appConfig.status === 'error') {
    return (
      <div className="flex h-screen items-center justify-center bg-slate-950 text-center text-sm text-white">
        {appConfig.error ?? 'Unable to load app configuration.'}
      </div>
    )
  }

  if (authStatus === 'checking') {
    return (
      <div className="flex h-screen items-center justify-center bg-slate-950 text-center text-sm text-white">
        Checking your session…
      </div>
    )
  }

  const shouldShowAuth = !isAuthDisabled && (authStatus !== 'authenticated' || isAuthRoute)
  if (shouldShowAuth) {
    let title = 'Sign in to Chrollo'
    let subtitle = 'Securely review assistant-detected books'
    let screen = (
      <LoginScreen
        onSubmit={handleLogin}
        onNavigate={navigate}
        isLoading={isSubmitting}
        statusMessage={authMessage ?? undefined}
        errorMessage={authError ?? undefined}
      />
    )

    if (authAction === 'signup') {
      title = 'Create an account'
      subtitle = 'Start capturing your collection'
      screen = (
        <SignupScreen
          onSubmit={handleSignup}
          onNavigate={navigate}
          isLoading={isSubmitting}
          statusMessage={authMessage ?? undefined}
          errorMessage={authError ?? undefined}
        />
      )
    } else if (authAction === 'verify') {
      title = 'Verify your email'
      subtitle = 'Enter the token from your inbox'
      screen = (
        <VerifyScreen
          onVerify={handleVerify}
          onNavigate={navigate}
          isLoading={isSubmitting}
          initialToken={tokenParam}
          statusMessage={authMessage ?? undefined}
          errorMessage={authError ?? undefined}
        />
      )
    } else if (authAction === 'reset' && authSubAction === 'confirm') {
      title = 'Reset your password'
      subtitle = 'Create a strong new password'
      screen = (
        <ResetConfirmScreen
          onSubmit={handleResetConfirm}
          onNavigate={navigate}
          isLoading={isSubmitting}
          initialToken={tokenParam}
          statusMessage={authMessage ?? undefined}
          errorMessage={authError ?? undefined}
        />
      )
    } else if (authAction === 'reset') {
      title = 'Reset your password'
      subtitle = 'We will send a recovery link'
      screen = (
        <ResetRequestScreen
          onSubmit={handleResetRequest}
          onNavigate={navigate}
          isLoading={isSubmitting}
          statusMessage={authMessage ?? undefined}
          errorMessage={authError ?? undefined}
        />
      )
    } else if (authAction === 'password-change') {
      title = 'Change your password'
      subtitle = 'Keep your account secure'
      screen = (
        <ChangePasswordScreen
          onSubmit={handleChangePassword}
          onNavigate={navigate}
          isLoading={isSubmitting}
          statusMessage={authMessage ?? undefined}
          errorMessage={authError ?? undefined}
        />
      )
    }

    return (
      <AuthPageLayout
        title={title}
        subtitle={subtitle}
        footer="Powered by your local library assistant"
      >
        {screen}
      </AuthPageLayout>
    )
  }

  // Toggle panes based on the active view so we can focus on chat, library, or both.
  const showChatPane = viewMode !== 'library'
  const showLibraryPane = viewMode !== 'assistant'

  return (
    <div className="flex h-screen min-h-screen w-full overflow-hidden font-sans">
      <Sidebar
        conversations={conversations}
        activeId={selectedConversationId}
        onSelect={setSelectedConversationId}
        onNewConversation={handleNewConversation}
        viewMode={viewMode}
        onViewChange={setViewMode}
        isCollapsed={isSidebarCollapsed}
        onToggle={() => setIsSidebarCollapsed((prev) => !prev)}
        disableUnified={isMobile}
      />

      <div
        className="flex flex-1 min-h-0 min-w-0"
        style={{ backgroundColor: 'var(--chat-background)' }}
      >
        {showChatPane && (
          <div
            className="flex flex-col min-h-0 min-w-0"
            style={{
              flexBasis: viewMode === 'unified' ? `${100 - splitPosition}%` : '100%',
              flexShrink: 0,
            }}
          >
            <UnifiedChat
              messages={assistantMessages}
              onScan={handleScan}
              isScanning={isScanning}
              scanError={scanError}
              pendingDraft={pendingDraft}
              onOpenEdits={() => setIsModalOpen(true)}
              onSaveDraft={handleQuickSaveDraft}
              onCancelDraft={handleCancelDraft}
              isPersisting={isPersisting}
            />
          </div>
        )}

        {viewMode === 'unified' && (
          <SplitResizer position={splitPosition} onPositionChange={setSplitPosition} />
        )}

        {showLibraryPane && (
          <aside
            className="flex flex-col min-h-0 min-w-0 border-l"
            style={{
              flexBasis: viewMode === 'unified' ? `${splitPosition}%` : '100%',
              flexShrink: 0,
              borderColor: 'var(--border-strong)',
              backgroundColor: 'var(--card-background)',
            }}
          >
            {libraryLayout === 'grid' ? (
              <LibraryGrid
                books={books}
                status={status}
                error={error ?? null}
                layout={libraryLayout}
                onLayoutChange={setLibraryLayout}
                isEditing={isLibraryEditing}
                onEditingChange={handleLibraryEditingChange}
                onDirtyChange={setHasUnsavedEdits}
                selectedBookIds={selectedBookIds}
                onSelectionChange={setSelectedBookIds}
                selectedCount={selectedBookIds.size}
                onDeleteSelected={handleDeleteSelected}
                onBulkEditSelected={handleBulkEditOpen}
                onAddBook={() => setIsAddBookOpen(true)}
                onReloadBooks={reload}
                metadataVocabulary={vocabulary}
              />
            ) : (
              <LibraryList
                books={books}
                status={status}
                error={error ?? null}
                layout={libraryLayout}
                onLayoutChange={setLibraryLayout}
                isEditing={isLibraryEditing}
                onEditingChange={handleLibraryEditingChange}
                onDirtyChange={setHasUnsavedEdits}
                selectedBookIds={selectedBookIds}
                onSelectionChange={setSelectedBookIds}
                selectedCount={selectedBookIds.size}
                onDeleteSelected={handleDeleteSelected}
                onBulkEditSelected={handleBulkEditOpen}
                onAddBook={() => setIsAddBookOpen(true)}
                onReloadBooks={reload}
                metadataVocabulary={vocabulary}
              />
            )}
          </aside>
        )}
      </div>

      <EditDraftModal
        isOpen={isModalOpen}
        pendingDraft={pendingDraft}
        isPersisting={isPersisting}
        persistError={persistError}
        onFieldChange={onDraftFieldChange}
        onMetadataChange={updateDraftMetadata}
        onRemove={onDraftRemove}
        onSave={handleSaveDraft}
        onClose={() => setIsModalOpen(false)}
        metadataVocabulary={vocabulary}
        metadataLoading={metadataLoading}
        metadataError={metadataError ?? null}
      />
      <EditBookModal
        isOpen={isAddBookOpen}
        onSave={handleAddBook}
        onClose={() => setIsAddBookOpen(false)}
      />
      <BulkEditModal
        isOpen={isBulkEditOpen}
        selectedCount={selectedBookIds.size}
        metadataVocabulary={vocabulary}
        onApply={handleBulkEditApply}
        onClose={() => setIsBulkEditOpen(false)}
      />
      {import.meta.env.DEV && <Agentation />}
    </div>
  )
}

export default App
