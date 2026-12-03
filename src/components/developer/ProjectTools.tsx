"use client";
import { useState, type FormEvent } from "react";
import type { ProjectView } from "../../contracts/api";
import { api } from "../../web/api";
import { formatMoney, parseEurosToCents, progressPercent } from "../../web/format";
import { useAction, useApi } from "../../web/hooks";
import { Badge, Button, Empty, ErrorState, Field, FixtureBadge, Input, Loading, Money, Notice, ProgressBar, Select, Textarea } from "../ui";

type Props = { project: ProjectView; onChanged?: () => void };

function GoalEditor({ project, onChanged }: Props) {
  const goal = project.goal;
  const [title, setTitle] = useState(goal?.title ?? "");
  const [amount, setAmount] = useState(goal ? String(goal.amountCents / 100) : "");
  const [formError, setFormError] = useState<string | null>(null);
  const save = useAction((cents: number, goalTitle: string) => api.setGoal(project.id, { goalAmount: cents, goalTitle }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    const cents = parseEurosToCents(amount);
    if (!title.trim()) return setFormError("Give the goal a title.");
    if (cents === null) return setFormError("Enter a goal amount in euros, for example 500 or 500.00.");
    setFormError(null);
    const r = await save.run(cents, title.trim());
    if (r.ok) onChanged?.();
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h4 className="font-semibold text-ink">Funding goal</h4>
        <FixtureBadge show={save.fixture} />
      </div>
      {goal ? (
        <div>
          <p className="text-ink">{goal.title}</p>
          <ProgressBar percent={progressPercent(goal.raisedCents, goal.amountCents)} tone="teal" />
          <p className="mt-1 text-sm text-muted"><Money cents={goal.raisedCents} strong /> raised of <Money cents={goal.amountCents} /></p>
        </div>
      ) : (
        <p className="text-sm text-muted">No goal set yet.</p>
      )}
      <form onSubmit={submit} className="space-y-3">
        <Field label="Goal title"><Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Ship the first playable build" /></Field>
        <Field label="Goal amount (EUR)" hint="Granted from the paid amount; no all-or-nothing, no escrow.">
          <Input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="500" />
        </Field>
        <Button type="submit" loading={save.pending}>{goal ? "Update goal" : "Set goal"}</Button>
      </form>
      {formError && <Notice tone="error">{formError}</Notice>}
      {save.error && <Notice tone="error">{save.error}</Notice>}
      {save.data !== null && !save.error && <Notice tone="success">Goal saved.</Notice>}
    </div>
  );
}

function RewardsEditor({ project, onChanged }: Props) {
  const [min, setMin] = useState("");
  const [description, setDescription] = useState("");
  const [quantity, setQuantity] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const add = useAction((b: { minAmount: number; description: string; quantity: number | null }) => api.createReward(project.id, b));
  const rewards = [...project.rewards].sort((a, b) => a.minAmountCents - b.minAmountCents);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const cents = parseEurosToCents(min);
    if (cents === null) return setFormError("Enter the minimum payment in euros, for example 25.");
    if (!description.trim()) return setFormError("Describe the reward.");
    let qty: number | null = null;
    if (quantity.trim()) {
      qty = Number(quantity);
      if (!Number.isInteger(qty) || qty <= 0) return setFormError("Quantity must be a whole number above zero, or leave it empty for unlimited.");
    }
    setFormError(null);
    const r = await add.run({ minAmount: cents, description: description.trim(), quantity: qty });
    if (r.ok) {
      setMin(""); setDescription(""); setQuantity("");
      onChanged?.();
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h4 className="font-semibold text-ink">Rewards</h4>
        <FixtureBadge show={add.fixture} />
      </div>
      {rewards.length === 0 ? (
        <p className="text-sm text-muted">No rewards yet.</p>
      ) : (
        <ul className="space-y-2">
          {rewards.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-surface p-3 text-sm">
              <span className="text-ink">{r.description}</span>
              <span className="flex items-center gap-2">
                <Badge tone="amber">from {formatMoney(r.minAmountCents)}</Badge>
                <Badge>{r.remaining === null ? "unlimited" : `${r.remaining} left`}</Badge>
              </span>
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={submit} className="space-y-3">
        <Field label="Minimum payment (EUR)"><Input inputMode="decimal" value={min} onChange={(e) => setMin(e.target.value)} placeholder="25" /></Field>
        <Field label="Reward"><Input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Name in the credits" /></Field>
        <Field label="Quantity (optional)" hint="Leave empty for unlimited."><Input inputMode="numeric" value={quantity} onChange={(e) => setQuantity(e.target.value)} placeholder="10" /></Field>
        <Button type="submit" loading={add.pending}>Add reward</Button>
      </form>
      {formError && <Notice tone="error">{formError}</Notice>}
      {add.error && <Notice tone="error">{add.error}</Notice>}
      {add.data !== null && !add.error && <Notice tone="success">Reward added.</Notice>}
    </div>
  );
}

function DevlogsEditor({ project, onChanged }: Props) {
  const logs = useApi(() => api.devlogs(project.id), [project.id]);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [visibility, setVisibility] = useState<"public" | "backers">("public");
  const [formError, setFormError] = useState<string | null>(null);
  const add = useAction((b: { title: string; body: string; visibility: "public" | "backers" }) => api.createDevlog(project.id, b));

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!title.trim() || !body.trim()) return setFormError("A devlog needs a title and a body.");
    setFormError(null);
    const r = await add.run({ title: title.trim(), body: body.trim(), visibility });
    if (r.ok) {
      setTitle(""); setBody("");
      logs.reload();
      onChanged?.();
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h4 className="font-semibold text-ink">Devlogs</h4>
        <FixtureBadge show={logs.fixture || add.fixture} />
      </div>
      {logs.loading && !logs.data && <Loading label="Loading devlogs" />}
      {logs.error && <ErrorState message={logs.error} onRetry={logs.reload} />}
      {logs.data && logs.data.length === 0 && <Empty title="No devlogs yet" hint="Post your first update below." />}
      {logs.data && logs.data.length > 0 && (
        <ul className="space-y-2">
          {logs.data.map((d) => (
            <li key={d.id} className="rounded-lg border border-line bg-surface p-3 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-ink">{d.title}</span>
                <Badge tone={d.visibility === "backers" ? "violet" : "teal"}>{d.visibility === "backers" ? "backers only" : "public"}</Badge>
              </div>
              <p className="mt-1 whitespace-pre-wrap text-muted">{d.body}</p>
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={submit} className="space-y-3">
        <Field label="Title"><Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Week 1: movement and merging" /></Field>
        <Field label="Body"><Textarea value={body} onChange={(e) => setBody(e.target.value)} placeholder="What changed, what is next" /></Field>
        <Field label="Visible to">
          <Select value={visibility} onChange={(e) => setVisibility(e.target.value as "public" | "backers")}>
            <option value="public">Public</option>
            <option value="backers">Backers only</option>
          </Select>
        </Field>
        <Button type="submit" loading={add.pending}>Post devlog</Button>
      </form>
      {formError && <Notice tone="error">{formError}</Notice>}
      {add.error && <Notice tone="error">{add.error}</Notice>}
      {add.data !== null && !add.error && <Notice tone="success">Devlog posted.</Notice>}
    </div>
  );
}

export function ProjectTools({ project, onChanged }: Props) {
  return (
    <div className="grid gap-6 rounded-xl border border-line bg-surface-2 p-4 lg:grid-cols-3">
      <GoalEditor project={project} onChanged={onChanged} />
      <RewardsEditor project={project} onChanged={onChanged} />
      <DevlogsEditor project={project} onChanged={onChanged} />
    </div>
  );
}
