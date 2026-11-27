import assert from 'node:assert/strict';
import { test } from 'node:test';
import ExcelJS from 'exceljs';
import { generarExcelAsistencia, matrizAsistencia } from '../src/utils/attendanceExcel.js';

test('attendance spreadsheet keeps roster order, marks, and counts', async () => {
  const datos = {
    periodo: 3,
    fechas: ['2026-11-24', '2026-11-23'],
    alumnos: [
      { id: '2', nombreReal: 'Zoe', usuario: 'z' },
      { id: '1', nombreReal: 'Ana', usuario: 'a' }
    ],
    registros: [
      { alumnoId: '1', fecha: '2026-11-23', estado: 'presente' },
      { alumnoId: '1', fecha: '2026-11-24', estado: 'falta' },
      { alumnoId: '2', fecha: '2026-11-23', estado: 'justificada' }
    ]
  };
  const { fechas, filas } = matrizAsistencia(datos);
  assert.deepEqual(fechas, ['2026-11-23', '2026-11-24']);
  assert.deepEqual(filas, [
    [1, 'Ana', 'a', '.', 'x', 1, 1, 0],
    [2, 'Zoe', 'z', 'J', '', 0, 0, 1]
  ]);
  const book = new ExcelJS.Workbook();
  await book.xlsx.load(await generarExcelAsistencia(datos));
  const sheet = book.getWorksheet('Parcial 3');
  assert.equal(sheet.getRow(3).getCell(4).value, '23/11/26');
  assert.equal(sheet.getRow(4).getCell(4).value, '.');
  assert.equal(sheet.getRow(4).getCell(5).value, 'x');
  assert.equal(sheet.getRow(5).getCell(4).value, 'J');
});
