import Link from 'next/link'
import Image from 'next/image'
import { ShieldCheck, ArrowLeft } from 'lucide-react'

export default function PrivacyPolicyPage() {
  return (
    <div className="min-h-screen bg-[#F8FAFC] py-10 px-4">
      <div className="max-w-2xl mx-auto">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-white border border-[#E2E8F0] shadow-xs flex items-center justify-center overflow-hidden">
              <Image
                src="/logo-mark.png"
                alt="HBook"
                width={34}
                height={34}
                className="object-contain"
              />
            </div>
            <span className="text-lg font-bold text-[#0F172A]">HBook — Hitaayu Book</span>
          </div>
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#2563EB] hover:underline"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to HBook
          </Link>
        </div>

        <article className="bg-white rounded-2xl border border-[#E2E8F0] shadow-sm p-6 sm:p-8 space-y-6 text-[#0F172A]">
          <div className="flex items-center gap-2.5 border-b border-[#E2E8F0] pb-4">
            <ShieldCheck className="w-6 h-6 text-[#2563EB]" />
            <div>
              <h1 className="text-2xl font-bold">Privacy Policy</h1>
              <p className="text-xs text-[#64748B]">Last updated: November 2026</p>
            </div>
          </div>

          <section className="space-y-2 text-sm text-[#334155] leading-relaxed">
            <h2 className="text-base font-semibold text-[#0F172A]">
              1. Information We Store
            </h2>
            <p>
              HBook stores only the minimum information required for clinic
              follow-up scheduling: doctor account credentials, patient names,
              optional phone numbers, follow-up types, appointment dates,
              reminder preferences, and brief appointment notes. Detailed
              medical records are intentionally not required.
            </p>
          </section>

          <section className="space-y-2 text-sm text-[#334155] leading-relaxed">
            <h2 className="text-base font-semibold text-[#0F172A]">
              2. Data Access &amp; Security
            </h2>
            <p>
              All data is stored in Supabase PostgreSQL with Row Level Security
              (RLS) enabled. Only the authenticated doctor account that owns a
              record can view, create, update, or cancel it. Unauthenticated
              visitors cannot access patient records.
            </p>
          </section>

          <section className="space-y-2 text-sm text-[#334155] leading-relaxed">
            <h2 className="text-base font-semibold text-[#0F172A]">
              3. Push Notifications &amp; Privacy
            </h2>
            <p>
              To protect patient confidentiality on device lock screens, push
              notifications and in-app reminder alerts do not include patient
              names, phone numbers, or clinical notes.
            </p>
          </section>

          <section className="space-y-2 text-sm text-[#334155] leading-relaxed">
            <h2 className="text-base font-semibold text-[#0F172A]">
              4. Third-Party Sharing &amp; Deletion
            </h2>
            <p>
              Patient appointment data is never sold or shared with third-party
              advertisers. You may cancel appointments or request complete
              account and data deletion at any time through your clinic
              administrator.
            </p>
          </section>

          <section className="rounded-xl bg-[#EFF6FF] border border-blue-100 p-4 text-xs text-[#1E3A8A]">
            <strong>Note:</strong> HBook is an appointment diary and follow-up
            reminder tool. Clinics should consult qualified compliance advisors
            regarding applicable healthcare data regulations in their
            jurisdiction before storing regulated patient information.
          </section>
        </article>
      </div>
    </div>
  )
}
