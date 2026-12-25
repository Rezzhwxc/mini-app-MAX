type Props = {
  employeeId: string;
  onLogout: () => void;
  loggingOut?: boolean;
};

export default function SessionHeader({ employeeId, onLogout, loggingOut = false }: Props) {
  return (
    <div className="page-session">
      <span className="page-session-id">ID: {employeeId}</span>
      <button
        type="button"
        className="page-session-logout"
        aria-label="Выйти"
        title="Выйти"
        disabled={loggingOut}
        onClick={onLogout}
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
          <polyline points="16 17 21 12 16 7" />
          <line x1="21" y1="12" x2="9" y2="12" />
        </svg>
      </button>
    </div>
  );
}
