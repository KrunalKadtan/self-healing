import { useEffect, useRef, useState } from 'react';

const RELOAD_STORAGE_KEY = 'lastReloadedFixId';
const ACTIVE_STATUSES = new Set(['waiting', 'working', 'verifying']);

const STATUS_LABELS = {
  waiting: 'Waiting',
  working: 'Working',
  verifying: 'Verifying',
  fixed: 'Fixed',
  not_fixed: 'Not Fixed',
};

export default function ReportStatusBar({ refreshToken }) {
  const [reports, setReports] = useState([]);
  const [undoing, setUndoing] = useState(false);
  const [actionError, setActionError] = useState('');

  const initializedRef = useRef(false);
  const prevStatusesRef = useRef(new Map());

  useEffect(() => {
    let cancelled = false;

    async function fetchReports() {
      try {
        const res = await fetch('/api/reports');
        if (!res.ok) return;
        const data = await res.json();
        const list = Array.isArray(data.reports) ? data.reports : [];
        if (cancelled) return;

        if (!initializedRef.current) {
          initializedRef.current = true;
          for (const r of list) {
            prevStatusesRef.current.set(r.id, r.status);
          }
          setReports(list);
          return;
        }

        let newlyFixedId = null;
        for (const r of list) {
          const prevStatus = prevStatusesRef.current.get(r.id);
          if (
            r.status === 'fixed' &&
            !r.reverted &&
            prevStatus !== 'fixed' &&
            (prevStatus === undefined || ACTIVE_STATUSES.has(prevStatus))
          ) {
            newlyFixedId = r.id;
          }
          prevStatusesRef.current.set(r.id, r.status);
        }

        setReports(list);

        if (newlyFixedId) {
          let lastReloaded = null;
          try {
            lastReloaded = sessionStorage.getItem(RELOAD_STORAGE_KEY);
          } catch {
            // Ignore sessionStorage access errors
          }
          if (lastReloaded !== newlyFixedId) {
            try {
              sessionStorage.setItem(RELOAD_STORAGE_KEY, newlyFixedId);
            } catch {
              // Ignore sessionStorage access errors
            }
            window.location.reload();
          }
        }
      } catch {
        // Ignore transient polling failures
      }
    }

    fetchReports();
    const timer = setInterval(fetchReports, 2000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [refreshToken]);

  const revertableReport = reports.find(
    (r) => r.status === 'fixed' && r.commitHash && !r.reverted
  );

  async function handleUndoLast() {
    setUndoing(true);
    setActionError('');
    try {
      const res = await fetch('/api/reports/undo-last', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to undo last fix.');
      }
      window.location.reload();
    } catch (err) {
      setActionError(err.message || 'Could not undo last fix.');
      setUndoing(false);
    }
  }

  if (reports.length === 0) {
    return null;
  }

  return (
    <section className="panel status-panel" aria-label="Self-healing report status">
      <div className="status-header">
        <h2>Self-Healing Agent Log</h2>
        {revertableReport && (
          <button
            type="button"
            className="btn-secondary"
            onClick={handleUndoLast}
            disabled={undoing}
          >
            {undoing ? 'Undoing...' : 'Undo Last Fix'}
          </button>
        )}
      </div>

      {actionError && <div className="error-banner">{actionError}</div>}

      <ul className="report-list">
        {reports.map((report) => {
          const badgeClass = report.reverted
            ? 'badge-reverted'
            : `badge-${report.status}`;
          const badgeText = report.reverted
            ? 'Reverted'
            : STATUS_LABELS[report.status] || report.status;

          return (
            <li key={report.id} className="report-item">
              <div className="report-item-top">
                <span className={`status-badge ${badgeClass}`}>{badgeText}</span>
                <span className="report-note">{report.note}</span>
              </div>
              {report.explanation && (
                <div className="report-explanation">{report.explanation}</div>
              )}
              {report.commitHash && (
                <div className="report-meta">
                  Commit: <code>{report.commitHash.slice(0, 7)}</code>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
