import { useEffect, useRef, useState, createContext, useContext, type ReactNode } from 'react'
import {
  Activity,
  Atom,
  BookOpen,
  BrainCircuit,
  ChartNoAxesCombined,
  Check,
  ChevronDown,
  CircleHelp,
  Clock3,
  FileText,
  Flag,
  Globe2,
  GraduationCap,
  History,
  Landmark,
  Leaf,
  Lightbulb,
  Mountain,
  Newspaper,
  ShieldCheck,
  Sparkles,
  Target,
  Trophy,
  X,
  type LucideIcon,
} from 'lucide-react'

const icons: Record<string, LucideIcon> = {
  newspaper: Newspaper,
  landmark: Landmark,
  history: History,
  globe: Globe2,
  chart: ChartNoAxesCombined,
  atom: Atom,
  leaf: Leaf,
  brain: BrainCircuit,
  book: BookOpen,
  target: Target,
  trophy: Trophy,
  clock: Clock3,
  flag: Flag,
  activity: Activity,
}
export function SubjectIcon({
  name,
  color = 'blue',
  size = 22,
}: {
  name: string
  color?: string
  size?: number
}) {
  const Icon = icons[name] || BookOpen
  return (
    <span className={`subject-icon tone-${color}`}>
      <Icon size={size} strokeWidth={1.65} />
    </span>
  )
}
export function Brand({ light = false }: { light?: boolean }) {
  return (
    <span className={`brand ${light ? 'brand-light' : ''}`} aria-label="Achivers Academy">
      <span className="brand-mark">
        <Mountain size={27} strokeWidth={1.5} />
      </span>
      <span>
        <strong>
          Achivers<span className="brand-period">.</span>
        </strong>
        <small>ACADEMY</small>
      </span>
    </span>
  )
}
export function Badge({ children, tone = 'neutral' }: { children: ReactNode; tone?: string }) {
  return <span className={`badge badge-${tone}`}>{children}</span>
}
export function Progress({
  value,
  color,
  label = 'Progress',
}: {
  value: number
  color?: string
  label?: string
}) {
  const percent = Math.max(0, Math.min(Number.isFinite(value) ? value : 0, 100))
  return (
    <div
      className="progress-track"
      role="progressbar"
      aria-valuenow={percent}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label}
    >
      <span style={{ width: `${percent}%`, background: color }} />
    </div>
  )
}
export function PageTitle({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow: string
  title: string
  description?: string
  action?: ReactNode
}) {
  return (
    <div className="page-heading">
      <div>
        <span className="eyebrow">{eyebrow}</span>
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {action && <div className="heading-action">{action}</div>}
    </div>
  )
}
export function EmptyState({
  title,
  description,
  action,
}: {
  title: string
  description: string
  action?: ReactNode
}) {
  return (
    <div className="empty-state">
      <span className="empty-icon">
        <BookOpen size={30} strokeWidth={1.5} />
      </span>
      <h3>{title}</h3>
      <p>{description}</p>
      {action}
    </div>
  )
}
export function Select({ children, ...props }: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <span className="select-wrap">
      <select {...props}>{children}</select>
      <ChevronDown size={15} aria-hidden="true" />
    </span>
  )
}

export function Modal({
  title,
  description,
  children,
  onClose,
  wide = false,
}: {
  title: string
  description?: string
  children: ReactNode
  onClose: () => void
  wide?: boolean
}) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const closeRef = useRef(onClose)
  closeRef.current = onClose
  useEffect(() => {
    const dialog = dialogRef.current!
    dialog.showModal()
    const onCancel = (event: Event) => {
      event.preventDefault()
      closeRef.current()
    }
    dialog.addEventListener('cancel', onCancel)
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      dialog.removeEventListener('cancel', onCancel)
      dialog.close()
      document.body.style.overflow = previous
    }
  }, [])
  return (
    <dialog
      ref={dialogRef}
      className={`modal ${wide ? 'modal-wide' : ''}`}
      aria-labelledby="modal-title"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div className="modal-inner">
        <button className="icon-button modal-close" onClick={onClose} aria-label="Close dialog">
          <X size={20} />
        </button>
        <span className="eyebrow">ACHIVERS ACADEMY</span>
        <h2 id="modal-title">{title}</h2>
        {description && <p className="modal-description">{description}</p>}
        {children}
      </div>
    </dialog>
  )
}

