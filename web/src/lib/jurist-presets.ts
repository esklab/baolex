import type {
  AccessMode,
  AcquisitionMode,
  CorpusModule,
  Jurisdiction,
  LegalDomain,
} from "./types";

export type JuristSourcePresetId =
  | "togo_officiel"
  | "ohada_officiel"
  | "convention_togo"
  | "jurisprudence_lien";

export interface JuristSourcePreset {
  id: JuristSourcePresetId;
  title: string;
  subtitle: string;
  badge: string;
  jurisdiction: Jurisdiction;
  domain: LegalDomain;
  module: CorpusModule;
  normType: string;
  hierarchyRank: number;
  accessMode: AccessMode;
  originName: string;
  originUrl: string;
  acquisitionMode: AcquisitionMode;
  rightsHolder: string;
  usageTerms: string;
  authorizationProof: string;
}

/**
 * 4 modèles pré-remplis du Registre des sources (F15) pour permettre à un juriste
 * de qualifier une source officielle en 1 seul clic, sans jargon technique.
 */
export const JURIST_SOURCE_PRESETS: JuristSourcePreset[] = [
  {
    id: "togo_officiel",
    title: "Loi ou Code officiel du Togo",
    subtitle: "Journal Officiel (JORT) ou Assemblée Nationale du Togo",
    badge: "Texte intégral",
    jurisdiction: "TOGO",
    domain: "travail",
    module: "legislation",
    normType: "Loi / Code national togolais",
    hierarchyRank: 2,
    accessMode: "full_text",
    originName: "Journal Officiel / Assemblée Nationale de la République Togolaise",
    originUrl: "https://jo.gouv.tg/",
    acquisitionMode: "domaine_public_officiel",
    rightsHolder: "République Togolaise",
    usageTerms:
      "Texte législatif ou réglementaire officiel public — intégration contrôlée avec citation exacte de la source.",
    authorizationProof:
      "Texte officiel publié au Journal Officiel / Assemblée Nationale (collecte manuelle vérifiée).",
  },
  {
    id: "ohada_officiel",
    title: "Acte uniforme OHADA officiel",
    subtitle: "Publication officielle du Secrétariat Permanent de l'OHADA",
    badge: "Texte intégral",
    jurisdiction: "OHADA",
    domain: "affaires",
    module: "legislation",
    normType: "Acte uniforme OHADA",
    hierarchyRank: 1,
    accessMode: "full_text",
    originName: "OHADA — Publication officielle (Secrétariat Permanent)",
    originUrl: "https://www.ohada.org/",
    acquisitionMode: "domaine_public_officiel",
    rightsHolder: "OHADA",
    usageTerms:
      "Acte uniforme officiel publié au Journal Officiel de l'OHADA — reproduction informative avec citation exacte.",
    authorizationProof:
      "Téléchargement manuel depuis la publication officielle OHADA (ohada.org).",
  },
  {
    id: "convention_togo",
    title: "Convention collective (Togo)",
    subtitle: "Convention interprofessionnelle ou sectorielle déposée au greffe",
    badge: "Texte intégral",
    jurisdiction: "TOGO",
    domain: "travail",
    module: "legislation",
    normType: "Convention collective",
    hierarchyRank: 3,
    accessMode: "full_text",
    originName: "Greffe du Tribunal du Travail de Lomé / Ministère du Travail",
    originUrl: "https://travail.gouv.tg/",
    acquisitionMode: "manuel",
    rightsHolder: "Partenaires sociaux signataires (Togo)",
    usageTerms:
      "Convention collective déposée au greffe — utilisation documentaire avec citation des articles et annexes.",
    authorizationProof:
      "Exemplaire officiel déposé au greffe du Tribunal du Travail de Lomé (collecte manuelle).",
  },
  {
    id: "jurisprudence_lien",
    title: "Jurisprudence CCJA / Doctrine",
    subtitle: "Renvoi sécurisé par lien uniquement (sans copie intégrale — F14)",
    badge: "Lien uniquement",
    jurisdiction: "OHADA",
    domain: "affaires",
    module: "jurisprudence",
    normType: "Arrêt CCJA / Jurisprudence",
    hierarchyRank: 4,
    accessMode: "link_only",
    originName: "Base jurisprudentielle CCJA / OHADA",
    originUrl: "https://www.ohada.org/",
    acquisitionMode: "manuel",
    rightsHolder: "CCJA / Éditeur tiers (vérification des droits en cours)",
    usageTerms:
      "Mode F14 strict : seule la référence et une courte notice descriptive sont indexées, avec lien vers la page d'origine.",
    authorizationProof:
      "Renvoi par lien uniquement (aucun texte intégral stocké ni affiché sans accord écrit).",
  },
];
