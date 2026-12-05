import React, { useState, useEffect } from 'react';

const API_URL = (import.meta.env.VITE_API_URL || 'http://localhost:8000').replace(/\/$/, '');

const toArray = (data) => {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.items)) return data.items;
  if (Array.isArray(data?.results)) return data.results;
  if (Array.isArray(data?.clientes)) return data.clientes;
  if (Array.isArray(data?.empresas)) return data.empresas;
  return data ? [data] : [];
};

const pick = (...values) =>
  values.find((value) => value !== undefined && value !== null && value !== '');

export default function CapturaFacturaView() {
  // Inicializar fecha y hora actual en formato local YYYY-MM-DDTHH:mm
  const getInitialFecha = () => {
    const now = new Date();
    now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
    return now.toISOString().slice(0, 16);
  };

  const [formData, setFormData] = useState({
    serie: 'A',
    folio: '',
    fecha: getInitialFecha(),
    lugarExpedicion: '10900',
    formaPago: '03',
    metodoPago: 'PUE',
    moneda: 'MXN',
    exportacion: '01',
    rfcEmisor: '',
    nombreEmisor: '',
    regimenFiscalEmisor: '',
    rfcReceptor: '',
    nombreReceptor: '',
    domicilioFiscalReceptor: '',
    regimenFiscalReceptor: '',
    usoCFDI: ''
  });

  const [conceptos, setConceptos] = useState([]);
  const [clientes, setClientes] = useState([]);
  const [clienteSeleccionado, setClienteSeleccionado] = useState('');
  const [loadingCatalogos, setLoadingCatalogos] = useState(true);
  const [errorCarga, setErrorCarga] = useState('');

  const [jsonResult, setJsonResult] = useState(null);

  // Estados para el flujo de guardado y timbrado
  const [facturaGuardadaId, setFacturaGuardadaId] = useState(null);
  const [timbrando, setTimbrando] = useState(false);
  const [facturaTimbrada, setFacturaTimbrada] = useState(false);
  const [uuidFiscal, setUuidFiscal] = useState('');

  const [notas, setNotas] = useState([]);
  const [notaSeleccionada, setNotaSeleccionada] = useState('');
  const [loadingNotas, setLoadingNotas] = useState(false);
  const [errorNotas, setErrorNotas] = useState('');

  useEffect(() => {
    const cargarDatosIniciales = async () => {
      const token = localStorage.getItem('token');
      if (!token) {
        setErrorCarga('La sesión ha expirado. Inicia sesión nuevamente.');
        setLoadingCatalogos(false);
        return;
      }

      const headers = { Authorization: `Bearer ${token}` };

      try {
        const [empresaRes, clientesRes, folioRes, notasRes] = await Promise.all([
          fetch(`${API_URL}/api/useractual`, { headers }),
          fetch(`${API_URL}/api/clientes`, { headers }),
          fetch(`${API_URL}/api/facturas/siguiente-folio?serie=${formData.serie}`, { headers }),
          fetch(`${API_URL}/api/notas?estado=Disponible`, { headers })
        ]);

        const empresaData = await empresaRes.json();
        const clientesData = await clientesRes.json();
        const notasData = await notasRes.json();

        // 1. Guardar clientes de inmediato si la respuesta fue exitosa
        if (clientesRes.ok) {
          setClientes(toArray(clientesData));
        } else {
          console.error('Error al cargar clientes:', clientesData.detail);
        }

        if (notasRes.ok) {
          setNotas(toArray(notasData));
        } else {
          console.error('Error al cargar notas:', notasData.detail);
        }

        // 2. Procesar datos del emisor / empresa
        if (!empresaRes.ok) {
          throw new Error(empresaData.detail || 'No fue posible cargar los datos del emisor.');
        }

        // folio siguiente
        if (folioRes.ok) {
          const folioData = await folioRes.json();
          setFormData((prev) => ({
            ...prev,
            folio: String(folioData.siguiente_folio)
          }));
        }

        const empresa = toArray(empresaData)[0];
        if (!empresa) {
          throw new Error('El usuario no tiene una empresa/emisor registrada.');
        }

        setFormData((prev) => ({
          ...prev,
          rfcEmisor: pick(empresa.rfc, empresa.Rfc, ''),
          nombreEmisor: pick(
            empresa.razon_social, empresa.nombre, empresa.business_name, empresa.Nombre, ''
          ),
          regimenFiscalEmisor: String(pick(
            empresa.regimen_fiscal, empresa.regimenFiscal, empresa.RegimenFiscal, ''
          ))
        }));

      } catch (error) {
        console.error('Error cargando datos iniciales:', error);
        setErrorCarga(error.message || 'No fue posible cargar los datos iniciales.');
      } finally {
        setLoadingCatalogos(false);
      }
  
  };

    cargarDatosIniciales();
  },[]);

  const handleSeleccionarCliente = (e) => {
    const idSeleccionado = e.target.value;
    setClienteSeleccionado(idSeleccionado);

    const cliente = clientes.find((item) =>
      String(pick(item.id, item.cliente_id, item.uuid, '')) === idSeleccionado
    );

    if (!cliente) {
      setFormData((prev) => ({
        ...prev,
        rfcReceptor: '',
        nombreReceptor: '',
        domicilioFiscalReceptor: '',
        regimenFiscalReceptor: '',
        usoCFDI: ''
      }));
      return;
    }

    setFormData((prev) => ({
      ...prev,
      rfcReceptor: pick(cliente.rfc, cliente.Rfc, ''),
      nombreReceptor: pick(
        cliente.razon_social, cliente.nombre, cliente.Nombre, ''
      ),
      domicilioFiscalReceptor: String(pick(
        cliente.codigo_postal, cliente.domicilio_fiscal_receptor, cliente.codigoPostal, ''
      )),
      regimenFiscalReceptor: String(pick(
        cliente.regimen_fiscal,
      cliente.regimenFiscal,
      cliente.regimenFiscalReceptor,
      cliente.regimen_fiscal_receptor,
    ''
      )),
      usoCFDI: pick(cliente.uso_cfdi, cliente.usoCFDI, prev.usoCFDI)
    }));
  };
const handleSeleccionarNota = async (e) => {
  const notaId = e.target.value;

  setNotaSeleccionada(notaId);
  setErrorNotas('');

  if (!notaId) {
    setConceptos([]);
    return;
  }

  try {
    setLoadingNotas(true);

    // Limpiar conceptos anteriores mientras carga la nueva nota
    setConceptos([]);

    const token = localStorage.getItem('token');

    const response = await fetch(
      `${API_URL}/api/notas/${notaId}`,
      {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`
        }
      }
    );

    const data = await response.json();

    if (!response.ok) {
      throw new Error(
        data.detail || 'Error al consultar la nota.'
      );
    }

    // Cargar automáticamente todos los conceptos de la nota
    const conceptosCargados = (data.conceptos_nota || []).map(
      (item) => ({
        claveProdServ: item.clave_prod_serv,
        claveUnidad: item.clave_unidad,
        cantidad: Number(item.cantidad),
        descripcion: item.descripcion,
        valorUnitario: Number(item.valor_unitario),
        objetoImp: item.objeto_imp,
        importe: Number(item.importe)
      })
    );

    if (conceptosCargados.length === 0) {
      throw new Error('La nota seleccionada no tiene conceptos.');
    }

    setConceptos(conceptosCargados);

  } catch (error) {
    console.error('Error cargando conceptos de la nota:', error);
    setConceptos([]);
    setErrorNotas(error.message);

  } finally {
    setLoadingNotas(false);
  }
};

  // Manejo de cambios en el formulario de datos generales, emisor y receptor
  const handleInputChange = (e) => {
    const { id, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [id]: value
    }));
  };

  // Actualización dinámica de un concepto y recálculo del importe por fila
  const handleConceptoChange = (index, field, value) => {
    const nuevosConceptos = [...conceptos];
    nuevosConceptos[index][field] = value;

    if (field === 'cantidad' || field === 'valorUnitario') {
      const cantidad = parseFloat(nuevosConceptos[index].cantidad) || 0;
      const valorUnitario = parseFloat(nuevosConceptos[index].valorUnitario) || 0;
      nuevosConceptos[index].importe = parseFloat((cantidad * valorUnitario).toFixed(2));
    }

    setConceptos(nuevosConceptos);
  };


  // Eliminar una fila de concepto
  const eliminarConcepto = (index) => {
    if (conceptos.length > 1) {
      setConceptos(conceptos.filter((_, i) => i !== index));
    } else {
      alert('La factura debe contener al menos un concepto.');
    }
  };

  // Cálculo de Subtotal, IVA 16% y Total general
  const subtotal = conceptos.reduce((acc, c) => acc + (parseFloat(c.importe) || 0), 0);
  const totalIva = conceptos.reduce((acc, c) => {
    const imp = parseFloat(c.importe) || 0;
    return acc + (c.objetoImp === '02' ? imp * 0.16 : 0);
  }, 0);
  const total = subtotal + totalIva;

  // Envío de la factura al servidor y generación del Payload CFDI 4.0
  const handleSubmit = async (e) => {
    e.preventDefault();

    if (conceptos.length === 0) {
      alert('Agrega al menos un concepto antes de guardar la factura.');
      return;
    }
    if (!clienteSeleccionado) {
      alert('Selecciona un cliente para continuar.');
      return;
    }

    // Construcción del objeto en estructura oficial CFDI 4.0 del SAT
    const cfdi40Payload = {
      Comprobante: {
        Version: '4.0',
        Serie: formData.serie,
        Fecha: formData.fecha + ':00',
        FormaPago: formData.formaPago,
        MetodoPago: formData.metodoPago,
        LugarExpedicion: formData.lugarExpedicion,
        Moneda: formData.moneda,
        Exportacion: formData.exportacion,
        SubTotal: parseFloat(subtotal.toFixed(2)),
        Total: parseFloat(total.toFixed(2)),
        TipoDeComprobante: 'I',
        Emisor: {
          Rfc: formData.rfcEmisor.toUpperCase(),
          Nombre: formData.nombreEmisor,
          RegimenFiscal: formData.regimenFiscalEmisor
        },
        Receptor: {
          Rfc: formData.rfcReceptor.toUpperCase(),
          Nombre: formData.nombreReceptor,
          DomicilioFiscalReceptor: formData.domicilioFiscalReceptor,
          RegimenFiscalReceptor: formData.regimenFiscalReceptor,
          UsoCFDI: formData.usoCFDI
        },
        Conceptos: conceptos.map((c) => {
          const item = {
            ClaveProdServ: c.claveProdServ,
            ClaveUnidad: c.claveUnidad,
            Cantidad: parseFloat(c.cantidad),
            Descripcion: c.descripcion,
            ValorUnitario: parseFloat(c.valorUnitario),
            Importe: parseFloat(c.importe.toFixed(2)),
            ObjetoImp: c.objetoImp
          };
          if (c.objetoImp === '02') {
            item.Impuestos = {
              Traslados: [
                {
                  Base: parseFloat(c.importe.toFixed(2)),
                  Impuesto: '002',
                  TipoFactor: 'Tasa',
                  TasaOCuota: '0.160000',
                  Importe: parseFloat((c.importe * 0.16).toFixed(2))
                }
              ]
            };
          }
          return item;
        }),
        Impuestos: {
          TotalImpuestosTrasladados: parseFloat(totalIva.toFixed(2)),
          Traslados: [
            {
              Base: parseFloat(subtotal.toFixed(2)),
              Impuesto: '002',
              TipoFactor: 'Tasa',
              TasaOCuota: '0.160000',
              Importe: parseFloat(totalIva.toFixed(2))
            }
          ]
        }
      }
    };

    setJsonResult(cfdi40Payload);

    // Envío al servidor Backend
try {
  const token = localStorage.getItem('token');

  if (!token) {
    throw new Error('No existe un token de autenticación. Inicia sesión nuevamente.');
  }

  const res = await fetch(`${API_URL}/api/facturas`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`
    },
    body: JSON.stringify({
      ...formData,
      conceptos,
      nota_id: notaSeleccionada
        ? Number(notaSeleccionada)
        : null,
      fecha: formData.fecha + ':00'
    })
  });

  const data = await res.json();

  if (res.ok) {
    const folioGenerado = data.folio ?? data.Folio ?? '';
    setFormData((prev) => ({ ...prev, folio: String(folioGenerado) }));
    setJsonResult({
      ...cfdi40Payload,
      Comprobante: {
        ...cfdi40Payload.Comprobante,
        Folio: String(folioGenerado)
      }
    });
    setFacturaGuardadaId(data.id);
    alert(`Factura guardada correctamente. Folio: ${folioGenerado || 'asignado por el servidor'}. ID: ${data.id}. Estado: Pendiente de timbrado.`);
  } else {
    console.error('Error Backend:', res.status, data);

    alert(
      `Error ${res.status}: ${
        data.detail || 'No fue posible guardar la factura.'
      }`
    );
  }

} catch (error) {
  console.error('Error al guardar factura:', error);
  alert(error.message || 'No se pudo conectar al servidor.');
}
  };

