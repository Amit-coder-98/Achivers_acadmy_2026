import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'

export function ProgressRing({
  value,
  label,
  children,
  size = 116,
}: {
  value: number
  label: string
  children?: ReactNode
  size?: number
}) {
  const percent = Math.max(0, Math.min(100, Number.isFinite(value) ? value : 0))
  return (
    <div
      className="visual-ring"
      style={{ width: size, height: size }}
      role="img"
      aria-label={label}
    >
      <svg viewBox="0 0 120 120" aria-hidden="true">
        <circle className="ring-track" cx="60" cy="60" r="51" />
        <circle
          className="ring-value"
          cx="60"
          cy="60"
          r="51"
          pathLength="100"
          strokeDasharray={`${percent} 100`}
          transform="rotate(-90 60 60)"
          style={{ opacity: percent > 0 ? 1 : 0 }}
        />
      </svg>
      <div>{children}</div>
    </div>
  )
}

export function MetricCard({
  icon: Icon,
  label,
  value,
  tone = 'blue',
  detail,
}: {
  icon: LucideIcon
  label: string
  value: ReactNode
  tone?: string
  detail?: ReactNode
}) {
  return (
    <div className={`metric-card metric-${tone}`}>
      <span className={`metric-icon tone-${tone}`}>
        <Icon size={21} strokeWidth={1.8} />
      </span>
      <span className="metric-label">{label}</span>
      <strong className="metric-value">{value}</strong>
      {detail && <span className="metric-detail">{detail}</span>}
    </div>
  )
}

export function SectionHeading({
  title,
  meta,
  action,
}: {
  title: string
  meta?: ReactNode
  action?: ReactNode
}) {
  return (
    <div className="visual-section-heading">
      <div>
        <h2>{title}</h2>
        {meta && <span>{meta}</span>}
      </div>
      {action}
    </div>
  )
}

export function StudyIllustration() {
  return (
    <svg className="study-illustration" viewBox="0 0 420 290" fill="none" aria-hidden="true">
      <circle cx="224" cy="145" r="117" fill="#ffffff" fillOpacity=".06" />
      <circle cx="224" cy="145" r="90" stroke="#ffffff" strokeOpacity=".1" strokeDasharray="5 8" />
      <path
        d="M60 240H373"
        stroke="#90A6BB"
        strokeOpacity=".4"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <rect x="105" y="214" width="168" height="25" rx="5" fill="#EBC580" />
      <path d="M122 220H259V233H122" fill="#FFF7E4" />
      <path d="M127 226H251" stroke="#E3D6BD" strokeWidth="2" />
      <rect x="128" y="192" width="160" height="23" rx="4" fill="#7199B8" />
      <path d="M139 198H275V209H139" fill="#E2ECF6" />
      <rect x="154" y="96" width="131" height="97" rx="9" fill="#DDE8F2" />
      <rect x="163" y="105" width="113" height="77" rx="4" fill="#FBFDFF" />
      <rect x="174" y="117" width="34" height="6" rx="3" fill="#ADC2D6" />
      <path
        d="M178 166V151M195 166V143M212 166V148M229 166V134M246 166V127"
        stroke="#426E98"
        strokeWidth="9"
        strokeLinecap="round"
      />
      <rect
        x="90"
        y="123"
        width="82"
        height="56"
        rx="9"
        transform="rotate(-10 90 123)"
        fill="#F9DC9D"
      />
      <circle cx="116" cy="145" r="12" fill="#FFF2CF" />
      <path
        d="m111 145 4 4 7-9"
        stroke="#9A722A"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="m139 138 16-3m-15 11 12-2" stroke="#AC8546" strokeWidth="3" strokeLinecap="round" />
      <circle cx="294" cy="77" r="30" fill="#416181" />
      <circle cx="294" cy="77" r="23" fill="#F7FBFF" />
      <path d="M294 63V78L305 84" stroke="#24445F" strokeWidth="3" strokeLinecap="round" />
      <path
        d="M328 212V168m0 32c-25 0-28-24-28-24 26 0 28 24 28 24Zm0-16c0-27 23-37 23-37 1 27-23 37-23 37Z"
        stroke="#8FBBA8"
        strokeWidth="4"
        strokeLinejoin="round"
      />
      <path d="M310 210H346L341 239H315L310 210Z" fill="#D7E4ED" />
      <path d="m72 85 4-10 4 10 10 4-10 4-4 10-4-10-10-4 10-4Z" fill="#EAC684" />
      <circle cx="343" cy="117" r="4" fill="#EAC684" />
      <circle cx="122" cy="66" r="4" fill="#92AFCA" />
      <path d="m243 48 3-8 3 8 8 3-8 3-3 8-3-8-8-3 8-3Z" fill="#FFFFFF" fillOpacity=".6" />
    </svg>
  )
}
