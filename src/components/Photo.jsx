import photos from '@/data/photos.json'

export default function Photo({ id, name }) {
  const p = photos[id]
  if (!p) return null
  return (
    <figure className="photo">
      <img src={`/photos/${id}.webp`} width="576" height="300" alt={p.near ?? `${name} metro station`} decoding="async" />
      <figcaption>{p.near && <span className="near">{p.near}</span>}<span className="by"><a href={p.page}>Photo: {p.by}</a>, <a href={p.terms}>{p.licence}</a></span></figcaption>
    </figure>
  )
}
