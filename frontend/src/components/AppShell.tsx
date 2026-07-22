import { useCallback, useMemo, useState } from 'react'
import { Outlet } from 'react-router-dom'
import { X } from 'lucide-react'

import { cn } from '../lib/cn'
import { Sidebar } from './shell/Sidebar'
import { TopBar } from './shell/TopBar'
import { UploadModal } from './shell/UploadModal'
import { UploadModalContext } from './shell/upload-modal-context'
import type { UploadModalContextValue } from './shell/upload-modal-context'

export function AppShell() {
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const [uploadOpen, setUploadOpen] = useState(false)
  const [uploadFolderId, setUploadFolderId] = useState<string | null>(null)

  const openUpload = useCallback((folderId?: string | null) => {
    setUploadFolderId(folderId ?? null)
    setUploadOpen(true)
  }, [])

  const uploadContext = useMemo<UploadModalContextValue>(
    () => ({ open: openUpload }),
    [openUpload],
  )

  const closeMobileNav = useCallback(() => setMobileNavOpen(false), [])

  return (
    <UploadModalContext.Provider value={uploadContext}>
      <div className="flex min-h-screen bg-sand-50">
        {/* Fixed desktop sidebar */}
        <aside className="fixed inset-y-0 left-0 hidden w-64 shrink-0 md:block">
          <Sidebar onUpload={() => openUpload()} />
        </aside>

        {/* Mobile drawer */}
        <div
          className={cn(
            'fixed inset-0 z-40 md:hidden',
            mobileNavOpen ? 'pointer-events-auto' : 'pointer-events-none',
          )}
          aria-hidden={!mobileNavOpen}
        >
          <div
            className={cn(
              'absolute inset-0 bg-navy-950/60 transition-opacity',
              mobileNavOpen ? 'opacity-100' : 'opacity-0',
            )}
            onClick={closeMobileNav}
          />
          <div
            className={cn(
              'absolute inset-y-0 left-0 w-72 max-w-[85%] shadow-2xl transition-transform',
              mobileNavOpen ? 'translate-x-0' : '-translate-x-full',
            )}
            role="dialog"
            aria-label="Navigation menu"
            aria-modal="true"
          >
            <button
              type="button"
              aria-label="Close navigation menu"
              onClick={closeMobileNav}
              className="absolute right-3 top-3 z-10 rounded-md p-1.5 text-bone-300 hover:bg-navy-800 hover:text-white focus-visible:outline-none"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
            <Sidebar
              onNavigate={closeMobileNav}
              onUpload={() => {
                closeMobileNav()
                openUpload()
              }}
            />
          </div>
        </div>

        <div className="flex min-w-0 flex-1 flex-col md:pl-64">
          <TopBar onOpenSidebar={() => setMobileNavOpen(true)} onUpload={() => openUpload()} />
          <main className="flex-1 px-4 py-6 md:px-8 md:py-8">
            <Outlet />
          </main>
        </div>
      </div>

      <UploadModal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        initialFolderId={uploadFolderId}
      />
    </UploadModalContext.Provider>
  )
}
