// Owner: Agent 4. boat client interface. Every create MUST set noEnv:true and ttlSeconds.
export interface SandboxSpec {
  labels?: Record<string, string>;
  setupScript?: string;
  files?: { path: string; content: string }[];
  hostedPorts?: { port: number; title?: string }[];
  network?: { mode: "open" | "deny" | "allow"; allow?: string[] };
}
export interface SandboxInfo { id: string; state: string; setupStatus: "pending" | "running" | "done" | "failed" | null; setupError: string | null }
export interface BoatClient {
  readonly mode: "live" | "mock";
  create(spec: SandboxSpec): Promise<SandboxInfo>;
  get(id: string): Promise<SandboxInfo>;
  exec(id: string, command: string, opts?: { cwd?: string; timeoutSeconds?: number }): Promise<{ exitCode: number | null; stdout: string; stderr: string }>;
  writeFile(id: string, path: string, content: string): Promise<void>;
  readFile(id: string, path: string): Promise<string>;
  host(id: string, port: number): Promise<string>;
  desktop(id: string): Promise<string>;
  prompt(id: string, prompt: string): Promise<{ promptId: string }>;
  /** True when boat reports that the agent provider needs a new login (usage_limit / auth_expiry event). Optional: absent means unknown. */
  agentAuthExpired?(id: string): Promise<boolean>;
  stop(id: string): Promise<void>;
  remove(id: string): Promise<void>;
}
