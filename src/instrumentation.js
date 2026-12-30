export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return
  const { database } = await import('./server/db.js')
  database().catch(error => console.error('database:', error.message))
}
