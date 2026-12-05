import React, { useState, useEffect, useCallback } from 'react';

export default function ConsultaNotasView() {
  const obtenerFechaHoy = () => {
    const hoy = new Date();
    const anio = hoy.getFullYear();
    const mes = String(hoy.getMonth() + 1).padStart(2, '0');
    const dia = String(hoy.getDate()).padStart(2, '0');

    return `${anio}-${mes}-${dia}`;
  };

  const [fechaInicio, setFechaInicio] = useState(obtenerFechaHoy);
  const [fechaFin, setFechaFin] = useState(obtenerFechaHoy);

  const [estado, setEstado] = useState('Todos');
  const [notas, setNotas] = useState([]);
  const [toastMsg, setToastMsg] = useState('');
  const [showToast, setShowToast] = useState(false);
  const [busquedaGlobal, setBusquedaGlobal] = useState(''); // Filtro opcional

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

  const cargarNotas = useCallback(async () => {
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

      if (busquedaGlobal.trim()) {
        params.append('q', busquedaGlobal.trim());
      }

      const res = await fetch(
        `http://localhost:8000/api/notas?${params.toString()}`,
        {
          headers: {
            Authorization: `Bearer ${token}`
          }
        }
      );

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.detail || 'Error al consultar las notas');
      }

      setNotas(data);

    } catch (error) {
      console.error('Error al consultar notas:', error);
      setNotas([]);
      mostrarToast(error.message || 'No fue posible consultar las notas.');
    }
  }, [fechaInicio, fechaFin, estado, busquedaGlobal]);

  useEffect(() => {
    cargarNotas();
  }, [cargarNotas]);

  

  const getEstadoClass = (estadoStr) => {
    const normalizado = String(estadoStr || '').toLowerCase();

    if (normalizado.includes('disponible')) return 'status-timbrada'; // Verde
    if (normalizado.includes('procesando')) return 'status-pendiente'; // Rojo claro
    if (normalizado.includes('cancel')) return 'status-cancelada'; // Gris

    return 'status-default';
  };

  return (
    <div className="consulta-facturas-page">
      <style>{`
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

        .facturas-table th:last-child,
        .facturas-table td:last-child {
          min-width: 120px;
          white-space: nowrap;
        }

        .actions {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 6px;
        }

        .action-btn {
          display: inline-flex !important;
          flex-shrink: 0;
          align-items: center;
          justify-content: center;
          min-width: 34px;
          height: 34px;
          padding: 4px 10px;
          border: 1px solid #ddd;
          border-radius: 5px;
          background: white;
          cursor: pointer;
          color: var(--blue);
          font-weight: 600;
          transition: transform 0.2s, border-color 0.2s;
        }

        .action-btn:hover {
          background: #eaf2ff;
          border-color: #8ab4f8;
          transform: scale(1.05);
        }

        @media screen and (max-width: 768px) {
          .table-responsive { overflow-x: auto; }
          .facturas-table { min-width: 1000px; }
          .facturas-table th:last-child,
          .facturas-table td:last-child { min-width: 120px; }
          .actions { justify-content: flex-start; }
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

        .consulta-facturas-page th { font-weight: 850; }
        .consulta-facturas-page td { font-weight: 600; height: 62px; }
        .consulta-facturas-page tbody tr:last-child td { border-bottom: 0; }

        .consulta-facturas-page th:nth-child(1), .consulta-facturas-page td:nth-child(1) { width: 10%; }
        .consulta-facturas-page th:nth-child(2), .consulta-facturas-page td:nth-child(2) { width: 15%; }
        .consulta-facturas-page th:nth-child(3), .consulta-facturas-page td:nth-child(3) { width: 25%; }
        .consulta-facturas-page th:nth-child(4), .consulta-facturas-page td:nth-child(4) { width: 15%; }
        .consulta-facturas-page th:nth-child(5), .consulta-facturas-page td:nth-child(5) { width: 15%; text-align: center;}
        .consulta-facturas-page th:last-child, .consulta-facturas-page td:last-child { width: 10%; text-align: center; }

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
          .consulta-facturas-page .table-card { overflow-x: auto; }
          .consulta-facturas-page table { min-width: 950px; }
        }

        @media(max-width:600px) {
          .consulta-facturas-page .filters { grid-template-columns: 1fr; }
          .consulta-facturas-page h1 { font-size: 28px; }
          .consulta-facturas-page .subtitle { font-size: 17px; }
        }
      `}</style>

      <div className="page">
        <h1>Consulta de notas</h1>
        <p className="subtitle">Consulta todas las notas registradas en el sistema.</p>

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

          <div>
            <label htmlFor="busquedaGlobal">Buscar descripción</label>
            <input
              type="text"
              id="busquedaGlobal"
              placeholder="Buscar..."
              value={busquedaGlobal}
              onChange={(e) => setBusquedaGlobal(e.target.value)}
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
              <option value="Disponible">Disponible</option>
              <option value="Procesando">Procesando</option>
              <option value="Cancelada">Cancelada</option>
            </select>
          </div>
        </section>

        <section className="table-card">
          <div className="table-responsive">
            <table className="facturas-table">
              <thead>
                <tr>
                  <th>ID / Folio</th>
                  <th>Fecha de Emisión</th>
                  <th>Descripción General</th>
                  <th>Total Importe</th>
                  <th>Estado</th>
                </tr>
              </thead>
              <tbody>
                {notas.length === 0 ? (
                  <tr>
                    <td colSpan="6" className="empty">
                      No se encontraron notas en este periodo.
                    </td>
                  </tr>
                ) : (
                  notas.map((n, index) => {
                    // Cálculo local del total en base a sus conceptos unidos
                    const totalCalculado = n.conceptos_nota 
                      ? n.conceptos_nota.reduce((acc, curr) => acc + (parseFloat(curr.importe) || 0), 0)
                      : n.total_importe; // o usar un total calculado desde el backend

                    return (
                      <tr key={index}>
                        <td>{n.id}</td>
                        <td>{fechaMX(n.fecha_emision)}</td>
                        <td>{n.descripcion}</td>
                        <td>{moneda(totalCalculado)}</td>
                        <td style={{ textAlign: 'center' }}>
                          <span className={`status ${getEstadoClass(n.estado)}`}>
                            {n.estado}
                          </span>
                        </td>
                   
                      </tr>
                    );
                  })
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