import { beforeEach, describe, expect, it } from "vitest";
import { SEED } from "../../src/contracts/seed-ids";
import { handleDeveloperStoreEvent, handlePlatformEvent } from "../../src/commerce/webhooks";
import type { CreemEvent } from "../../src/commerce/webhooks";
import { COMMISSION_PERCENT, DEV_STORE, NOW, OTHER_PROJECT, OTHER_STORE, PERIOD_END, fixture, makeTestCore, newSales, withId } from "./helpers";
import type { TestCore } from "./helpers";

const user = SEED.users.supporter;
const project = SEED.project;

let t: TestCore;
const deps = () => ({ core: t.core, now: () => NOW });
const store = (event: unknown, storeId = DEV_STORE) => handleDeveloperStoreEvent(deps(), storeId, event as CreemEvent);
const platform = (event: unknown) => handlePlatformEvent(deps(), event as CreemEvent);

beforeEach(() => { t = makeTestCore(); });

describe("developer store: checkout.completed (one-time Backer)", () => {
  it("records the sale from the event amount in cents and grants Backer with no expiry", async () => {
    const r = await store(fixture("checkout-completed-backer"));
    expect(r.status).toBe("processed");
    expect(newSales(t)).toHaveLength(1);
    const sale = newSales(t)[0].sale;
    expect(sale).toMatchObject({ userId: user, projectId: project, tier: "backer", amountCents: 1250 });
    expect(t.calls.grants).toEqual([{ userId: user, projectId: project, tier: "backer", periodEnd: null }]);
    expect(await t.core.hasAccess(user, project, "stable")).toBe(true);
    expect(await t.core.hasAccess(user, project, "beta")).toBe(false);
  });

  it("estimates the commission from the developer's percentage (net of fees is fine)", async () => {
    await store(fixture("checkout-completed-backer"));
    const { commissionCents } = newSales(t)[0].sale;
    expect(Number.isInteger(commissionCents)).toBe(true);
    expect(commissionCents).toBeGreaterThan(0);
    expect(commissionCents).toBeLessThanOrEqual((1250 * COMMISSION_PERCENT) / 100);
  });

  it('labels the sale "split" only when the developer has a split', async () => {
    await store(fixture("checkout-completed-backer"));
    expect(newSales(t)[0].sale.splitStatus).toBe("split");
  });

  it('labels the sale "calculated" when the developer has no split', async () => {
    t = makeTestCore({ splitId: null });
    await store(fixture("checkout-completed-backer"));
    expect(newSales(t)[0].sale.splitStatus).toBe("calculated");
  });

  it("ignores a checkout without usable metadata and grants nothing", async () => {
    const e = fixture("checkout-completed-backer");
    delete e.object.metadata;
    expect((await store(e)).status).toBe("ignored");
    expect(t.calls.grants).toHaveLength(0);
    expect(newSales(t)).toHaveLength(0);
  });

  it("ignores an unknown tier in metadata", async () => {
    const e = fixture("checkout-completed-backer");
    e.object.metadata.tier = "platinum";
    expect((await store(e)).status).toBe("ignored");
    expect(t.calls.grants).toHaveLength(0);
  });

  it("ignores an event type it does not handle", async () => {
    const e = { ...fixture("checkout-completed-backer"), eventType: "customer.created" };
    expect((await store(e)).status).toBe("ignored");
    expect(t.calls.grants).toHaveLength(0);
  });
});

describe("developer store: trust only matching ids", () => {
  it("ignores an event whose project belongs to another developer than the store owner", async () => {
    const e = fixture("checkout-completed-backer");
    e.object.metadata.projectId = OTHER_PROJECT; // owned by d_other, event arrives on d_dev's store
    const r = await store(e, DEV_STORE);
    expect(r.status).toBe("ignored");
    expect(t.calls.grants).toHaveLength(0);
    expect(newSales(t)).toHaveLength(0);
    expect(await t.core.hasAccess(user, OTHER_PROJECT, "stable")).toBe(false);
  });

  it("accepts the same metadata on the store that does own the project", async () => {
    const e = fixture("checkout-completed-backer");
    e.object.metadata.projectId = OTHER_PROJECT;
    expect((await store(e, OTHER_STORE)).status).toBe("processed");
    expect(await t.core.hasAccess(user, OTHER_PROJECT, "stable")).toBe(true);
  });

  it("ignores an event for an unknown store id", async () => {
    const r = await store(fixture("checkout-completed-backer"), "sto_does_not_exist");
    expect(r.status).toBe("ignored");
    expect(t.calls.grants).toHaveLength(0);
    expect(newSales(t)).toHaveLength(0);
  });

  it("ignores a refund for a project of another developer", async () => {
    await store(fixture("checkout-completed-backer"));
    const refund = fixture("refund-created-backer");
    refund.object.checkout.metadata.projectId = OTHER_PROJECT;
    expect((await store(refund)).status).toBe("ignored");
    expect(t.calls.reversals).toHaveLength(0);
    expect(await t.core.hasAccess(user, project, "stable")).toBe(true);
  });
});

