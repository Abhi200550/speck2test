import {useEffect, useState} from 'react'
import {plan, csv} from '../lib/planner'

const key = 'spec2test.manual.v1'
const sample = 'Password must contain between 8 and 24 characters\nA valid email is required\nDisplay a confirmation after registration'
const states = ['Pending','Passed','Failed','Blocked']

function load() {
  try {
    const data = JSON.parse(localStorage.getItem(key))
    if (Array.isArray(data) && data.length && data.every(s=>s?.groups?.every(g=>Array.isArray(g.cases)))) return data
  } catch { /* Private browsing may disable storage. */ }
  return [{name:'Account registration',source:sample,groups:plan(sample)}]
}

function download(suite) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob(['\uFEFF',csv(suite)], {type:'text/csv;charset=utf-8'}))
  a.download = 'Spec2Test.csv'
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}

export default function Studio() {
  const [suites,setSuites] = useState(load)
  const [index,select] = useState(0)
  const [name,setName] = useState('')
  const [source,setSource] = useState('')
  const [filter,setFilter] = useState('All')
  const [error,warn] = useState('')
  const [saved,save] = useState(false)
  const suite = suites[index]
  const all = suite.groups.flatMap(g=>g.cases)
  const done = all.filter(c=>c.result!=='Pending').length
  useEffect(()=>{
    try { localStorage.setItem(key,JSON.stringify(suites)); save(true) }
    catch { save(false) }
  },[suites])

  function create(e) {
    e.preventDefault()
    if (!name.trim()) return warn('Give the suite a name.')
    try {
      const next = {name:name.trim(),source,groups:plan(source)}
      setSuites([next,...suites])
      select(0); setFilter('All'); warn(''); setName(''); setSource('')
    } catch (err) { warn(err.message) }
  }
  function edit(i,j,patch) {
    setSuites(prev=>{
      const copy = [...prev]
      copy[index] = structuredClone(prev[index])
      Object.assign(copy[index].groups[i].cases[j],patch)
      return copy
    })
  }
  return <main className="studio">
    <div className="sp-row"><h1>Test planner</h1><small role="status">{saved?'Saved in this browser':'Session only · Export before closing'}</small></div>
    <div className="sp-grid">
      <aside>
        <label>Saved suites<select value={index} onChange={e=>{select(+e.target.value);setFilter('All')}}>
          {suites.map((s,i)=><option key={i} value={i}>{s.name} · {suites.length-i}</option>)}
        </select></label>
        <form onSubmit={create}>
          <h2>New suite</h2>
          <label>Suite name<input value={name} maxLength={90} onChange={e=>setName(e.target.value)} placeholder="Checkout" /></label>
          <label>Requirements<textarea rows={7} maxLength={12000} value={source} onChange={e=>setSource(e.target.value)} placeholder="Allow at most 4 items" /></label>
          <small>One rule per line, up to 50. Review generated checks before testing.</small>
          {error && <p role="alert">{error}</p>}
          <button>Generate cases</button>
        </form>
      </aside>
      <section key={index+'-'+suites.length}>
        <div className="sp-row"><h2>{suite.name}</h2><button onClick={()=>download(suite)}>Export CSV</button></div>
        <div className="sp-row"><span>{done} of {all.length} reviewed · {all.filter(c=>c.result==='Failed').length} failed</span>
          <select aria-label="Filter by result" value={filter} onChange={e=>setFilter(e.target.value)}>
            {['All',...states].map(s=><option key={s}>{s}</option>)}
          </select>
        </div>
        <progress value={done} max={all.length} />
        {filter!=='All' && !all.some(c=>c.result===filter) && <p>No cases match this filter.</p>}
        {suite.groups.map((g,i)=>{
          const visible = c=>filter==='All'||filter===c.result
          return g.cases.some(visible) && <article key={g.id}>
            <h3><b>{g.id}</b> {g.text}</h3>
            {g.cases.map((c,j)=>visible(c) && <details key={j}>
              <summary><span data-state={c.result}>{c.result}</span>{c.step}</summary>
              <label>Expected result<input value={c.expected} onChange={e=>edit(i,j,{expected:e.target.value})}/></label>
              <label>Manual result<select value={c.result} onChange={e=>edit(i,j,{result:e.target.value})}>{states.map(s=><option key={s}>{s}</option>)}</select></label>
              <label>Notes<textarea value={c.notes} onChange={e=>edit(i,j,{notes:e.target.value})}/></label>
            </details>)}
          </article>
        })}
      </section>
    </div>
  </main>
}
