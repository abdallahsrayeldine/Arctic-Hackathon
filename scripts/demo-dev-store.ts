// Demo helper (demo branch, A3). Run through: node scripts/with-db-env.mjs tsx scripts/demo-dev-store.ts <cmd>
//   info       -> prints "<storeId>\t<apiKey>" for the seeded developer (consumed by demo.sh, never echoed), exit 3 if no store yet
//   setsecret  -> stores env DEV_LISTEN_SECRET (encrypted) as that developer's webhook secret
import { SEED } from "../src/contracts/seed-ids";
import { decrypt, encrypt } from "../src/core/crypto";
import { getCore } from "../src/core/index";

async function main() {
  const core = getCore();
  const dev = await core.getDeveloper(SEED.developer);
  if (!dev?.storeId || !dev.apiKeyEnc) process.exit(3);
  const cmd = process.argv[2];
  if (cmd === "info") {
    process.stdout.write(`${dev.storeId}\t${decrypt(dev.apiKeyEnc)}\n`);
  } else if (cmd === "setsecret") {
    const s = process.env.DEV_LISTEN_SECRET;
    if (!s) process.exit(4);
    await core.saveDeveloperStore(dev.id, {
      storeId: dev.storeId, apiKeyEnc: dev.apiKeyEnc, claimTokenEnc: dev.claimTokenEnc, webhookSecretEnc: encrypt(s),
      storeExpiresAt: dev.storeExpiresAt, splitId: dev.splitId, commissionPercent: dev.commissionPercent, commissionAcceptedAt: dev.commissionAcceptedAt,
    });
    process.stdout.write("ok\n");
  } else {
    process.exit(2);
  }
  process.exit(0);
}
main().catch(() => process.exit(1));
