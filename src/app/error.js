'use client'

export default function ErrorPage({ reset }) {
  return (
    <main className="sheet">
      <h1>Mini Kochi could not open</h1>
      <p>The server did not answer. Your connection may be slow, or the database may be starting.</p>
      <button type="button" className="big" onClick={reset}>Try again</button>
    </main>
  )
}
