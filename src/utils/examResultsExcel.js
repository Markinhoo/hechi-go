import ExcelJS from 'exceljs';

const ESTADOS = {
  disponible: 'Sin presentar',
  en_curso: 'En curso',
  bloqueado: 'Bloqueado',
  finalizado: 'Finalizado',
  exento: 'Exento'
};

export function filasResultadosExamen(examen) {
  return [...(examen.intentos || [])]
    .sort((a, b) => (a.nombre || a.usuario || '').localeCompare(b.nombre || b.usuario || '', 'es', { sensitivity: 'base' }))
    .map((intento, index) => {
      const terminado = ['finalizado', 'bloqueado', 'exento'].includes(intento.estado);
      const total = Number(examen.total ?? examen.preguntas?.length ?? intento.total ?? 0);
      const aciertos = intento.estado === 'exento' ? total : terminado ? Number(intento.aciertos || 0) : null;
      return [index + 1, intento.nombre || intento.usuario || '', intento.usuario || '',
        ESTADOS[intento.estado] || intento.estado || 'Sin presentar', aciertos, total,
        terminado && total ? aciertos / total : null,
        terminado && total ? Math.round(aciertos * 100 / total) / 10 : null];
    });
}

export async function generarExcelResultadosExamen(examen) {
  const book = new ExcelJS.Workbook();
  book.creator = 'HECHI GO';
  const sheet = book.addWorksheet('Resultados', { views: [{ state: 'frozen', ySplit: 4 }] });
  sheet.columns = [
    { width: 7 }, { width: 43 }, { width: 27 }, { width: 18 },
    { width: 13 }, { width: 13 }, { width: 16 }, { width: 20 }
  ];
  sheet.mergeCells('A1:H1');
  sheet.getCell('A1').value = 'Resultados · Examen parcial';
  sheet.mergeCells('A2:H2');
  sheet.getCell('A2').value = `${examen.titulo || 'Examen parcial'} · ${examen.total ?? examen.preguntas?.length ?? 0} preguntas`;
  sheet.mergeCells('A3:H3');
  sheet.getCell('A3').value = 'Las casillas de calificación vacías indican que el alumno aún no presentó el examen.';
  sheet.addRow(['No.', 'Nombre real', 'Usuario', 'Estado', 'Aciertos', 'Preguntas', 'Porcentaje', 'Calificación / 10']);
  sheet.addRows(filasResultadosExamen(examen));
  sheet.getRow(1).height = 31;
  sheet.getRow(4).height = 27;
  for (const rowNumber of [1, 4]) {
    const row = sheet.getRow(rowNumber);
    row.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: rowNumber === 1 ? 16 : 11 };
    row.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF19334D' } };
    row.alignment = { vertical: 'middle', horizontal: rowNumber === 1 ? 'left' : 'center' };
  }
  sheet.getRow(2).font = { bold: true, color: { argb: 'FF334155' }, size: 12 };
  sheet.getRow(3).font = { italic: true, color: { argb: 'FF475569' }, size: 10 };
  for (let rowNumber = 5; rowNumber <= sheet.rowCount; rowNumber += 1) {
    const row = sheet.getRow(rowNumber);
    row.height = 24;
    row.alignment = { vertical: 'middle' };
    if (rowNumber % 2 === 0) row.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF0F5FA' } };
    if (row.getCell(4).value === 'Exento') row.getCell(4).font = { bold: true, color: { argb: 'FF157347' } };
    if (row.getCell(4).value === 'Bloqueado') row.getCell(4).font = { bold: true, color: { argb: 'FFB42335' } };
    row.getCell(7).numFmt = '0%';
    row.getCell(8).numFmt = '0.0';
  }
  sheet.autoFilter = { from: { row: 4, column: 1 }, to: { row: Math.max(4, sheet.rowCount), column: 8 } };
  sheet.pageSetup = { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 };
  return book.xlsx.writeBuffer();
}
