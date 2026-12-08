/**
 * A compact trust strip shown beside/above the contribution decision. Reduces
 * donor hesitation at the point of action by restating the platform's core
 * guarantees: the fee, the refund if the goal is missed, and the public ledger.
 */
export default function TrustStrip() {
  const items = [
    { icon: '₹', label: '5% comes out of your pledge, never on top' },
    { icon: '↺', label: 'Refunded in full if the goal is missed' },
    { icon: '▤', label: 'Every payment out is listed on the matter page' },
  ]
  return (
    <ul className="trust-strip" aria-label="How your pledge is protected">
      {items.map((it) => (
        <li key={it.label} className="trust-item">
          <span className="trust-icon" aria-hidden="true">
            {it.icon}
          </span>
          <span>{it.label}</span>
        </li>
      ))}
    </ul>
  )
}
