import { download } from './backup'
import { day } from './model'
export type Sheet = (string | number)[][]
export function safe(value: string) {
  const clean = value.replace(/\p{Cc}/gu, ' ')
  return /^[\s\uFEFF]*[=+@\-＝＋＠－]/.test(clean) ? "'" + clean : clean
}
export const csv = (sheet: Sheet) =>
  sheet
    .map((row) =>
      row
        .map((cell) =>
          typeof cell === 'number' ? cell.toFixed(2) : '"' + safe(cell).replaceAll('"', '""') + '"',
        )
        .join(','),
    )
    .join('\r\n')
export function excel(sheet: Sheet) {
  const escape = (s: string) =>
    safe(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
  const rows = sheet
    .map(
      (row) =>
        '<Row>' +
        row
          .map((cell) =>
            typeof cell === 'number'
              ? `<Cell><Data ss:Type="Number">${cell.toFixed(2)}</Data></Cell>`
              : `<Cell><Data ss:Type="String">${escape(cell)}</Data></Cell>`,
          )
          .join('') +
        '</Row>',
    )
    .join('')
  return `<?xml version="1.0" encoding="UTF-8"?><?mso-application progid="Excel.Sheet"?><Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"><Worksheet ss:Name="Report"><Table><Column ss:Width="130" ss:Span="9"/>${rows}</Table></Worksheet></Workbook>`
}
export function exportSheet(sheet: Sheet, xml = false) {
  if (xml) download(day() + '-report.xml', excel(sheet), 'application/vnd.ms-excel')
  else download(day() + '-report.csv', '\ufeff' + csv(sheet), 'text/csv;charset=utf-8')
}
