"use client";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { api } from "../web/api";
import { useAction, useApi } from "../web/hooks";
import {
  Badge, Button, Card, Empty, ErrorState, Field, FixtureBadge, Input, Loading, Notice, Page, Textarea,
} from "../components/ui";

const steps = [
  { n: 1, title: "Vote", text: "The community votes on ideas to merge, port or revive." },
  { n: 2, title: "Research", text: "Demand is checked against sources you can open." },
  { n: 3, title: "Build and fund", text: "A developer builds it, supporters pay for tiers." },
  { n: 4, title: "Check and play", text: "Releases are checked; Premium plays the beta in a sandbox." },
];

export default function Home() {
  const communities = useApi(() => api.communities(), []);
  const create = useAction((b: { name: string; description: string }) => api.createCommunity(b));
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [open, setOpen] = useState(false);
  const [created, setCreated] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    const r = await create.run({ name: name.trim(), description: description.trim() });
    if (r.ok) {
      setCreated(r.data.name);
      setName(""); setDescription("");
      communities.reload();
    }
  }

  const list = communities.data ?? [];

  return (
    <Page>
      <section className="py-10">
        <Badge tone="amber">Mergeyard</Badge>
        <h1 className="font-pixel mt-4 max-w-4xl text-5xl leading-tight">
          Communities decide what to <span className="text-amber">merge, port or revive.</span>
        </h1>
        <p className="mt-5 max-w-3xl text-xl text-muted">
          Developers build it, supporters fund it, and Premium supporters play the beta in a sandbox.
        </p>
      </section>

      <section className="mb-12 grid gap-3 md:grid-cols-4" aria-label="How it works">
        {steps.map((s) => (
          <div key={s.n} className="rounded-xl border border-line bg-surface p-4">
            <div className="font-pixel text-amber">{s.n}. {s.title}</div>
            <p className="mt-1 text-sm text-muted">{s.text}</p>
          </div>
        ))}
      </section>

      <section>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <h2 className="font-pixel text-2xl">Communities</h2>
            <FixtureBadge show={communities.fixture} />
          </div>
          <Button variant={open ? "ghost" : "primary"} onClick={() => { setOpen((o) => !o); setCreated(null); }}>
            {open ? "Close" : "Create community"}
          </Button>
        </div>

        {open && (
          <Card className="mb-6" title="New community">
            <form onSubmit={submit} className="space-y-4">
              <Field label="Name">
                <Input value={name} onChange={(e) => setName(e.target.value)} required maxLength={80} placeholder="Retro Remix Club" />
              </Field>
              <Field label="Description" hint="What does this community decide on?">
                <Textarea value={description} onChange={(e) => setDescription(e.target.value)} maxLength={500} />
              </Field>
              <div className="flex flex-wrap items-center gap-3">
                <Button type="submit" loading={create.pending} disabled={!name.trim()}>Create community</Button>
                {create.fixture && <FixtureBadge show />}
              </div>
              {create.error && <Notice tone="error">{create.error}</Notice>}
              {created && !create.error && <Notice tone="success">Created &quot;{created}&quot;. It is in the list below.</Notice>}
            </form>
          </Card>
        )}

        {communities.loading && <Loading label="Loading communities" />}
        {communities.error && <ErrorState message={communities.error} onRetry={communities.reload} />}
        {!communities.loading && !communities.error && list.length === 0 && (
          <Empty title="No communities yet" hint="Be the first to create one." />
        )}
        {list.length > 0 && (
          <div className="grid gap-5 md:grid-cols-3">
            {list.map((c) => (
              <Link key={c.id} href={`/c/${c.id}`}
                className="group flex min-h-48 flex-col rounded-xl border border-line bg-surface p-6 transition hover:-translate-y-0.5 hover:border-amber">
                <h3 className="font-pixel text-xl text-ink group-hover:text-amber">{c.name}</h3>
                <p className="mt-2 flex-1 text-muted">{c.description}</p>
                <div className="mt-4 flex items-center justify-between text-sm">
                  {typeof c.ideaCount === "number"
                    ? <Badge tone="teal">{c.ideaCount} {c.ideaCount === 1 ? "idea" : "ideas"}</Badge>
                    : <span />}
                  <span className="text-amber">Open &rarr;</span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>
    </Page>
  );
}
