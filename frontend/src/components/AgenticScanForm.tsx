import type { ChangeEvent, RefObject } from 'react'

// `AgenticScanForm` is the left-hand form responsible for capturing the optional message + image
// upload and triggering the `/api/assistant` call. It keeps all markup/inputs here so `App` can remain
// focused on managing global state and wiring the review/persist workflow.
type Props = {
  message: string
  onMessageChange: (value: string) => void
  onFileChange: (event: ChangeEvent<HTMLInputElement>) => void
  onScan: () => Promise<void>
  selectedFiles: File[]
  isScanning: boolean
  scanError: string | null
  canScan: boolean
  fileInputRef: RefObject<HTMLInputElement | null>
}

export default function AgenticScanForm({
  message,
  onMessageChange,
  onFileChange,
  onScan,
  selectedFiles,
  isScanning,
  scanError,
  canScan,
  fileInputRef,
}: Props) {
  return (
    <section className="rounded-3xl border border-slate-800 bg-slate-900/70 p-6 shadow-lg shadow-slate-950/40">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs uppercase tracking-[0.3em] text-slate-500">Agentic Chat</p>
          <h2 className="mt-2 text-2xl font-semibold text-slate-100">Scan a shelf</h2>
        </div>
        <p className="text-sm text-slate-400">
          Draft mode only — detections stay local until you review them.
        </p>
      </div>

      <div className="mt-6 space-y-4">
        <label className="block space-y-2 text-sm text-slate-300">
          <span>Message (optional)</span>
          <textarea
            aria-label="Message"
            value={message}
            onChange={(event) => onMessageChange(event.target.value)}
            placeholder="Describe how to interpret the image..."
            className="w-full rounded-2xl border border-slate-800 bg-slate-950/60 p-3 text-base text-slate-50 focus:border-sky-400 focus:outline-none focus:ring-2 focus:ring-sky-500/40"
            rows={3}
          />
        </label>

        <label className="block space-y-2 text-sm text-slate-300">
          <span>Attach image</span>
          <input
            ref={fileInputRef}
            aria-label="Attach image"
            type="file"
            accept="image/*"
            multiple
            onChange={onFileChange}
            className="w-full cursor-pointer rounded-2xl border border-dashed border-slate-700 bg-slate-950/60 px-3 py-2 text-base text-slate-200 file:rounded-full file:border-none file:bg-slate-800 file:px-3 file:py-1 file:text-sm file:text-slate-100"
          />
        </label>

        <p className="text-sm text-slate-400">
          {selectedFiles.length > 0
            ? `Attached (${selectedFiles.length}): ${selectedFiles
                .map((file) => file.name)
                .join(', ')}`
            : 'No image attached yet.'}
        </p>
      </div>

      {/* The footer actions surface the scan button plus the inline status/error message. */}
      <div className="mt-6 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={onScan}
          disabled={isScanning || !canScan}
          className="inline-flex items-center justify-center rounded-2xl border border-sky-500/40 bg-sky-500 px-6 py-3 text-sm font-semibold uppercase tracking-[0.3em] text-white transition hover:bg-sky-400 disabled:cursor-not-allowed disabled:opacity-40"
        >
          {isScanning ? 'Scanning…' : 'Scan shelf'}
        </button>
        {scanError && (
          <p className="text-sm text-rose-400" role="status">
            {scanError}
          </p>
        )}
      </div>
    </section>
  )
}