const handleTimbrar = async () => {
  if (!facturaGuardadaId) {
    alert('Primero debes guardar la factura.');
    return;
  }

  if (facturaTimbrada || timbrando) {
    return;
  }

  setTimbrando(true);

  try {
    const token = localStorage.getItem('token');

    if (!token) {
      throw new Error('No hay sesión activa. Inicia sesión nuevamente.');
    }

    const res = await fetch(
      `${API_URL}/api/facturas/${facturaGuardadaId}/timbrar`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`
        }
      }
    );

    const data = await res.json();

    if (!res.ok) {
      throw new Error(
        data.detail || 'Facturama no pudo timbrar la factura.'
      );
    }

    if (!data.uuid_fiscal) {
      throw new Error(
        'El backend no devolvió el UUID fiscal de Facturama.'
      );
    }

    setFacturaTimbrada(true);
    setUuidFiscal(data.uuid_fiscal);

    alert(
      `¡Factura timbrada exitosamente!\n\n` +
      `Folio: ${formData.folio}\n` +
      `UUID: ${data.uuid_fiscal}\n` +
      `Estado: ${data.estado}`
    );

  } catch (error) {
    console.error('Error al timbrar factura:', error);

    alert(
      error.message ||
      'Error al conectar con Facturama.'
    );

  } finally {
    setTimbrando(false);
  }
};

  

  return (
    <div className="captura-page">
      <style>{`
        .captura-page {
          background-color: #f1f5f9;
          color: #0f172a;
          padding: 24px;
          min-height: 100vh;
          font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
          box-sizing: border-box;
        }

        .captura-container {
          max-width: 1100px;
          margin: 0 auto;
          background: #ffffff;
          padding: 32px;
          border-radius: 12px;
          box-shadow: 0 4px 20px rgba(0,0,0,0.05);
        }

        .captura-container h1 {
          font-size: 22px;
          color: #1e293b;
          margin-bottom: 20px;
          border-bottom: 2px solid #e2e8f0;
          padding-bottom: 10px;
        }

        .section-title {
          font-size: 16px;
          font-weight: 700;
          color: #2563eb;
          margin: 24px 0 16px 0;
          display: flex;
          align-items: center;
          gap: 8px;
        }

        .form-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
          gap: 16px;
        }

        .form-group {
          display: flex;
          flex-direction: column;
        }

        .form-group label {
          font-size: 13px;
          font-weight: 600;
          color: #475569;
          margin-bottom: 6px;
        }

        .form-group label span {
          color: #ef4444;
        }

        .form-group input, .form-group select {
          padding: 10px;
          border: 1px solid #cbd5e1;
          border-radius: 6px;
          font-size: 14px;
          outline: none;
          transition: border-color 0.2s;
          box-sizing: border-box;
        }

        .form-group input:focus, .form-group select:focus {
          border-color: #2563eb;
          box-shadow: 0 0 0 3px rgba(37, 99, 235, 0.1);
        }

        /* Tabla de Conceptos */
        .table-container {
          overflow-x: auto;
          margin-top: 12px;
        }

        .conceptos-table {
          width: 100%;
          border-collapse: collapse;
          min-width: 800px;
        }

        .conceptos-table th {
          background-color: #f8fafc;
          color: #475569;
          font-size: 12px;
          text-align: left;
          padding: 10px;
          border-bottom: 2px solid #e2e8f0;
        }

        .conceptos-table th span {
          color: #ef4444;
        }

        .conceptos-table td {
          padding: 8px 6px;
          border-bottom: 1px solid #f1f5f9;
        }

        .conceptos-table td input, .conceptos-table td select {
          width: 100%;
          font-size: 13px;
          padding: 6px 8px;
          border: 1px solid #cbd5e1;
          border-radius: 6px;
          outline: none;
          box-sizing: border-box;
        }

        .conceptos-table td input:focus, .conceptos-table td select:focus {
          border-color: #2563eb;
        }

        .btn-add {
          background: #16a34a;
          color: white;
          border: none;
          padding: 8px 16px;
          border-radius: 6px;
          font-size: 13px;
          font-weight: 600;
          cursor: pointer;
          margin-top: 12px;
        }

        .btn-add:hover { background: #15803d; }

        .btn-remove {
          background: #ef4444;
          color: white;
          border: none;
          padding: 6px 10px;
          border-radius: 4px;
          cursor: pointer;
          font-size: 12px;
        }

        .btn-remove:hover { background: #dc2626; }

        /* Sección de Totales */
        .totals-container {
          display: flex;
          justify-content: flex-end;
          margin-top: 24px;
        }

        .totals-box {
          width: 300px;
          background: #f8fafc;
          padding: 16px;
          border-radius: 8px;
          border: 1px solid #e2e8f0;
        }

        .total-row {
          display: flex;
          justify-content: space-between;
          margin-bottom: 8px;
          font-size: 14px;
          color: #475569;
        }

        .total-row.grand-total {
          font-size: 16px;
          font-weight: 800;
          color: #0f172a;
          border-top: 1px solid #cbd5e1;
          padding-top: 8px;
          margin-bottom: 0;
        }

        .btn-submit {
          width: 100%;
          background: #2563eb;
          color: white;
          border: none;
          padding: 14px;
          border-radius: 8px;
          font-size: 16px;
          font-weight: 700;
          cursor: pointer;
          margin-top: 24px;
        }

        .btn-submit:hover { background: #1d4ed8; }

        /* JSON Output Box */
        .json-output {
          margin-top: 32px;
          background: #0f172a;
          color: #38bdf8;
          padding: 20px;
          border-radius: 8px;
          font-family: monospace;
          white-space: pre-wrap;
          max-height: 400px;
          overflow-y: auto;
        }
          /* Contenedor de botones de acción */
  .actions-container {
    display: flex;
    gap: 16px;
    margin-top: 24px;
  }

  .btn-submit {
    flex: 1;
    background: #2563eb;
    color: white;
    border: none;
    padding: 14px;
    border-radius: 8px;
    font-size: 16px;
    font-weight: 700;
    cursor: pointer;
    transition: background 0.2s;
  }
  .btn-submit:hover:not(:disabled) { background: #1d4ed8; }
  .btn-submit:disabled { background: #94a3b8; cursor: not-allowed; }

  .btn-timbrar {
    flex: 1;
    background: #059669;
    color: white;
    border: none;
    padding: 14px;
    border-radius: 8px;
    font-size: 16px;
    font-weight: 700;
    cursor: pointer;
    transition: background 0.2s;
  }
  .btn-timbrar:hover:not(:disabled) { background: #047857; }
  .btn-timbrar:disabled {
    background: #e2e8f0;
    color: #94a3b8;
    cursor: not-allowed;
  }

/* Badges de Estado */
.badge {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 12px;
  border-radius: 9999px;
  font-size: 13px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.5px;
}

/* Estado Pendiente en Rojo */
.badge-pendiente {
  background-color: #fee2e2; /* Rojo claro */
  color: #dc2626;            /* Rojo oscuro */
  border: 1px solid #fca5a5;
}

/* Estado Timbrada en Verde (para cuando cambie) */
.badge-timbrada {
  background-color: #dcfce7; /* Verde claro */
  color: #15803d;            /* Verde oscuro */
  border: 1px solid #86efac;
}

      `}</style>

      <div className="captura-container">
        <h1>Captura de Factura (CFDI 4.0 SAT)</h1>

        {errorCarga && (
          <div role="alert" style={{
            background: '#fef2f2', color: '#b91c1c',
            border: '1px solid #fecaca', padding: '12px 16px',
            borderRadius: '8px', marginBottom: '16px'
          }}>
            {errorCarga}
          </div>
        )}
        {loadingCatalogos && <p role="status">Cargando emisor y clientes...</p>}

        <form onSubmit={handleSubmit}>
          {/* 1. DATOS GENERALES DEL COMPROBANTE */}
          <div className="section-title">📄 Datos Generales del Comprobante</div>
          <div className="form-grid">
            <div className="form-group">
              <label htmlFor="serie">Serie</label>
              <input type="text" id="serie" value={formData.serie} onChange={handleInputChange} />
            </div>
            <div className="form-group">
              <label htmlFor="folio">Folio</label>
              <input
                type="text"
                id="folio"
                value={formData.folio || 'Se asignará al guardar'}
                disabled
                readOnly
                title="El folio consecutivo lo genera el servidor"
              />
            </div>
            <div className="form-group">
              <label htmlFor="fecha">Fecha y Hora <span>*</span></label>
              <input type="datetime-local" id="fecha" required value={formData.fecha} onChange={handleInputChange} />
            </div>
            <div className="form-group">
              <label htmlFor="lugarExpedicion">Código Postal Expedición <span>*</span></label>
              <input
                type="text"
                id="lugarExpedicion"
                placeholder="06000"
                maxLength={5}
                required
                value={formData.lugarExpedicion}
                onChange={handleInputChange}
              />
            </div>
            <div className="form-group">
              <label htmlFor="formaPago">Forma de Pago <span>*</span></label>
              <select id="formaPago" required value={formData.formaPago} onChange={handleInputChange}>
                <option value="01">01 - Efectivo</option>
                <option value="03">03 - Transferencia electrónica</option>
                <option value="04">04 - Tarjeta de crédito</option>
                <option value="99">99 - Por definir</option>
              </select>
            </div>
            <div className="form-group">
              <label htmlFor="metodoPago">Método de Pago <span>*</span></label>
              <select id="metodoPago" required value={formData.metodoPago} onChange={handleInputChange}>
                <option value="PUE">PUE - Pago en una sola exhibición</option>
                <option value="PPD">PPD - Pago en parcialidades o diferido</option>
              </select>
            </div>
            <div className="form-group">
              <label htmlFor="moneda">Moneda <span>*</span></label>
              <select id="moneda" required value={formData.moneda} onChange={handleInputChange}>
                <option value="MXN">MXN - Peso Mexicano</option>
                <option value="USD">USD - Dólar Americano</option>
              </select>
            </div>
            <div className="form-group">
              <label htmlFor="exportacion">Exportación <span>*</span></label>
              <select id="exportacion" required value={formData.exportacion} onChange={handleInputChange}>
                <option value="01">01 - No aplica</option>
                <option value="02">02 - Definitiva</option>
              </select>
            </div>
          </div>

          {/* 2. DATOS DEL EMISOR */}
          <div className="section-title">🏢 Datos del Emisor</div>
          <div className="form-grid">
            <div className="form-group">
              <label htmlFor="rfcEmisor">RFC Emisor <span>*</span></label>
              <input
                type="text"
                id="rfcEmisor"
                maxLength={13}
                required
                style={{ textTransform: 'uppercase', background: '#f1f5f9' }}
                value={formData.rfcEmisor}
                disabled
                readOnly
              />
            </div>
            <div className="form-group">
              <label htmlFor="nombreEmisor">Nombre / Razón Social <span>*</span></label>
              <input
                type="text" id="nombreEmisor" required
                value={formData.nombreEmisor} disabled readOnly
                style={{ background: '#f1f5f9' }}
              />
            </div>
            <div className="form-group">
              <label htmlFor="regimenFiscalEmisor">Régimen Fiscal <span>*</span></label>
              <select
                id="regimenFiscalEmisor" required
                value={formData.regimenFiscalEmisor} disabled
                style={{ background: '#f1f5f9' }}
              >
                <option value="601">601 - General de Ley Personas Morales</option>
                <option value="606">606 - Arrendamiento</option>
                <option value="612">612 - Personas Físicas con Actividades Empresariales</option>
                <option value="626">626 - Régimen Simplificado de Confianza (RESICO)</option>
              </select>
            </div>
          </div>

          {/* 3. DATOS DEL RECEPTOR */}
          <div className="section-title">👤 Datos del Receptor (Cliente)</div>
          <div className="form-grid">
            <div className="form-group">
              <label htmlFor="clienteSeleccionado">Seleccionar cliente <span>*</span></label>
              <select
                id="clienteSeleccionado"
                value={clienteSeleccionado}
                onChange={handleSeleccionarCliente}
                required
                disabled={loadingCatalogos || clientes.length === 0}
              >
                <option value="">Selecciona un cliente</option>
                {clientes.map((cliente) => {
                  const id = String(pick(cliente.id, cliente.cliente_id, cliente.uuid, ''));
                  const nombre = pick(cliente.razon_social, cliente.nombre, cliente.Nombre, 'Cliente');
                  const rfc = pick(cliente.rfc, cliente.Rfc, '');
                  return (
                    <option key={id} value={id}>
                      {nombre} {rfc ? `(${rfc})` : ''}
                    </option>
                  );
                })}
              </select>
              {!loadingCatalogos && clientes.length === 0 && (
                <small>No hay clientes disponibles para este usuario.</small>
              )}
            </div>
            <div className="form-group">
              <label htmlFor="rfcReceptor">RFC Receptor <span>*</span></label>
              <input
                type="text" id="rfcReceptor" maxLength={13} required
                style={{ textTransform: 'uppercase', background: '#f1f5f9' }}
                value={formData.rfcReceptor} disabled readOnly
              />
            </div>
            <div className="form-group">
              <label htmlFor="nombreReceptor">Nombre / Razón Social <span>*</span></label>
              <input
                type="text"
                id="nombreReceptor"
                required
                value={formData.nombreReceptor}
                disabled readOnly
                style={{ background: '#f1f5f9' }}
              />
            </div>
            <div className="form-group">
              <label htmlFor="domicilioFiscalReceptor">Código Postal Domicilio Fiscal <span>*</span></label>
              <input
                type="text"
                id="domicilioFiscalReceptor"
                maxLength={5}
                required
                value={formData.domicilioFiscalReceptor}
                disabled readOnly
                style={{ background: '#f1f5f9' }}
              />
            </div>
            <div className="form-group">
              <label htmlFor="regimenFiscalReceptor">Régimen Fiscal Receptor <span>*</span></label>
              <select
                id="regimenFiscalReceptor" required
                value={formData.regimenFiscalReceptor} disabled
                style={{ background: '#f1f5f9' }}
              >
               <option value="">
                Selecciona un cliente
              </option>
              {formData.regimenFiscalReceptor && (
                <option value={formData.regimenFiscalReceptor}>
                  {formData.regimenFiscalReceptor}
                </option>
              )}
              </select>
            </div>
            <div className="form-group">
              <label htmlFor="usoCFDI">Uso de CFDI <span>*</span></label>
              <select id="usoCFDI" required value={formData.usoCFDI} disabled style={{ background: '#f1f5f9' }}>
                 <option value="">
                Selecciona un cliente
              </option>
              {formData.usoCFDI && (
                <option value={formData.usoCFDI}>
                  {formData.usoCFDI}
                </option>
              )}
              </select>
            </div>
          </div>

          {/* 4. CONCEPTOS / PRODUCTOS */}
          <div className="section-title">📦 Conceptos y Productos</div>
         <div className="form-grid">
            <div className="form-group">
              <label htmlFor="notaSeleccionada">
                Buscar nota disponible
              </label>

              <select
                id="notaSeleccionada"
                value={notaSeleccionada}
                onChange={handleSeleccionarNota}
                disabled={loadingNotas || notas.length === 0}
              >
                <option value="">
                  Selecciona una nota
                </option>

                {notas.map((nota) => (
                  <option key={nota.id} value={nota.id}>
                    {nota.descripcion} - Nota #{nota.id}
                  </option>
                ))}
              </select>

              {loadingNotas && (
                <small>Consultando conceptos de la nota...</small>
              )}

              {errorNotas && (
                <small style={{ color: '#dc2626' }}>
                  {errorNotas}
                </small>
              )}

              {!loadingNotas && notas.length === 0 && (
                <small>No existen notas disponibles.</small>
              )}
            </div>
          </div>
          
          {/* Tabla de conceptos */}
{conceptos.length > 0 && (
  <div className="table-container">
    <table className="conceptos-table">
      <thead>
        <tr>
          <th>Clave Prod/Serv</th>
          <th>Clave Unidad</th>
          <th>Cantidad</th>
          <th>Descripción</th>
          <th>Valor Unitario</th>
          <th>Objeto Imp.</th>
          <th>Importe</th>
        </tr>
      </thead>

      <tbody>
        {conceptos.map((concepto, index) => (
          <tr key={index}>
            <td>
              <input
                type="text"
                value={concepto.claveProdServ}
                readOnly
                onChange={(e) =>
                  handleConceptoChange(
                    index,
                    'claveProdServ',
                    e.target.value
                  )
                }
              />
            </td>

            <td>
              <input
                type="text"
                value={concepto.claveUnidad}
                readOnly
                onChange={(e) =>
                  handleConceptoChange(
                    index,
                    'claveUnidad',
                    e.target.value
                  )
                }
              />
            </td>

            <td>
              <input
                type="number"
                step="0.0001"
                value={concepto.cantidad}
                readOnly
                onChange={(e) =>
                  handleConceptoChange(
                    index,
                    'cantidad',
                    e.target.value
                  )
                }
              />
            </td>

            <td>
              <input
                type="text"
                value={concepto.descripcion}
                readOnly
                onChange={(e) =>
                  handleConceptoChange(
                    index,
                    'descripcion',
                    e.target.value
                  )
                }
              />
            </td>

            <td>
              <input
                type="number"
                step="0.01"
                value={concepto.valorUnitario}
                readOnly
                disabled
                onChange={(e) =>
                  handleConceptoChange(
                    index,
                    'valorUnitario',
                    e.target.value
                  )
                }
              />
            </td>

            <td>
              <select
                value={concepto.objetoImp}
                readOnly
                onChange={(e) =>
                  handleConceptoChange(
                    index,
                    'objetoImp',
                    e.target.value
                  )
                }
              >
                <option value="01">01 - No objeto</option>
                <option value="02">02 - Sí objeto</option>
              </select>
            </td>

            <td>
              <input
                type="number"
                value={Number(concepto.importe || 0).toFixed(2)}
                readOnly
              />
            </td>

          </tr>
        ))}
      </tbody>
    </table>
  </div>
)}

          {/* 5. TOTALES */}
          <div className="totals-container">
            <div className="totals-box">
              <div className="total-row">
                <span>Subtotal:</span>
                <span>${subtotal.toFixed(2)}</span>
              </div>
              <div className="total-row">
                <span>IVA (16%):</span>
                <span>${totalIva.toFixed(2)}</span>
              </div>
              <div className="total-row grand-total">
                <span>Total:</span>
                <span>${total.toFixed(2)}</span>
              </div>
            </div>
          </div>

          {/* Acciones: Guardar y Timbrar */}
  <div className="actions-container">
        <button
      type="submit"
      className="btn-submit"
      disabled={!!facturaGuardadaId || facturaTimbrada || timbrando}
    >
      {facturaGuardadaId ? 'Factura Guardada' : 'Guardar Factura'}
    </button>

    <button
      type="button"
      className="btn-timbrar"
      onClick={handleTimbrar}
      disabled={!facturaGuardadaId || timbrando || facturaTimbrada}
    >
      {timbrando 
        ? 'Timbrando...' 
        : facturaTimbrada 
          ? `Factura Timbrada (${uuidFiscal.slice(0, 8)}...)` 
          : 'Timbrar Factura'
      }
    </button>
  </div>
        </form>

        {/* Salida JSON resultante */}
        {jsonResult && (
          <pre className="json-output">
            {JSON.stringify(jsonResult, null, 2)}
          </pre>
        )}
      </div>
    </div>
  );
}