import React, { useState, useEffect, useCallback } from 'react';


export default function ConsultaFacturasView() {
  const obtenerFechaHoy = () => {
  const hoy = new Date();
  const anio = hoy.getFullYear();
  const mes = String(hoy.getMonth() + 1).padStart(2, '0');
  const dia = String(hoy.getDate()).padStart(2, '0');

  return `${anio}-${mes}-${dia}`;
};

  const [fechaInicio, setFechaInicio] = useState(obtenerFechaHoy);
  const [fechaFin, setFechaFin] = useState(obtenerFechaHoy);

const usuarioSesion = JSON.parse(
  localStorage.getItem('usuario') || '{}'
);

const esAdmin = usuarioSesion.rol?.toLowerCase() === 'admin';

const [usuarioId, setUsuarioId] = useState('');
const [clienteFiltro, setClienteFiltro] = useState('');
const [usuarios, setUsuarios] = useState([]);

  const [estado, setEstado] = useState('Todos');
  const [facturas, setFacturas] = useState([]);
  const [toastMsg, setToastMsg] = useState('');
  const [showToast, setShowToast] = useState(false);

  const fechaMX = (fechaStr) => {
  if (!fechaStr) return '';

    // Separa la parte de la fecha y la hora (soporta 'T' o espacio)
    const [fecha, horaCompleta = ''] = fechaStr.split(/[T ]/);
    const partes = fecha.split('-');

    if (partes.length < 3) return fechaStr;

    const [y, m, d] = partes;
    
    // Limpia milisegundos o sufijos de zona horaria (Z, -06:00) si existieran
    const hora = horaCompleta.split('.')[0].replace(/Z|[+-]\d{2}:\d{2}$/, '');

    return hora ? `${d}/${m}/${y} ${hora}` : `${d}/${m}/${y}`;
  };

  // Formato de moneda MXN
  const moneda = (valor) => {
    const num = typeof valor === 'number' ? valor : parseFloat(valor) || 0;
    return num.toLocaleString('es-MX', {
      style: 'currency',
      currency: 'MXN',
      minimumFractionDigits: 2
    });
  };

  const mostrarToast = (texto) => {
    setToastMsg(texto);
    setShowToast(true);
    setTimeout(() => {
      setShowToast(false);
    }, 2200);
  };

  const cargarFacturas = useCallback(async () => {
  if (fechaInicio && fechaFin && fechaInicio > fechaFin) {
    mostrarToast('La fecha inicial no puede ser mayor que la fecha final.');
    return;
  }

  try {
    const token = localStorage.getItem('token');

    if (!token) {
      throw new Error('Sesión no válida. Inicia sesión nuevamente.');
    }

    const params = new URLSearchParams({
      estado,
      fecha_inicio: fechaInicio,
      fecha_fin: fechaFin
    });

    if (esAdmin && usuarioId) {
      params.append('usuario_id', usuarioId);
    }

    if (clienteFiltro.trim()) {
      params.append('cliente', clienteFiltro.trim());
    }

    const res = await fetch(
      `http://localhost:8000/api/facturas?${params.toString()}`,
      {
        headers: {
          Authorization: `Bearer ${token}`
        }
      }
    );

    const data = await res.json();

    if (!res.ok) {
      throw new Error(data.detail || 'Error al consultar las facturas');
    }

    setFacturas(data);

  } catch (error) {
    console.error('Error al consultar facturas:', error);
    setFacturas([]);
    mostrarToast(error.message || 'No fue posible consultar las facturas.');
  }
}, [
  fechaInicio,
  fechaFin,
  estado,
  usuarioId,
  clienteFiltro,
  esAdmin
]);

  useEffect(() => {
    cargarFacturas();
  }, [cargarFacturas]);

  const verFactura = (folio) => {
    const factura = facturas.find((f) => f.folio === folio);
    if (!factura) return;

    alert(
      `Factura ${factura.folio}\n\n` +
        `Fecha: ${fechaMX(factura.fecha)}\n` +
        `Cliente: ${factura.cliente}\n` +
        `Total: ${moneda(factura.total)}\n` +
        `Estado: ${factura.estado}`
    );
  };

  const descargarFactura = (folio) => {
    const factura = facturas.find((f) => f.folio === folio);
    if (!factura) return;

    const contenido =
      `FACTURA INTELIGENTE\n` +
      `Folio: ${factura.folio}\n` +
      `Fecha: ${fechaMX(factura.fecha)}\n` +
      `Cliente: ${factura.cliente}\n` +
      `Total: ${moneda(factura.total)}\n` +
      `Estado: ${factura.estado}\n`;

    const blob = new Blob([contenido], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${factura.folio}.txt`;
    a.click();
    URL.revokeObjectURL(url);
    mostrarToast(`Archivo generado para ${factura.folio}`);
  };

  useEffect(() => {
  if (!esAdmin) return;

  const cargarUsuarios = async () => {
    try {
      const token = localStorage.getItem('token');

      const res = await fetch('http://localhost:8000/api/usuarios', {
        headers: {
          Authorization: `Bearer ${token}`
        }
      });

      if (!res.ok) {
        throw new Error('No fue posible consultar los usuarios');
      }

      const data = await res.json();
      setUsuarios(data.filter(u => u.rol?.toLowerCase() === 'facturador'));

    } catch (error) {
      console.error('Error al cargar usuarios:', error);
    }
  };

  cargarUsuarios();
}, [esAdmin]);

const descargarArchivo = async (id, formato) => {
  try {
    const token = localStorage.getItem('token');

    const response = await fetch(
      `http://localhost:8000/api/facturas/${id}/${formato}`,
      {
        headers: {
          Authorization: `Bearer ${token}`
        }
      }
    );

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.detail || 'No fue posible descargar el archivo');
    }

    const blob = await response.blob();
    const url = window.URL.createObjectURL(blob);

    const link = document.createElement('a');
    link.href = url;
    link.download = `Factura_${id}.${formato}`;
    document.body.appendChild(link);
    link.click();

    link.remove();
    window.URL.revokeObjectURL(url);

  } catch (error) {
    mostrarToast(error.message);
  }
};

