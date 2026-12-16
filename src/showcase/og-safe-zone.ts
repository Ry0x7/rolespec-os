/**
 * Safe-zone check for the 1200x630 link-preview card.
 *
 * Platforms crop and round previews differently (X rounds corners, LinkedIn
 * and Slack shave edges, iMessage letterboxes), so nothing meaningful may sit
 * near the canvas edge. scripts/generate-og-card.ts measures every element
 * inside a [data-safe] block and refuses to write the PNG when this returns
 * anything.
 */

export const OG_CANVAS = { width: 1200, height: 630 } as const
export const OG_SAFE_MARGIN = 48

export type Box = { label: string; left: number; top: number; right: number; bottom: number }

/**
 * True when a measured element box leaves the safe area.
 * Boxes come from getBoundingClientRect, so edges can be fractional (47.6)
 * and empty inline elements can measure 0x0.
 */
function crossesSafeArea(box: Box, canvas: { width: number; height: number }, margin: number): boolean {
  // Collapsed elements carry no visible content and can report a 0,0 origin.
  if (box.right - box.left <= 0 || box.bottom - box.top <= 0) return false
  // Half a pixel absorbs subpixel layout without eating into the margin.
  const eps = 0.5
  return (
    box.left < margin - eps ||
    box.top < margin - eps ||
    box.right > canvas.width - margin + eps ||
    box.bottom > canvas.height - margin + eps
  )
}

/** Returns one human-readable message per box that leaves the safe area. */
export function findSafeZoneViolations(
  boxes: readonly Box[],
  canvas: { width: number; height: number } = OG_CANVAS,
  margin: number = OG_SAFE_MARGIN
): string[] {
  return boxes
    .filter((b) => crossesSafeArea(b, canvas, margin))
    .map((b) => `${b.label} at [${Math.round(b.left)},${Math.round(b.top)} → ${Math.round(b.right)},${Math.round(b.bottom)}]`)
}
