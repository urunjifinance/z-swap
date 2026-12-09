"use client";

import { useState } from "react";
import { Filter } from "lucide-react";
import { MatchCard } from "@/components/dashboard/match-card";
import { Select } from "@/components/ui/select";
import { Card, CardContent } from "@/components/ui/card";
import { PROVINCES } from "@/lib/data/locations";
import { OPEN_DEPARTMENTS } from "@/lib/data/departments";
import type { MatchView } from "@/lib/match-access";

// Renders the filter controls and the match list built on the server.
// Locked matches arrive as safe previews only (no names or contacts).
export function MatchesView({ matches }: { matches: MatchView[] }) {
  const [province, setProvince] = useState("");
  const [dept, setDept] = useState("");
  const [openOnly, setOpenOnly] = useState(false);

  const filtered = matches.filter((m) => {
    if (province && m.currentProvince !== province) return false;
    if (dept && m.departmentId !== dept) return false;
    if (openOnly && m.state !== "open") return false;
    return true;
  });

  return (
    <>
      <Card>
        <CardContent className="p-4 flex flex-wrap items-center gap-3">
          <span className="flex items-center gap-1.5 text-sm font-bold text-ink">
            <Filter className="h-4 w-4" /> Filters
          </span>
          <Select className="w-44" value={province} onChange={(e) => setProvince(e.target.value)}>
            <option value="">Any province</option>
            {PROVINCES.map((p) => <option key={p.code} value={p.name}>{p.name}</option>)}
          </Select>
          <Select className="w-56" value={dept} onChange={(e) => setDept(e.target.value)}>
            <option value="">Any ministry / department</option>
            {OPEN_DEPARTMENTS.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </Select>
          <label className="flex items-center gap-2 text-sm font-medium text-slate-600 ml-auto">
            <input type="checkbox" checked={openOnly} onChange={(e) => setOpenOnly(e.target.checked)} className="rounded" />
            Unlocked only
          </label>
        </CardContent>
      </Card>

      <p className="text-sm text-slate-500">{filtered.length} match{filtered.length !== 1 ? "es" : ""} found for your desired locations</p>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {filtered.map((m) => (
          <MatchCard key={m.key} match={m} />
        ))}
        {filtered.length === 0 && (
          <p className="text-sm text-slate-500 col-span-full text-center py-12">
            {matches.length === 0
              ? "No matches yet. You're in the pool: we'll send you an SMS and email as soon as someone's swap fits yours."
              : "No matches found with these filters. Try widening your search."}
          </p>
        )}
      </div>
    </>
  );
}
