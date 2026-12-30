import { readFile } from 'node:fs/promises'
import { join } from 'node:path'

const LOCK = 7201001
const file = name => readFile(join(process.cwd(), 'db', name), 'utf8')

async function embedded(schema, seed) {
  const { PGlite } = await import('@electric-sql/pglite')
  const db = new PGlite()
  await db.exec(schema)
  await db.exec(seed)
  return { query: async (text, values) => (await db.query(text, values)).rows, close: () => db.close() }
}

async function remote(url, schema, seed) {
  const { default: pg } = await import('pg')
  pg.types.setTypeParser(20, Number)
  const pool = new pg.Pool({ connectionString: url, max: 5, connectionTimeoutMillis: 8000 })
  pool.on('error', e => console.error('database connection lost:', e.message))
  const version = /insert into feed \(version\) values \('(\w+)'\)/.exec(seed)[1]
  const client = await pool.connect()
  try {
    await client.query('select pg_advisory_lock($1)', [LOCK])
    await client.query(schema)
    const { rowCount } = await client.query('select 1 from feed where version = $1', [version])
    if (!rowCount) await client.query(seed)
  } finally {
    await client.query('select pg_advisory_unlock($1)', [LOCK]).catch(() => {})
    client.release()
  }
  return { query: async (text, values) => (await pool.query(text, values)).rows, close: () => pool.end() }
}

async function open() {
  const [schema, seed] = await Promise.all([file('schema.sql'), file('seed.sql')])
  const url = process.env.DATABASE_URL
  return url ? remote(url, schema, seed) : embedded(schema, seed)
}

export function database() {
  globalThis.kochiDb ??= open().catch(error => {
    globalThis.kochiDb = undefined
    throw error
  })
  return globalThis.kochiDb
}

export async function query(text, values) {
  return (await database()).query(text, values)
}
