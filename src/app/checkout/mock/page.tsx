"use client";
// Mock checkout: the server is in MERGEYARD_MOCK mode, so CREEM was NOT contacted and nothing can be paid or granted here.
// Only the payment-looking step is simulated; access still comes from the real webhook path, which a mock checkout never triggers.
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { Button, Card, Notice, Page, PageHeader } from "../../../components/ui";
import { safeCheckoutTarget } from "../../../web/safe-url";

function MockInner() {
  const sp = useSearchParams();
  const success = safeCheckoutTarget(sp.get("successUrl"));
  const tier = sp.get("metadata_tier");
  const isPro = !!sp.get("metadata_developerId");
  return (
    <>
      <PageHeader title="Mock checkout" subtitle="No real payment page: the server is running in mock mode." />
      <Card title={isPro ? "Mergeyard Pro (mock)" : `${tier ?? "Supporter"} tier (mock)`}>
        <Notice tone="warn">MOCK: CREEM was not contacted, no money moves, and no access is granted by this page. Run the app without MERGEYARD_MOCK and with a CREEM test key to see the real CREEM test-mode checkout.</Notice>
        <div className="mt-4 flex flex-wrap gap-3">
          {success ? <Button href={success}>Continue (nothing was paid)</Button> : null}
          <Button variant="ghost" href="/">Cancel</Button>
        </div>
      </Card>
    </>
  );
}

export default function MockCheckoutPage() {
  return (
    <Page>
      <Suspense fallback={null}><MockInner /></Suspense>
    </Page>
  );
}
