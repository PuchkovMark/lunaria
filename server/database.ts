import { Pool, type PoolClient } from 'pg'
import type { Progress } from '../src/engine.ts'
import type { Saved, User } from '../src/cloud/model.ts'
import { newToken, tokenHash } from './auth.ts'

export const db = new Pool({
  connectionString: process.env.DATABASE_URL,
  connectionTimeoutMillis: 2500,
  query_timeout: 6000,
  statement_timeout: 5000,
  max: 10,
})
db.on('error', () => console.warn('Соединение с PostgreSQL потеряно.'))

async function transaction<T>(work: (client: PoolClient) => Promise<T>) {
  const client = await db.connect()
  try {
    await client.query('BEGIN')
    const result = await work(client)
    await client.query('COMMIT')
    return result
  } catch (error) {
    await client.query('ROLLBACK')
    throw error
  } finally {
    client.release()
  }
}

export async function migrate() {
  await transaction(async (client) => {
    await client.query('SELECT pg_advisory_xact_lock(7164238)')
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_versions (version integer PRIMARY KEY, applied_at timestamptz DEFAULT now())
    `)
    const { rows } = await client.query('SELECT max(version) AS version FROM schema_versions')
    if (rows[0].version > 2) throw new Error('Версия базы новее сервера')
    if (rows[0].version === 2) return
    if (rows[0].version === null)
      await client.query(`
      CREATE TABLE readers (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        login text UNIQUE,
        password_hash text,
        vk_id text UNIQUE,
        created_at timestamptz NOT NULL DEFAULT now(),
        CHECK ((login IS NOT NULL AND password_hash IS NOT NULL AND vk_id IS NULL) OR
               (login IS NULL AND password_hash IS NULL AND vk_id IS NOT NULL))
      );
      CREATE TABLE sessions (
        digest text PRIMARY KEY,
        reader_id uuid NOT NULL REFERENCES readers ON DELETE CASCADE,
        expires_at timestamptz NOT NULL
      );
      CREATE INDEX sessions_expiry ON sessions (expires_at);
      CREATE TABLE saves (
        reader_id uuid NOT NULL REFERENCES readers ON DELETE CASCADE,
        story_id text NOT NULL,
        revision integer NOT NULL DEFAULT 1 CHECK (revision > 0),
        game jsonb NOT NULL,
        updated_at timestamptz NOT NULL DEFAULT now(),
        PRIMARY KEY (reader_id, story_id)
      );
      INSERT INTO schema_versions VALUES (1)
    `)
    await client.query(`
      CREATE TABLE vk_flows (
        digest text PRIMARY KEY,
        state text NOT NULL,
        verifier text NOT NULL,
        expires_at timestamptz NOT NULL
      );
      CREATE INDEX vk_flows_expiry ON vk_flows (expires_at);
      INSERT INTO schema_versions VALUES (2)
    `)
  })
}

export async function vkReader(app: string, id: string): Promise<string> {
  const { rows } = await db.query(
    `INSERT INTO readers(vk_id) VALUES ($1)
    ON CONFLICT(vk_id) DO UPDATE SET vk_id = excluded.vk_id RETURNING id`,
    [app + ':' + id],
  )
  return rows[0].id
}

export async function createSession(reader: string, previous?: string) {
  const token = newToken()
  await transaction(async (client) => {
    await client.query('DELETE FROM sessions WHERE expires_at <= now() OR digest = $1', [
      previous ? tokenHash(previous) : null,
    ])
    await client.query(
      `INSERT INTO sessions (digest, reader_id, expires_at)
      VALUES ($1, $2, now() + interval '30 days')`,
      [tokenHash(token), reader],
    )
  })
  return token
}

export async function identify(token?: string): Promise<User | undefined> {
  if (!token) return
  const { rows } = await db.query<User>(
    `
    SELECT r.id, COALESCE(r.login, 'ВКонтакте') AS name,
      CASE WHEN r.login IS NULL THEN 'vk' ELSE 'web' END AS kind
    FROM sessions s JOIN readers r ON r.id = s.reader_id
    WHERE s.digest = $1 AND expires_at > now()`,
    [tokenHash(token)],
  )
  return rows[0]
}

const columns = 'game, revision, updated_at AS "updatedAt"'

export async function listSaves(reader: string) {
  const result = await db.query<Saved>(
    'SELECT ' + columns + ' FROM saves WHERE reader_id=$1 ORDER BY story_id',
    [reader],
  )
  return result.rows
}

// Проверка версии и запись происходят в одном запросе, включая первое сохранение.
export async function writeSave(reader: string, game: Progress, revision: number) {
  const params = [reader, game.storyId, game]
  const result =
    revision === 0
      ? await db.query<Saved>(
          `INSERT INTO saves(reader_id, story_id, game)
        VALUES ($1,$2,$3) ON CONFLICT DO NOTHING RETURNING ${columns}`,
          params,
        )
      : await db.query<Saved>(
          `UPDATE saves SET game=$3, revision=revision+1, updated_at=now()
        WHERE reader_id=$1 AND story_id=$2 AND revision=$4 RETURNING ${columns}`,
          [...params, revision],
        )
  if (result.rows.length) return { status: 200, save: result.rows[0] }
  const { rows } = await db.query<Saved>(
    `SELECT ${columns} FROM saves WHERE reader_id=$1 AND story_id=$2`,
    params.slice(0, 2),
  )
  return { status: 409, save: rows[0] ?? null }
}
