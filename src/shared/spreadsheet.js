import * as XLSXModule from 'xlsx-js-style'

// xlsx-js-style ships a UMD bundle; support both interop shapes.
const XLSX = XLSXModule.default ?? XLSXModule
import { getAttendanceEntry, normalizeTicketType } from './eventData.js'
import { EVENT_NAME } from './eventInfo.js'

const HEADER_ALIASES = {
  registrationId: ['registrationid', 'regid', 'noreg', 'kodepeserta', 'idpeserta', 'id'],
  name: ['namakaryawan', 'namapeserta', 'nama', 'fullname', 'namalengkap'],
  nik: ['nik', 'nomorindukkaryawan', 'nomorinduk', 'idkaryawan', 'nip'],
  familyTotal: ['totalkeluarga', 'jumlahkeluarga', 'keluarga', 'totalanggota', 'familytotal'],
  ticketType: ['tipetiket', 'warnatiket', 'tiket', 'warna', 'tickettype', 'ticket', 'color'],
  qrToken: ['qrtoken', 'tokenqr', 'token', 'kodeqr', 'qrid', 'qr'],
  division: ['divisi', 'departemen', 'department', 'unit', 'bagian'],
}

function normalizeHeader(value) {
  return String(value ?? '').toLowerCase().replace(/[^a-z0-9]/g, '')
}

export async function readSheetRows(file) {
  const buffer = await file.arrayBuffer()
  const workbook = XLSX.read(buffer, { type: 'array' })
  const sheetName = workbook.SheetNames[0]
  if (!sheetName) return []

  const sheet = workbook.Sheets[sheetName]
  return XLSX.utils.sheet_to_json(sheet, { header: 1, raw: false, defval: '' })
    .map((row) => row.map((cell) => String(cell ?? '').trim()))
}

export function detectColumns(rows, requiredFields = []) {
  const limit = Math.min(rows.length, 10)
  for (let index = 0; index < limit; index += 1) {
    const normalized = rows[index].map(normalizeHeader)
    const columns = {}
    for (const [field, aliases] of Object.entries(HEADER_ALIASES)) {
      const found = normalized.findIndex((cell) => aliases.includes(cell))
      if (found !== -1) columns[field] = found
    }
    const hasRequired = requiredFields.every((field) => field in columns)
    if (hasRequired && Object.keys(columns).length >= requiredFields.length) {
      return { headerRowIndex: index, columns }
    }
  }
  return null
}

function makeWorkbook(sheets) {
  const workbook = XLSX.utils.book_new()
  sheets.forEach(({ name, rows, widths, autofilter }) => {
    const sheet = XLSX.utils.aoa_to_sheet(rows)
    if (widths) sheet['!cols'] = widths.map((wch) => ({ wch }))
    if (autofilter && rows.length > 0) {
      sheet['!autofilter'] = {
        ref: XLSX.utils.encode_range({
          s: { r: 0, c: 0 },
          e: { r: rows.length - 1, c: Math.max(0, rows[0].length - 1) },
        }),
      }
    }
    XLSX.utils.book_append_sheet(workbook, sheet, name)
  })
  return workbook
}

function pad(value) {
  return String(value).padStart(2, '0')
}

