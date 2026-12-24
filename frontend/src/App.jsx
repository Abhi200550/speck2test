import {lazy, Suspense, useState} from 'react'
import Studio from './components/Studio'
import './studio.css'

const Dashboard = lazy(() => import('./components/Dashboard'))

export default function App() {
  const [lab,setLab] = useState(false)
  return <>
    <header className="specbar"><strong>Spec2Test</strong>
      <button aria-pressed={!lab} onClick={()=>setLab(false)}>Test planner</button>
      <button aria-pressed={lab} onClick={()=>setLab(true)}>API lab</button>
    </header>
    <div hidden={lab}><Studio /></div>
    {lab && <Suspense fallback={<p>Loading tools…</p>}>
      <p className="labnote">Optional backend tools may send data to external providers. Some legacy tools use demo responses. Use sample data only.</p>
      <Dashboard />
    </Suspense>}
  </>
}
