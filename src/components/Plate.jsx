export default function Plate({ ml, hi, en, as: Tag = 'div' }) {
  return (
    <Tag className="plate">
      <span className="ml" lang="ml">{ml}</span>{' '}
      <span className="hi" lang="hi">{hi}</span>{' '}
      <span className="en">{en}</span>
    </Tag>
  )
}
