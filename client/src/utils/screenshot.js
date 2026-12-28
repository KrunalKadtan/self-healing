import html2canvas from 'html2canvas';

/**
 * Capture the current page DOM as a PNG data URL before opening any modal.
 */
export async function capturePageScreenshot() {
  const canvas = await html2canvas(document.body, {
    useCORS: true,
    logging: false,
    backgroundColor: '#f5f6f8',
    scale: Math.min(window.devicePixelRatio || 1, 2),
  });
  return canvas.toDataURL('image/png');
}
