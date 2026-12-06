const escaparHTML = (texto) =>
  String(texto ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

export const imprimirRecetaPDF = (receta) => {
  if (!receta) return;

  const fechaEmision = new Date().toLocaleDateString('es-MX', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });

  const filasTratamientos = (receta.tratamientos || [])
    .map(
      (t, idx) => `
      <tr>
        <td style="padding:10px 12px;border-bottom:1px solid #dce5e0;font-weight:600;color:#1b2a38;">${idx + 1}. ${escaparHTML(t.nombre_farmaco)}</td>
        <td style="padding:10px 12px;border-bottom:1px solid #dce5e0;color:#4a586e;">${escaparHTML(t.dosis)}</td>
        <td style="padding:10px 12px;border-bottom:1px solid #dce5e0;color:#4a586e;">${escaparHTML(t.frecuencia)}</td>
        <td style="padding:10px 12px;border-bottom:1px solid #dce5e0;color:#4a586e;">${escaparHTML(t.duracion)}</td>
      </tr>`
    )
    .join('');

  const html = `<!doctype html>
<html lang="es">
  <head>
    <meta charset="UTF-8" />
    <title>Receta #${escaparHTML(receta.id_consulta)} — Clínica DOMA</title>
    <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Marcellus&display=swap" rel="stylesheet" />
    <style>
      * { box-sizing: border-box; }
      body {
        margin: 0;
        padding: 32px;
        font-family: 'Inter', sans-serif;
        color: #1b2a38;
        background: #f8faf9;
      }
      .sheet {
        max-width: 780px;
        margin: 0 auto;
        background: #ffffff;
        border: 1px solid #dce5e0;
        border-radius: 14px;
        overflow: hidden;
      }
      .header {
        background: #064e46;
        color: #ffffff;
        padding: 24px 32px;
        display: flex;
        justify-content: space-between;
        align-items: center;
      }
      .brand-title {
        font-family: 'Marcellus', serif;
        font-size: 28px;
        letter-spacing: 0.16em;
        margin: 0;
      }
      .brand-sub {
        font-size: 11px;
        letter-spacing: 0.22em;
        text-transform: uppercase;
        color: #8eb19d;
        margin-top: 4px;
      }
      .folio {
        text-align: right;
        font-size: 12px;
        line-height: 1.6;
      }
      .body { padding: 28px 32px; }
      .grid {
        display: grid;
        grid-template-columns: repeat(2, 1fr);
        gap: 14px;
        background: #f8faf9;
        border: 1px solid #dce5e0;
        border-radius: 10px;
        padding: 16px;
        margin-bottom: 22px;
        font-size: 12.5px;
      }
      .label {
        font-size: 10px;
        text-transform: uppercase;
        letter-spacing: 0.08em;
        color: #4a586e;
        font-weight: 700;
        display: block;
        margin-bottom: 3px;
      }
      .section-title {
        font-family: 'Marcellus', serif;
        color: #064e46;
        font-size: 16px;
        margin: 0 0 10px 0;
        border-bottom: 1.5px solid #8eb19d;
        padding-bottom: 6px;
      }
      .diag-box {
        background: #f8faf9;
        border-left: 4px solid #064e46;
        padding: 12px 16px;
        border-radius: 6px;
        font-size: 13px;
        line-height: 1.6;
        margin-bottom: 22px;
        white-space: pre-line;
      }
      table {
        width: 100%;
        border-collapse: collapse;
        font-size: 12.5px;
        margin-bottom: 22px;
      }
      th {
        text-align: left;
        background: #edf5f2;
        color: #064e46;
        padding: 10px 12px;
        font-size: 11px;
        text-transform: uppercase;
        letter-spacing: 0.06em;
      }
      .notes {
        background: #fbf5ee;
        border: 1px solid #d3a876;
        border-radius: 8px;
        padding: 12px 16px;
        font-size: 12.5px;
        color: #4a586e;
        margin-bottom: 28px;
      }
      .signature {
        margin-top: 44px;
        display: flex;
        justify-content: space-between;
        align-items: flex-end;
        font-size: 12px;
        color: #4a586e;
      }
      .sig-line {
        width: 240px;
        border-top: 1px solid #4a586e;
        padding-top: 6px;
        text-align: center;
      }
      @media print {
        body { background: #ffffff; padding: 0; }
        .sheet { border: none; border-radius: 0; }
      }
    </style>
  </head>
  <body>
    <div class="sheet">
      <div class="header">
        <div>
          <h1 class="brand-title">DOMA</h1>
          <div class="brand-sub">Clínica DOMA · Receta Médica</div>
        </div>
        <div class="folio">
          <div><strong>Receta #${escaparHTML(receta.id_consulta)}</strong></div>
          <div>Expediente #${escaparHTML(receta.id_expediente)}</div>
          <div>Fecha: ${escaparHTML(receta.fecha_cita || fechaEmision)}</div>
        </div>
      </div>

      <div class="body">
        <div class="grid">
          <div>
            <span class="label">Paciente</span>
            <strong>${escaparHTML(receta.nombre_paciente)}</strong>
          </div>
          <div>
            <span class="label">Número de Paciente</span>
            <strong style="font-family:monospace;color:#064e46;">${escaparHTML(receta.num_paciente)}</strong>
          </div>
          <div>
            <span class="label">Médico Tratante</span>
            <strong>${escaparHTML(receta.nombre_medico || 'Médico de Clínica DOMA')}</strong>
          </div>
          <div>
            <span class="label">Referencia de Cita</span>
            <strong>${receta.num_cita ? `Cita #${escaparHTML(receta.num_cita)}` : 'Seguimiento clínico'}</strong>
          </div>
        </div>

        <h2 class="section-title">Diagnóstico y Notas Clínicas</h2>
        <div class="diag-box">${escaparHTML(receta.sintomas_diagnostico)}</div>

        <h2 class="section-title">Tratamiento Prescrito</h2>
        <table>
          <thead>
            <tr>
              <th>Medicamento</th>
              <th>Dosis</th>
              <th>Frecuencia</th>
              <th>Duración</th>
            </tr>
          </thead>
          <tbody>
            ${filasTratamientos}
          </tbody>
        </table>

        ${
          receta.mot_alta
            ? `<div class="notes"><strong>Indicaciones / Notas de evolución:</strong> ${escaparHTML(receta.mot_alta)}</div>`
            : ''
        }

        <div class="signature">
          <div>
            <strong>Clínica DOMA</strong><br />
            Cuidado, Calma &amp; Profesionalismo
          </div>
          <div class="sig-line">
            <strong>${escaparHTML(receta.nombre_medico || 'Firma del Médico')}</strong><br />
            <span>Firma y Cédula Profesional</span>
          </div>
        </div>
      </div>
    </div>
    <script>
      window.onload = function () {
        window.print();
      };
    </script>
  </body>
</html>`;

  const ventana = window.open('', '_blank', 'width=860,height=920');
  if (!ventana) {
    alert('Permite las ventanas emergentes para generar e imprimir el PDF de la receta.');
    return;
  }
  ventana.document.open();
  ventana.document.write(html);
  ventana.document.close();
};
