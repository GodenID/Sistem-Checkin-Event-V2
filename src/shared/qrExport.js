export function downloadQrPng(canvas, { used = false, filename = 'qr-checkin.png' } = {}) {
  if (!canvas) return

  const padding = 24
  const output = document.createElement('canvas')
  output.width = canvas.width + padding * 2
  output.height = canvas.height + padding * 2

  const context = output.getContext('2d')
  if (!context) return

  context.fillStyle = '#ffffff'
  context.fillRect(0, 0, output.width, output.height)
  context.drawImage(canvas, padding, padding)

  if (used) {
    const fontSize = Math.max(14, Math.round(output.width * 0.075))
    const boxHeight = Math.round(fontSize * 2)
    context.save()
    context.translate(output.width / 2, output.height / 2)
    context.rotate((-18 * Math.PI) / 180)
    context.textAlign = 'center'
    context.textBaseline = 'middle'
    context.font = `800 ${fontSize}px Inter, Arial, sans-serif`
    const textWidth = context.measureText('SUDAH TERPAKAI').width
    const boxWidth = Math.min(output.width * 0.92, textWidth + fontSize * 1.2)
    context.fillStyle = 'rgba(255, 255, 255, 0.9)'
    context.fillRect(-boxWidth / 2, -boxHeight / 2, boxWidth, boxHeight)
    context.strokeStyle = '#d41c2c'
    context.lineWidth = Math.max(3, Math.round(output.width * 0.008))
    context.strokeRect(-boxWidth / 2, -boxHeight / 2, boxWidth, boxHeight)
    context.fillStyle = '#d41c2c'
    context.fillText('SUDAH TERPAKAI', 0, 1)
    context.restore()
  }

  const link = document.createElement('a')
  link.download = filename
  link.href = output.toDataURL('image/png')
  link.click()
}
