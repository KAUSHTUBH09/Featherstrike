import { Printer, Mail, Phone, ShieldCheck } from 'lucide-react';
import { UserProfile } from '../lib/types';

interface AcademyIdCardProps {
  profile: UserProfile;
  showPrintButton?: boolean;
}

export function AcademyIdCard({ profile, showPrintButton = false }: AcademyIdCardProps) {
  return (
    <div className="print-only-card w-full max-w-md overflow-hidden rounded-2xl border border-academy-navy/15 bg-academy-navy text-white shadow-xl">
      <div className="flex items-center justify-between border-b border-white/10 bg-[#041d37] px-5 py-3.5">
        <div>
          <p className="font-display text-2xl font-extrabold italic leading-none tracking-wide text-academy-lime uppercase">
            Featherstrike
          </p>
          <p className="text-[11px] font-medium tracking-[0.18em] text-sky-200 uppercase">
            Academy Member ID
          </p>
        </div>
        <span className="inline-flex items-center gap-1 rounded-md border border-academy-lime/30 bg-academy-lime/10 px-2.5 py-1 text-xs font-semibold text-academy-lime">
          <ShieldCheck className="h-3.5 w-3.5" />
          Verified
        </span>
      </div>

      <div className="flex items-center gap-4 p-5">
        <div className="h-24 w-24 shrink-0 overflow-hidden rounded-xl border-2 border-academy-lime bg-sky-950">
          <img
            src={profile.photoDataUrl}
            alt={`${profile.name} Academy ID photo`}
            className="h-full w-full object-cover"
          />
        </div>
        <div className="min-w-0 flex-1 space-y-1.5">
          <p className="font-mono text-xs font-semibold tracking-wider text-academy-lime">
            {profile.memberId}
          </p>
          <h3 className="truncate font-display text-2xl font-bold uppercase tracking-wide text-white leading-tight">
            {profile.name}
          </h3>
          <div className="space-y-1 text-xs text-sky-100/90">
            <p className="flex items-center gap-1.5 truncate">
              <Mail className="h-3.5 w-3.5 shrink-0 text-sky-300" />
              <span className="truncate">{profile.email}</span>
            </p>
            <p className="flex items-center gap-1.5 font-mono">
              <Phone className="h-3.5 w-3.5 shrink-0 text-sky-300" />
              <span>+91 {profile.phone}</span>
            </p>
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between border-t border-white/10 bg-white/5 px-5 py-3 text-xs text-sky-200">
        <span>Present this ID at court check-in</span>
        {showPrintButton && (
          <button
            type="button"
            onClick={() => window.print()}
            className="no-print inline-flex items-center gap-1.5 rounded-lg bg-academy-lime px-3 py-1.5 text-xs font-bold text-academy-navy transition hover:bg-lime-300 cursor-pointer"
          >
            <Printer className="h-3.5 w-3.5" />
            Print ID
          </button>
        )}
      </div>
    </div>
  );
}
