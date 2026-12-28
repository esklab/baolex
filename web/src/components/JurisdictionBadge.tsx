import type { Jurisdiction } from "@/lib/types";

const BADGE_STYLES: Record<Jurisdiction, { bg: string; label: string }> = {
  TOGO: {
    bg: "bg-[#EEF4EE] text-[#1F4D2E] border-[#C6DBC8]",
    label: "Droit Togolais",
  },
  OHADA: {
    bg: "bg-[#FDF5E3] text-[#8A5A10] border-[#E4C786]",
    label: "OHADA",
  },
  UEMOA: {
    bg: "bg-[#EEF3F8] text-[#1E4466] border-[#C5D6E8]",
    label: "UEMOA",
  },
  CEDEAO: {
    bg: "bg-[#F5EFF8] text-[#4E2C66] border-[#DAC6E6]",
    label: "CEDEAO",
  },
};

export function JurisdictionBadge({
  jurisdiction,
  compact = false,
}: {
  jurisdiction: Jurisdiction;
  compact?: boolean;
}) {
  const style = BADGE_STYLES[jurisdiction];
  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold tracking-wide ${style.bg}`}
    >
      {compact ? jurisdiction : style.label}
    </span>
  );
}
