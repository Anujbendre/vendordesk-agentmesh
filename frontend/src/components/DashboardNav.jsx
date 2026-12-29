// Keep the dashboard's four main views and their labels in one list.
const DASHBOARD_VIEWS = [
  { id: 'run', number: '01', label: 'Run Procurement' },
  { id: 'analysis', number: '02', label: 'Quote & AI/ML Analysis' },
  { id: 'purchase-order', number: '03', label: 'PO Draft & Approval' },
  { id: 'agents', number: '04', label: 'Agent Mesh & Logs' },
]

// Render the clickable navigation tabs for each dashboard view.
export default function DashboardNav({ activeView, onSelect }) {
  return (
    <nav className="dashboard-nav" aria-label="Dashboard views">
      {DASHBOARD_VIEWS.map((view) => (
        <button
          className={`dashboard-nav-tab ${activeView === view.id ? 'is-active' : ''}`}
          type="button"
          key={view.id}
          aria-current={activeView === view.id ? 'page' : undefined}
          onClick={() => onSelect(view.id)}
        >
          <span className="nav-number">{view.number}</span>
          <span>{view.label}</span>
        </button>
      ))}
    </nav>
  )
}
