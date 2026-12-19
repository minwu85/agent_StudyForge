import { Leaf } from 'lucide-react'

/** The StudyForge mark: a leaf on a green-to-teal tile. Decorative; the name beside it is the label. */
export function BrandMark({ className = 'h-9 w-9' }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`flex shrink-0 items-center justify-center rounded-xl bg-linear-to-br from-leaf-500 to-teal-600 text-white shadow-sm ${className}`}
    >
      <Leaf className="h-1/2 w-1/2" />
    </span>
  )
}
