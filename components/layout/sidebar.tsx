'use client'

import Link from 'next/link'
import Image from 'next/image'
import { usePathname, useRouter } from 'next/navigation'
import {
  Home,
  CalendarPlus,
  Calendar,
  LogOut,
  ShieldCheck,
} from 'lucide-react'
import { createClient } from '@/lib/supabase/client'

const navLinks = [
  { href: '/dashboard', label: 'Dashboard', icon: Home },
  { href: '/scheduler', label: 'Scheduler', icon: CalendarPlus },
  { href: '/calendar', label: 'Calendar', icon: Calendar },
]

export function Sidebar() {
  const pathname = usePathname()
  const router = useRouter()

  async function handleLogout() {
    const supabase = createClient()
    await supabase.auth.signOut()
    router.push('/auth/login')
    router.refresh()
  }

  return (
    <aside className="hidden md:flex flex-col w-64 h-screen bg-white border-r border-[#E2E8F0] fixed left-0 top-0 z-30">
      {/* Logo */}
      <div className="flex items-center gap-3 px-6 py-5 border-b border-[#E2E8F0]">
        <div className="flex items-center justify-center w-10 h-10 rounded-xl bg-white border border-[#E2E8F0] shadow-sm overflow-hidden shrink-0">
          <Image
            src="/logo-mark.png"
            alt="HBook"
            width={36}
            height={36}
            className="object-contain"
            priority
          />
        </div>
        <div>
          <span className="text-lg font-bold text-[#0F172A] tracking-tight block leading-none">
            HBook
          </span>
          <span className="text-[11px] text-[#64748B] block mt-0.5">
            Hitaayu Book
          </span>
        </div>
      </div>

      {/* Nav links */}
      <nav className="flex-1 px-3 py-4 space-y-1">
        {navLinks.map(({ href, label, icon: Icon }) => {
          const isActive = pathname === href || pathname.startsWith(href + '/')
          return (
            <Link
              key={href}
              href={href}
              className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                isActive
                  ? 'text-[#2563EB] bg-[#EFF6FF]'
                  : 'text-[#64748B] hover:text-[#0F172A] hover:bg-gray-50'
              }`}
            >
              <Icon
                className={`w-5 h-5 ${
                  isActive ? 'text-[#2563EB]' : 'text-[#64748B]'
                }`}
              />
              {label}
            </Link>
          )
        })}
      </nav>

      {/* Footer links + Logout */}
      <div className="px-3 pb-5 border-t border-[#E2E8F0] pt-3 space-y-1">
        <Link
          href="/privacy"
          className="flex items-center gap-3 w-full px-3 py-2 rounded-xl text-xs font-medium text-[#64748B] hover:text-[#0F172A] hover:bg-gray-50 transition-colors"
        >
          <ShieldCheck className="w-4 h-4" />
          Privacy Policy
        </Link>
        <button
          onClick={handleLogout}
          className="flex items-center gap-3 w-full px-3 py-2.5 rounded-xl text-sm font-medium text-[#64748B] hover:text-red-600 hover:bg-red-50 transition-colors"
        >
          <LogOut className="w-5 h-5" />
          Log out
        </button>
      </div>
    </aside>
  )
}
