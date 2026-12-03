"use client";
import { useState } from "react";
import { api } from "../web/api";
import { useAction, useApi } from "../web/hooks";
import { Badge, Select } from "./ui";

const roleTone = { member: "neutral", supporter: "teal", developer: "amber" } as const;

export function PersonaSwitcher() {
  const [current, setCurrent] = useState<string | null>(null);
  const personas = useApi(() => api.listPersonas(), []);
  const me = useApi(() => api.currentUser(), []);
  const set = useAction((id: string) => api.setPersona(id));

  const list = personas.data ?? [];
  const selectedId = current ?? me.data?.id ?? "";
  const selected = list.find((u) => u.id === selectedId) ?? me.data ?? null;

  async function onChange(id: string) {
    setCurrent(id);
    const r = await set.run(id);
    if (r.ok) window.location.reload();
    else setCurrent(null);
  }

  return (
    <div className="flex items-center gap-2">
      {selected && <Badge tone={roleTone[selected.role] ?? "neutral"}>{selected.role}</Badge>}
      <Select
        aria-label="Switch persona"
        className="!w-auto min-w-44 !py-1.5 text-sm"
        value={selectedId}
        disabled={set.pending || personas.loading}
        onChange={(e) => void onChange(e.target.value)}
      >
        {!selectedId && <option value="">{personas.loading ? "Loading..." : "Pick a persona"}</option>}
        {list.map((u) => (
          <option key={u.id} value={u.id}>{u.name}</option>
        ))}
        {selectedId && !list.some((u) => u.id === selectedId) && me.data && (
          <option value={me.data.id}>{me.data.name}</option>
        )}
      </Select>
      {set.error && <span className="text-xs text-danger" role="alert">{set.error}</span>}
    </div>
  );
}
