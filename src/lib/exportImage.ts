const SVG_NAMESPACE = 'http://www.w3.org/2000/svg'
const EXPORT_WIDTH = 1160
const EXPORT_HEIGHT = 820
const STAGE_BACKGROUND = '#111916'
const DEFAULT_PNG_SCALE = 2

// Standalone exports do not load Tailwind, so embed the typography essentials.
const EXPORT_STYLES = [
  'svg {',
  '  --ck-sans: "Plus Jakarta Sans", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif;',
  '  --ck-mono: "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;',
  '  font-family: var(--ck-sans);',
  '}',
  'text { font-family: var(--ck-sans); }',
  'code, kbd, samp, pre, .font-mono { font-family: var(--ck-mono); }',
  '.tabular-nums, .scene-annotation { font-variant-numeric: tabular-nums lining-nums; font-feature-settings: "tnum" 1, "lnum" 1; }',
  '.scene-annotation { paint-order: stroke; }',
].join('\n')

interface SerializedStageSvg {
  markup: string
  width: number
  height: number
}

interface StageDimensions {
  minX: number
  minY: number
  width: number
  height: number
}

const VIEWBOX_PATTERN = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i

function parseViewBoxDimensions(viewBox: string | null): StageDimensions | null {
  if (!viewBox) return null
  const parts = viewBox.trim().split(/[\s,]+/).filter(Boolean)
  if (parts.length !== 4) return null
  if (!parts.every((part) => VIEWBOX_PATTERN.test(part))) return null
  const [minX, minY, width, height] = parts.map(Number)
  if (
    !Number.isFinite(minX) ||
    !Number.isFinite(minY) ||
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    width <= 0 ||
    height <= 0
  ) {
    return null
  }
  return { minX, minY, width, height }
}

function serializeStageSvg(svg: SVGSVGElement): SerializedStageSvg {
  const clone = svg.cloneNode(true) as SVGSVGElement
  const parsedViewBox = parseViewBoxDimensions(svg.getAttribute('viewBox'))
  const dimensions: StageDimensions = parsedViewBox ?? {
    minX: 0,
    minY: 0,
    width: EXPORT_WIDTH,
    height: EXPORT_HEIGHT,
  }
  const { minX, minY, width, height } = dimensions

  clone.setAttribute('width', String(width))
  clone.setAttribute('height', String(height))
  if (!parsedViewBox) {
    clone.setAttribute('viewBox', `0 0 ${EXPORT_WIDTH} ${EXPORT_HEIGHT}`)
  }

  // Interactive-only chrome (drag handles and transient guides) never belongs
  // in a static export.
  clone.querySelectorAll('[data-export-exclude="true"]').forEach((element) => {
    element.remove()
  })

  // Export-only contextual overlays (feasibility warnings) are hidden in the
  // live DOM but must be visible in exported SVG and PNG assets.
  clone.querySelectorAll('[data-export-only="true"]').forEach((element) => {
    element.setAttribute('display', 'inline')
  })

  // Responsive helpers such as `hidden sm:block` must not hide annotations in
  // a standalone export (especially when exporting from a mobile viewport).
  clone.querySelectorAll('[class]').forEach((element) => {
    const className = element.getAttribute('class') ?? ''
    const tokens = className.split(/\s+/).filter(Boolean)
    const visibleTokens = tokens.filter((token) => !/^(?:[a-z0-9-]+:)*hidden$/.test(token))
    if (visibleTokens.length === tokens.length) return
    if (visibleTokens.length > 0) element.setAttribute('class', visibleTokens.join(' '))
    else element.removeAttribute('class')
    element.setAttribute('display', 'inline')
  })

  // Always paint an opaque stage background into the exported asset.
  const background = document.createElementNS(SVG_NAMESPACE, 'rect')
  if (minX !== 0) background.setAttribute('x', String(minX))
  if (minY !== 0) background.setAttribute('y', String(minY))
  background.setAttribute('width', String(width))
  background.setAttribute('height', String(height))
  background.setAttribute('fill', STAGE_BACKGROUND)
  clone.insertBefore(background, clone.firstChild)

  // Embedded typography keeps text crisp in standalone SVG and rasterised PNG.
  const style = document.createElementNS(SVG_NAMESPACE, 'style')
  style.textContent = EXPORT_STYLES
  clone.insertBefore(style, background.nextSibling)

  let markup = new XMLSerializer().serializeToString(clone)
  // XMLSerializer usually emits the default namespace already; guarantee it
  // exactly once for standalone files without duplicating the attribute.
  if (!/^<svg\b[^>]*\sxmlns=/.test(markup)) {
    markup = markup.replace(/^<svg\b/, `<svg xmlns="${SVG_NAMESPACE}"`)
  }
  return { markup, width, height }
}

