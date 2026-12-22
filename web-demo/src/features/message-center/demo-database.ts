import { gzipSync, gunzipSync } from "node:zlib"
import { Pool } from "pg"

// One small shared workspace for the prototype. Store only in the server database.
let pool: Pool | undefined
let initialized: Promise<void> | undefined

async function initialize(db: Pool, seed: () => string) {
  const client = await db.connect()
  try {
    await client.query("BEGIN")
    // Multiple Vercel instances can cold-start at once, including on first deployment.
    await client.query("SELECT pg_advisory_xact_lock(hashtext('dsp_message_demo_v1'))")
    await client.query(`CREATE TABLE IF NOT EXISTS dsp_message_demo_v1 (
      id smallint PRIMARY KEY CHECK (id = 1),
      snapshot bytea NOT NULL,
      updated_at timestamptz NOT NULL DEFAULT now()
    )`)
    const existing = await client.query("SELECT id FROM dsp_message_demo_v1 WHERE id = 1")
    if (!existing.rowCount) {
      await client.query("INSERT INTO dsp_message_demo_v1 (id, snapshot) VALUES (1, $1)", [gzipSync(seed())])
    }
    await client.query("COMMIT")
  } catch (error) {
    await client.query("ROLLBACK")
    throw error
  } finally {
    client.release()
  }
}

export async function runWithSnapshot<T>(url: string, seed: () => string,
  operation: (snapshot: string) => Promise<{ result: T; snapshot: string }>) {
  if (!pool) {
    pool = new Pool({ connectionString: url, max: 3, idleTimeoutMillis: 10000, connectionTimeoutMillis: 8000 })
    pool.on("error", () => console.error("Idle DSP database connection closed"))
  }
  initialized ??= initialize(pool, seed).catch(error => {
    initialized = undefined
    throw error
  })
  await initialized
  const client = await pool.connect()
  try {
    await client.query("BEGIN")
    // Even an inbox read may advance a delayed reminder. Serialize the complete operation.
    const { rows } = await client.query<{ snapshot: Buffer }>("SELECT snapshot FROM dsp_message_demo_v1 WHERE id = 1 FOR UPDATE")
    const original = gunzipSync(rows[0].snapshot).toString("utf8")
    const { result, snapshot } = await operation(original)
    if (snapshot !== original) {
      await client.query("UPDATE dsp_message_demo_v1 SET snapshot = $1, updated_at = now() WHERE id = 1", [gzipSync(snapshot)])
    }
    await client.query("COMMIT")
    return result
  } catch (error) {
    await client.query("ROLLBACK")
    throw error
  } finally {
    client.release()
  }
}
