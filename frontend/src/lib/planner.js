export function plan(source) {
  if (source.length > 12000) throw Error('Use 12,000 characters or fewer.')
  const lines = [...new Set(source.split(/\r?\n/).map(s => s.trim()).filter(Boolean))]
  if (!lines.length || lines.length > 50) throw Error('Enter 1 to 50 unique requirements.')
  return lines.map((text, i) => {
    const cases = []
    const add = (step, expected) => cases.push({step, expected, result:'Pending', notes:''})
    const range = text.match(/\bbetween (\d+) and (\d+) (characters?|digits?|items?|files?|tickets?|guests?|seats?)\b/i)
    const limit = text.match(/\b(at least|at most|up to|exactly) (\d+) (characters?|digits?|items?|files?|tickets?|guests?|seats?)\b/i)
    if (range || limit) {
      const kind = range ? 'range' : limit[1].toLowerCase()
      const unit = (range || limit)[3]
      const low = range ? +range[1] : ['exactly','at least'].includes(kind) ? +limit[2] : null
      const high = range ? +range[2] : kind === 'at least' ? null : +limit[2]
      if ((low !== null && high !== null && low > high) || Math.max(low,high) >= Number.MAX_SAFE_INTEGER)
        throw Error('Check the numeric limits on requirement ' + (i + 1))
      const values = new Set()
      if (low !== null) [low-1,low,low+1].forEach(n => values.add(n))
      if (high !== null) [high-1,high,high+1].forEach(n => values.add(n))
      for (const n of [...values].filter(n=>n>=0).sort((a,b)=>a-b))
        add('Set count to ' + n + ' (' + unit + ')',
          (low === null || n>=low) && (high === null || n<=high) ? 'Accept this count' : 'Reject this count')
    }
    if (/\be-?mail\b/i.test(text) && /\b(valid|format)\b/i.test(text)) {
      add('Enter qa@example.org','Accept the email format')
      add('Enter qa.example.org','Show an email format error')
    }
    if (/\b(required|mandatory)\b/i.test(text) && !/\b(not|optional|never)\b/i.test(text)) {
      add('Leave the field empty and submit','Show a required field error')
      if (cases.length === 1) add('Supply a valid value and submit','Accept the field')
    }
    if (!cases.length) add('Review and exercise this requirement','Define the expected result before testing')
    return {id:'R'+(i+1),text,cases}
  })
}

export function csv(suite) {
  const quote = value => {
    const s = String(value)
    return '"' + (/^\s*[=+@-]/.test(s) ? "'" : '') + s.replace(/"/g,'""') + '"'
  }
  const rows = [['Suite','ID','Requirement','Action','Expected','Result','Notes']]
  for (const group of suite.groups) group.cases.forEach((c,i) =>
    rows.push([suite.name,group.id+'-'+(i+1),group.text,c.step,c.expected,c.result,c.notes]))
  return rows.map(row => row.map(quote).join(',')).join('\r\n')
}
