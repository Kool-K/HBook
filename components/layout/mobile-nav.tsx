'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Home, CalendarPlus, Calendar } from 'lucide-react'

const navLinks = [
  { href: '/dashboard', label: 'Home', icon: Home },
  { href: '/scheduler', label: 'Scheduler', icon: CalendarPlus },
  { href: '/calendar', label: 'Calendar', icon: Calendar },
]

export function MobileNav() {
  const pathname = usePathname()

  return (
    <nav className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-white border-t border-[#E2E8F0] shadow-lg safe-pb">
      <div className="flex items-stretch h-16">
        {navLinks.map(({ href, label, icon: Icon }) => {
          const isActive = pathname === href || pathname.startsWith(href + '/')
          return (
            <Link
              key={href}
              href={href}
              className={`relative flex-1 flex flex-col items-center justify-center gap-0.5 text-xs font-medium transition-colors ${
                isActive ? 'text-[#2563EB]' : 'text-[#64748B]'
              }`}
            >
              <Icon
                className={`w-5 h-5 ${
                  isActive ? 'text-[#2563EB]' : 'text-[#64748B]'
                }`}
              />
              <span>{label}</span>
              {isActive && (
                <span className="absolute top-0 w-10 h-0.5 bg-[#2563EB] rounded-b" />
              )}
            </Link>
          )
        })}
      </div>
    </nav>
  )
}
