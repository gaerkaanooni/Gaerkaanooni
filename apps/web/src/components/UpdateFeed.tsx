import type { PublicCaseUpdate } from '@pil/db'

const dateLabel = (d: Date) =>
  new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' })

export default function UpdateFeed({ updates }: { updates: PublicCaseUpdate[] }) {
  if (updates.length === 0)
    return <p className="muted">No updates yet. Each court step and each payment is reported here.</p>
  const newestFirst = [...updates].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
  return (
    <ul className="update-feed">
      {newestFirst.map((u) => (
        <li key={u.id}>
          <h3>{u.title}</h3>
          <time dateTime={new Date(u.createdAt).toISOString()}>{dateLabel(u.createdAt)}</time>
          <p>{u.body}</p>
        </li>
      ))}
    </ul>
  )
}
