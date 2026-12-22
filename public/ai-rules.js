// A date is only filled in when the AI can quote where it found it, and the quote is really in the document.
const flat = (s) => String(s ?? '').toLowerCase().replace(/\s+/g, ' ').trim();
const realDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s;

export function checkedReading(result, text, typeIds) {
  const doc = flat(text);
  const date = (d) => {
    const value = String(d?.date ?? ''); const evidence = String(d?.evidence ?? '').trim();
    if (!realDate(value) || evidence.length < 4 || !doc.includes(flat(evidence))) return null;
    const [y] = value.split('-'); if (!evidence.includes(y) && !new RegExp(`\\b${y.slice(2)}\\b`).test(evidence)) return null;
    return { value, evidence: evidence.slice(0, 120) };
  };
  return { type: typeIds.includes(result?.type) ? result.type : null, issue: date(result?.issueDate), expiry: date(result?.expiryDate) };
}
