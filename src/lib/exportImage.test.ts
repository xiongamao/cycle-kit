import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { exportPngFile, exportSvgFile } from './exportImage'

const SVG_NAMESPACE = 'http://www.w3.org/2000/svg'
const originalCreateObjectURL = URL.createObjectURL
const originalRevokeObjectURL = URL.revokeObjectURL

let capturedBlob: Blob | null = null
let clickedDownload: string | null = null

function createStageLikeSvg(): SVGSVGElement {
  const svg = document.createElementNS(SVG_NAMESPACE, 'svg')
  svg.setAttribute('viewBox', '0 0 1160 820')

  const annotations = document.createElementNS(SVG_NAMESPACE, 'g')
  annotations.setAttribute('data-layer', 'annotations')
  annotations.setAttribute('class', 'hidden sm:block')

  const label = document.createElementNS(SVG_NAMESPACE, 'text')
  label.setAttribute('class', 'scene-annotation tabular-nums')
  label.setAttribute('font-family', 'inherit')
  label.textContent = '后轴'
  annotations.appendChild(label)

  const grid = document.createElementNS(SVG_NAMESPACE, 'rect')
  grid.setAttribute('data-layer', 'grid')
  grid.setAttribute('class', 'hidden')

  svg.append(annotations, grid)
  document.body.appendChild(svg)
  return svg
}

describe('exportImage', () => {
  beforeEach(() => {
    capturedBlob = null
    clickedDownload = null
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      writable: true,
      value: vi.fn((blob: Blob) => {
        capturedBlob = blob
        return 'blob:cycle-kit-export'
      }),
    })
    Object.defineProperty(URL, 'revokeObjectURL', {
      configurable: true,
      writable: true,
      value: vi.fn(),
    })
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      clickedDownload = this.download
    })
  })

  afterEach(() => {
    vi.restoreAllMocks()
    if (originalCreateObjectURL) {
      Object.defineProperty(URL, 'createObjectURL', {
        configurable: true,
        writable: true,
        value: originalCreateObjectURL,
      })
    } else {
      Reflect.deleteProperty(URL, 'createObjectURL')
    }
    if (originalRevokeObjectURL) {
      Object.defineProperty(URL, 'revokeObjectURL', {
        configurable: true,
        writable: true,
        value: originalRevokeObjectURL,
      })
    } else {
      Reflect.deleteProperty(URL, 'revokeObjectURL')
    }
    document.body.innerHTML = ''
  })

  it('exports a self-contained SVG with background, embedded styles and visible annotations', async () => {
    const svg = createStageLikeSvg()

    expect(exportSvgFile(svg, 'cycle-kit-custom.svg')).toBe(true)
    expect(capturedBlob).not.toBeNull()
    expect(clickedDownload).toBe('cycle-kit-custom.svg')
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:cycle-kit-export')

    const markup = await capturedBlob!.text()
    expect(markup).toContain('xmlns="http://www.w3.org/2000/svg"')
    expect(markup).toContain('width="1160"')
    expect(markup).toContain('height="820"')
    expect(markup).toContain('fill="#111916"')

    const doc = new DOMParser().parseFromString(markup, 'image/svg+xml')
    expect(doc.querySelector('parsererror')).toBeNull()

    const styleText = doc.querySelector('style')?.textContent ?? ''
    expect(styleText).toContain('Plus Jakarta Sans')
    expect(styleText).toContain('JetBrains Mono')
    expect(styleText).toContain('tabular-nums')
    expect(styleText).toMatch(/font-family:/)

    const annotations = doc.querySelector('[data-layer="annotations"]')
    expect(annotations).not.toBeNull()
    expect(annotations?.getAttribute('class') ?? '').not.toMatch(
      /(^|\s)(?:[a-z0-9-]+:)*hidden(?:\s|$)/,
    )
    expect(annotations?.getAttribute('display')).toBe('inline')
    expect(annotations?.textContent).toContain('后轴')

    const hiddenGrid = doc.querySelector('[data-layer="grid"]')
    expect(hiddenGrid?.getAttribute('class')).toBeNull()
    expect(hiddenGrid?.getAttribute('display')).toBe('inline')

    // Exporting must not mutate the live SVG.
    const sourceAnnotations = svg.querySelector('[data-layer="annotations"]')
    expect(sourceAnnotations?.getAttribute('class')).toBe('hidden sm:block')
    expect(sourceAnnotations?.getAttribute('display')).toBeNull()
    expect(svg.querySelector('style')).toBeNull()
  })

  it('returns false without throwing when downloads are unavailable', async () => {
    const svg = createStageLikeSvg()
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      writable: true,
      value: undefined,
    })

    expect(exportSvgFile(svg, 'cycle-kit-custom.svg')).toBe(false)
    await expect(exportPngFile(svg, 'cycle-kit-custom.png')).resolves.toBe(false)
  })
})
