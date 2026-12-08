import { FileCode2 } from 'lucide-react'

export default function EABuilder({ userId: _userId }: { userId: string }) {
  return (
    <main className="ea-builder ea-builder-redesign-shell">
      <header className="ea-builder-redesign-header">
        <div className="ea-builder-redesign-icon"><FileCode2 size={24} /></div>
        <div>
          <span>ALPHENTRA · WORKSPACE</span>
          <h1>EA Builder</h1>
          <p>A fresh workspace is being prepared.</p>
        </div>
      </header>
      <section className="ea-builder-redesign-empty" aria-label="EA Builder redesign workspace" />
    </main>
  )
}
