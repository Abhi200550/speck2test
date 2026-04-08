import React from 'react'
import Dashboard from './components/Dashboard'

function App() {
  return (
    <div className="min-h-screen bg-slate-50 font-sans">
      <header className="bg-white border-b shadow-sm sticky top-0 z-10">
        <div className="container mx-auto px-6 h-16 flex items-center justify-between">
          <div className="font-bold text-xl tracking-tight text-blue-700">TestOps Platform</div>
          <div className="text-sm text-slate-500">v1.0-alpha</div>
        </div>
      </header>
      <main className="py-6">
        <Dashboard />
      </main>
    </div>
  )
}

export default App
