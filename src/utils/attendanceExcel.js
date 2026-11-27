import ExcelJS from 'exceljs';

const fechaCorta = fecha => {
  const [year, month, day] = fecha.split('-');
  return `${day}/${month}/${year.slice(2)}`;
};

export function matrizAsistencia(datos) {
  const fechas = [...new Set(datos.fechas || [])].sort();
  const alumnos = [...(datos.alumnos || [])].sort((a, b) =>
    (a.nombreReal || a.usuario || '').localeCompare(b.nombreReal || b.usuario || '', 'es', { sensitivity: 'base' }));
  const registros = new Map((datos.registros || []).map(r => [`${r.alumnoId}:${r.fecha}`, r]));
  return { fechas, filas: alumnos.map((alumno, index) => {
    const marcas = fechas.map(fecha => registros.get(`${alumno.id}:${fecha}`)?.estado);
    return [index + 1, alumno.nombreReal || alumno.usuario, alumno.usuario,
      ...marcas.map(estado => estado === 'presente' ? '.' : estado === 'falta' ? 'x' : estado === 'justificada' ? 'J' : ''),
      marcas.filter(estado => estado === 'presente').length,
      marcas.filter(estado => estado === 'falta').length,
      marcas.filter(estado => estado === 'justificada').length];
  }) };
}

export async function generarExcelAsistencia(datos) {
  const { fechas, filas } = matrizAsistencia(datos);
  const book = new ExcelJS.Workbook();
  book.creator = 'HECHI GO';
  const sheet = book.addWorksheet(`Parcial ${datos.periodo}`, {
    views: [{ state: 'frozen', xSplit: 3, ySplit: 3 }]
  });
  const totalColumnas = 3 + fechas.length + 3;
  sheet.columns = [
    { width: 6 }, { width: 43 }, { width: 28 },
    ...fechas.map(() => ({ width: 12 })),
    { width: 10 }, { width: 10 }, { width: 10 }
  ];
  sheet.mergeCells(1, 1, 1, totalColumnas);
  sheet.getCell(1, 1).value = `Control de asistencias · Parcial ${datos.periodo}`;
  sheet.mergeCells(2, 1, 2, totalColumnas);
  sheet.getCell(2, 1).value = '. = asistencia   x = falta   J = falta justificada   ·   Casillas vacías = fechas pendientes';
  sheet.addRow(['No.', 'Nombre real', 'Usuario', ...fechas.map(fechaCorta), 'A', 'F', 'J']);
  sheet.addRows(filas);
  sheet.getRow(1).height = 28;
  sheet.getRow(2).height = 24;
  sheet.getRow(3).height = 26;
  for (const rowNumber of [1, 3]) {
    const row = sheet.getRow(rowNumber);
    row.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: rowNumber === 1 ? 16 : 11 };
    row.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF19334D' } };
    row.alignment = { vertical: 'middle', horizontal: rowNumber === 1 ? 'left' : 'center' };
  }
  sheet.getRow(2).font = { italic: true, color: { argb: 'FF334155' }, size: 10 };
  sheet.getRow(2).alignment = { vertical: 'middle' };
  for (let rowNumber = 4; rowNumber <= sheet.rowCount; rowNumber += 1) {
    const row = sheet.getRow(rowNumber);
    row.height = 23;
    row.alignment = { vertical: 'middle', horizontal: 'center' };
    if (rowNumber % 2 === 0) row.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF0F5FA' } };
    row.getCell(2).alignment = { vertical: 'middle', horizontal: 'left' };
    row.getCell(3).alignment = { vertical: 'middle', horizontal: 'left' };
    for (let column = 4; column < 4 + fechas.length; column += 1) {
      const cell = row.getCell(column);
      if (cell.value === '.') cell.font = { bold: true, color: { argb: 'FF157347' } };
      if (cell.value === 'x') cell.font = { bold: true, color: { argb: 'FFB42335' } };
      if (cell.value === 'J') cell.font = { bold: true, color: { argb: 'FF9A6700' } };
    }
  }
  sheet.autoFilter = { from: { row: 3, column: 1 }, to: { row: Math.max(3, sheet.rowCount), column: totalColumnas } };
  sheet.pageSetup = { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 };
  return book.xlsx.writeBuffer();
}
