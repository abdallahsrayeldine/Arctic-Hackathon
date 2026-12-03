"use client";
import { api } from "../../web/api";
import { useApi } from "../../web/hooks";
import { Button, ErrorState, Loading, Notice, Page, PageHeader, Card } from "../../components/ui";
import { PlanCard, StoreCard, UsageCard } from "../../components/developer/StoreAndPlan";
import { SalesCard } from "../../components/developer/SalesCard";
import { ProjectsPanel } from "../../components/developer/Projects";

export default function DeveloperPage() {
  const me = useApi(() => api.me(), []);
  const d = me.data;

  return (
    <Page>
      <PageHeader title="Developer dashboard" subtitle="Your store, plan, sales, projects and releases." />
      {me.loading && !d && <Loading label="Loading dashboard" />}
      {me.error && !d && (
        <div className="space-y-4">
          <Card title="Developer access needed">
            <p className="text-muted">
              This page is for developers. Use the persona switcher in the top bar to switch to <strong className="text-ink">Dev</strong>,
              or set up a store to get started.
            </p>
            <div className="mt-3 flex gap-2">
              <Button href="/developer/onboard">Set up store</Button>
              <Button variant="ghost" onClick={me.reload}>Reload</Button>
            </div>
          </Card>
          <ErrorState message={me.error} onRetry={me.reload} />
        </div>
      )}
      {d && (
        <div className="space-y-6">
          {me.fixture && <Notice tone="warn">Showing fixture data: the dashboard API was not reachable.</Notice>}
          <div className="grid gap-6 lg:grid-cols-3">
            <StoreCard dev={d.developer} fixture={me.fixture} />
            <PlanCard dev={d.developer} fixture={me.fixture} />
            <UsageCard usage={d.usage} />
          </div>
          <SalesCard sales={d.sales} fixture={me.fixture} />
          <ProjectsPanel />
        </div>
      )}
    </Page>
  );
}