function triggerBlobDownload(blob: Blob, filename: string): boolean {
  let url: string | null = null
  try {
    if (typeof URL.createObjectURL !== 'function') return false
    url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = filename
    link.style.display = 'none'
    document.body.appendChild(link)
    link.click()
    link.remove()
    return true
  } catch {
    return false
  } finally {
    if (url && typeof URL.revokeObjectURL === 'function') {
      try {
        URL.revokeObjectURL(url)
      } catch {
        // Ignore revoke failures; the download has already been triggered.
      }
    }
  }
}

/** Serialize the stage SVG with an opaque background and download it as a file. */
export function exportSvgFile(svg: SVGSVGElement, filename: string): boolean {
  try {
    if (!svg || typeof document === 'undefined') return false
    const { markup } = serializeStageSvg(svg)
    const blob = new Blob([markup], { type: 'image/svg+xml;charset=utf-8' })
    return triggerBlobDownload(blob, filename)
  } catch {
    return false
  }
}

/** Rasterize the stage SVG onto a HiDPI canvas and download it as a PNG. */
export function exportPngFile(
  svg: SVGSVGElement,
  filename: string,
  scale = DEFAULT_PNG_SCALE,
): Promise<boolean> {
  return new Promise((resolve) => {
    let settled = false
    let objectUrl: string | null = null
    const finish = (result: boolean) => {
      if (settled) return
      settled = true
      if (objectUrl && typeof URL.revokeObjectURL === 'function') {
        try {
          URL.revokeObjectURL(objectUrl)
        } catch {
          // Ignore revoke failures.
        }
      }
      resolve(result)
    }

    try {
      if (!svg || typeof document === 'undefined' || typeof Image === 'undefined') {
        finish(false)
        return
      }
      const safeScale = Number.isFinite(scale) && scale > 0 ? scale : DEFAULT_PNG_SCALE
      const { markup, width, height } = serializeStageSvg(svg)
      if (typeof URL.createObjectURL !== 'function') {
        finish(false)
        return
      }

      const svgBlob = new Blob([markup], { type: 'image/svg+xml;charset=utf-8' })
      objectUrl = URL.createObjectURL(svgBlob)
      const image = new Image()

      image.onload = () => {
        try {
          const canvas = document.createElement('canvas')
          canvas.width = Math.max(1, Math.round(width * safeScale))
          canvas.height = Math.max(1, Math.round(height * safeScale))
          const context = canvas.getContext('2d')
          if (!context) {
            finish(false)
            return
          }
          context.fillStyle = STAGE_BACKGROUND
          context.fillRect(0, 0, canvas.width, canvas.height)
          context.drawImage(image, 0, 0, canvas.width, canvas.height)
          if (typeof canvas.toBlob !== 'function') {
            finish(false)
            return
          }
          canvas.toBlob((blob) => {
            if (!blob) {
              finish(false)
              return
            }
            try {
              finish(triggerBlobDownload(blob, filename))
            } catch {
              finish(false)
            }
          }, 'image/png')
        } catch {
          finish(false)
        }
      }
      image.onerror = () => finish(false)
      image.src = objectUrl
    } catch {
      finish(false)
    }
  })
}
