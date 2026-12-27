import type { Summary } from "@/api";
import { Input } from "@/components/ui/input";
import { LANGUAGES, REASONS } from "@/words";

export type Filter = { find: string; language: string; reason: string };

export const NO_FILTER: Filter = { find: "", language: "", reason: "" };

export function matches(parcel: Summary, { find, language, reason }: Filter) {
  return (
    `${parcel.awb_tail} ${parcel.brand}`.toLowerCase().includes(find.trim().toLowerCase()) &&
    (!language || parcel.language === language) &&
    (!reason || parcel.reason_code === reason)
  );
}

type Props = { value: Filter; onChange: (value: Filter) => void };

export function Filters({ value, onChange }: Props) {
  const pick = (name: "language" | "reason", label: string, options: Record<string, string>) => (
    <select
      aria-label={label}
      value={value[name]}
      onChange={(event) => onChange({ ...value, [name]: event.target.value })}
    >
      <option value="">Any {label.toLowerCase()}</option>
      {Object.entries(options).map(([code, text]) => (
        <option key={code} value={code}>
          {text}
        </option>
      ))}
    </select>
  );
  return (
    <div className="flex flex-wrap gap-2" role="search">
      <Input
        type="search"
        aria-label="Find a parcel"
        placeholder="Parcel number or seller"
        className="max-w-xs bg-card"
        value={value.find}
        onChange={(event) => onChange({ ...value, find: event.target.value })}
      />
      {pick("language", "Language", LANGUAGES)}
      {pick("reason", "Reason", REASONS)}
    </div>
  );
}
