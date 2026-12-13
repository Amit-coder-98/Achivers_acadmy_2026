import { describe, expect, it } from 'vitest'
import { clock, formatDate, scoreAnswers } from './format'

describe('exam scoring contract', () => {
  it.each([
    [100, 0, 100, 100, 100, 0],
    [0, 100, 100, -25, 0, 0],
    [0, 0, 100, 0, 0, 100],
    [70, 20, 100, 65, 77.8, 10],
    [3, 1, 4, 2.75, 75, 0],
  ])(
    'grades %i correct and %i incorrect out of %i',
    (correct, incorrect, total, score, accuracy, skipped) => {
      expect(scoreAnswers(correct, incorrect, total)).toEqual({ score, accuracy, skipped })
    },
  )
  it('keeps the original deadline countdown and clamps an expired timer', () => {
    expect(clock(3600)).toBe('60:00')
    expect(clock(2538)).toBe('42:18')
    expect(clock(-20)).toBe('00:00')
  })
  it('formats UTC dates in India time', () => {
    expect(formatDate('2026-11-24T20:00:00Z')).toBe('25 Nov 2026')
  })
})
