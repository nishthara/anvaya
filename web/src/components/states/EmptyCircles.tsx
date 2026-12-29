import madhubanTree from '../../assets/madhubani-tree.png'

export function EmptyCircles() {
  return (
    <div style={{ textAlign: 'center', padding: '24px 0 16px' }}>
      <img
        src={madhubanTree}
        alt=""
        aria-hidden="true"
        style={{ width: '100%', maxWidth: 480, height: 'auto', display: 'block', margin: '0 auto', borderRadius: 8 }}
      />
      <p style={{ color: 'var(--soft-ink)', fontSize: '0.9rem', marginTop: 12 }}>Your circles will appear here.</p>
    </div>
  )
}
