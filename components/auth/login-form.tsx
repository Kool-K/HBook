'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import Image from 'next/image'
import { Loader2, CheckCircle2 } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { isValidPhone, normalizePhoneInput } from '@/lib/utils'
import { InstallPrompt } from '@/components/layout/install-prompt'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

export function LoginForm() {
  const router = useRouter()
  const [mode, setMode] = useState<'signin' | 'signup'>('signin')
  const [fullName, setFullName] = useState('')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [infoMessage, setInfoMessage] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setInfoMessage(null)
    setLoading(true)

    try {
      const supabase = createClient()

      if (mode === 'signup') {
        if (!fullName.trim()) {
          setError('Doctor name is required.')
          return
        }
        if (!isValidPhone(phone)) {
          setError('Please enter a valid 10-digit phone number.')
          return
        }
        if (password.length < 8) {
          setError('Password must be at least 8 characters.')
          return
        }
        const normalizedPhone = normalizePhoneInput(phone) ?? phone.trim()
        const { data, error: signUpError } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: {
              full_name: fullName.trim(),
              phone: normalizedPhone,
            },
            emailRedirectTo: window.location.origin + '/dashboard',
          },
        })
        if (signUpError) {
          setError(signUpError.message)
          return
        }
        if (data.session) {
          router.push('/dashboard')
          router.refresh()
        } else {
          setInfoMessage(
            'Account created! Please check your email to confirm your address before signing in.'
          )
          setMode('signin')
        }
        return
      }

      const { error: authError } = await supabase.auth.signInWithPassword({
        email,
        password,
      })

      if (authError) {
        setError(authError.message)
        return
      }

      router.push('/dashboard')
      router.refresh()
    } catch {
      setError('Something went wrong. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-4">
      <div className="w-full max-w-sm">
        {/* Logo */}
        <div className="flex flex-col items-center mb-6">
          <div className="flex items-center justify-center w-24 h-24 rounded-3xl bg-white border border-[#E2E8F0] mb-3 shadow-sm p-2 overflow-hidden">
            <Image
              src="/logo.png"
              alt="HBook — Saylee (Hitaayu) Ayurvedic Clinic"
              width={88}
              height={88}
              className="object-contain"
              priority
            />
          </div>
          <p className="text-sm text-[#64748B] text-center">
            {mode === 'signin'
              ? 'Saylee (Hitaayu) Ayurvedic Clinic'
              : 'Create your doctor account'}
          </p>
          <div className="mt-2.5">
            <InstallPrompt />
          </div>
        </div>

        {/* Card */}
        <div className="bg-white rounded-2xl shadow-sm border border-[#E2E8F0] p-6">
          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'signup' && (
              <>
                <div className="space-y-1.5">
                  <label
                    htmlFor="full-name"
                    className="block text-sm font-medium text-[#0F172A]"
                  >
                    Doctor Name
                  </label>
                  <Input
                    id="full-name"
                    type="text"
                    required
                    placeholder="Dr. Sharma"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    disabled={loading}
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="doctor-phone"
                    className="block text-sm font-medium text-[#0F172A]"
                  >
                    Phone Number <span className="text-red-500">*</span>
                  </label>
                  <Input
                    id="doctor-phone"
                    type="tel"
                    inputMode="tel"
                    required
                    placeholder="+91 98765 43210"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    disabled={loading}
                  />
                </div>
              </>
            )}

            <div className="space-y-1.5">
              <label
                htmlFor="email"
                className="block text-sm font-medium text-[#0F172A]"
              >
                Email
              </label>
              <Input
                id="email"
                type="email"
                autoComplete="email"
                required
                placeholder="doctor@clinic.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={loading}
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="password"
                className="block text-sm font-medium text-[#0F172A]"
              >
                Password
              </label>
              <Input
                id="password"
                type="password"
                autoComplete={
                  mode === 'signin' ? 'current-password' : 'new-password'
                }
                required
                placeholder={
                  mode === 'signin' ? '••••••••' : 'At least 8 characters'
                }
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={loading}
              />
            </div>

            {infoMessage && (
              <div className="p-3 rounded-xl bg-green-50 border border-green-100 text-xs text-green-800 flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-green-600 shrink-0 mt-0.5" />
                <span>{infoMessage}</span>
              </div>
            )}

            {error && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-100 text-sm text-red-600">
                {error}
              </div>
            )}

            <Button
              type="submit"
              disabled={loading}
              className="w-full bg-[#2563EB] hover:bg-[#1E3A8A] text-white rounded-xl h-11 font-medium"
            >
              {loading ? (
                <span className="flex items-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  {mode === 'signin' ? 'Signing in…' : 'Creating account…'}
                </span>
              ) : mode === 'signin' ? (
                'Sign in'
              ) : (
                'Create account'
              )}
            </Button>
          </form>

          <div className="mt-4 flex flex-col items-center gap-2 text-center">
            {mode === 'signin' && (
              <Link
                href="/auth/reset-password"
                className="text-sm text-[#2563EB] hover:underline"
              >
                Forgot password?
              </Link>
            )}
            <button
              type="button"
              onClick={() => {
                setMode(mode === 'signin' ? 'signup' : 'signin')
                setError(null)
              }}
              className="text-xs text-[#64748B] hover:text-[#0F172A]"
            >
              {mode === 'signin'
                ? 'New clinic? Create a doctor account'
                : 'Already have an account? Sign in'}
            </button>
          </div>
        </div>

        <p className="text-center text-xs text-[#64748B] mt-6">
          <Link href="/privacy" className="hover:underline">
            Privacy Policy
          </Link>
        </p>
      </div>
    </div>
  )
}
