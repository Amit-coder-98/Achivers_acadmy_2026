import { afterEach, describe, expect, it, vi } from 'vitest'
import { downloadCsv } from './format'

describe('report export', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })
  it('escapes CSV values and neutralises spreadsheet formulas without changing numeric negative scores', async () => {
    let captured: Blob | undefined
    const create = vi.fn((blob: Blob) => {
      captured = blob
      return 'blob:preview-export'
    })
    vi.stubGlobal('URL', { createObjectURL: create, revokeObjectURL: vi.fn() })
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    downloadCsv('preview.csv', [
      ['Student', 'Score'],
      ['=HYPERLINK("https://example.com")', -25],
      ['Test, "quoted"', 65],
    ])
    expect(click).toHaveBeenCalledOnce()
    const contents = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(String(reader.result))
      reader.onerror = reject
      reader.readAsText(captured!)
    })
    expect(contents).toContain('"\'=HYPERLINK(""https://example.com"")","-25"')
    expect(contents).toContain('"Test, ""quoted""","65"')
  })
})
