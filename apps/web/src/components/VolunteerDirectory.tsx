import type { VolunteerRow } from '@pil/db'

function words(value: string): string {
  const lower = value.replace(/_/g, ' ').toLowerCase()
  return lower.charAt(0).toUpperCase() + lower.slice(1)
}

export default function VolunteerDirectory({ volunteers }: { volunteers: VolunteerRow[] }) {
  if (volunteers.length === 0) {
    return <p className="docs-empty">No volunteers yet. Approved lawyers appear here.</p>
  }
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Name</th>
            <th>Role</th>
            <th>Availability</th>
            <th>Region</th>
            <th>Load</th>
            <th>Hours</th>
          </tr>
        </thead>
        <tbody>
          {volunteers.map((v) => (
            <tr key={v.volunteerId}>
              <td>
                <strong>{v.name}</strong>
              </td>
              <td>{words(v.role)}</td>
              <td>{words(v.availability)}</td>
              <td>{v.region ?? 'Any region'}</td>
              <td>{`${v.activeAssignments} / ${v.capacityLimit} active`}</td>
              <td>{`${v.hoursContributed} hrs`}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
