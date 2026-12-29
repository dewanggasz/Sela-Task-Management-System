import React from "react"

/**
 * Sela official SVG brand mark & wordmark.
 * Variants:
 *  - "dark-bg": Cream (#F7F5EF) + Sage (#A7C4B2) symbol & Cream wordmark on Forest Green (#1F4D3A)
 *  - "light-bg": Forest Green (#1F4D3A) symbol & wordmark on Warm Cream (#F7F5EF) / White
 */
export function SelaWordmark({ variant = "light-bg", className = "h-7 w-auto" }) {
  const topFill = variant === "dark-bg" ? "#F7F5EF" : "#1F4D3A"
  const bottomFill = variant === "dark-bg" ? "#A7C4B2" : "#1F4D3A"
  const strokeColor = variant === "dark-bg" ? "#F7F5EF" : "#1F4D3A"

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 320 100"
      className={className}
      role="img"
      aria-label="Sela"
    >
      <path
        fill={topFill}
        d="M8 44C8 24 24 8 44 8H80C86.6 8 92 13.4 92 20C92 26.6 86.6 32 80 32H52C40 32 36 56 20 56C13.4 56 8 50.6 8 44Z"
      />
      <path
        fill={bottomFill}
        d="M92 56C92 76 76 92 56 92H20C13.4 92 8 86.6 8 80C8 73.4 13.4 68 20 68H48C60 68 64 44 80 44C86.6 44 92 49.4 92 56Z"
      />
      <g transform="translate(116 22) scale(1.2)">
        <g
          fill="none"
          stroke={strokeColor}
          strokeWidth="8.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M27 9C24 5.5 20 4 15 4C8 4 3 8 3 14C3 20 8 22 15 23.5C23 25.5 28 28 28 34C28 40 22 44 15 44C10 44 5 42 2 38.5" />
          <path d="M43 24H82C82 12.9 73.3 4 62.5 4S43 12.9 43 24S51.7 44 63 44C70 44 75 41.5 79 37" />
          <path d="M99 -14V44" />
          <circle cx="135" cy="24" r="20" />
          <path d="M155 4V44" />
        </g>
      </g>
    </svg>
  )
}

export function SelaIcon({ className = "w-8 h-8" }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 1024 1024"
      className={className}
      role="img"
      aria-label="Sela"
    >
      <rect width="1024" height="1024" rx="230" fill="#1F4D3A" />
      <g transform="translate(162 162) scale(7)">
        <path
          fill="#F7F5EF"
          d="M8 44C8 24 24 8 44 8H80C86.6 8 92 13.4 92 20C92 26.6 86.6 32 80 32H52C40 32 36 56 20 56C13.4 56 8 50.6 8 44Z"
        />
        <path
          fill="#A7C4B2"
          d="M92 56C92 76 76 92 56 92H20C13.4 92 8 86.6 8 80C8 73.4 13.4 68 20 68H48C60 68 64 44 80 44C86.6 44 92 49.4 92 56Z"
        />
      </g>
    </svg>
  )
}
