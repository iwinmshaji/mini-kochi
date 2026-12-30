import photos from '@/data/photos.json'

export default function Photo({ id, name }) {
  const p = photos[id]
  if (!p) return null
  return (
    <figure className="photo">
      <img src={`/photos/${id}.webp`} width="576" height="300" alt={p.near ?? `${name} metro station`} decoding="async" />
      <figcaption>{p.near && <span>{p.near}</span>}<a href={p.page}>Photo: {p.by}, {p.licence}</a></figcaption>
    </figure>
  )
}
