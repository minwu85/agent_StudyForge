import { afterEach, describe, expect, it, vi } from 'vitest'
import type { QuizHistoryItem } from '../types/Dashboard'
import { csvCell, downloadTextFile, historyToCsv } from './csv'

const quiz = (overrides: Partial<QuizHistoryItem> = {}): QuizHistoryItem => ({
  id: 9, title: null, display_title: 'Databases', archived: false, topic: 'Databases', difficulty: 'easy', week_ids: null, question_count: 10, time_limit_minutes: null,
  status: 'completed', correct_count: 8, score_percentage: 80, started_at: '2026-12-01T10:00:00Z',
  completed_at: '2026-12-01T10:12:00Z', time_taken_seconds: 720, ...overrides,
})

afterEach(() => vi.restoreAllMocks())

describe('csvCell', () => {
  it('leaves plain text and numbers alone, and makes null empty', () => {
    expect(csvCell('Databases')).toBe('Databases')
    expect(csvCell(80)).toBe('80')
    expect(csvCell(0)).toBe('0')
    expect(csvCell(null)).toBe('')
  })

  it('wraps cells with commas, quotes or line breaks, doubling the quotes', () => {
    expect(csvCell('a,b')).toBe('"a,b"')
    expect(csvCell('say "hi"')).toBe('"say ""hi"""')
    expect(csvCell('line\nbreak')).toBe('"line\nbreak"')
    expect(csvCell('line\rbreak')).toBe('"line\rbreak"')
  })

  it('defuses text a spreadsheet would run as a formula', () => {
    expect(csvCell('=SUM(A1:A9)')).toBe("'=SUM(A1:A9)")
    expect(csvCell('+1')).toBe("'+1")
    expect(csvCell('-2')).toBe("'-2")
    expect(csvCell('@cmd')).toBe("'@cmd")
    expect(csvCell('=HYPERLINK("http://x","y")')).toBe('"\'=HYPERLINK(""http://x"",""y"")"')
  })

  it('does not touch negative numbers, which are numbers, not formulas', () => {
    expect(csvCell(-5)).toBe('-5')
  })
})

describe('historyToCsv', () => {
  it('writes a header and one row per quiz, ending with a line break', () => {
    const csv = historyToCsv([quiz(), quiz({ id: 3, topic: null, status: 'in_progress', correct_count: null, score_percentage: null, completed_at: null, time_taken_seconds: null, difficulty: null })])
    expect(csv.split('\r\n')).toEqual([
      'Quiz ID,Topic,Difficulty,Questions,Status,Correct,Score %,Started,Completed,Time taken (s)',
      '9,Databases,easy,10,completed,8,80,2026-12-01T10:00:00Z,2026-12-01T10:12:00Z,720',
      '3,Mixed topics,,10,in_progress,,,2026-12-01T10:00:00Z,,',
      '',
    ])
  })

  it('is just the header when there is nothing to export', () => {
    expect(historyToCsv([])).toMatch(/^Quiz ID,.*\r\n$/)
  })

  it('escapes a topic that contains a comma', () => {
    expect(historyToCsv([quiz({ topic: 'Sorting, searching' })])).toContain('9,"Sorting, searching",easy')
  })
})

describe('downloadTextFile', () => {
  it('downloads a UTF-8 file with a byte-order mark, then cleans up after itself', async () => {
    const created: Blob[] = []
    const createObjectURL = vi.fn((blob: Blob) => {
      created.push(blob)
      return 'blob:test'
    })
    const revokeObjectURL = vi.fn()
    Object.assign(URL, { createObjectURL, revokeObjectURL })
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      expect(this.download).toBe('out.csv')
      expect(this.href).toBe('blob:test')
    })

    downloadTextFile('out.csv', 'a,b')

    expect(click).toHaveBeenCalledTimes(1)
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:test')
    expect(document.querySelector('a[download]')).toBeNull()
    expect(created[0].type).toBe('text/csv;charset=utf-8')
    // Blob.text() would hide the byte-order mark, so look at the raw bytes.
    const bytes = Array.from(new Uint8Array(await created[0].arrayBuffer()))
    expect(bytes).toEqual([0xef, 0xbb, 0xbf, 0x61, 0x2c, 0x62])
  })
})
