import React, { useEffect, useState } from 'react';

const API_URL = (
  import.meta.env.VITE_API_URL || 'http://localhost:8000'
).replace(/\/$/, '');

export default function NuevoClienteView() {
  const [cliente, setCliente] = useState({
    tipoPersona: 'fisica',
    rfc: '',
    nombre: '',
    regimenFiscal: '',
    codigoPostal: '',
    usoCfdi: '',
    correo: '',
    telefono: ''
  });

  const [errors, setErrors] = useState({});
  const [showToast, setShowToast] = useState(false);

  const normalizarRFC = (valor) => valor.toUpperCase().replace(/\s+/g, '');

const handleTipoPersonaChange = (tipo) => {
  setCliente((prev) => ({
    ...prev,
    tipoPersona: tipo,
    rfc: '',
    regimenFiscal: '',
    usoCfdi: ''
  }));

  setErrors((prev) => ({
    ...prev,
    rfc: '',
    regimenFiscal: '',
    usoCfdi: ''
  }));
};

  const handleRfcChange = (e) => {
    const val = normalizarRFC(e.target.value);
    setCliente((prev) => ({ ...prev, rfc: val }));
  };

  const handleCpChange = (e) => {
    const val = e.target.value.replace(/\D/g, '').slice(0, 5);
    setCliente((prev) => ({ ...prev, codigoPostal: val }));
  };

  const handleTelefonoChange = (e) => {
    const digits = e.target.value.replace(/\D/g, '').slice(0, 10);
    let formatted = digits;
    if (digits.length > 2) formatted = digits.slice(0, 2) + ' ' + digits.slice(2);
    if (digits.length > 6) formatted = digits.slice(0, 2) + ' ' + digits.slice(2, 6) + ' ' + digits.slice(6);
    setCliente((prev) => ({ ...prev, telefono: formatted }));
  };

  const validar = () => {
    const newErrors = {};
    const rfcFisica = /^[A-ZÑ&]{4}\d{6}[A-Z0-9]{3}$/;
    const rfcMoral = /^[A-ZÑ&]{3}\d{6}[A-Z0-9]{3}$/;

    if (!cliente.rfc) {
      newErrors.rfc = 'El RFC es obligatorio.';
    } else if (cliente.tipoPersona === 'fisica' && !rfcFisica.test(cliente.rfc)) {
      newErrors.rfc = 'RFC de persona física inválido.';
    } else if (cliente.tipoPersona === 'moral' && !rfcMoral.test(cliente.rfc)) {
      newErrors.rfc = 'RFC de persona moral inválido.';
    }

    if (!cliente.nombre.trim()) {
      newErrors.nombre = 'El nombre o razón social es obligatorio.';
    }

    if (!cliente.correo.trim()) {
      newErrors.correo = 'El correo electrónico es obligatorio';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cliente.correo)) {
      newErrors.correo = 'Ingresa un correo electrónico válido';
    }

    if (!cliente.telefono.trim()) {
      newErrors.telefono = 'El teléfono es obligatorio';
    }

    if (!cliente.regimenFiscal) {
      newErrors.regimenFiscal = 'Selecciona un régimen fiscal.';
    }

    if (!/^\d{5}$/.test(cliente.codigoPostal)) {
      newErrors.codigoPostal = 'Captura un código postal de 5 dígitos.';
    }

    if (!cliente.usoCfdi) {
      newErrors.usoCfdi = 'Selecciona el uso de CFDI.';
    }

    if (cliente.correo && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cliente.correo)) {
      newErrors.correo = 'El correo electrónico no es válido.';
    }

    const telDigits = cliente.telefono.replace(/\D/g, '');
    if (telDigits && telDigits.length !== 10) {
      newErrors.telefono = 'El teléfono debe contener 10 dígitos.';
    }





    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validar()) return;

    const token = localStorage.getItem('token');

    if (!token) {
      alert('La sesión ha expirado. Inicia sesión nuevamente.');
      return;
    }

    try {
      const res = await fetch('http://localhost:8000/api/clientes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
         },
        body: JSON.stringify(cliente)
      });

      if (res.ok) {
        setShowToast(true);
        setTimeout(() => setShowToast(false), 2500);
      } else {
        alert('Error registrando cliente');
      }
    } catch {
      alert('Error conectando con el servidor');
    }
  };

  const handleCancelar = () => {
    setCliente({
      tipoPersona: 'fisica',
      rfc: '',
      nombre: '',
      regimenFiscal: '',
      codigoPostal: '',
      usoCfdi: '',
      correo: '',
      telefono: ''
    });
    setErrors({});
    setShowToast(false);
  };

  const isMoral = cliente.tipoPersona === 'moral';

  // Catálogo de regímenes fiscales
  const [regimenes, setRegimenes] = useState([]);
  const [loadingRegimenes, setLoadingRegimenes] = useState(false);
  const [errorRegimenes, setErrorRegimenes] = useState('');

  // Catálogo de usos CFDI
  const [usosCfdi, setUsosCfdi] = useState([]);
  const [loadingUsos, setLoadingUsos] = useState(false);
  const [errorUsos, setErrorUsos] = useState('');

  // Control de reintentos
  const [recargarRegimenes, setRecargarRegimenes] = useState(0);
  const [recargarUsos, setRecargarUsos] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    const cargarRegimenes = async () => {
      setLoadingRegimenes(true);
      setErrorRegimenes('');
      setRegimenes([]);

      try {
        const response = await fetch(
          `${API_URL}/api/regimenes-fiscales?tipo_persona=${cliente.tipoPersona}`,
          {
            signal: controller.signal
          }
        );

        if (!response.ok) {
          throw new Error(`Error HTTP ${response.status}`);
        }

        const data = await response.json();

        if (!Array.isArray(data)) {
          throw new Error('Respuesta inválida del catálogo');
        }

        setRegimenes(data);

      } catch (error) {
        if (error.name !== 'AbortError') {
          console.error('Error cargando regímenes:', error);
          setErrorRegimenes('No fue posible cargar los regímenes fiscales.');
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoadingRegimenes(false);
        }
      }
    };

    cargarRegimenes();

    return () => controller.abort();

  }, [cliente.tipoPersona, recargarRegimenes]);

  useEffect(() => {
  const controller = new AbortController();

  const cargarUsosCfdi = async () => {

    // Si todavía no hay régimen seleccionado, no consultar la API.
    if (!cliente.regimenFiscal) {
      setUsosCfdi([]);
      setLoadingUsos(false);
      setErrorUsos('');
      return;
    }

    setLoadingUsos(true);
    setErrorUsos('');
    setUsosCfdi([]);

    try {
      const response = await fetch(
        `${API_URL}/api/usos-cfdi?regimen_fiscal=${cliente.regimenFiscal}`,
        {
          signal: controller.signal
        }
      );

      if (!response.ok) {
        throw new Error(`Error HTTP ${response.status}`);
      }

      const data = await response.json();

      if (!Array.isArray(data)) {
        throw new Error('Respuesta inválida del catálogo');
      }

      setUsosCfdi(data);

    } catch (error) {
      if (error.name !== 'AbortError') {
        console.error('Error cargando usos CFDI:', error);
        setErrorUsos('No fue posible cargar los usos CFDI.');
      }
    } finally {
      if (!controller.signal.aborted) {
        setLoadingUsos(false);
      }
    }
  };

  cargarUsosCfdi();

  return () => controller.abort();

}, [cliente.regimenFiscal, recargarUsos]);