const enviarPorCorreo = async (id) => {
  try {
    const token = localStorage.getItem('token');

    const response = await fetch(
      `http://localhost:8000/api/facturas/${id}/enviar-correo`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`
        }
      }
    );

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.detail || 'No fue posible enviar la factura');
    }

    mostrarToast(data.message);

  } catch (error) {
    mostrarToast(error.message);
  }
};

const getEstadoClass = (estadoStr) => {
    const normalizado = String(estadoStr || '').toLowerCase();

    if (normalizado.includes('pendiente')) return 'status-pendiente';
    if (normalizado.includes('timbrad')) return 'status-timbrada';
    if (normalizado.includes('cancel')) return 'status-cancelada';

    return 'status-default';
  };

  const descargarPDF = async (facturaId) => {
  try {
    const token = localStorage.getItem('token');
    const response = await fetch(
      `http://localhost:8000/api/facturas/${facturaId}/pdf`,
      {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`
        }
      }
    );

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.detail || 'Error al descargar PDF');
    }

    const blob = await response.blob();

    const url = window.URL.createObjectURL(blob);

    const link = document.createElement('a');
    link.href = url;
    link.download = `factura_${facturaId}.pdf`;

    document.body.appendChild(link);
    link.click();

    link.remove();
    window.URL.revokeObjectURL(url);

  } catch (error) {
    console.error('Error descargando PDF:', error);
    alert(error.message);
  }
};

const facturaTimbrada = (factura) =>
  factura.estado?.trim().toLowerCase() === 'timbrada';

  return (
    <div className="consulta-facturas-page">
      <style>{`
      .uuid-cell {
          max-width: 180px;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
          font-family: monospace;
          font-size: 12px;
        }

        .actions {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  white-space: nowrap;
}

.action-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 34px;
  height: 32px;
  padding: 4px 7px;
  border: 1px solid #ddd;
  border-radius: 5px;
  background: #fff;
  cursor: pointer;
  font-size: 12px;
}

.action-btn:hover {
  background: #eaf2ff;
  border-color: #8ab4f8;
}

.table-responsive {
  width: 100%;
  overflow-x: auto;
  -webkit-overflow-scrolling: touch;
}

.facturas-table {
  width: 100%;
  min-width: 1000px;
  border-collapse: collapse;
}

/* Columna de acciones */
.facturas-table th:last-child,
.facturas-table td:last-child {
  min-width: 190px;
  white-space: nowrap;
}

/* Botones */
.actions {
  display: flex;
  flex-wrap: nowrap;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-width: 180px;
}

.action-btn {
  display: inline-flex !important;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  padding: 4px;
  border: 1px solid #ddd;
  border-radius: 5px;
  background: white;
  cursor: pointer;
}

/* Adaptación móvil */
@media screen and (max-width: 768px) {
  .table-responsive {
    overflow-x: auto;
  }

  .facturas-table {
    min-width: 1000px;
  }

  .facturas-table th:last-child,
  .facturas-table td:last-child {
    min-width: 190px;
  }

  .actions {
    justify-content: flex-start;
  }
}

        .consulta-facturas-page {
          --blue: #2563eb;
          --blue-dark: #1d4ed8;
          --text: #17233d;
          --muted: #64748b;
          --border: #e1e7ef;
          --header: #f5f7fb;
          --green: #16834b;
          --green-bg: #dff7e8;
          --white: #fff;

          font-family: Inter, ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif;
          color: var(--text);
          background: #fff;
          min-height: 100vh;
          box-sizing: border-box;
        }

        .consulta-facturas-page .page {
          width: min(1990px, 96%);
          margin: 0 auto;
          padding: 25px 0 40px;
        }

        .consulta-facturas-page h1 {
          margin: 0;
          font-size: 34px;
          letter-spacing: -.02em;
        }

        .consulta-facturas-page .subtitle {
          margin: 7px 0 35px;
          color: var(--muted);
          font-size: 21px;
          font-weight: 600;
        }

        .consulta-facturas-page .filters {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(190px, 1fr));
          gap: 48px;
          align-items: end;
          margin-bottom: 24px;
        }

        .consulta-facturas-page label {
          display: block;
          font-size: 18px;
          font-weight: 800;
          margin-bottom: 9px;
        }

        .consulta-facturas-page input, .consulta-facturas-page select {
          width: 100%;
          height: 66px;
          border: 1px solid #dce3ed;
          border-radius: 9px;
          padding: 0 18px;
          font-size: 18px;
          color: #26334b;
          background: white;
          outline: none;
          box-sizing: border-box;
        }

        .consulta-facturas-page input:focus, .consulta-facturas-page select:focus {
          border-color: #8bb0ff;
          box-shadow: 0 0 0 3px rgba(37,99,235,.12);
        }

        .consulta-facturas-page .date-wrap {
          position: relative;
        }

        .consulta-facturas-page .date-wrap input {
          padding-right: 52px;
        }

        .consulta-facturas-page .calendar {
          position: absolute;
          right: 18px;
          top: 50%;
          transform: translateY(-50%);
          font-size: 25px;
          pointer-events: none;
        }

        .consulta-facturas-page .btn {
          height: 66px;
          border: 0;
          border-radius: 7px;
          background: var(--blue);
          color: white;
          font-size: 20px;
          font-weight: 800;
          cursor: pointer;
          box-shadow: 0 4px 9px rgba(37,99,235,.18);
          transition: background 0.2s;
        }

        .consulta-facturas-page .btn:hover {
          background: var(--blue-dark);
        }

        .consulta-facturas-page .table-card {
          border: 1px solid #e5e9f0;
          border-radius: 17px;
          overflow: hidden;
        }

        .consulta-facturas-page table {
          width: 100%;
          border-collapse: collapse;
        }

        .consulta-facturas-page thead {
          background: var(--header);
        }

        .consulta-facturas-page th, .consulta-facturas-page td {
          padding: 18px 40px;
          text-align: left;
          border-bottom: 1px solid #e9edf3;
          font-size: 18px;
        }

        .consulta-facturas-page th {
          font-weight: 850;
        }

        .consulta-facturas-page td {
          font-weight: 600;
          height: 62px;
        }

        .consulta-facturas-page tbody tr:last-child td {
          border-bottom: 0;
        }

        .consulta-facturas-page th:nth-child(1), .consulta-facturas-page td:nth-child(1) { width: 16%; }
        .consulta-facturas-page th:nth-child(2), .consulta-facturas-page td:nth-child(2) { width: 16%; }
        .consulta-facturas-page th:nth-child(3), .consulta-facturas-page td:nth-child(3) { width: 24%; }
        .consulta-facturas-page th:nth-child(4), .consulta-facturas-page td:nth-child(4) { width: 17%; }
        .consulta-facturas-page th:nth-child(5), .consulta-facturas-page td:nth-child(5) { width: 18%; }
        .consulta-facturas-page th:last-child, .consulta-facturas-page td:last-child { width: 12%; text-align: center; }

        /* Estilos base del badge de estado */
        .consulta-facturas-page .status {
          display: inline-block;
          padding: 6px 14px;
          border-radius: 8px;
          font-weight: 800;
          font-size: 14px;
          white-space: nowrap;
        }

        /* Pendiente en Rojo */
        .consulta-facturas-page .status-pendiente {
          background-color: #fee2e2;
          color: #dc2626;
          border: 1px solid #fca5a5;
        }

        /* Timbrada en Verde */
        .consulta-facturas-page .status-timbrada {
          background-color: var(--green-bg);
          color: var(--green);
          border: 1px solid #86efac;
        }

        /* Cancelada en Gris / Neutro */
        .consulta-facturas-page .status-cancelada {
          background-color: #f1f5f9;
          color: #64748b;
          border: 1px solid #cbd5e1;
        }

        .consulta-facturas-page .status-default {
          background-color: #f8fafc;
          color: #334155;
          border: 1px solid #e2e8f0;
        }
        .consulta-facturas-page .actions {
          display: flex;
          justify-content: center;
          gap: 30px;
        }

        .consulta-facturas-page .action-btn {
          border: 0;
          background: transparent;
          color: var(--blue);
          font-size: 25px;
          cursor: pointer;
          padding: 3px;
          transition: transform 0.2s, color 0.2s;
        }

        .consulta-facturas-page .action-btn:hover {
          color: var(--blue-dark);
          transform: scale(1.08);
        }

        .consulta-facturas-page .empty {
          text-align: center;
          padding: 35px;
          color: var(--muted);
          font-weight: 600;
        }

        .consulta-facturas-page .toast {
          position: fixed;
          right: 24px;
          bottom: 24px;
          background: #0f172a;
          color: #fff;
          padding: 14px 18px;
          border-radius: 9px;
          opacity: 0;
          transform: translateY(8px);
          transition: .25s;
          pointer-events: none;
        }

        .consulta-facturas-page .toast.show {
          opacity: 1;
          transform: translateY(0);
        }

        @media(max-width:1000px) {
          .consulta-facturas-page .filters { grid-template-columns: 1fr 1fr; gap: 20px; }
          .consulta-facturas-page .btn { width: 100%; }
          .consulta-facturas-page .table-card { overflow-x: auto; }
          .consulta-facturas-page table { min-width: 950px; }
        }

        @media(max-width:600px) {
          .consulta-facturas-page .filters { grid-template-columns: 1fr; }
          .consulta-facturas-page h1 { font-size: 28px; }
          .consulta-facturas-page .subtitle { font-size: 17px; }
        }

        button:disabled {
          opacity: 0.45;
          cursor: not-allowed;
          pointer-events: none;
        }
      `}</style>

      <div className="page">
        <h1>Consulta de facturas</h1>
        <p className="subtitle">
  {esAdmin
    ? 'Consulta todas las facturas y filtra por facturador o cliente.'
    : 'Consulta exclusivamente tus propias facturas.'}
</p>

        <section className="filters">
          <div>
            <label htmlFor="fechaInicio">Fecha inicio</label>
            <div className="date-wrap">
              <input
                type="date"
                id="fechaInicio"
                value={fechaInicio}
                onChange={(e) => setFechaInicio(e.target.value)}
              />
              <span className="calendar">▣</span>
            </div>
          </div>

          <div>
            <label htmlFor="fechaFin">Fecha fin</label>
            <div className="date-wrap">
              <input
                type="date"
                id="fechaFin"
                value={fechaFin}
                onChange={(e) => setFechaFin(e.target.value)}
              />
              <span className="calendar">▣</span>
            </div>
          </div>

          {/*esAdmin && (
  <div>
    <label htmlFor="usuarioId">Facturador</label>

    <select
      id="usuarioId"
      value={usuarioId}
      onChange={(e) => setUsuarioId(e.target.value)}
    >
      <option value="">Todos los usuarios</option>

      {usuarios.map((usuario) => (
        <option key={usuario.id} value={usuario.id}>
          {usuario.nombre}
        </option>
      ))}
    </select>
  </div>
)*/
}

<div>
  <label htmlFor="clienteFiltro">Cliente</label>

  <input
    type="text"
    id="clienteFiltro"
    placeholder="Nombre o RFC del cliente"
    value={clienteFiltro}
    onChange={(e) => setClienteFiltro(e.target.value)}
  />
</div>

          <div>
            <label htmlFor="estado">Estado</label>
            <select
              id="estado"
              value={estado}
              onChange={(e) => setEstado(e.target.value)}
            >
              <option value="Todos">Todos</option>
              <option value="Timbrada">Timbrada</option>
              <option value="Pendiente">Pendiente</option>
              <option value="Cancelada">Cancelada</option>
            </select>
          </div>

          {/* 
            <button className="btn" onClick={cargarFacturas}>
              Buscar
            </button> 
            */}
        </section>

        <section className="table-card">
          <div className="table-responsive">
  <table className="facturas-table">
            <thead>
              <tr>
                <th>Folio</th>
                <th>Fecha</th>
                <th>Cliente</th>
                <th>UUID fiscal</th>
                <th>Total</th>
                <th>Estado</th>
                <th>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {facturas.length === 0 ? (
                <tr>
                  <td colSpan="7" className="empty">
                    No se encontraron facturas.
                  </td>
                </tr>
              ) : (
                facturas.map((f, index) => (
                  <tr key={index}>
                    <td>{f.folio}</td>
                    <td>{fechaMX(f.fecha)}</td>
                    <td>{f.cliente} ({f.rfc_cliente})</td>
                    <td className="uuid-cell" title={f.uuid_fiscal || ''}>
                      {f.uuid_fiscal || 'Pendiente'}
                    </td>
                    <td>{moneda(f.total)}</td>
                    <td>
                      {/* Badge con color dinámico */}
                      <span className={`status ${getEstadoClass(f.estado)}`}>
                        {f.estado}
                      </span>
                    </td>
                    <td>
                      <div className="actions">
                        {/* Descargar PDF */}
                        <button
                          className="action-btn"
                          title="Descargar PDF"
                          onClick={() => descargarPDF(f.id)}
                          disabled={!facturaTimbrada(f)}
                        >
                          <p style={{ fontSize: "14px", margin: 0 }}>PDF</p>
                        </button>

                        {/* Descargar XML */}
                        <button
                          className="action-btn"
                          title="Descargar XML"
                          onClick={() => descargarArchivo(f.id, 'xml')}
                          disabled={!facturaTimbrada(f)}
                        >
                          <p style={{ fontSize: "14px", margin: 0 }}>XML</p>
                        </button>

                        {/* Enviar por correo */}
                        <button
                          className="action-btn"
                          title="Enviar por correo"
                          onClick={() => enviarPorCorreo(f.id)}
                          disabled={!facturaTimbrada(f)}
                        >
                          <p style={{ fontSize: "14px", margin: 0 }}>Correo</p>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
          </div>
        </section>
      </div>

      <div className={`toast ${showToast ? 'show' : ''}`}>{toastMsg}</div>
    </div>
  );
}