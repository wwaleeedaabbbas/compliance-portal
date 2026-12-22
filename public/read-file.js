// Reads PDF, Word and text files in the browser. The file itself is never uploaded.
const PDFJS = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.4.168/pdf.min.mjs';
const PDFJS_WORKER = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.4.168/pdf.worker.min.mjs';
const MAMMOTH = 'https://cdnjs.cloudflare.com/ajax/libs/mammoth/1.6.0/mammoth.browser.min.js';
export const MAX_FILE_MB = 4;

function loadScript(src) {
  return new Promise((ok, bad) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => bad(new Error('script')); document.head.append(s); });
}

export async function readFileText(file) {
  if (file.size > MAX_FILE_MB * 1024 * 1024) throw new Error(`Files must be ${MAX_FILE_MB} MB or less.`);
  const name = file.name.toLowerCase();
  if (/\.(txt|md|markdown|csv)$/.test(name) || file.type.startsWith('text/')) return await file.text();
  if (name.endsWith('.pdf')) {
    const pdfjs = await import(PDFJS); pdfjs.GlobalWorkerOptions.workerSrc = PDFJS_WORKER;
    const pdf = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise; const out = [];
    for (let i = 1; i <= Math.min(pdf.numPages, 60); i++) {
      const page = await pdf.getPage(i); const tc = await page.getTextContent(); let line = '', lastY = null;
      for (const it of tc.items) { const y = it.transform?.[5]; if (lastY !== null && Math.abs(y - lastY) > 4) { out.push(line); line = ''; } line += it.str; lastY = y; }
      out.push(line, '');
    }
    const text = out.join('\n').replace(/\n{3,}/g, '\n\n').trim();
    if (text.length < 40) throw new Error('No readable text found in this PDF (it may be a scanned image).');
    return text;
  }
  if (name.endsWith('.docx')) {
    if (!window.mammoth) await loadScript(MAMMOTH);
    const r = await window.mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() }); return r.value;
  }
  throw new Error('Use a .txt, .md, .pdf or .docx file.');
}
