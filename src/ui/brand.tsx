export function Brand({ compact = false }: { compact?: boolean }) {
  return <span className={compact ? 'brand compact' : 'brand'} dir="ltr" aria-label="For Engineers">
    <span className="brand-mark" aria-hidden="true"><i /><i /><i /><i /><i /></span>
    {!compact && <span className="brand-type">FOR<br />ENGINEERS<span>.</span></span>}
  </span>;
}
