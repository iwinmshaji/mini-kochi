export default function Clock({ state }) {
  const { count, first, trouble } = state
  const trains = trouble ? 'No train times. Retrying.'
    : count ? `${count} train${count > 1 ? 's' : ''} by timetable`
      : first ? `First train ${first}` : 'No trains now'
  return (
    <section className="clock card" data-block aria-label="Time in Kochi">
      <strong>{state.clock}</strong>
      <p><span>{state.weekday} in Kochi</span><span className="count">{trains}</span></p>
    </section>
  )
}