describe("developer store: idempotency and retry", () => {
  it("processes the same event twice as one sale and one grant (second is duplicate)", async () => {
    const e = fixture("checkout-completed-backer");
    expect((await store(e)).status).toBe("processed");
    expect((await store(structuredClone(e))).status).toBe("duplicate");
    expect(newSales(t)).toHaveLength(1);
    expect(t.calls.grants).toHaveLength(1);
  });

  it("a subscription.paid delivered twice also grants once", async () => {
    const e = fixture("subscription-paid-beta");
    expect((await store(e)).status).toBe("processed");
    expect((await store(structuredClone(e))).status).toBe("duplicate");
    expect(newSales(t)).toHaveLength(1);
    expect(t.calls.grants).toHaveLength(1);
  });

  it("processing that throws is not swallowed as duplicate: the retry with the same event id completes the grant", async () => {
    const e = fixture("checkout-completed-backer");
    t.failGrantOnce();
    await expect(store(e)).rejects.toThrow(); // the route turns this into a 5xx so CREEM retries
    expect(await t.core.hasAccess(user, project, "stable")).toBe(false);

    const retry = await store(structuredClone(e)); // same event id
    expect(retry.status).toBe("processed");
    expect(await t.core.hasAccess(user, project, "stable")).toBe(true);
    expect(t.calls.grants).toHaveLength(1);
    expect(newSales(t)).toHaveLength(1); // the sale is counted once even if the first attempt already recorded it
  });

  it("after the successful retry a further redelivery is a duplicate", async () => {
    const e = fixture("checkout-completed-backer");
    t.failGrantOnce();
    await expect(store(e)).rejects.toThrow();
    expect((await store(structuredClone(e))).status).toBe("processed");
    expect((await store(structuredClone(e))).status).toBe("duplicate");
    expect(t.calls.grants).toHaveLength(1);
    expect(newSales(t)).toHaveLength(1);
  });
});

describe("developer store: subscriptions", () => {
  it("subscription.paid grants the tier until the period end and records the sale in cents", async () => {
    const r = await store(fixture("subscription-paid-beta"));
    expect(r.status).toBe("processed");
    expect(t.calls.grants).toEqual([{ userId: user, projectId: project, tier: "beta", periodEnd: PERIOD_END }]);
    expect(newSales(t)).toHaveLength(1);
    expect(newSales(t)[0].sale).toMatchObject({ userId: user, projectId: project, tier: "beta", amountCents: 800 });
    expect(newSales(t)[0].sale.commissionCents).toBeGreaterThan(0);
    expect(newSales(t)[0].sale.commissionCents).toBeLessThanOrEqual((800 * COMMISSION_PERCENT) / 100);
    expect(await t.core.hasAccess(user, project, "beta")).toBe(true);
  });

  it("a renewal (new event id, later period) records a second sale and extends access", async () => {
    await store(fixture("subscription-paid-beta"));
    const renewal = withId(fixture("subscription-paid-beta"), "evt_subpaid_beta_2");
    renewal.object.current_period_end_date = "2030-02-03T10:00:00.000Z";
    renewal.object.last_transaction.id = "tran_renewal_2"; // a real renewal is a new transaction
    expect((await store(renewal)).status).toBe("processed");
    expect(newSales(t)).toHaveLength(2);
    expect(t.calls.grants.at(-1)?.periodEnd).toEqual(new Date("2030-02-03T10:00:00.000Z"));
  });

  it("subscription.canceled keeps access until the period end (revoke at that date, not now)", async () => {
    await store(fixture("subscription-paid-beta"));
    const r = await store(fixture("subscription-canceled-beta"));
    expect(r.status).toBe("processed");
    expect(t.calls.revokes).toEqual([{ userId: user, projectId: project, tier: "beta", at: PERIOD_END }]);
    expect(await t.core.hasAccess(user, project, "beta")).toBe(true);
  });

  it("subscription.expired revokes now", async () => {
    await store(fixture("subscription-paid-beta"));
    const r = await store(fixture("subscription-expired-beta"));
    expect(r.status).toBe("processed");
    expect(t.calls.revokes).toEqual([{ userId: user, projectId: project, tier: "beta", at: null }]);
    expect(await t.core.hasAccess(user, project, "beta")).toBe(false);
  });

  it("subscription.paused revokes now", async () => {
    await store(fixture("subscription-paid-beta"));
    const r = await store(fixture("subscription-paused-beta"));
    expect(r.status).toBe("processed");
    expect(t.calls.revokes).toEqual([{ userId: user, projectId: project, tier: "beta", at: null }]);
    expect(await t.core.hasAccess(user, project, "beta")).toBe(false);
  });

  it("a subscription event for another developer's project is ignored", async () => {
    const e = fixture("subscription-paid-beta");
    e.object.metadata.projectId = OTHER_PROJECT;
    expect((await store(e)).status).toBe("ignored");
    expect(t.calls.grants).toHaveLength(0);
    expect(newSales(t)).toHaveLength(0);
  });
});

