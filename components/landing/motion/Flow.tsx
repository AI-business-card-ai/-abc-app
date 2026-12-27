/** The words of the story, drifting behind it. Decoration: the same words are said in the text. */
const WORDS = ['Scan', 'Connect', 'Context', 'Follow up', 'CRM', 'Close']

export default function Flow({ rows = 1, className = '' }: { rows?: number; className?: string }) {
  return (
    <div className={`flow ${className}`} data-loop="off" aria-hidden="true">
      {Array.from({ length: rows }, (_, row) => (
        <div key={row} className="flow-row">
          {/* Twice the same, so the end of one is the start of the other. */}
          {[0, 1].map((half) => <span key={half}>{WORDS.map((_, i) => <i key={i}>{WORDS[(i + row * 2) % WORDS.length]}</i>)}</span>)}
        </div>
      ))}
    </div>
  )
}
