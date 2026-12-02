import { ShieldCheck } from 'lucide-react'
import { NO_PHOTO_TEXT_AR, NO_PHOTO_TEXT_DE } from '@/lib/verificationRules'

// Always shown in both languages, independent of the selected site language.
export default function NoPhotoNotice({ className = '' }: { className?: string }) {
  return (
    <p className={`flex items-start gap-2 rounded-lg bg-[#DCFCE7] px-3 py-2 text-sm font-semibold text-[#166534] ${className}`}>
      <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <span className="min-w-0 flex-1">
        <span dir="ltr" className="block text-start">{NO_PHOTO_TEXT_DE} /</span>
        <span dir="rtl" lang="ar" className="block text-start">
          {NO_PHOTO_TEXT_AR}
        </span>
      </span>
    </p>
  )
}
