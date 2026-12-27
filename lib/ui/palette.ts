/**
 * The palette attributes of the screen on the page, for a sheet drawn on
 * <body>. It stands outside the screen's own element, so without them it would
 * open in the old colours. Client only: call it while rendering an open sheet.
 */
export function paletteOnPage(): { 'data-abc-palette'?: string; 'data-abc-screen'?: string } {
  const screen = document.querySelector<HTMLElement>('[data-abc-palette]')
  if (!screen) return {}
  return { 'data-abc-palette': screen.dataset.abcPalette, 'data-abc-screen': screen.dataset.abcScreen }
}
