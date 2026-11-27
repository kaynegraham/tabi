import { useId } from 'react'

export default function Logo({ size = 36 }: { size?: number }) {
  const id = useId()
  return (
    <svg width={size} height={size} viewBox="0 0 512 512" aria-hidden data-logo>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f0473a" />
          <stop offset="1" stopColor="#ff7a56" />
        </linearGradient>
      </defs>
      <rect width="512" height="512" rx="120" fill="#13151a" />
      <circle cx="256" cy="256" r="150" fill={`url(#${id})`} />
      <path d="M196 216h120M256 216v110" stroke="#13151a" strokeWidth="34" strokeLinecap="round" fill="none" />
    </svg>
  )
}
