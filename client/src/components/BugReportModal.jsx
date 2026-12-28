import { useEffect, useRef, useState } from 'react';

export default function BugReportModal({ screenshotUrl, onClose, onSubmitted }) {
  const canvasRef = useRef(null);
  const baseImageRef = useRef(null);
  const isDrawingRef = useRef(false);

  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !screenshotUrl) return;

    const img = new Image();
    img.onload = () => {
      baseImageRef.current = img;
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0);
    };
    img.src = screenshotUrl;
  }, [screenshotUrl]);

  function getPoint(e) {
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  }

  function handlePointerDown(e) {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.setPointerCapture(e.pointerId);
    isDrawingRef.current = true;

    const ctx = canvas.getContext('2d');
    const { x, y } = getPoint(e);
    ctx.strokeStyle = '#e03131';
    ctx.lineWidth = Math.max(4, Math.round(canvas.width / 220));
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y);
  }

  function handlePointerMove(e) {
    if (!isDrawingRef.current) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const { x, y } = getPoint(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  }

  function handlePointerUp(e) {
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;
    const canvas = canvasRef.current;
    if (canvas && canvas.hasPointerCapture(e.pointerId)) {
      canvas.releasePointerCapture(e.pointerId);
    }
  }

  function handleClearDrawing() {
    const canvas = canvasRef.current;
    const img = baseImageRef.current;
    if (!canvas || !img) return;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    const trimmed = note.trim();
    if (!trimmed) {
      setError('Please describe what is wrong.');
      return;
    }

    setSubmitting(true);
    setError('');

    try {
      const annotatedPng = canvasRef.current.toDataURL('image/png');
      const res = await fetch('/api/reports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ note: trimmed, screenshot: annotatedPng }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to submit bug report.');
      }

      onSubmitted(data.report);
    } catch (err) {
      setError(err.message || 'Could not submit bug report.');
      setSubmitting(false);
    }
  }

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Report a bug">
      <div className="modal-card">
        <div className="modal-header">
          <h2>Report a Bug</h2>
          <button type="button" className="btn-secondary" onClick={onClose} disabled={submitting}>
            Close
          </button>
        </div>

        <p className="modal-hint">
          Draw on the screenshot to mark the problem, then add a short note.
        </p>

        <div className="canvas-wrap">
          <canvas
            ref={canvasRef}
            className="annotation-canvas"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
          />
        </div>

        <form onSubmit={handleSubmit} className="modal-form">
          <div className="modal-toolbar">
            <button
              type="button"
              className="btn-secondary"
              onClick={handleClearDrawing}
              disabled={submitting}
            >
              Clear Drawing
            </button>
          </div>

          <textarea
            rows={3}
            maxLength={500}
            placeholder="Describe the bug (e.g. Total does not multiply by quantity)..."
            value={note}
            onChange={(e) => setNote(e.target.value)}
            disabled={submitting}
            required
          />

          {error && <div className="error-banner">{error}</div>}

          <div className="modal-actions">
            <button type="button" className="btn-secondary" onClick={onClose} disabled={submitting}>
              Cancel
            </button>
            <button type="submit" className="btn" disabled={submitting}>
              {submitting ? 'Sending...' : 'Send to Agent'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
