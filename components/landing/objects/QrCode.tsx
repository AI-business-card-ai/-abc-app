import QRCode from 'qrcode'

/**
 * A real QR code, drawn on the server as one SVG path: nothing is downloaded
 * to make it, and it is in the first HTML. Dark modules on white with the four
 * modules of quiet zone the standard asks for, because it has to scan. It is
 * never tinted and never moves once it can be read.
 */
export default function QrCode({ value, className, label }: { value: string; className?: string; label: string }) {
  const { modules } = QRCode.create(value, { errorCorrectionLevel: 'M' })
  const { size, data } = modules
  let d = ''
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (!data[y * size + x]) continue
      let run = 1
      while (x + run < size && data[y * size + x + run]) run++
      d += `M${x + 4} ${y + 4}h${run}v1h-${run}z`
      x += run
    }
  }
  return (
    <svg className={className} viewBox={`0 0 ${size + 8} ${size + 8}`} role="img" aria-label={label} shapeRendering="crispEdges">
      <path d={`M0 0h${size + 8}v${size + 8}H0z`} fill="#ffffff" />
      <path d={d} fill="#101315" />
    </svg>
  )
}
