export function formatDate(value: string | number, short = false) {
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    ...(short ? {} : { year: 'numeric' }),
    timeZone: 'Asia/Kolkata',
  }).format(new Date(value))
}

export function clock(seconds: number) {
  const safe = Math.max(0, Math.floor(seconds))
  return `${String(Math.floor(safe / 60)).padStart(2, '0')}:${String(safe % 60).padStart(2, '0')}`
}

export function today() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date())
}
export function futureDate(days: number) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(Date.now() + days * 86400000))
}

export function scoreAnswers(correct: number, incorrect: number, total: number) {
  const attempted = correct + incorrect
  return {
    score: correct - 0.25 * incorrect,
    accuracy: attempted ? Math.round((correct / attempted) * 1000) / 10 : 0,
    skipped: total - attempted,
  }
}

export function downloadCsv(filename: string, rows: (string | number)[][]) {
  const escape = (value: string | number) => {
    const raw = String(value)
    const safe = /^[\s]*[=+@\-\t\r]/.test(raw) && typeof value !== 'number' ? `'${raw}` : raw
    return `"${safe.replaceAll('"', '""')}"`
  }
  const blob = new Blob(['\uFEFF' + rows.map((row) => row.map(escape).join(',')).join('\r\n')], {
    type: 'text/csv;charset=utf-8;',
  })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