function formatExportDate(date = new Date()) {
  return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function formatFileStamp(date = new Date()) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

const EXPORT_COLORS = {
  red: 'D41C2C',
  redSoft: 'FDE8EA',
  blue: '2563EB',
  blueSoft: 'EFF6FF',
  green: '16794A',
  greenSoft: 'EFFAF3',
  ink: '18181B',
  white: 'FFFFFF',
  muted: '8B8B93',
  border: 'E7E7E9',
  rowAlt: 'FBF7F7',
  green: '16794A',
  greenSoft: 'EFFAF3',
  neutral: 'F6F6F7',
}

function thinBorder(color = EXPORT_COLORS.border) {
  const side = { style: 'thin', color: { rgb: color } }
  return { top: side, bottom: side, left: side, right: side }
}

function styleSheetRange(sheet, range, styleForCell) {
  const decoded = XLSX.utils.decode_range(range)
  for (let r = decoded.s.r; r <= decoded.e.r; r += 1) {
    for (let c = decoded.s.c; c <= decoded.e.c; c += 1) {
      const cell = sheet[XLSX.utils.encode_cell({ r, c })]
      if (!cell) continue
      cell.s = styleForCell(r, c, cell.v)
    }
  }
}

export function downloadParticipantTemplate() {
  const workbook = makeWorkbook([
    {
      name: 'Peserta',
      rows: [
        ['Registration ID', 'Nama Karyawan', 'NIK', 'Total Keluarga', 'Tipe Tiket', 'QR Token', 'Department'],
        ['FD27-00001', 'Raka Pratama', '1024', 3, 'Biru', 'F443266493DC43F383569B3A2B7A77FB', 'Operasional'],
        ['FD27-00002', 'Nadia Kusuma', '20230001', 2, 'Hijau', '', 'Teknologi Informasi'],
      ],
      widths: [18, 28, 22, 16, 14, 34, 24],
    },
    {
      name: 'Petunjuk',
      rows: [
        ['Petunjuk Import Peserta Event'],
        [''],
        ['Kolom wajib: Nama Karyawan dan NIK.'],
        ['NIK tidak memiliki batas minimal atau maksimal digit. Simpan sebagai teks agar angka 0 di depan tidak hilang.'],
        ['Registration ID opsional; jika kosong akan dibuat otomatis (FD27-00001, FD27-00002, ...).'],
        ['QR Token opsional; isi dengan isi QR yang sudah dibuat sebelumnya (contoh: F443266493DC43F383569B3A2B7A77FB). Jika kosong, token otomatis dibuat.'],
        ['Total Keluarga opsional: jumlah anggota keluarga termasuk karyawan itu sendiri. Jika kosong, default 1.'],
        ['Tipe Tiket: isi "Biru" atau "Hijau". Jika kosong, default Biru.'],
        ['Department opsional (kolom "Divisi" lama tetap diterima).'],
        ['Baris duplikat berdasarkan NIK, Registration ID, atau QR Token akan ditandai dan dilewati.'],
        ['Simpan file dengan format .xls, .xlsx, atau .csv.'],
      ],
      widths: [95],
    },
  ])
  XLSX.writeFile(workbook, 'template-import-peserta.xls', { bookType: 'xls' })
}

export function downloadTokenTemplate() {
  const workbook = makeWorkbook([
    {
      name: 'QR Token',
      rows: [
        ['QR Token', 'NIK', 'Registration ID'],
        ['F443266493DC43F383569B3A2B7A77FB', '1024', 'FD27-00001'],
        ['A1B2C3D4E5F60718293A4B5C6D7E8F90', '20230001', ''],
      ],
      widths: [28, 22, 18],
    },
    {
      name: 'Petunjuk',
      rows: [
        ['Petunjuk Import QR Token'],
        [''],
        ['Isi QR Token dengan isi/ payload QR yang sudah dibuat sebelumnya.'],
        ['Pasangkan dengan NIK atau Registration ID peserta yang sudah terdaftar.'],
        ['Cukup salah satu: NIK atau Registration ID. Jika keduanya diisi, NIK yang diprioritaskan.'],
        ['Simpan file dengan format .xls, .xlsx, atau .csv.'],
      ],
      widths: [95],
    },
  ])
  XLSX.writeFile(workbook, 'template-import-qr-token.xls', { bookType: 'xls' })
}

export function downloadParticipantExport(participants, attendance, options = {}) {
  const rows = [
    [
      'Registration ID', 'Nama Karyawan', 'NIK', 'Total Keluarga',
      'Tipe Tiket', 'QR Token', 'Department', 'Status', 'Jam Check In', 'Gate', 'Petugas',
    ],
    ...participants.map((item) => {
      const entry = getAttendanceEntry(attendance, item.registrationId)
      return [
        item.registrationId,
        item.name,
        item.nik,
        item.familyTotal ?? 1,
        normalizeTicketType(item.ticketType) === 'hijau' ? 'Hijau' : 'Biru',
        item.qrToken,
        item.division,
        entry ? 'Sudah Check In' : 'Belum Check In',
        entry?.time ?? '',
        entry?.gate ? `Gate ${entry.gate}` : '',
        entry?.officerName ?? '',
      ]
    }),
  ]

  const checkedCount = participants.filter((item) =>
    Boolean(getAttendanceEntry(attendance, item.registrationId)),
  ).length
  const percent =
    participants.length > 0 ? Math.round((checkedCount / participants.length) * 100) : 0

  const gateCounts = new Map()
  participants.forEach((item) => {
    const entry = getAttendanceEntry(attendance, item.registrationId)
    const gate = Number(entry?.gate)
    if (Number.isInteger(gate)) gateCounts.set(gate, (gateCounts.get(gate) ?? 0) + 1)
  })

  const blueCount = participants.filter(
    (item) => normalizeTicketType(item.ticketType) !== 'hijau',
  ).length
  const greenCount = participants.length - blueCount

  const summaryRows = [
    [EVENT_NAME, ''],
    ['Ringkasan Data Peserta & Kehadiran', ''],
    ['', ''],
    ['Tanggal ekspor', formatExportDate()],
    ['Filter', options.filterLabel || 'Semua peserta'],
    ['Format', 'Excel .xlsx dengan filter otomatis aktif'],
    ['', ''],
    ['Ringkasan Kehadiran', ''],
    ['Total baris', participants.length],
    ['Sudah check in', checkedCount],
    ['Belum check in', participants.length - checkedCount],
    ['Persentase hadir', `${percent}%`],
    ['', ''],
    ['Tipe Tiket', 'Jumlah Karyawan'],
    ['Biru', blueCount],
    ['Hijau', greenCount],
    ['', ''],
    ['Rekap per Gate', ''],
    ['Gate', 'Jumlah hadir'],
    ...[1, 2, 3, 4, 5, 6].map((gate) => [`Gate ${gate}`, gateCounts.get(gate) ?? 0]),
  ]

  const sheet = XLSX.utils.aoa_to_sheet(rows)
  sheet['!cols'] = [18, 28, 22, 16, 14, 34, 24, 18, 16, 12, 24].map((wch) => ({ wch }))
  sheet['!rows'] = [{ hpt: 30 }]
  sheet['!autofilter'] = {
    ref: XLSX.utils.encode_range({
      s: { r: 0, c: 0 },
      e: { r: rows.length - 1, c: rows[0].length - 1 },
    }),
  }

  const lastCol = rows[0].length - 1
  const lastLetter = XLSX.utils.encode_col(lastCol)
  styleSheetRange(sheet, `A1:${lastLetter}${rows.length}`, (r, c, value) => {
    if (r === 0) {
      return {
        font: { bold: true, sz: 10.5, color: { rgb: EXPORT_COLORS.white } },
        fill: { patternType: 'solid', fgColor: { rgb: EXPORT_COLORS.red } },
        alignment: { horizontal: 'center', vertical: 'center', wrapText: true },
        border: {
          top: { style: 'thin', color: { rgb: EXPORT_COLORS.red } },
          bottom: { style: 'medium', color: { rgb: EXPORT_COLORS.ink } },
          left: { style: 'thin', color: { rgb: EXPORT_COLORS.red } },
          right: { style: 'thin', color: { rgb: EXPORT_COLORS.red } },
        },
      }
    }

    const zebra = r % 2 === 0 ? EXPORT_COLORS.rowAlt : EXPORT_COLORS.white
    const style = {
      font: { sz: 10.5, color: { rgb: EXPORT_COLORS.ink } },
      fill: { patternType: 'solid', fgColor: { rgb: zebra } },
      alignment: { vertical: 'center' },
      border: thinBorder(),
    }

    if (c === 0) style.font = { ...style.font, bold: true, color: { rgb: EXPORT_COLORS.red } }
    if (c === 1) style.font = { ...style.font, bold: true }
    if ([3, 4, 7, 8, 9].includes(c)) {
      style.alignment = { ...style.alignment, horizontal: 'center' }
    }
    if (c === 4) {
      const isHijau = String(value) === 'Hijau'
      style.font = { ...style.font, bold: true, color: { rgb: isHijau ? EXPORT_COLORS.green : EXPORT_COLORS.blue } }
      style.fill = { patternType: 'solid', fgColor: { rgb: isHijau ? EXPORT_COLORS.greenSoft : EXPORT_COLORS.blueSoft } }
    }
    if (c === 7) {
      if (String(value) === 'Sudah Check In') {
        style.font = { ...style.font, bold: true, color: { rgb: EXPORT_COLORS.green } }
        style.fill = { patternType: 'solid', fgColor: { rgb: EXPORT_COLORS.greenSoft } }
      } else {
        style.font = { ...style.font, color: { rgb: EXPORT_COLORS.red } }
        style.fill = { patternType: 'solid', fgColor: { rgb: EXPORT_COLORS.redSoft } }
      }
    }
    if (c === 9 && value) {
      style.font = { ...style.font, bold: true, color: { rgb: EXPORT_COLORS.red } }
    }
    return style
  })

  const summarySheet = XLSX.utils.aoa_to_sheet(summaryRows)
  summarySheet['!cols'] = [{ wch: 30 }, { wch: 58 }]
  summarySheet['!rows'] = [{ hpt: 36 }]
  const sectionRows = [7, 13, 18]
  summarySheet['!merges'] = sectionRows.map((row) => ({
    s: { r: row, c: 0 },
    e: { r: row, c: 1 },
  }))

  styleSheetRange(summarySheet, `A1:B${summaryRows.length}`, (r, c, value) => {
    if (r === 0) {
      return {
        font: { bold: true, sz: 16, color: { rgb: EXPORT_COLORS.red } },
        alignment: { vertical: 'center' },
      }
    }
    if (r === 1) {
      return { font: { sz: 10.5, color: { rgb: EXPORT_COLORS.muted } } }
    }
    if (sectionRows.includes(r)) {
      return {
        font: { bold: true, sz: 11, color: { rgb: EXPORT_COLORS.red } },
        fill: { patternType: 'solid', fgColor: { rgb: EXPORT_COLORS.redSoft } },
        alignment: { vertical: 'center' },
      }
    }
    if (r >= 3 && r <= 5) {
      const base = {
        font: { sz: 10.5, color: { rgb: EXPORT_COLORS.ink } },
        border: thinBorder(),
        alignment: { vertical: 'center', wrapText: c === 1 },
      }
      return c === 0 ? { ...base, font: { ...base.font, bold: true } } : base
    }
    if (r >= 8 && r <= 11) {
      const base = {
        fill: { patternType: 'solid', fgColor: { rgb: EXPORT_COLORS.neutral } },
        border: thinBorder(),
        alignment: { vertical: 'center' },
      }
      if (c === 0) {
        return {
          ...base,
          font: { bold: true, sz: 10.5, color: { rgb: EXPORT_COLORS.muted } },
        }
      }
      const highlight = r === 11
      return {
        ...base,
        font: {
          bold: true,
          sz: 11,
          color: { rgb: highlight ? EXPORT_COLORS.red : EXPORT_COLORS.ink },
        },
        alignment: { ...base.alignment, horizontal: 'center' },
      }
    }
    if (r === 14 || r === 15) {
      const isHijau = r === 15
      const base = {
        font: {
          bold: true,
          sz: 10.5,
          color: { rgb: isHijau ? EXPORT_COLORS.green : EXPORT_COLORS.blue },
        },
        fill: {
          patternType: 'solid',
          fgColor: { rgb: isHijau ? EXPORT_COLORS.greenSoft : EXPORT_COLORS.blueSoft },
        },
        border: thinBorder(),
        alignment: { vertical: 'center' },
      }
      return c === 0 ? base : { ...base, alignment: { ...base.alignment, horizontal: 'center' } }
    }
    if (r === 19) {
      return {
        font: { bold: true, sz: 10.5, color: { rgb: EXPORT_COLORS.white } },
        fill: { patternType: 'solid', fgColor: { rgb: EXPORT_COLORS.ink } },
        alignment: { horizontal: c === 1 ? 'center' : 'left', vertical: 'center' },
        border: thinBorder(EXPORT_COLORS.ink),
      }
    }
    if (r >= 20 && r <= 25) {
      const zebra = r % 2 === 0 ? EXPORT_COLORS.rowAlt : EXPORT_COLORS.white
      const base = {
        fill: { patternType: 'solid', fgColor: { rgb: zebra } },
        border: thinBorder(),
        alignment: { vertical: 'center' },
      }
      if (c === 0) {
        return {
          ...base,
          font: { bold: true, sz: 10.5, color: { rgb: EXPORT_COLORS.red } },
        }
      }
      return {
        ...base,
        font: { bold: true, sz: 10.5, color: { rgb: EXPORT_COLORS.ink } },
        alignment: { ...base.alignment, horizontal: 'center' },
      }
    }
    return {}
  })

  const workbook = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(workbook, sheet, 'Peserta')
  XLSX.utils.book_append_sheet(workbook, summarySheet, 'Ringkasan')
  XLSX.writeFile(workbook, `data-peserta-event-${formatFileStamp()}.xlsx`, {
    bookType: 'xlsx',
  })
}
