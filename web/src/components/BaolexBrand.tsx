import Link from "next/link";

interface BaolexBrandProps {
  href?: string;
  size?: "sm" | "md" | "lg";
  subtitle?: string;
  showBadge?: boolean;
  animated?: boolean;
}

/**
 * Emblème officiel Baolex (Baobab + Balance de justice + Circuits IA dorés)
 * encadré dans un médaillon ivoire/or afin de rester parfaitement lisible en mode clair comme en mode sombre.
 */
export function BaolexMark({
  size = "md",
  animated = false,
}: {
  size?: "xs" | "sm" | "md" | "lg";
  animated?: boolean;
}) {
  const dims = {
    xs: "h-7 w-7 p-0.5 rounded-lg",
    sm: "h-9 w-9 p-1 rounded-xl",
    md: "h-10 w-10 p-1 rounded-xl",
    lg: "h-14 w-14 p-1.5 rounded-2xl",
  }[size];

  return (
    <span
      className={`baolex-mark-medallion relative inline-flex shrink-0 items-center justify-center border border-[#D49B35]/40 bg-[#FCF9F4] shadow-sm ${dims} ${
        animated ? "baolex-gold-pulse" : ""
      }`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/brand/baolex-mark.png"
        alt="Emblème Baolex"
        width={256}
        height={256}
        loading="eager"
        className="h-full w-full object-contain"
      />
    </span>
  );
}

/**
 * Logotype typographique fidèle à l'identité Baolex : serif statutaire + « x » doré métallique.
 */
export function BaolexWordmark({
  size = "md",
}: {
  size?: "sm" | "md" | "lg";
}) {
  const textSize = {
    sm: "text-base",
    md: "text-lg sm:text-xl",
    lg: "text-2xl sm:text-3xl",
  }[size];

  return (
    <span
      className={`font-serif font-bold tracking-tight text-[#261409] ${textSize}`}
    >
      Baole
      <span className="bg-gradient-to-br from-[#E6B852] via-[#C68B22] to-[#8F5B0F] bg-clip-text text-transparent">
        x
      </span>
    </span>
  );
}

/**
 * Bloc marque complet pour en-têtes de pages (Chat, Recherche, Vérification, Admin, Auth).
 */
export function BaolexBrand({
  href,
  size = "md",
  subtitle,
  showBadge = false,
  animated = false,
}: BaolexBrandProps) {
  const content = (
    <div className="flex items-center gap-2.5 sm:gap-3">
      <BaolexMark size={size === "lg" ? "lg" : size === "sm" ? "sm" : "md"} animated={animated} />
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <BaolexWordmark size={size} />
          {showBadge && (
            <span className="rounded-full border border-[#D49B35]/40 bg-[#FDF5E3] px-2 py-0.5 text-[10px] font-semibold tracking-wide text-[#8A5A10]">
              MVP v1.0
            </span>
          )}
        </div>
        {subtitle && (
          <p className="hidden truncate text-[11px] text-[#7A614B] sm:block">
            {subtitle}
          </p>
        )}
      </div>
    </div>
  );

  if (href) {
    return (
      <Link href={href} className="group inline-flex items-center focus:outline-none">
        {content}
      </Link>
    );
  }

  return content;
}

/**
 * Logo complet Baolex (Arbre + Balance + Circuits + Wordmark) pour les écrans d'accueil, connexion et à propos.
 * Encapsulé dans un cartouche parchemin subtil pour préserver un contraste parfait en thème sombre.
 */
export function BaolexHeroLogo({ className = "h-28 sm:h-32" }: { className?: string }) {
  return (
    <div className="baolex-hero-crest inline-flex items-center justify-center rounded-2xl border border-[#DFC79A]/60 bg-[#FCF9F4] px-5 py-3 shadow-sm">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/brand/baolex-logo.png"
        alt="Baolex — IA Juridique OHADA & Droit Togolais"
        width={480}
        height={363}
        loading="eager"
        className={`aspect-[480/363] w-auto object-contain ${className}`}
      />
    </div>
  );
}
