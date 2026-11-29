'use client'

import { useState, useRef, useEffect } from 'react'
import {
  BookUser,
  Upload,
  Check,
  Loader2,
  Smartphone,
  AlertCircle,
} from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import {
  isContactPickerSupported,
  pickDeviceContacts,
  parseVCardFile,
  type ImportedContact,
} from '@/lib/contacts'
import { cn } from '@/lib/utils'
import { toast } from '@/components/ui/use-toast'

interface ContactImportDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onImported?: () => void
}

export function ContactImportDialog({
  open,
  onOpenChange,
  onImported,
}: ContactImportDialogProps) {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [pickerSupported, setPickerSupported] = useState(false)
  const [contacts, setContacts] = useState<ImportedContact[]>([])
  const [selectedIndices, setSelectedIndices] = useState<Set<number>>(new Set())
  const [importing, setImporting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    setPickerSupported(isContactPickerSupported())
  }, [])

  useEffect(() => {
    if (!open) {
      setContacts([])
      setSelectedIndices(new Set())
      setError(null)
    }
  }, [open])

  const loadCandidates = (list: ImportedContact[]) => {
    setError(null)
    if (list.length === 0) {
      setError('No contacts with valid 10-digit phone numbers were found.')
      return
    }
    setContacts(list)
    setSelectedIndices(new Set(list.map((_, i) => i)))
  }

  const handlePickFromDevice = async () => {
    setError(null)
    try {
      const picked = await pickDeviceContacts(true)
      if (picked.length === 0) return
      loadCandidates(picked)
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return
      setError('Could not open device contacts. Try uploading a .vcf contacts file instead.')
    }
  }

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    try {
      const text = await file.text()
      const parsed = parseVCardFile(text)
      loadCandidates(parsed)
    } catch {
      setError('Failed to read .vcf file. Please make sure it is a valid vCard file.')
    }
  }

  const toggleIndex = (idx: number) => {
    setSelectedIndices((prev) => {
      const next = new Set(prev)
      if (next.has(idx)) next.delete(idx)
      else next.add(idx)
      return next
    })
  }

  const toggleAll = () => {
    if (selectedIndices.size === contacts.length) {
      setSelectedIndices(new Set())
    } else {
      setSelectedIndices(new Set(contacts.map((_, i) => i)))
    }
  }

  const handleImportSubmit = async () => {
    const chosen = contacts
      .filter((_, idx) => selectedIndices.has(idx))
      .map((c) => ({ full_name: c.name, phone: c.phone }))

    if (chosen.length === 0) return

    setImporting(true)
    setError(null)
    try {
      const res = await fetch('/api/patients/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contacts: chosen }),
      })
      const data = await res.json()
      if (!res.ok) {
        throw new Error(data.error || 'Import failed')
      }

      toast({
        variant: 'success',
        title: `Imported ${data.importedCount} patient${data.importedCount === 1 ? '' : 's'}`,
        description:
          data.skippedCount > 0 || data.updatedCount > 0
            ? `${data.updatedCount} updated · ${data.skippedCount} already existed or skipped`
            : 'Contacts are now searchable when scheduling.',
      })
      onImported?.()
      onOpenChange(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not import contacts')
    } finally {
      setImporting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md max-h-[88vh] flex flex-col rounded-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <BookUser className="w-5 h-5 text-[#2563EB]" />
            Import Patient Contacts
          </DialogTitle>
          <DialogDescription>
            Bring contacts straight from your phone or a <code>.vcf</code> contacts export. Duplicate numbers are automatically skipped.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 overflow-y-auto pr-1">
          {/* Source selectors */}
          <div className="grid grid-cols-1 gap-2.5">
            {pickerSupported && (
              <Button
                type="button"
                onClick={handlePickFromDevice}
                className="h-11 bg-[#2563EB] hover:bg-[#1E3A8A] text-white justify-start px-4"
              >
                <Smartphone className="w-4 h-4 mr-2 shrink-0" />
                Pick from Phone Contacts
              </Button>
            )}

            <Button
              type="button"
              variant="outline"
              onClick={() => fileInputRef.current?.click()}
              className="h-11 border-[#E2E8F0] justify-start px-4"
            >
              <Upload className="w-4 h-4 mr-2 text-[#2563EB] shrink-0" />
              Upload Contacts File (.vcf)
            </Button>

            <input
              ref={fileInputRef}
              type="file"
              accept=".vcf,text/vcard,text/x-vcard"
              onChange={handleFileChange}
              className="hidden"
            />

            {!pickerSupported && (
              <p className="text-[11px] text-[#64748B] bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl px-3 py-2">
                Tip: Direct contact picking works natively in Chrome on Android. On iPhone or Mac, export or share contacts as a <strong>.vcf</strong> file and upload it above.
              </p>
            )}
          </div>

          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Preview checklist */}
          {contacts.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[#0F172A]">
                  {selectedIndices.size} of {contacts.length} selected
                </span>
                <button
                  type="button"
                  onClick={toggleAll}
                  className="text-[#2563EB] font-medium hover:underline"
                >
                  {selectedIndices.size === contacts.length
                    ? 'Deselect all'
                    : 'Select all'}
                </button>
              </div>

              <div className="max-h-56 overflow-y-auto rounded-xl border border-[#E2E8F0] divide-y divide-gray-100">
                {contacts.map((c, idx) => {
                  const checked = selectedIndices.has(idx)
                  return (
                    <button
                      key={`${c.phone}-${idx}`}
                      type="button"
                      onClick={() => toggleIndex(idx)}
                      className={cn(
                        'w-full flex items-center gap-3 px-3 py-2.5 text-left transition-colors',
                        checked ? 'bg-[#EFF6FF]/60' : 'hover:bg-gray-50'
                      )}
                    >
                      <span
                        className={cn(
                          'w-4 h-4 rounded border flex items-center justify-center shrink-0',
                          checked
                            ? 'bg-[#2563EB] border-[#2563EB] text-white'
                            : 'border-gray-300 bg-white'
                        )}
                      >
                        {checked && <Check className="w-3 h-3" />}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium text-[#0F172A] truncate">
                          {c.name}
                        </p>
                        <p className="text-xs text-[#64748B] truncate">
                          {c.phone}
                        </p>
                      </div>
                    </button>
                  )
                })}
              </div>
            </div>
          )}
        </div>

        <div className="flex justify-end gap-2 pt-2 border-t border-[#E2E8F0]">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          {contacts.length > 0 && (
            <Button
              type="button"
              disabled={importing || selectedIndices.size === 0}
              onClick={handleImportSubmit}
              className="bg-[#2563EB] hover:bg-[#1E3A8A] text-white"
            >
              {importing ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Importing…
                </>
              ) : (
                `Import ${selectedIndices.size} Contact${selectedIndices.size === 1 ? '' : 's'}`
              )}
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
