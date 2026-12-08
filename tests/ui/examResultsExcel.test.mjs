import assert from 'node:assert/strict';
import { test } from 'node:test';
import ExcelJS from 'exceljs';
import { filasResultadosExamen, generarExcelResultadosExamen } from '../../src/utils/examResultsExcel.js';

test('Excel includes one grade per student and gives exempt students full credit', async () => {
  const examen = {
    titulo: 'Parcial', preguntas: [{}, {}, {}], intentos: [
      { nombre: 'Zoe', usuario: 'zoe', estado: 'disponible', aciertos: 0 },
      { nombre: 'Ana', usuario: 'ana', estado: 'exento', aciertos: 3 },
      { nombre: 'Beto', usuario: 'beto', estado: 'finalizado', aciertos: 2 },
      { nombre: 'Cora', usuario: 'cora', estado: 'bloqueado', aciertos: 0 }
    ]
  };
  const filas = filasResultadosExamen(examen);
  assert.deepEqual(filas.map(fila => fila[1]), ['Ana', 'Beto', 'Cora', 'Zoe']);
  assert.deepEqual(filas[0].slice(3, 8), ['Exento', 3, 3, 1, 10]);
  assert.equal(filas[3][6], null);
  assert.equal(filas[3][7], null);
  const book = new ExcelJS.Workbook();
  await book.xlsx.load(await generarExcelResultadosExamen(examen));
  const sheet = book.getWorksheet('Resultados');
  assert.equal(sheet.getCell('B5').value, 'Ana');
  assert.equal(sheet.getCell('H5').value, 10);
  assert.equal(sheet.getCell('H8').value, null);
  assert.equal(sheet.rowCount, 8);
});
