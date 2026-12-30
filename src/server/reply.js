export const json = (body, { status = 200, cache = 'no-store' } = {}) =>
  Response.json(body, { status, headers: { 'Cache-Control': cache } })

export const guard = handler => async (...args) => {
  try {
    return await handler(...args)
  } catch (error) {
    console.error(error)
    return json({ error: 'The server could not answer. Please try again.' }, { status: 500 })
  }
}