useEffect(() => {
  const controller = new AbortController();

  const cargarUsosCfdi = async () => {

    // Si todavía no hay régimen seleccionado, no consultar la API.
    if (!cliente.regimenFiscal) {
      setUsosCfdi([]);
      setLoadingUsos(false);
      setErrorUsos('');
      return;
    }

    setLoadingUsos(true);
    setErrorUsos('');
    setUsosCfdi([]);

    try {
      const response = await fetch(
        `${API_URL}/api/usos-cfdi?regimen_fiscal=${cliente.regimenFiscal}`,
        {
          signal: controller.signal
        }
      );

      if (!response.ok) {
        throw new Error(`Error HTTP ${response.status}`);
      }

      const data = await response.json();

      if (!Array.isArray(data)) {
        throw new Error('Respuesta inválida del catálogo');
      }

      setUsosCfdi(data);

    } catch (error) {
      if (error.name !== 'AbortError') {
        console.error('Error cargando usos CFDI:', error);
        setErrorUsos('No fue posible cargar los usos CFDI.');
      }
    } finally {
      if (!controller.signal.aborted) {
        setLoadingUsos(false);
      }
    }
  };

  cargarUsosCfdi();

  return () => controller.abort();

}, [cliente.regimenFiscal, recargarUsos]);

  return (
    <div className="nuevo-cliente-page">
      <style>{`
        .nuevo-cliente-page {
          --primary: #2563eb;
          --primary-dark: #1d4ed8;
          --text: #17233d;
          --muted: #6b7280;
          --border: #dbe3ef;
          --bg: #f8fafc;
          --danger: #ef4444;
          --white: #ffffff;
          --shadow: 0 8px 24px rgba(15,23,42,.05);
          
          width: min(1120px, 94%);
          margin: 0 auto;
          padding: 28px 0 48px;
          font-family: Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
          color: var(--text);
        }

        .topbar {
          display: flex;
          justify-content: flex-end;
          align-items: center;
          gap: 18px;
          min-height: 72px;
        }

        .bell {
          font-size: 28px;
          line-height: 1;
          color: #25324b;
          cursor: pointer;
        }

        .user-box {
          display: flex;
          align-items: center;
          gap: 12px;
        }

        .avatar {
          width: 52px;
          height: 52px;
          border-radius: 50%;
          background: #dbeafe;
          display: grid;
          place-items: center;
          color: #1d4ed8;
          font-weight: 800;
          font-size: 24px;
        }

        .user-text strong {
          display: block;
          font-size: 16px;
        }

        .user-text span {
          display: block;
          color: var(--muted);
          font-size: 14px;
          margin-top: 2px;
        }

        .crumbs {
          margin: 22px 0;
          font-weight: 700;
          color: #475569;
          display: flex;
          align-items: center;
          gap: 12px;
        }

        .crumbs span:last-child {
          color: #64748b;
        }

        .card {
          background: var(--white);
          border: 1px solid #e3e8f0;
          border-radius: 20px;
          box-shadow: var(--shadow);
          padding: 42px 46px;
        }

        .card h1 {
          margin: 0 0 4px;
          font-size: 32px;
          letter-spacing: -.02em;
        }

        .subtitle {
          margin: 0 0 30px;
          color: #64748b;
          font-weight: 600;
          font-size: 18px;
        }

        .section-label {
          font-size: 17px;
          font-weight: 800;
          margin-bottom: 14px;
        }

        .radios {
          display: flex;
          gap: 42px;
          margin-bottom: 30px;
          flex-wrap: wrap;
        }

        .radio-option {
          display: flex;
          align-items: center;
          gap: 10px;
          font-size: 17px;
          font-weight: 700;
          cursor: pointer;
        }

        .radio-option input {
          width: 20px;
          height: 20px;
          accent-color: var(--primary);
          cursor: pointer;
        }

        .grid {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 22px 34px;
        }

        .field label {
          display: block;
          font-size: 16px;
          font-weight: 800;
          margin-bottom: 8px;
        }

        .req { color: var(--danger); }

        .field input, .field select {
          width: 100%;
          height: 52px;
          padding: 0 14px;
          border: 1px solid var(--border);
          border-radius: 8px;
          background: #fff;
          color: #1f2937;
          font-size: 16px;
          outline: none;
          transition: .2s ease;
          box-sizing: border-box;
        }

        .field input:focus, .field select:focus {
          border-color: #93b4ff;
          box-shadow: 0 0 0 3px rgba(37,99,235,.12);
        }

        .field input::placeholder { color: #a3adbd; }

        .error {
          color: var(--danger);
          font-size: 13px;
          margin-top: 6px;
          min-height: 18px;
        }

        .actions-row {
          margin-top: 28px;
          display: flex;
          align-items: flex-end;
          justify-content: space-between;
          gap: 24px;
        }

        .phone {
          width: min(430px, 100%);
        }

        .buttons {
          display: flex;
          gap: 14px;
          margin-left: auto;
        }

        .buttons button {
          min-width: 142px;
          height: 50px;
          border-radius: 8px;
          font-size: 16px;
          font-weight: 800;
          cursor: pointer;
          transition: .2s ease;
        }

        .btn-secondary {
          background: #fff;
          border: 1px solid var(--border);
          color: #273449;
        }

        .btn-secondary:hover { background: #f8fafc; }

        .btn-primary {
          border: 1px solid var(--primary);
          background: linear-gradient(180deg,#2f6df4,#1f5be0);
          color: white;
          box-shadow: 0 6px 14px rgba(37,99,235,.2);
        }

        .btn-primary:hover { background: var(--primary-dark); }

        .toast {
          position: fixed;
          right: 24px;
          bottom: 24px;
          background: #0f172a;
          color: #fff;
          padding: 14px 18px;
          border-radius: 10px;
          opacity: 0;
          transform: translateY(8px);
          pointer-events: none;
          transition: .25s;
          box-shadow: 0 10px 30px rgba(15,23,42,.2);
        }

        .toast.show {
          opacity: 1;
          transform: translateY(0);
        }

        @media (max-width: 760px) {
          .card { padding: 28px 20px; }
          .grid { grid-template-columns: 1fr; }
          .actions-row { align-items: stretch; flex-direction: column; }
          .buttons { width: 100%; margin-left: 0; }
          .buttons button { flex: 1; }
          .phone { width: 100%; }
          .card h1 { font-size: 28px; }
        }
      `}</style>



      {/* Breadcrumbs */}
      <nav className="crumbs">
        <span>Clientes</span>
        <span>›</span>
        <span>Nuevo cliente</span>
      </nav>

      {/* Tarjeta principal */}
      <section className="card">
        <h1>Nuevo cliente</h1>
        <p className="subtitle">Registra un nuevo cliente en el sistema.</p>

        <div className="section-label">Tipo de persona</div>
        <div className="radios">
          <label className="radio-option">
            <input
              type="radio"
              name="tipoPersona"
              value="fisica"
              checked={cliente.tipoPersona === 'fisica'}
              onChange={() => handleTipoPersonaChange('fisica')}
            />
            Persona Física
          </label>
          <label className="radio-option">
            <input
              type="radio"
              name="tipoPersona"
              value="moral"
              checked={cliente.tipoPersona === 'moral'}
              onChange={() => handleTipoPersonaChange('moral')}
            />
            Persona Moral
          </label>
        </div>

        <form onSubmit={handleSubmit} noValidate>
          <div className="grid">
            <div className="field">
              <label htmlFor="rfc">RFC <span className="req">*</span></label>
              <input
                id="rfc"
                maxLength={isMoral ? 12 : 13}
                placeholder={isMoral ? 'ABC010101AB1' : 'XAXX010101000'}
                autoComplete="off"
                value={cliente.rfc}
                onChange={handleRfcChange}
              />
              <div className="error">{errors.rfc}</div>
            </div>

            <div className="field">
              <label htmlFor="nombre">
                {isMoral ? 'Razón Social' : 'Nombre o Razón Social'} <span className="req">*</span>
              </label>
              <input
                id="nombre"
                placeholder="Nombre del cliente"
                value={cliente.nombre}
                onChange={(e) => setCliente({ ...cliente, nombre: e.target.value })}
              />
              <div className="error">{errors.nombre}</div>
            </div>

<div className="field">
  <label htmlFor="regimen">
    Régimen Fiscal <span className="req">*</span>
  </label>

  <select
    id="regimen"
    value={cliente.regimenFiscal}
    disabled={loadingRegimenes || !!errorRegimenes}
    onChange={(e) => {
      setCliente((prev) => ({
        ...prev,
        regimenFiscal: e.target.value,
        usoCfdi: ''
      }));

      setErrors((prev) => ({
        ...prev,
        regimenFiscal: '',
        usoCfdi: ''
      }));
    }}
  >
    <option value="">
      {loadingRegimenes
        ? 'Cargando regímenes...'
        : 'Selecciona un régimen fiscal'}
    </option>

    {regimenes.map((regimen) => (
      <option key={regimen.clave} value={regimen.clave}>
        {regimen.clave} - {regimen.descripcion}
      </option>
    ))}
  </select>

  {loadingRegimenes && (
    <div className="error">Consultando catálogo...</div>
  )}

  {errorRegimenes && (
    <div className="error">
      {errorRegimenes}
      <button
        type="button"
        onClick={() => setRecargarRegimenes((prev) => prev + 1)}
      >
        Reintentar
      </button>
    </div>
  )}

  {!errorRegimenes && (
    <div className="error">{errors.regimenFiscal}</div>
  )}
</div>

            <div className="field">
              <label htmlFor="cp">Código Postal <span className="req">*</span></label>
              <input
                id="cp"
                maxLength={5}
                inputMode="numeric"
                placeholder="00000"
                value={cliente.codigoPostal}
                onChange={handleCpChange}
              />
              <div className="error">{errors.codigoPostal}</div>
            </div>

            <div className="field">
  <label htmlFor="usoCfdi">
    Uso de CFDI <span className="req">*</span>
  </label>

  <select
    id="usoCfdi"
    value={cliente.usoCfdi}
    disabled={
      !cliente.regimenFiscal ||
      loadingUsos ||
      !!errorUsos
    }
    onChange={(e) => {
      setCliente((prev) => ({
        ...prev,
        usoCfdi: e.target.value
      }));

      setErrors((prev) => ({
        ...prev,
        usoCfdi: ''
      }));
    }}
  >
    <option value="">
      {!cliente.regimenFiscal
        ? 'Primero selecciona un régimen'
        : loadingUsos
          ? 'Cargando usos CFDI...'
          : 'Selecciona un uso CFDI'}
    </option>

    {usosCfdi.map((uso) => (
      <option key={uso.clave} value={uso.clave}>
        {uso.clave} - {uso.descripcion}
      </option>
    ))}
  </select>

  {loadingUsos && (
    <div className="error">Consultando usos CFDI...</div>
  )}

  {errorUsos && (
    <div className="error">
      {errorUsos}
      <button
        type="button"
        onClick={() => setRecargarUsos((prev) => prev + 1)}
      >
        Reintentar
      </button>
    </div>
  )}

  {!errorUsos && (
    <div className="error">{errors.usoCfdi}</div>
  )}
</div>

            <div className="field">
              <label htmlFor="correo">Correo electrónico</label>
              <input
                id="correo"
                type="email"
                placeholder="cliente@correo.com"
                value={cliente.correo}
                onChange={(e) => setCliente({ ...cliente, correo: e.target.value })}
              />
              <div className="error">{errors.correo}</div>
            </div>
          </div>

          <div className="actions-row">
            <div className="field phone">
              <label htmlFor="telefono">Teléfono</label>
              <input
                id="telefono"
                inputMode="tel"
                placeholder="55 5555 5555"
                value={cliente.telefono}
                onChange={handleTelefonoChange}
              />
              <div className="error">{errors.telefono}</div>
            </div>

            <div className="buttons">
              <button type="button" className="btn-secondary" onClick={handleCancelar}>
                Cancelar
              </button>
              <button type="submit" className="btn-primary">
                Guardar
              </button>
            </div>
          </div>
        </form>
      </section>

      {/* Notificación Toast */}
      <div className={`toast ${showToast ? 'show' : ''}`}>
        Cliente guardado correctamente.
      </div>
    </div>
  );
}