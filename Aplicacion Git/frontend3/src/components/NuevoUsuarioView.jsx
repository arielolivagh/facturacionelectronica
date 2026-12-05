
import React, { useEffect, useState } from 'react';

const API_URL = (
  import.meta.env.VITE_API_URL || 'http://localhost:8000'
).replace(/\/$/, '');

export default function NuevoUsuarioView() {
 const initialState = {
  email: '',
  password: '',
  full_name: '',
  rfc: '',
  business_name: '',
  tipo_persona: 'fisica',
  regimen_fiscal: '',
  role: 'facturador'
};

  const [usuario, setUsuario] = useState(initialState);
  const [errors, setErrors] = useState({});
  const [showToast, setShowToast] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorServidor, setErrorServidor] = useState('');
  const [regimenes, setRegimenes] = useState([]);
  const [loadingRegimenes, setLoadingRegimenes] = useState(false);
  const [errorRegimenes, setErrorRegimenes] = useState('');
  const [recargarRegimenes, setRecargarRegimenes] = useState(0);

  // Cargar los mismos catálogos fiscales utilizados en NuevoClienteView.
  useEffect(() => {
    const controller = new AbortController();

    const cargarRegimenes = async () => {
      setLoadingRegimenes(true);
      setErrorRegimenes('');
      setRegimenes([]);

      try {
        const response = await fetch(
          `${API_URL}/api/regimenes-fiscales?tipo_persona=${usuario.tipo_persona}`,
          { signal: controller.signal }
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
          console.error('Error cargando regímenes fiscales:', error);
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
  }, [usuario.tipo_persona, recargarRegimenes]);

  const handleTipoPersonaChange = (tipo) => {
    setUsuario((prev) => ({
      ...prev,
      tipo_persona: tipo,
      rfc: '',
      regimen_fiscal: ''
    }));

    setErrors((prev) => ({
      ...prev,
      rfc: '',
      regimen_fiscal: ''
    }));
  };

  const handleChange = (e) => {
    const { name, value } = e.target;

    setUsuario((prev) => ({
      ...prev,
      [name]: name === 'rfc'
        ? value.toUpperCase().replace(/\s+/g, '')
        : value
    }));

    setErrors((prev) => ({
      ...prev,
      [name]: ''
    }));
  };

  const validar = () => {
    const newErrors = {};

    const rfcFisica = /^[A-ZÑ&]{4}\d{6}[A-Z0-9]{3}$/;
    const rfcMoral = /^[A-ZÑ&]{3}\d{6}[A-Z0-9]{3}$/;

    if (!usuario.full_name.trim()) {
      newErrors.full_name = 'El nombre completo es obligatorio.';
    }

    if (!usuario.email.trim()) {
      newErrors.email = 'El correo electrónico es obligatorio.';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(usuario.email)) {
      newErrors.email = 'Ingresa un correo electrónico válido.';
    }

    if (!usuario.password) {
      newErrors.password = 'La contraseña es obligatoria.';
    } else if (usuario.password.length <6) {
      newErrors.password = 'La contraseña debe tener mínimo 6 caracteres.';
    }else if (
      new TextEncoder().encode(usuario.password).length > 72
    ) {
      newErrors.password =
        'La contraseña no puede superar los 72 bytes.';
    }

    if (!usuario.rfc) {
      newErrors.rfc = 'El RFC es obligatorio.';
    } else if (
      !rfcFisica.test(usuario.rfc) &&
      !rfcMoral.test(usuario.rfc)
    ) {
      newErrors.rfc = 'Ingresa un RFC válido de 12 o 13 caracteres.';
    }

    if (!usuario.business_name) {
      newErrors.business_name = 'El nombre de la empresa es obligatorio.';
    } 

    if (!usuario.regimen_fiscal) {
      newErrors.regimen_fiscal = 'Selecciona un régimen fiscal.';
    }

    if (
      usuario.tipo_persona === 'fisica' && usuario.rfc &&
      !rfcFisica.test(usuario.rfc)
    ) {
      newErrors.rfc = 'El RFC no corresponde a una persona física.';
    }

    if (
      usuario.tipo_persona === 'moral' && usuario.rfc &&
      !rfcMoral.test(usuario.rfc)
    ) {
      newErrors.rfc = 'El RFC no corresponde a una persona moral.';
    }

    if (!usuario.role) {
      newErrors.role = 'Selecciona un rol.';
    }

    setErrors(newErrors);

    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e) => {
  e.preventDefault();

  setErrorServidor('');
  setShowToast(false);

  if (!validar()) return;

  const token = localStorage.getItem('token');

  if (!token) {
    setErrorServidor(
      'La sesión ha expirado. Inicia sesión nuevamente.'
    );
    return;
  }

  setLoading(true);

  try {
    const payload = {
      email: usuario.email.trim().toLowerCase(),
      password: usuario.password,
      full_name: usuario.full_name.trim(),
      rfc: usuario.rfc.trim().toUpperCase(),
      business_name: usuario.business_name.trim() || null,
      tipo_persona: usuario.tipo_persona,
      regimen_fiscal: usuario.regimen_fiscal,
      role: usuario.role
    };

    const response = await fetch(`${API_URL}/api/usuarios`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify(payload)
    });

    const resultado = await response.json();

    console.log('HTTP Status:', response.status);

    if (!response.ok) {
      const detalle = Array.isArray(resultado.detail)
        ? resultado.detail.map(err => err.msg).join(', ')
        : resultado.detail;

      throw new Error(
        detalle || 'Error registrando usuario.'
      );
    }

    setUsuario(initialState);
    setErrors({});
    setShowToast(true);

    setTimeout(() => setShowToast(false), 3000);

  } catch (error) {
    console.error('Error registrando usuario:', error);
    setErrorServidor(error.message);
  } finally {
    setLoading(false);
  }
};

  const handleCancelar = () => {
    setUsuario(initialState);
    setErrors({});
    setErrorServidor('');
    setShowToast(false);
  };

  return (
    <div className="nuevo-usuario-page">
      <style>{`
        .nuevo-usuario-page {
          --primary: #2563eb;
          --primary-dark: #1d4ed8;
          --text: #17233d;
          --muted: #6b7280;
          --border: #dbe3ef;
          --danger: #ef4444;
          --white: #ffffff;
          --shadow: 0 8px 24px rgba(15,23,42,.05);

          width: min(1120px, 94%);
          margin: 0 auto;
          padding: 28px 0 48px;
          font-family: Inter, ui-sans-serif, system-ui,
            -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
          color: var(--text);
        }

        .nuevo-usuario-page .crumbs {
          margin: 22px 0;
          font-weight: 700;
          color: #475569;
          display: flex;
          align-items: center;
          gap: 12px;
        }

        .nuevo-usuario-page .crumb-current {
          color: #64748b;
        }

        .nuevo-usuario-page .card {
          background: var(--white);
          border: 1px solid #e3e8f0;
          border-radius: 20px;
          box-shadow: var(--shadow);
          padding: 42px 46px;
        }

        .nuevo-usuario-page .card h1 {
          margin: 0 0 4px;
          font-size: 32px;
          letter-spacing: -.02em;
        }

        .nuevo-usuario-page .subtitle {
          margin: 0 0 30px;
          color: #64748b;
          font-weight: 600;
          font-size: 18px;
        }

        .nuevo-usuario-page .section-label {
          font-size: 17px;
          font-weight: 800;
          margin-bottom: 18px;
        }

        .nuevo-usuario-page .person-type-options {
          display: flex;
          align-items: center;
          gap: 32px;
          flex-wrap: wrap;
          margin: 0 0 28px;
        }

        .nuevo-usuario-page .person-type-options label {
          display: flex;
          align-items: center;
          gap: 9px;
          font-size: 16px;
          font-weight: 700;
          cursor: pointer;
        }

        .nuevo-usuario-page .person-type-options input {
          width: 19px;
          height: 19px;
          accent-color: var(--primary);
        }

        .nuevo-usuario-page .grid {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 22px 34px;
        }

        .nuevo-usuario-page .field label {
          display: block;
          font-size: 16px;
          font-weight: 800;
          margin-bottom: 8px;
        }

        .nuevo-usuario-page .req {
          color: var(--danger);
        }

        .nuevo-usuario-page .field input,
        .nuevo-usuario-page .field select {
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

        .nuevo-usuario-page .field input:focus,
        .nuevo-usuario-page .field select:focus {
          border-color: #93b4ff;
          box-shadow: 0 0 0 3px rgba(37,99,235,.12);
        }

        .nuevo-usuario-page .field input::placeholder {
          color: #a3adbd;
        }

        .nuevo-usuario-page .error {
          color: var(--danger);
          font-size: 13px;
          margin-top: 6px;
          min-height: 18px;
        }

        .nuevo-usuario-page .helper {
          color: var(--muted);
          font-size: 12px;
          margin-top: 6px;
        }

        .nuevo-usuario-page .actions-row {
          margin-top: 28px;
          display: flex;
          align-items: flex-end;
          justify-content: flex-end;
          gap: 14px;
        }

        .nuevo-usuario-page .buttons {
          display: flex;
          gap: 14px;
        }

        .nuevo-usuario-page .buttons button {
          min-width: 142px;
          height: 50px;
          border-radius: 8px;
          font-size: 16px;
          font-weight: 800;
          cursor: pointer;
          transition: .2s ease;
        }

        .nuevo-usuario-page .btn-secondary {
          background: #fff;
          border: 1px solid var(--border);
          color: #273449;
        }

        .nuevo-usuario-page .btn-secondary:hover {
          background: #f8fafc;
        }

        .nuevo-usuario-page .btn-primary {
          border: 1px solid var(--primary);
          background: linear-gradient(180deg,#2f6df4,#1f5be0);
          color: white;
          box-shadow: 0 6px 14px rgba(37,99,235,.2);
        }

        .nuevo-usuario-page .btn-primary:hover {
          background: var(--primary-dark);
        }

        .nuevo-usuario-page button:disabled {
          opacity: .6;
          cursor: not-allowed;
        }

        .nuevo-usuario-page .server-error {
          background: #fef2f2;
          color: #b91c1c;
          border: 1px solid #fecaca;
          padding: 12px 16px;
          border-radius: 8px;
          margin-bottom: 20px;
        }

        .nuevo-usuario-page .toast {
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
          z-index: 1000;
        }

        .nuevo-usuario-page .toast.show {
          opacity: 1;
          transform: translateY(0);
        }

        @media (max-width: 760px) {
          .nuevo-usuario-page .card {
            padding: 28px 20px;
          }

          .nuevo-usuario-page .grid {
            grid-template-columns: 1fr;
          }

          .nuevo-usuario-page .actions-row {
            align-items: stretch;
            flex-direction: column;
          }

          .nuevo-usuario-page .buttons {
            width: 100%;
          }

          .nuevo-usuario-page .buttons button {
            flex: 1;
          }

          .nuevo-usuario-page .card h1 {
            font-size: 28px;
          }
        }
      `}</style>

      <nav className="crumbs">
        <span>Usuarios</span>
        <span>›</span>
        <span className="crumb-current">Nuevo usuario</span>
      </nav>

      <section className="card">
        <h1>Nuevo usuario</h1>
        <p className="subtitle">
          Registra un nuevo usuario en Factura Inteligente.
        </p>

        {errorServidor && (
          <div className="server-error">
            {errorServidor}
          </div>
        )}

      

        <div className="section-label">Tipo de persona</div>
        <div className="person-type-options">
          <label>
            <input
              type="radio"
              name="tipo_persona"
              value="fisica"
              checked={usuario.tipo_persona === 'fisica'}
              onChange={() => handleTipoPersonaChange('fisica')}
            />
            Persona Física
          </label>
          <label>
            <input
              type="radio"
              name="tipo_persona"
              value="moral"
              checked={usuario.tipo_persona === 'moral'}
              onChange={() => handleTipoPersonaChange('moral')}
            />
            Persona Moral
          </label>
        </div>

        <form onSubmit={handleSubmit} noValidate>
          <div className="grid">

            <div className="field">
              <label htmlFor="full_name">
                Nombre completo <span className="req">*</span>
              </label>
              <input
                id="full_name"
                name="full_name"
                type="text"
                placeholder="Nombre completo del usuario"
                maxLength={150}
                value={usuario.full_name}
                onChange={handleChange}
              />
              <div className="error">{errors.full_name}</div>
            </div>

            <div className="field">
              <label htmlFor="email">
                Correo electrónico <span className="req">*</span>
              </label>
              <input
                id="email"
                name="email"
                type="email"
                placeholder="usuario@correo.com"
                maxLength={255}
                autoComplete="email"
                value={usuario.email}
                onChange={handleChange}
              />
              <div className="error">{errors.email}</div>
            </div>

            <div className="field">
              <label htmlFor="password">
                Contraseña <span className="req">*</span>
              </label>
              <input
                id="password"
                name="password"
                type="password"
                placeholder="Mínimo 8 caracteres"
                minLength={8}
                maxLength={128}
                autoComplete="new-password"
                value={usuario.password}
                onChange={handleChange}
              />
              <div className="helper">
                La contraseña se almacenará mediante un hash seguro.
              </div>
              <div className="error">{errors.password}</div>
            </div>

            <div className="field">
              <label htmlFor="rfc">
                RFC <span className="req">*</span>
              </label>
              <input
                id="rfc"
                name="rfc"
                type="text"
                placeholder={usuario.tipo_persona === 'moral' ? 'ABC010101AB1' : 'XAXX010101000'}
                maxLength={13}
                autoComplete="off"
                value={usuario.rfc}
                onChange={handleChange}
              />
              <div className="error">{errors.rfc}</div>
            </div>

            <div className="field">
              <label htmlFor="regimen_fiscal">
                Régimen fiscal <span className="req">*</span>
              </label>
              <select
                id="regimen_fiscal"
                name="regimen_fiscal"
                value={usuario.regimen_fiscal}
                disabled={loadingRegimenes || !!errorRegimenes}
                onChange={handleChange}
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
                <div className="helper">Consultando catálogo...</div>
              )}
              {errorRegimenes && (
                <div className="error">
                  {errorRegimenes}{' '}
                  <button
                    type="button"
                    onClick={() => setRecargarRegimenes((prev) => prev + 1)}
                  >
                    Reintentar
                  </button>
                </div>
              )}
              {!errorRegimenes && (
                <div className="error">{errors.regimen_fiscal}</div>
              )}
            </div>

            <div className="field">
              <label htmlFor="business_name">
                Nombre o razón social <span className="req">*</span>
              </label>
              <input
                id="business_name"
                name="business_name"
                type="text"
                placeholder="Nombre de la empresa"
                required
                maxLength={255}
                value={usuario.business_name}
                onChange={handleChange}
              />
              <div className="error">{errors.business_name}</div>
            </div>

            <div className="field">
              <label htmlFor="role">
                Rol del usuario <span className="req">*</span>
              </label>
              <select
                id="role"
                name="role"
                value={usuario.role}
                onChange={handleChange}
              >
                <option value="facturador">Facturador</option>
              </select>
              <div className="error">{errors.role}</div>
            </div>

          </div>

          <div className="actions-row">
            <div className="buttons">
              <button
                type="button"
                className="btn-secondary"
                onClick={handleCancelar}
                disabled={loading}
              >
                Cancelar
              </button>

              <button
                type="submit"
                className="btn-primary"
                disabled={loading}
              >
                {loading ? 'Guardando...' : 'Guardar'}
              </button>
            </div>
          </div>
        </form>
      </section>

      <div className={`toast ${showToast ? 'show' : ''}`}>
        Usuario guardado correctamente.
      </div>
    </div>
  );
}
