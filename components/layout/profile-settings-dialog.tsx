'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { Loader2, UserCheck, Phone, Building2 } from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { isValidPhone } from '@/lib/utils'
import { toast } from '@/components/ui/use-toast'

interface ProfileSettingsDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSaved?: (fullName: string | null) => void
}

export function ProfileSettingsDialog({
  open,
  onOpenChange,
  onSaved,
}: ProfileSettingsDialogProps) {
  const router = useRouter()
  const [fullName, setFullName] = useState('')
  const [clinicName, setClinicName] = useState('')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    let cancelled = false
    setLoading(true)
    fetch('/api/profile')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (cancelled || !data) return
        setFullName(data.profile?.full_name ?? '')
        setClinicName(data.profile?.clinic_name ?? '')
        setPhone(data.profile?.phone ?? '')
        setEmail(data.email ?? null)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [open])

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!isValidPhone(phone)) {
      toast({
        variant: 'destructive',
        title: 'Phone number required',
        description: 'Please enter a valid 10-digit doctor phone number.',
      })
      return
    }
    setSaving(true)
    try {
      const res = await fetch('/api/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          full_name: fullName,
          clinic_name: clinicName,
          phone,
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        throw new Error(data.error || 'Could not update profile')
      }
      toast({
        variant: 'success',
        title: 'Profile updated',
        description: 'Your clinic details have been saved.',
      })
      onSaved?.(data.profile?.full_name ?? null)
      onOpenChange(false)
      router.refresh()
    } catch (err) {
      toast({
        variant: 'destructive',
        title: 'Update failed',
        description: err instanceof Error ? err.message : 'Please try again',
      })
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md rounded-2xl">
        <DialogHeader>
          <DialogTitle>Doctor &amp; Clinic Profile</DialogTitle>
          <DialogDescription>
            Update your name, clinic name, and phone number.
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="flex items-center justify-center py-8 text-sm text-[#64748B]">
            <Loader2 className="w-4 h-4 animate-spin mr-2" />
            Loading profile…
          </div>
        ) : (
          <form onSubmit={handleSave} className="space-y-4">
            {email && (
              <div className="px-3 py-2 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] text-xs text-[#64748B]">
                Signed in as <strong className="text-[#0F172A]">{email}</strong>
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="prof-name" className="text-sm font-medium text-[#0F172A]">
                Doctor Name
              </Label>
              <div className="relative">
                <UserCheck className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#64748B]" />
                <Input
                  id="prof-name"
                  type="text"
                  placeholder="Dr. Sharma"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="pl-9 h-11"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="prof-clinic" className="text-sm font-medium text-[#0F172A]">
                Clinic Name
              </Label>
              <div className="relative">
                <Building2 className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#64748B]" />
                <Input
                  id="prof-clinic"
                  type="text"
                  placeholder="Saylee (Hitaayu) Ayurvedic Clinic"
                  value={clinicName}
                  onChange={(e) => setClinicName(e.target.value)}
                  className="pl-9 h-11"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="prof-phone" className="text-sm font-medium text-[#0F172A]">
                Doctor Phone Number <span className="text-red-500">*</span>
              </Label>
              <div className="relative">
                <Phone className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#64748B]" />
                <Input
                  id="prof-phone"
                  type="tel"
                  inputMode="tel"
                  required
                  placeholder="+91 98765 43210"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="pl-9 h-11"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={saving}
                className="bg-[#2563EB] hover:bg-[#1E3A8A]"
              >
                {saving ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Saving…
                  </>
                ) : (
                  'Save Profile'
                )}
              </Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}
