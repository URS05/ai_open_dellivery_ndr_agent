import type { Summary } from "@/api/types";

export type Filter = { find: string; language: string; reason: string };

export const NO_FILTER: Filter = { find: "", language: "", reason: "" };

export function matches(parcel: Summary, { find, language, reason }: Filter) {
  return (
    `${parcel.awb_tail} ${parcel.brand}`.toLowerCase().includes(find.trim().toLowerCase()) &&
    (!language || parcel.language === language) &&
    (!reason || parcel.reason_code === reason)
  );
}
