'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import Image from 'next/image'
import {
  Search,
  LogOut,
  ChevronDown,
  Bell,
  ShieldCheck,
  UserCog,
  Calculator,
} from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { NotificationPanel } from '@/components/reminders/notification-panel'
import { InstallPrompt } from './install-prompt'
import { GlobalSearchDialog } from './global-search-dialog'
import { ProfileSettingsDialog } from './profile-settings-dialog'
import { CalculatorWidget } from './calculator-widget'
import { PatientDetailModal } from '@/components/scheduler/patient-detail-modal'
import { PushSubscriptionManager } from '@/components/reminders/push-subscription-manager'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'

interface TopBarProps {
  title: string
}

export function TopBar({ title }: TopBarProps) {
  const router = useRouter()
  const [userInitials, setUserInitials] = useState('DR')
  const [userEmail, setUserEmail] = useState<string | null>(null)
  const [dropdownOpen, setDropdownOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [notifSettingsOpen, setNotifSettingsOpen] = useState(false)
  const [profileOpen, setProfileOpen] = useState(false)
  const [calculatorOpen, setCalculatorOpen] = useState(false)
  const [selectedPatientId, setSelectedPatientId] = useState<string | null>(null)

  useEffect(() => {
    async function loadData() {
      const supabase = createClient()
      const {
        data: { user },
      } = await supabase.auth.getUser()
      if (!user) return

      setUserEmail(user.email ?? null)
      const name = user.user_metadata?.full_name as string | undefined
      if (name) {
        const parts = name.trim().split(' ')
        setUserInitials(
          parts.length > 1
            ? (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
            : name.slice(0, 2).toUpperCase()
        )
      } else {
        setUserInitials(user.email?.slice(0, 2).toUpperCase() ?? 'DR')
      }
    }
    loadData()
  }, [])

  // Keyboard shortcut Cmd/Ctrl + K for desktop patient search
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setSearchOpen(true)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  async function handleLogout() {
    const supabase = createClient()
    await supabase.auth.signOut()
    router.push('/auth/login')
    router.refresh()
  }

  return (
    <>
      <header className="sticky top-0 z-20 bg-white border-b border-[#E2E8F0] h-16 flex items-center px-4 md:px-6 gap-3">
        {/* Mobile branding + Title */}
        <div className="flex items-center gap-2.5 flex-1 min-w-0">
          <div className="md:hidden flex items-center justify-center w-9 h-9 rounded-xl bg-white border border-[#E2E8F0] shadow-xs overflow-hidden shrink-0">
            <Image
              src="/logo-mark.png"
              alt="HBook"
              width={32}
              height={32}
              className="object-contain"
              priority
            />
          </div>
          <div className="min-w-0">
            <h1 className="text-base sm:text-lg font-bold text-[#0F172A] truncate">
              <span className="md:hidden">HBook · </span>
              {title}
            </h1>
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {/* Global Search button */}
          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            className="flex items-center gap-2 px-2.5 sm:px-3 py-1.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B] hover:text-[#0F172A] hover:bg-gray-100 transition-colors text-xs"
            aria-label="Search patients"
          >
            <Search className="w-4 h-4" />
            <span className="hidden sm:inline">Search patients…</span>
            <kbd className="hidden lg:inline-block px-1.5 py-0.5 text-[10px] font-medium bg-white border border-[#E2E8F0] rounded">
              ⌘K
            </kbd>
          </button>

          {/* Calculator Widget trigger */}
          <button
            type="button"
            onClick={() => setCalculatorOpen(true)}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B] hover:text-[#2563EB] hover:bg-blue-50 transition-colors text-xs font-medium"
            aria-label="Open clinic calculator"
            title="Clinic & Follow-up Calculator"
          >
            <Calculator className="w-4 h-4" />
            <span className="hidden lg:inline">Calculator</span>
          </button>

          {/* Install HBook PWA button (only visible when installable / iOS Safari) */}
          <InstallPrompt />

          {/* Notification Inbox Bell */}
          <NotificationPanel />

          {/* Avatar + Dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setDropdownOpen((v) => !v)}
              className="flex items-center gap-1.5 pl-1 pr-1.5 py-1 rounded-xl hover:bg-gray-100 transition-colors"
              aria-label="User menu"
            >
              <div className="w-8 h-8 rounded-full bg-[#2563EB] flex items-center justify-center text-white text-xs font-bold">
                {userInitials}
              </div>
              <ChevronDown className="w-4 h-4 text-[#64748B] hidden sm:block" />
            </button>

            {dropdownOpen && (
              <>
                <div
                  className="fixed inset-0 z-10"
                  onClick={() => setDropdownOpen(false)}
                />
                <div className="absolute right-0 mt-1.5 w-56 bg-white rounded-2xl shadow-lg border border-[#E2E8F0] py-1.5 z-20">
                  {userEmail && (
                    <div className="px-4 py-2 border-b border-gray-100">
                      <p className="text-xs font-medium text-[#0F172A] truncate">
                        {userEmail}
                      </p>
                      <p className="text-[11px] text-[#64748B]">Clinic Account</p>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setDropdownOpen(false)
                      setProfileOpen(true)
                    }}
                    className="flex items-center gap-2.5 w-full px-4 py-2.5 text-sm text-[#0F172A] hover:bg-gray-50 transition-colors"
                  >
                    <UserCog className="w-4 h-4 text-[#2563EB]" />
                    Profile Settings
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setDropdownOpen(false)
                      setNotifSettingsOpen(true)
                    }}
                    className="flex items-center gap-2.5 w-full px-4 py-2.5 text-sm text-[#0F172A] hover:bg-gray-50 transition-colors"
                  >
                    <Bell className="w-4 h-4 text-[#2563EB]" />
                    Reminder Alerts
                  </button>

                  <Link
                    href="/privacy"
                    onClick={() => setDropdownOpen(false)}
                    className="flex items-center gap-2.5 w-full px-4 py-2.5 text-sm text-[#0F172A] hover:bg-gray-50 transition-colors"
                  >
                    <ShieldCheck className="w-4 h-4 text-[#64748B]" />
                    Privacy Policy
                  </Link>

                  <div className="my-1 border-t border-gray-100" />

                  <button
                    type="button"
                    onClick={handleLogout}
                    className="flex items-center gap-2.5 w-full px-4 py-2.5 text-sm text-red-600 hover:bg-red-50 transition-colors"
                  >
                    <LogOut className="w-4 h-4" />
                    Log out
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </header>

      <GlobalSearchDialog
        open={searchOpen}
        onOpenChange={setSearchOpen}
        onSelectPatient={(id) => setSelectedPatientId(id)}
      />

      <PatientDetailModal
        patientId={selectedPatientId}
        open={Boolean(selectedPatientId)}
        onClose={() => setSelectedPatientId(null)}
      />

      <Dialog open={notifSettingsOpen} onOpenChange={setNotifSettingsOpen}>
        <DialogContent className="max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle>Reminder &amp; Push Notifications</DialogTitle>
            <DialogDescription>
              Configure push alerts on this device. Lock screen alerts never show patient names.
            </DialogDescription>
          </DialogHeader>
          <PushSubscriptionManager />
        </DialogContent>
      </Dialog>

      <ProfileSettingsDialog
        open={profileOpen}
        onOpenChange={setProfileOpen}
        onSaved={(name) => {
          if (name) {
            const parts = name.trim().split(' ')
            setUserInitials(
              parts.length > 1
                ? (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
                : name.slice(0, 2).toUpperCase()
            )
          }
        }}
      />

      <CalculatorWidget
        open={calculatorOpen}
        onOpenChange={setCalculatorOpen}
      />
    </>
  )
}