const ToastContext = createContext<(message: string) => void>(() => {})
export function ToastProvider({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState('')
  useEffect(() => {
    if (!message) return
    const timeout = setTimeout(() => setMessage(''), 4200)
    return () => clearTimeout(timeout)
  }, [message])
  return (
    <ToastContext.Provider value={setMessage}>
      {children}
      {message && (
        <div className="toast" role="status">
          <span>
            <Check size={17} />
          </span>
          {message}
          <button aria-label="Dismiss notification" onClick={() => setMessage('')}>
            <X size={16} />
          </button>
        </div>
      )}
    </ToastContext.Provider>
  )
}
export const useToast = () => useContext(ToastContext)

export function HelpContent() {
  return (
    <div className="help-content">
      <div>
        <CircleHelp />
        <h3>Need a hand with your preparation?</h3>
        <p>
          Your teacher can help with enrollment, subscription renewals, account access, and
          questions about the syllabus.
        </p>
      </div>
      <div className="notice">
        <ShieldCheck size={20} />
        <p>
          Payments are verified directly by your teacher. You do not need to enter any payment
          details on this website.
        </p>
      </div>
      <p className="muted">
        Contact the teacher who provided your sign-in details for account support. Online support
        messaging is not part of this release.
      </p>
    </div>
  )
}

export function MountainArt() {
  return (
    <svg className="mountain-art" viewBox="0 0 390 260" fill="none" aria-hidden="true">
      <circle cx="222" cy="97" r="67" stroke="#d9b878" strokeOpacity=".24" />
      <circle cx="222" cy="97" r="48" stroke="#d9b878" strokeOpacity=".18" />
      <circle cx="222" cy="97" r="26" fill="#d9b878" fillOpacity=".13" />
      <path
        d="m45 231 94-120 47 59 60-89 110 150"
        fill="#234662"
        stroke="#b7c6d3"
        strokeOpacity=".35"
        strokeWidth="1.2"
      />
      <path
        d="m95 231 93-118 87 118"
        fill="#1b3d57"
        stroke="#b7c6d3"
        strokeOpacity=".35"
        strokeWidth="1.2"
      />
      <path
        d="m144 151 17 11 27-49 20 48 13-7m-105-14 23-29 24 30m62-29 21-31 30 45"
        stroke="#dbbd86"
        strokeOpacity=".55"
        strokeWidth="1.2"
      />
      <path d="M27 232h338M62 243h267" stroke="#b7c6d3" strokeOpacity=".2" />
      <path
        d="m84 84 3 7 7 3-7 3-3 7-3-7-7-3 7-3 3-7Zm236 59 2 5 5 2-5 2-2 5-2-5-5-2 5-2 2-5Z"
        fill="#dfc48e"
        fillOpacity=".7"
      />
      <path d="M312 58h8m-4-4v8" stroke="#dfc48e" strokeOpacity=".6" />
      <circle cx="122" cy="57" r="2" fill="#dfc48e" fillOpacity=".7" />
    </svg>
  )
}

export function Rules({
  questionCount = 100,
  durationMinutes = 60,
}: {
  questionCount?: number
  durationMinutes?: number
}) {
  return (
    <div className="rules-grid">
      {[
        { Icon: FileText, value: String(questionCount), label: 'Questions per test' },
        { Icon: Clock3, value: `${durationMinutes} min`, label: 'Time limit' },
        { Icon: Check, value: '+1 mark', label: 'Correct answer' },
        { Icon: Flag, value: '−0.25', label: 'Incorrect answer' },
      ].map(({ Icon, value, label }) => (
        <div key={label}>
          <Icon size={20} />
          <strong>{value}</strong>
          <span>{label}</span>
        </div>
      ))}
    </div>
  )
}

export const DecorativeIcons = { Sparkles, Lightbulb, GraduationCap }
