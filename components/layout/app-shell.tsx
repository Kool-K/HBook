'use client'

import { usePathname } from 'next/navigation'
import { Sidebar } from './sidebar'
import { TopBar } from './top-bar'
import { MobileNav } from './mobile-nav'
import { ReminderSyncAgent } from '@/components/reminders/reminder-sync-agent'

interface AppShellProps {
  children: React.ReactNode
  title?: string
}

function getTitleForPath(pathname: string): string {
  if (pathname.startsWith('/scheduler')) return 'Scheduler'
  if (pathname.startsWith('/calendar')) return 'Calendar'
  if (pathname.startsWith('/dashboard')) return 'Dashboard'
  return 'HBook'
}

export function AppShell({ children, title }: AppShellProps) {
  const pathname = usePathname()
  const resolvedTitle = title ?? getTitleForPath(pathname)

  return (
    <div className="min-h-screen bg-[#F8FAFC] overflow-x-hidden">
      <ReminderSyncAgent />
      {/* Desktop Sidebar */}
      <Sidebar />

      {/* Main content — offset by sidebar on desktop */}
      <div className="md:ml-64 flex flex-col min-h-screen">
        <TopBar title={resolvedTitle} />

        <main className="flex-1 px-4 py-5 md:px-8 md:py-6 pb-24 md:pb-8">
          {children}
        </main>
      </div>

      {/* Mobile bottom nav */}
      <MobileNav />
    </div>
  )
}