describe("developer store: refunds", () => {
  it("refund.created reverses the sale that was recorded for that order and removes access", async () => {
    await store(fixture("checkout-completed-backer"));
    expect(await t.core.hasAccess(user, project, "stable")).toBe(true);
    const soldAs = newSales(t)[0].sale.eventId;

    const r = await store(fixture("refund-created-backer"));
    expect(r.status).toBe("processed");
    // The refund must find the original sale: same key that recordSale used.
    expect(t.calls.reversals).toEqual([soldAs]);
    expect(await t.core.hasAccess(user, project, "stable")).toBe(false);
    expect(t.calls.revokes).toEqual([{ userId: user, projectId: project, tier: "backer", at: null }]);
  });

  it("a refund event delivered twice reverses once", async () => {
    await store(fixture("checkout-completed-backer"));
    const refund = fixture("refund-created-backer");
    expect((await store(refund)).status).toBe("processed");
    expect((await store(structuredClone(refund))).status).toBe("duplicate");
    expect(t.calls.reversals).toHaveLength(1);
  });
});

describe("platform store: Pro plan", () => {
  it("subscription.paid with metadata.developerId sets plan pro until the period end", async () => {
    expect((await t.core.getDeveloper(SEED.developer))?.plan).toBe("free");
    const r = await platform(fixture("platform-subscription-paid-pro"));
    expect(r.status).toBe("processed");
    const d = await t.core.getDeveloper(SEED.developer);
    expect(d?.plan).toBe("pro");
    expect(d?.planPeriodEnd).toEqual(PERIOD_END);
  });

  it("subscription.expired sets the plan back to free", async () => {
    await platform(fixture("platform-subscription-paid-pro"));
    const r = await platform(fixture("platform-subscription-expired-pro"));
    expect(r.status).toBe("processed");
    expect((await t.core.getDeveloper(SEED.developer))?.plan).toBe("free");
  });

  it("the same platform event twice is processed once", async () => {
    const e = fixture("platform-subscription-paid-pro");
    expect((await platform(e)).status).toBe("processed");
    expect((await platform(structuredClone(e))).status).toBe("duplicate");
  });

  it("ignores an unknown developer id and changes nothing", async () => {
    const e = fixture("platform-subscription-paid-pro");
    e.object.metadata.developerId = "d_nobody";
    expect((await platform(e)).status).toBe("ignored");
    expect((await t.core.getDeveloper(SEED.developer))?.plan).toBe("free");
  });

  it("ignores a platform event without metadata.developerId", async () => {
    const e = fixture("platform-subscription-paid-pro");
    e.object.metadata = {};
    expect((await platform(e)).status).toBe("ignored");
    expect((await t.core.getDeveloper(SEED.developer))?.plan).toBe("free");
  });
});

describe("developer store: only the stored product grants (review finding)", () => {
  it("a one-time checkout claiming tier premium grants nothing", async () => {
    const t = makeTestCore();
    const e = withId(fixture("checkout-completed-backer"), "evt_fake_premium");
    e.object.metadata.tier = "premium";
    const r = await handleDeveloperStoreEvent({ core: t.core, now: () => NOW }, DEV_STORE, e);
    expect(r.status).toBe("ignored");
    expect(t.calls.grants).toHaveLength(0);
  });
  it("a checkout for a product that is not the stored Backer product grants nothing", async () => {
    const t = makeTestCore();
    const e = withId(fixture("checkout-completed-backer"), "evt_other_product");
    e.object.product = { ...e.object.product, id: "prod_made_up" };
    if (e.object.order) e.object.order.product = "prod_made_up";
    const r = await handleDeveloperStoreEvent({ core: t.core, now: () => NOW }, DEV_STORE, e);
    expect(r).toMatchObject({ status: "ignored", reason: "product does not match tier" });
    expect(newSales(t)).toHaveLength(0);
  });
  it("subscription.paid for Premium is ignored while the developer is Free", async () => {
    const t = makeTestCore();
    const e = withId(fixture("subscription-paid-beta"), "evt_premium_free_dev");
    e.object.metadata.tier = "premium";
    e.object.product = "prod_premium_test";
    const r = await handleDeveloperStoreEvent({ core: t.core, now: () => NOW }, DEV_STORE, e);
    expect(r).toMatchObject({ status: "ignored", reason: "premium requires an active Pro developer" });
    expect(t.calls.grants).toHaveLength(0);
  });
  it("subscription.paid for Premium grants when the developer is Pro", async () => {
    const t = makeTestCore();
    await t.core.setDeveloperPlan(SEED.developer, "pro", PERIOD_END);
    const e = withId(fixture("subscription-paid-beta"), "evt_premium_pro_dev");
    e.object.metadata.tier = "premium";
    e.object.product = "prod_premium_test";
    const r = await handleDeveloperStoreEvent({ core: t.core, now: () => NOW }, DEV_STORE, e);
    expect(r.status).toBe("processed");
    expect(t.calls.grants[0]?.tier).toBe("premium");
  });
});
