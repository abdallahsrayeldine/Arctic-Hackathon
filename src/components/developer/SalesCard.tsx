"use client";
import type { DashboardView } from "../../contracts/api";
import { splitStatusLabel } from "../../web/format";
import { Badge, Card, Empty, FixtureBadge, Money } from "../ui";

export function SalesCard({ sales, fixture }: { sales: DashboardView["sales"]; fixture: boolean }) {
  const total = sales.reduce((a, s) => a + s.amountCents, 0);
  const share = sales.reduce((a, s) => a + s.commissionCents, 0);
  return (
    <Card title="Sales" action={<FixtureBadge show={fixture} />}>
      {sales.length === 0 ? (
        <Empty title="No sales yet" hint="Payments from supporters in your store show up here once the webhook arrives." />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-muted">
              <tr>
                <th className="py-2 pr-3">Project</th><th className="pr-3">Tier</th><th className="pr-3 text-right">Amount</th>
                <th className="pr-3 text-right">Mergeyard share</th><th className="pr-3">Split</th><th>Date</th>
              </tr>
            </thead>
            <tbody>
              {sales.map((s, i) => (
                <tr key={`${s.projectId}-${s.createdAt}-${i}`} className="border-t border-line">
                  <td className="py-2 pr-3 font-mono text-xs">{s.projectId}</td>
                  <td className="pr-3">{s.tier}</td>
                  <td className="pr-3 text-right"><Money cents={s.amountCents} /></td>
                  <td className="pr-3 text-right"><Money cents={s.commissionCents} className="text-amber" /></td>
                  <td className="pr-3"><Badge tone={s.splitStatus === "split" ? "teal" : "amber"}>{splitStatusLabel(s.splitStatus)}</Badge></td>
                  <td className="text-muted">{new Date(s.createdAt).toLocaleDateString()}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-line font-semibold">
                <td className="py-2 pr-3" colSpan={2}>Totals</td>
                <td className="pr-3 text-right"><Money cents={total} strong /></td>
                <td className="pr-3 text-right"><Money cents={share} strong className="text-amber" /></td>
                <td colSpan={2} className="text-muted">Mergeyard share</td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </Card>
  );
}
