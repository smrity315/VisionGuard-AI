import { Pool, type PoolConfig } from "pg";
import { Buffer } from "node:buffer";

export type CloudConfig = {
  databaseUrl?: string;
  objectStorageEndpoint?: string;
  objectStorageToken?: string;
};

export type CloudStatus = { configured: boolean; database: "configured" | "missing"; objectStorage: "configured" | "missing" };

const retry = async <T>(operation: () => Promise<T>, attempts = 3): Promise<T> => {
  let lastError: unknown;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try { return await operation(); } catch (error) { lastError = error; if (attempt < attempts) await new Promise(resolve => setTimeout(resolve, 100 * 2 ** (attempt - 1))); }
  }
  throw lastError instanceof Error ? lastError : new Error("Cloud operation failed.");
};

export const cloudConfig = (): CloudConfig => ({
  databaseUrl: process.env.MENTORA_CLOUD_DATABASE_URL || undefined,
  objectStorageEndpoint: process.env.MENTORA_OBJECT_STORAGE_ENDPOINT || undefined,
  objectStorageToken: process.env.MENTORA_OBJECT_STORAGE_TOKEN || undefined
});

export const cloudStatus = (config = cloudConfig()): CloudStatus => ({
  configured: Boolean(config.databaseUrl && config.objectStorageEndpoint),
  database: config.databaseUrl ? "configured" : "missing",
  objectStorage: config.objectStorageEndpoint ? "configured" : "missing"
});

export const createCloudDatabase = (config = cloudConfig()) => {
  if (!config.databaseUrl) throw new Error("MENTORA_CLOUD_DATABASE_URL is not configured.");
  const poolConfig: PoolConfig = { connectionString: config.databaseUrl, max: 5, idleTimeoutMillis: 10_000, connectionTimeoutMillis: 5_000, ssl: config.databaseUrl.includes("localhost") ? undefined : { rejectUnauthorized: true } };
  const pool = new Pool(poolConfig);
  return {
    pool,
    async migrate() {
      await retry(() => pool.query(`CREATE TABLE IF NOT EXISTS mentora_sync_records (user_id text NOT NULL, record_key text NOT NULL, payload jsonb NOT NULL, updated_at timestamptz NOT NULL, PRIMARY KEY (user_id, record_key))`));
    },
    async upsert(userId: string, key: string, payload: unknown, updatedAt = new Date()) {
      await retry(() => pool.query(`INSERT INTO mentora_sync_records(user_id, record_key, payload, updated_at) VALUES ($1,$2,$3,$4) ON CONFLICT(user_id,record_key) DO UPDATE SET payload=EXCLUDED.payload, updated_at=EXCLUDED.updated_at WHERE mentora_sync_records.updated_at <= EXCLUDED.updated_at`, [userId, key, JSON.stringify(payload), updatedAt]));
    },
    async list(userId: string) {
      const result = await retry(() => pool.query<{ record_key: string; payload: unknown; updated_at: string }>(`SELECT record_key, payload, updated_at FROM mentora_sync_records WHERE user_id=$1 ORDER BY updated_at`, [userId]));
      return result.rows.map(row => ({ key: row.record_key, payload: row.payload, updatedAt: row.updated_at }));
    },
    async close() { await pool.end(); }
  };
};

export const createObjectStorage = (config = cloudConfig()) => {
  if (!config.objectStorageEndpoint) throw new Error("MENTORA_OBJECT_STORAGE_ENDPOINT is not configured.");
  const base = config.objectStorageEndpoint.replace(/\/$/, "");
  const headers = (): Record<string, string> => config.objectStorageToken ? { Authorization: `Bearer ${config.objectStorageToken}` } : {};
  return {
    async put(key: string, body: Uint8Array, contentType = "application/octet-stream") { const response = await retry(() => fetch(`${base}/${encodeURIComponent(key)}`, { method: "PUT", headers: { ...headers(), "Content-Type": contentType }, body: Buffer.from(body) })); if (!response.ok) throw new Error(`Object storage PUT failed with ${response.status}.`); },
    async get(key: string) { const response = await retry(() => fetch(`${base}/${encodeURIComponent(key)}`, { headers: headers() })); if (response.status === 404) return null; if (!response.ok) throw new Error(`Object storage GET failed with ${response.status}.`); return new Uint8Array(await response.arrayBuffer()); },
    async delete(key: string) { const response = await retry(() => fetch(`${base}/${encodeURIComponent(key)}`, { method: "DELETE", headers: headers() })); if (!response.ok && response.status !== 404) throw new Error(`Object storage DELETE failed with ${response.status}.`); }
  };
};
