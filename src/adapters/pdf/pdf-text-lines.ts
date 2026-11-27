/** A positioned piece of text, in PDF points with the origin at the bottom-left of the page. */
export interface PositionedText {
  text: string
  x: number
  y: number
}

/** Glyphs on the same printed line can sit a point or two apart (icons vs. text). */
const LINE_TOLERANCE = 3

function toLines(items: PositionedText[]): string[] {
  const sorted = [...items].sort((a, b) => b.y - a.y)
  const rows: PositionedText[][] = []
  let rowY = Number.POSITIVE_INFINITY
  for (const item of sorted) {
    const row = rows[rows.length - 1]
    if (row && rowY - item.y <= LINE_TOLERANCE) {
      row.push(item)
    } else {
      rows.push([item])
      rowY = item.y
    }
  }
  return rows.map((row) =>
    row
      .sort((a, b) => a.x - b.x)
      .map((item) => item.text)
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim(),
  )
}

/**
 * Rebuilds the reading order of a two-column page: every line of the left half,
 * top to bottom, then every line of the right half.
 */
export function groupTextLines(items: PositionedText[], pageWidth: number): string[] {
  const visible = items.filter((item) => item.text.trim() !== '')
  const middle = pageWidth / 2
  const left = visible.filter((item) => item.x < middle)
  const right = visible.filter((item) => item.x >= middle)
  return [...toLines(left), ...toLines(right)].filter((line) => line !== '')
}

/** Extracts the text of a PDF as lines in reading order. pdf.js is loaded on first use. */
export async function extractPdfTextLines(data: ArrayBuffer): Promise<string[]> {
  const [pdfjs, worker] = await Promise.all([
    import('pdfjs-dist'),
    import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
  ])
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default

  const loadingTask = pdfjs.getDocument({ data: new Uint8Array(data) })
  try {
    const pdf = await loadingTask.promise
    const lines: string[] = []
    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
      const page = await pdf.getPage(pageNumber)
      const content = await page.getTextContent()
      const items: PositionedText[] = []
      for (const item of content.items) {
        if (!('str' in item)) continue
        items.push({ text: item.str, x: item.transform[4], y: item.transform[5] })
      }
      lines.push(...groupTextLines(items, page.getViewport({ scale: 1 }).width))
    }
    return lines
  } finally {
    await loadingTask.destroy()
  }
}
