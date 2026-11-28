import { Pool } from 'pg'

const connectionString = process.env.DATABASE_URL
if (!connectionString) {
  console.error('DATABASE_URL is required, e.g. the Neon pooled connection string.')
  process.exit(1)
}

const needsSsl = /sslmode=require|neon\.tech/.test(connectionString)
const pool = new Pool({
  connectionString,
  ssl: needsSsl ? { rejectUnauthorized: false } : undefined,
})

try {
  const result = await pool.query('DELETE FROM runs')
  console.log(`Leaderboard cleared: deleted ${result.rowCount ?? 0} run(s).`)
} finally {
  await pool.end()
}
