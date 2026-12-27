import "server-only";
import { countVisitsBefore } from "@/lib/visits/db";

/**
 * Visites de l'ancienne base Neon, relevées le 25 décembre 2026 avant le passage au PostgreSQL du VPS.
 * Seuls les totaux ont été repris : le détail de chaque visite est resté dans Neon.
 */
export type LegacyVisits = { visits: number; countries: Record<string, number> };

const NONE: LegacyVisits = { visits: 0, countries: {} };
const TAKEN_AT = new Date("2026-12-25T17:39:14.992Z");

export const NEON_VISITS: LegacyVisits = {
  visits: 6789,
  countries: {
    FR: 2963, US: 1249, CN: 741, SG: 273, JP: 133, CH: 114, BE: 112, DE: 104, NL: 93, CA: 83, IT: 80, GB: 74,
    PL: 45, IN: 39, BR: 36, SE: 32, MA: 31, RO: 29, AU: 24, HK: 21, MT: 20, RE: 18, ES: 13, MY: 8, IE: 8, TN: 7,
    CZ: 7, PT: 7, VN: 6, CO: 6, LU: 6, IS: 5, VE: 4, DZ: 4, BD: 4, CI: 4, HR: 3, JM: 3, MX: 3, TR: 3, SA: 3,
    BF: 3, PH: 2, CL: 2, PK: 2, FI: 2, NC: 2, NZ: 2, DK: 2, BJ: 2, MF: 1, UA: 1, ML: 1, GT: 1, IQ: 1, BS: 1,
    KE: 1, AR: 1, ID: 1, AZ: 1, PY: 1, AT: 1, ZA: 1, NO: 1, RS: 1, IL: 1, SN: 1, BW: 1, KH: 1, HU: 1, LA: 1,
    ZW: 1, EE: 1, AL: 1, CD: 1, CM: 1,
  },
};

/** Rien à ajouter si les lignes de Neon ont été copiées dans la base : elles seraient comptées deux fois. */
export async function getLegacyVisits(): Promise<LegacyVisits> {
  const older = await countVisitsBefore(TAKEN_AT);
  return older >= NEON_VISITS.visits / 2 ? NONE : NEON_VISITS;
}
