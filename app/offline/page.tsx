'use client'

import Image from 'next/image'

export default function OfflinePage() {
  return (
    <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-6">
      <div className="text-center max-w-sm">
        <div className="w-20 h-20 bg-white border border-[#E2E8F0] shadow-sm rounded-2xl flex items-center justify-center mx-auto mb-4 p-2">
          <Image
            src="/logo.png"
            alt="HBook"
            width={72}
            height={72}
            className="object-contain"
          />
        </div>
        <h1 className="text-xl font-semibold text-[#0F172A] mb-2">You&apos;re offline</h1>
        <p className="text-[#64748B] text-sm mb-6">
          HBook needs an internet connection to sync your appointments. Please reconnect and try again.
        </p>
        <button
          onClick={() => window.location.reload()}
          className="bg-[#2563EB] text-white px-6 py-2.5 rounded-xl text-sm font-medium hover:bg-[#1E3A8A] transition-colors"
        >
          Try again
        </button>
      </div>
    </div>
  )
}
