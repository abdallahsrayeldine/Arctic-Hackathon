"use client";
import { useState, type FormEvent } from "react";
import { api } from "../../web/api";
import { useAction } from "../../web/hooks";
import { Button, Card, Field, FixtureBadge, Input, Notice } from "../ui";
import { researchLabel } from "../../web/research-label";
import { ResearchGroups, formatWhen } from "./ResearchGroups";

/** Developer Finder: platform developers first, then public repos. No emails are collected or shown. */
export function DeveloperFinder({ defaultQuery }: { defaultQuery: string }) {
  const [query, setQuery] = useState(defaultQuery);
  const search = useAction((q: string) => api.searchDevelopers(q));
  const view = search.data;
  const devs = view?.items.filter((i) => i.group === "developers") ?? [];
  function submit(e: FormEvent) {
    e.preventDefault();
    if (query.trim().length >= 3) void search.run(query.trim());
  }
  return (
    <Card title="Find a developer" action={<FixtureBadge show={search.fixture} />}>
      <p className="mb-4 text-muted">
        Looks for platform developers first, then public repositories. We collect no email addresses: contact people through their public repo.
      </p>
      <form onSubmit={submit} className="space-y-3">
        <Field label="What should they know?" hint="At least 3 characters.">
          <Input value={query} onChange={(e) => setQuery(e.target.value)} minLength={3} required />
        </Field>
        <Button type="submit" loading={search.pending} disabled={query.trim().length < 3}>Find developers</Button>
      </form>
      {search.error && <div className="mt-4"><Notice tone="error">{search.error}</Notice></div>}
      {view && (
        <div className="mt-5">
          <p className="mb-3 text-sm text-muted">{researchLabel(devs)}: {view.cached ? "cached" : "fresh"} result from {formatWhen(view.generatedAt)}</p>
          {devs.length === 0
            ? <p className="text-muted">No developers found for this query.</p>
            : <ResearchGroups items={devs} />}
        </div>
      )}
    </Card>
  );
}
