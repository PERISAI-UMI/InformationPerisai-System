import { cache } from "react";
import { queryRead } from "@/lib/db";

let cachedSettings: { data: Record<string, string>; expiresAt: number } | null = null;

export function invalidateSettingsCache(): void {
  cachedSettings = null;
}

export const getPublicSettings = cache(async function getPublicSettings(): Promise<Record<string, string>> {
  try {
    const settings = await queryRead<{ kunci: string; nilai: string | null }>(
      `SELECT kunci, nilai FROM T_Pengaturan`
    );

    const record: Record<string, string> = {};
    for (const s of settings) {
      if (s.nilai !== null && s.nilai !== undefined) {
        record[s.kunci] = String(s.nilai);
      }
    }

    cachedSettings = { data: record, expiresAt: 0 };
    return record;
  } catch (err) {
    console.error("Error fetching public settings:", err);
    return cachedSettings?.data || {};
  }
});
