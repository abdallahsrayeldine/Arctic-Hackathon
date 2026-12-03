// Tests never call live partner APIs.
for (const k of Object.keys(process.env)) if (/(KEENABLE|ANTHROPIC|BOAT|CREEM)_/.test(k)) delete process.env[k];
process.env.MERGEYARD_MOCK = "1";
globalThis.fetch = (async (input: RequestInfo | URL) => { throw new Error(`Network call in test: ${String(input)}. Inject a mock.`); }) as typeof fetch;
