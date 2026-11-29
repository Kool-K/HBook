import { isValidPhone, formatWhatsAppPhone } from '@/lib/utils'

export interface ImportedContact {
  name: string
  phone: string
}

interface ContactPickerEntry {
  name?: string[]
  tel?: string[]
}

interface ContactsManager {
  select: (
    properties: Array<'name' | 'tel'>,
    options?: { multiple?: boolean }
  ) => Promise<ContactPickerEntry[]>
}

export function isContactPickerSupported(): boolean {
  if (typeof navigator === 'undefined') return false
  const nav = navigator as Navigator & { contacts?: ContactsManager }
  return Boolean(nav.contacts && typeof nav.contacts.select === 'function')
}

export async function pickDeviceContacts(
  multiple = false
): Promise<ImportedContact[]> {
  if (!isContactPickerSupported()) {
    throw new Error('CONTACT_PICKER_UNSUPPORTED')
  }
  const nav = navigator as Navigator & { contacts: ContactsManager }
  const picked = await nav.contacts.select(['name', 'tel'], { multiple })

  const results: ImportedContact[] = []
  const seenPhones = new Set<string>()

  for (const entry of picked) {
    const rawName = (entry.name ?? []).find((n) => n.trim().length > 0)?.trim() ?? ''
    const validPhone =
      (entry.tel ?? []).find((t) => isValidPhone(t))?.trim() ??
      (entry.tel ?? [])[0]?.trim() ??
      ''

    if (!rawName && !validPhone) continue
    const canonical = formatWhatsAppPhone(validPhone) ?? validPhone
    if (canonical && seenPhones.has(canonical)) continue
    if (canonical) seenPhones.add(canonical)

    results.push({
      name: rawName || validPhone,
      phone: validPhone,
    })
  }

  return results
}

function cleanVCardValue(raw: string): string {
  return raw
    .replace(/\\,/g, ',')
    .replace(/\\;/g, ';')
    .replace(/\\n/gi, ' ')
    .trim()
}

/** Parse .vcf (vCard 2.1 / 3.0 / 4.0) contact files from iPhone, Android, or macOS */
export function parseVCardFile(content: string): ImportedContact[] {
  // Unfold RFC 2425 / 6350 folded lines (newline followed by space or tab)
  const unfolded = content.replace(/\r\n[ \t]/g, '').replace(/\n[ \t]/g, '')
  const lines = unfolded.split(/\r?\n/)

  const contacts: ImportedContact[] = []
  const seenPhones = new Set<string>()

  let inCard = false
  let fnName = ''
  let structuredName = ''
  let phones: string[] = []

  const flushCard = () => {
    const name = (fnName || structuredName).trim()
    const validPhone =
      phones.find((p) => isValidPhone(p)) ?? phones[0] ?? ''

    if (name && validPhone && isValidPhone(validPhone)) {
      const canonical = formatWhatsAppPhone(validPhone) ?? validPhone
      if (!seenPhones.has(canonical)) {
        seenPhones.add(canonical)
        contacts.push({ name, phone: validPhone.trim() })
      }
    }
    fnName = ''
    structuredName = ''
    phones = []
  }

  for (const line of lines) {
    const trimmed = line.trim()
    if (!trimmed) continue

    if (/^BEGIN:VCARD$/i.test(trimmed)) {
      inCard = true
      fnName = ''
      structuredName = ''
      phones = []
      continue
    }
    if (/^END:VCARD$/i.test(trimmed)) {
      if (inCard) flushCard()
      inCard = false
      continue
    }
    if (!inCard) continue

    const colonIdx = trimmed.indexOf(':')
    if (colonIdx === -1) continue
    const keyPart = trimmed.slice(0, colonIdx).toUpperCase()
    const valPart = trimmed.slice(colonIdx + 1)
    const baseKey = keyPart.split(';')[0].replace(/^ITEM\d+\./, '')

    if (baseKey === 'FN') {
      const cleaned = cleanVCardValue(valPart)
      if (cleaned) fnName = cleaned
    } else if (baseKey === 'N' && !structuredName) {
      // N:Last;First;Middle;Prefix;Suffix
      const parts = valPart.split(';').map(cleanVCardValue).filter(Boolean)
      if (parts.length >= 2) {
        structuredName = `${parts[1]} ${parts[0]}`.trim()
      } else if (parts.length === 1) {
        structuredName = parts[0]
      }
    } else if (baseKey === 'TEL') {
      const phone = cleanVCardValue(valPart)
      if (phone) phones.push(phone)
    }
  }

  return contacts
}
