import { forwardRef } from 'react'
import { QRCodeCanvas } from 'qrcode.react'

const QrCanvas = forwardRef(function QrCanvas({ value, size = 240, used = false, title }, ref) {
  return (
    <span className={`qr-canvas-wrap ${used ? 'is-used' : ''}`}>
      <QRCodeCanvas
        ref={ref}
        value={value}
        size={size}
        level="M"
        marginSize={4}
        fgColor="#18181b"
        bgColor="#ffffff"
        title={title}
      />
      {used && (
        <span className="qr-watermark" aria-hidden="true">
          <span>SUDAH TERPAKAI</span>
        </span>
      )}
    </span>
  )
})

export default QrCanvas
