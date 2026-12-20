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

  const handles = document.createElementNS(SVG_NAMESPACE, 'g')
  handles.setAttribute('data-layer', 'handles')
  handles.setAttribute('data-export-exclude', 'true')
  const handle = document.createElementNS(SVG_NAMESPACE, 'circle')
  handle.setAttribute('data-handle', 'saddle')
  handle.setAttribute('cx', '100')
  handle.setAttribute('cy', '100')
  handle.setAttribute('r', '11')
  handles.appendChild(handle)

  const exportWarnings = document.createElementNS(SVG_NAMESPACE, 'g')
  exportWarnings.setAttribute('data-layer', 'export-warnings')
  exportWarnings.setAttribute('data-export-only', 'true')
  exportWarnings.setAttribute('display', 'none')
  const warningText = document.createElementNS(SVG_NAMESPACE, 'text')
  warningText.textContent = '前胎与前叉肩部干涉'
  exportWarnings.appendChild(warningText)

  svg.append(annotations, grid, handles, exportWarnings)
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

  it('removes export-excluded chrome and reveals export-only warnings without mutating the live SVG', async () => {
    const svg = createStageLikeSvg()
    expect(exportSvgFile(svg, 'cycle-kit-custom.svg')).toBe(true)
    expect(capturedBlob).not.toBeNull()
    const markup = await capturedBlob!.text()
    const doc = new DOMParser().parseFromString(markup, 'image/svg+xml')
    expect(doc.querySelector('parsererror')).toBeNull()

    expect(doc.querySelector('[data-export-exclude="true"]')).toBeNull()
    expect(doc.querySelector('[data-layer="handles"]')).toBeNull()
    expect(doc.querySelector('[data-handle="saddle"]')).toBeNull()

    const warnings = doc.querySelector('[data-layer="export-warnings"]')
    expect(warnings).not.toBeNull()
    expect(warnings?.getAttribute('display')).toBe('inline')
    expect(warnings?.getAttribute('data-export-only')).toBe('true')
    expect(warnings?.textContent).toContain('前胎与前叉肩部干涉')

    // Live SVG keeps its chrome and hidden export-only overlay untouched.
    expect(svg.querySelector('[data-layer="handles"]')).not.toBeNull()
    expect(svg.querySelector('[data-export-exclude="true"]')).not.toBeNull()
    expect(svg.querySelector('[data-layer="export-warnings"]')?.getAttribute('display')).toBe('none')
  })

  it('uses a positive finite viewBox for exported SVG and background dimensions while falling back to 1160 x 820', async () => {
    const svg = createStageLikeSvg()
    svg.setAttribute('viewBox', '0 0 1160 540')

    expect(exportSvgFile(svg, 'cycle-kit-gearing.svg')).toBe(true)
    expect(capturedBlob).not.toBeNull()
    const markup = await capturedBlob!.text()
    const doc = new DOMParser().parseFromString(markup, 'image/svg+xml')
    expect(doc.querySelector('parsererror')).toBeNull()
    const root = doc.querySelector('svg')
    expect(root?.getAttribute('width')).toBe('1160')
    expect(root?.getAttribute('height')).toBe('540')
    const background = doc.querySelector('rect[fill="#111916"]')
    expect(background?.getAttribute('width')).toBe('1160')
    expect(background?.getAttribute('height')).toBe('540')

    const fallbackSvg = createStageLikeSvg()
    fallbackSvg.setAttribute('viewBox', '0 0 -10 nope')
    expect(exportSvgFile(fallbackSvg, 'cycle-kit-fit.svg')).toBe(true)
    const fallbackMarkup = await capturedBlob!.text()
    const fallbackDoc = new DOMParser().parseFromString(fallbackMarkup, 'image/svg+xml')
    const fallbackRoot = fallbackDoc.querySelector('svg')
    expect(fallbackRoot?.getAttribute('width')).toBe('1160')
    expect(fallbackRoot?.getAttribute('height')).toBe('820')
    expect(fallbackRoot?.getAttribute('viewBox')).toBe('0 0 1160 820')
  })

  it('sizes the raster PNG canvas from the viewBox dimensions', async () => {
    const svg = createStageLikeSvg()
    svg.setAttribute('viewBox', '0 0 1160 540')

    const originalImage = globalThis.Image
    const originalGetContext = HTMLCanvasElement.prototype.getContext
    const originalToBlob = HTMLCanvasElement.prototype.toBlob
    let canvasDimensions: { width: number; height: number } | null = null

    class MockImage {
      onload: (() => void) | null = null
      onerror: (() => void) | null = null
      set src(_value: string) {
        this.onload?.()
      }
      get src(): string {
        return 'blob:cycle-kit-export'
      }
    }

    Object.defineProperty(globalThis, 'Image', {
      configurable: true,
      writable: true,
      value: MockImage,
    })
    Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
      configurable: true,
      writable: true,
      value: function (this: HTMLCanvasElement) {
        canvasDimensions = { width: this.width, height: this.height }
        return {
          fillStyle: '',
          fillRect: () => {},
          drawImage: () => {},
        }
      },
    })
    Object.defineProperty(HTMLCanvasElement.prototype, 'toBlob', {
      configurable: true,
      writable: true,
      value: function (callback: BlobCallback) {
        callback(new Blob(['png'], { type: 'image/png' }))
      },
    })

    try {
      await expect(exportPngFile(svg, 'cycle-kit-gearing.png', 2)).resolves.toBe(true)
      expect(canvasDimensions).toEqual({ width: 2320, height: 1080 })
      expect(clickedDownload).toBe('cycle-kit-gearing.png')
    } finally {
      Object.defineProperty(globalThis, 'Image', {
        configurable: true,
        writable: true,
        value: originalImage,
      })
      Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
        configurable: true,
        writable: true,
        value: originalGetContext,
      })
      Object.defineProperty(HTMLCanvasElement.prototype, 'toBlob', {
        configurable: true,
        writable: true,
        value: originalToBlob,
      })
    }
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
