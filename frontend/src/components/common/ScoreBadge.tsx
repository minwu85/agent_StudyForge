import { BAND_PILL, scoreBand } from '../../lib/format'

/** A percentage in a coloured pill. The number is always shown, so colour is never the only signal. */
export function ScoreBadge({ percentage }: { percentage: number }) {
  return (
    <span
      className={`inline-block rounded-full border px-2.5 py-0.5 text-xs font-semibold ${BAND_PILL[scoreBand(percentage)]}`}
    >
      {percentage}%
    </span>
  )
}
