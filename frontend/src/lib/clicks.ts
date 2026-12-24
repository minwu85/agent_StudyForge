/**
 * True for the second and later clicks of a double click. When a question appears where the button that opened it
 * was, the second click lands on whichever answer is there: "Yes" would do the thing unasked, "Keep it" would shut the
 * question at once. Both ignore it. A keyboard press counts as 0 clicks, so it is never a repeat.
 */
export const isRepeatClick = (event: { detail: number }) => event.detail > 1
