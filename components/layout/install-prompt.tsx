'use client'

import { useState, useEffect, useCallback } from 'react'
import { Download, X, Share, MoreVertical } from 'lucide-react'

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

export function InstallPrompt() {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null)
  const [showGuide, setShowGuide] = useState<'ios' | 'android' | null>(null)
  const [isIOS, setIsIOS] = useState(false)
  const [isAndroid, setIsAndroid] = useState(false)
  const [isStandalone, setIsStandalone] = useState(false)

  useEffect(() => {
    const ua = navigator.userAgent
    const ios =
      /iPad|iPhone|iPod/.test(ua) &&
      !(window as Window & { MSStream?: unknown }).MSStream
    const android = /Android/i.test(ua)
    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true

    setIsIOS(ios)
    setIsAndroid(android)
    setIsStandalone(standalone)

    const handler = (e: Event) => {
      e.preventDefault()
      setDeferredPrompt(e as BeforeInstallPromptEvent)
    }
    const installedHandler = () => {
      setDeferredPrompt(null)
      setIsStandalone(true)
      setShowGuide(null)
    }

    window.addEventListener('beforeinstallprompt', handler)
    window.addEventListener('appinstalled', installedHandler)

    return () => {
      window.removeEventListener('beforeinstallprompt', handler)
      window.removeEventListener('appinstalled', installedHandler)
    }
  }, [])

  const handleInstall = useCallback(async () => {
    if (deferredPrompt) {
      await deferredPrompt.prompt()
      const { outcome } = await deferredPrompt.userChoice
      if (outcome === 'accepted') {
        setDeferredPrompt(null)
      }
      return
    }
    if (isIOS) {
      setShowGuide('ios')
    } else if (isAndroid) {
      setShowGuide('android')
    }
  }, [deferredPrompt, isIOS, isAndroid])

  if (isStandalone) return null
  if (!deferredPrompt && !isIOS && !isAndroid) return null

  return (
    <>
      <button
        type="button"
        onClick={handleInstall}
        className="inline-flex items-center gap-1.5 rounded-xl bg-[#EFF6FF] border border-blue-200 px-3 py-1.5 text-xs font-semibold text-[#2563EB] hover:bg-blue-100 transition-colors shrink-0"
      >
        <Download className="w-3.5 h-3.5" />
        <span className="hidden sm:inline">Install HBook</span>
        <span className="sm:hidden">Install</span>
      </button>

      {showGuide && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-semibold text-[#0F172A]">
                {showGuide === 'ios'
                  ? 'Install HBook on iPhone / iPad'
                  : 'Install HBook on Android'}
              </h3>
              <button
                type="button"
                onClick={() => setShowGuide(null)}
                className="p-1 rounded-full hover:bg-gray-100"
                aria-label="Close"
              >
                <X className="w-4 h-4 text-gray-500" />
              </button>
            </div>

            {showGuide === 'ios' ? (
              <ol className="space-y-4 text-sm text-gray-700">
                <li className="flex items-start gap-3">
                  <span className="shrink-0 w-6 h-6 rounded-full bg-blue-100 text-blue-700 text-xs font-bold flex items-center justify-center">
                    1
                  </span>
                  <span>
                    Open HBook in <strong>Safari</strong> and tap the{' '}
                    <Share className="inline w-4 h-4 text-blue-600" />{' '}
                    <strong>Share</strong> button.
                  </span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="shrink-0 w-6 h-6 rounded-full bg-blue-100 text-blue-700 text-xs font-bold flex items-center justify-center">
                    2
                  </span>
                  <span>
                    Scroll down and tap{' '}
                    <strong>&ldquo;Add to Home Screen&rdquo;</strong>.
                  </span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="shrink-0 w-6 h-6 rounded-full bg-blue-100 text-blue-700 text-xs font-bold flex items-center justify-center">
                    3
                  </span>
                  <span>
                    Tap <strong>Add</strong> in the top-right corner, then open{' '}
                    <strong>HBook</strong> from your Home Screen.
                  </span>
                </li>
              </ol>
            ) : (
              <ol className="space-y-4 text-sm text-gray-700">
                <li className="flex items-start gap-3">
                  <span className="shrink-0 w-6 h-6 rounded-full bg-blue-100 text-blue-700 text-xs font-bold flex items-center justify-center">
                    1
                  </span>
                  <span>
                    Open this page in <strong>Chrome</strong> and tap the{' '}
                    <MoreVertical className="inline w-4 h-4 text-blue-600" />{' '}
                    <strong>menu</strong> icon in the top-right corner.
                  </span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="shrink-0 w-6 h-6 rounded-full bg-blue-100 text-blue-700 text-xs font-bold flex items-center justify-center">
                    2
                  </span>
                  <span>
                    Tap <strong>&ldquo;Add to Home screen&rdquo;</strong> or{' '}
                    <strong>&ldquo;Install app&rdquo;</strong>.
                  </span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="shrink-0 w-6 h-6 rounded-full bg-blue-100 text-blue-700 text-xs font-bold flex items-center justify-center">
                    3
                  </span>
                  <span>
                    Confirm <strong>Install</strong> to add <strong>HBook</strong> with its app icon to your phone.
                  </span>
                </li>
              </ol>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(null)}
              className="mt-6 w-full rounded-xl bg-[#2563EB] py-2.5 text-sm font-semibold text-white hover:bg-[#1E3A8A] transition-colors"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  )
}
