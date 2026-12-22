/** Exportação do plano de corte em CSV e PDF. */
import { toCSV } from './cutlist.js';

/** No navegador usa <a download>; dentro do claude.ai usa a API de download da página. */
async function save(filename, blob) {
  if (window.claude?.use) {
    const api = await window.claude.use('downloads');
    if (!api) throw new Error('Este visualizador não permite baixar arquivos aqui.');
    return api.save({ filename, data: blob });
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

export const exportCSV = (cut) => save('plano-de-corte.csv', new Blob([toCSV(cut)], { type: 'text/csv;charset=utf-8' }));

const loadScript = (src) => new Promise((ok, fail) => {
  const s = document.createElement('script');
  s.src = src; s.onload = ok; s.onerror = () => fail(new Error(`Não foi possível carregar ${src}`));
  document.head.append(s);
});
let pdfLib;
const loadPDF = () => (pdfLib ??= loadScript('./vendor/jspdf.umd.min.js').then(() => loadScript('./vendor/jspdf.plugin.autotable.min.js')).catch((e) => { pdfLib = null; throw e; }));

export async function buildPDF(model, cut) {
  await loadPDF();
  const { params: p } = model, T = cut.totals;
  const doc = new window.jspdf.jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const nf = (v, d = 0) => v.toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });
  const wine = [116, 32, 47];
  doc.setFontSize(17); doc.setTextColor(...wine); doc.text('Plano de corte: armário para sótão em pinus', 14, 16);
  doc.setFontSize(9.5); doc.setTextColor(60);
  doc.text([
    `Armário ${nf(p.length)} × ${nf(p.depth)} mm. Teto: A ${nf(p.ceilingA)}, B ${nf(p.ceilingB)} (a ${nf(p.ceilingBx)}), C ${nf(p.ceilingC)} mm. Folga ${nf(p.gap)} mm. Gerado em ${new Date().toLocaleDateString('pt-BR')}.`,
    `Madeira líquida ${nf(T.volume, 3)} m³. Comprar ${T.boardsToBuy} tábuas de ${nf(p.stockBoard)} mm. Aproveitamento ${nf(T.usage * 100, 1)}%. Corte de serra ${nf(p.kerf, 1)} mm.`,
    'Peças "Estimado" dependem de medidas ainda não conferidas no local. Comprimentos inclinados são de ponta a ponta do blank.',
  ], 14, 23);
  const opt = { theme: 'striped', rowPageBreak: 'avoid', styles: { fontSize: 8, cellPadding: 1.3 }, headStyles: { fillColor: wine }, margin: { left: 14, right: 14 } };
  doc.autoTable({ ...opt, startY: 38, columnStyles: { 0: { cellWidth: 52 }, 5: { cellWidth: 52 }, 6: { cellWidth: 34 }, 7: { cellWidth: 27 } },
    head: [['Identificação', 'Qtd.', 'Compr.', 'Larg.', 'Esp.', 'Material', 'Aplicação', 'Origem', 'Situação']],
    body: cut.list.map((r) => [r.name, r.qty, nf(r.len), nf(r.wid), nf(r.thk), `${r.material} (${r.section})`, r.app, r.source, r.pending.length ? `Estimado: ${r.pending.join(', ')}` : 'Definitivo']) });
  doc.autoTable({ ...opt, startY: doc.lastAutoTable.finalY + 8, columnStyles: { 0: { cellWidth: 62 }, 2: { cellWidth: 20 } },
    head: [['Barra', 'Peças em sequência (mm)', 'Sobra (mm)']],
    body: cut.groups.flatMap((g) => [
      ...g.bars.filter((b) => b.pieces.length).map((b, i) => [`${g.label}, nº ${i + 1}${g.existing ? ' (existente)' : ''}`, b.pieces.map((q) => `${q.name} ${nf(q.len)}`).join(' + '), nf(b.free)]),
      ...g.oversize.map((q) => [g.label, `${q.name} ${nf(q.len)}: MAIOR QUE A BARRA`, '-']),
    ]) });
  doc.autoTable({ ...opt, startY: doc.lastAutoTable.finalY + 8, head: [['Ferragem (quantidade visual, não dimensionada)', 'Qtd.']], body: cut.hardware.map((h) => [h.name, h.qty]) });
  return doc;
}
export const exportPDF = async (model, cut) => save('plano-de-corte.pdf', (await buildPDF(model, cut)).output('blob'));
