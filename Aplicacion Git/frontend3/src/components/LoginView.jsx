
import React, { useState } from 'react';

export default function LoginView({ onLogin }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (loading) return;

    setLoading(true);

    try {
      const res = await fetch('http://localhost:8000/api/login', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ email, password })
      });

      const data = await res.json();

      if (!res.ok) {
        alert(data.detail || 'Credenciales inválidas');
        return;
      }

      // Se espera que FastAPI devuelva token y usuario.
      const accessToken = data.access_token;
      const usuario = data.usuario;

      if (!accessToken || !usuario) {
        alert('La respuesta del servidor no contiene el token o los datos del usuario.');
        return;
      }

      const rol = usuario.rol?.toLowerCase();

      if (!['admin', 'facturador'].includes(rol)) {
        alert('El usuario no tiene un rol autorizado.');
        return;
      }

      onLogin({
        access_token: accessToken,
        usuario: {
          ...usuario,
          rol
        }
      });

    } catch (error) {
      console.error('Error en login:', error);
      alert('Error conectando al servidor');
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPass = (e) => {
    e.preventDefault();
    alert('Se ha enviado un enlace de recuperación a tu correo electrónico.');
  };

  const handleRegister = (e) => {
    e.preventDefault();
    alert('Redirigiendo al formulario de registro...');
  };

  return (
    <div className="login-body">
      <style>{`
        .login-body {
          background-color: #f0f4f8;
          display: flex;
          justify-content: center;
          align-items: center;
          min-height: 100vh;
          padding: 20px;
          box-sizing: border-box;
          font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
        }

        .login-container {
          display: flex;
          background: white;
          border-radius: 16px;
          box-shadow: 0 10px 25px rgba(0, 0, 0, 0.05);
          max-width: 900px;
          width: 100%;
          overflow: hidden;
        }

        .form-section {
          flex: 1;
          padding: 48px;
          display: flex;
          flex-direction: column;
          justify-content: center;
        }

        .logo {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 10px;
          margin-bottom: 8px;
        }

        .logo-icon {
          width: 32px;
          height: 32px;
          background: linear-gradient(135deg, #2563eb, #1d4ed8);
          border-radius: 8px;
          display: flex;
          align-items: center;
          justify-content: center;
          color: white;
          font-weight: bold;
          font-size: 18px;
        }

        .logo-text {
          font-size: 24px;
          font-weight: 700;
          color: #0f172a;
        }

        .subtitle {
          text-align: center;
          color: #64748b;
          font-size: 14px;
          margin-bottom: 32px;
        }

        .form-group {
          margin-bottom: 20px;
        }

        .form-section label {
          display: block;
          font-size: 14px;
          font-weight: 600;
          color: #334155;
          margin-bottom: 8px;
        }

        .form-section input {
          width: 100%;
          padding: 12px 14px;
          border: 1px solid #cbd5e1;
          border-radius: 8px;
          font-size: 14px;
          outline: none;
          transition: all 0.2s;
          box-sizing: border-box;
        }

        .form-section input:focus {
          border-color: #2563eb;
          box-shadow: 0 0 0 3px rgba(37, 99, 235, 0.15);
        }

        .forgot-pass {
          display: block;
          text-align: right;
          color: #2563eb;
          font-size: 13px;
          text-decoration: none;
          margin-top: 8px;
        }

        .forgot-pass:hover {
          text-decoration: underline;
        }

        .btn-submit {
          width: 100%;
          padding: 14px;
          background: #2563eb;
          color: white;
          border: none;
          border-radius: 8px;
          font-size: 16px;
          font-weight: 600;
          cursor: pointer;
          margin-top: 10px;
          transition: background 0.2s;
        }

        .btn-submit:hover {
          background: #1d4ed8;
        }

        .btn-submit:disabled {
          opacity: 0.65;
          cursor: not-allowed;
        }

        .register-link {
          text-align: center;
          margin-top: 24px;
          font-size: 14px;
          color: #64748b;
        }

        .register-link a {
          color: #2563eb;
          text-decoration: none;
          font-weight: 600;
        }

        .register-link a:hover {
          text-decoration: underline;
        }

        .info-section {
          flex: 1;
          background: #f4f8ff;
          padding: 48px;
          display: flex;
          flex-direction: column;
          justify-content: center;
          align-items: center;
        }

        .illustration-card {
          width: 220px;
          height: 160px;
          background: #dbeafe;
          border-radius: 16px;
          display: flex;
          align-items: center;
          justify-content: center;
          margin-bottom: 36px;
        }

        .doc-badge {
          background: white;
          padding: 16px 24px;
          border-radius: 12px;
          box-shadow: 0 4px 12px rgba(0, 0, 0, 0.08);
          text-align: center;
        }

        .doc-badge h3 {
          color: #2563eb;
          font-size: 20px;
          font-weight: 800;
          margin: 0;
        }

        .features-list {
          list-style: none;
          width: 100%;
          max-width: 240px;
          padding: 0;
          margin: 0;
        }

        .features-list li {
          display: flex;
          align-items: center;
          gap: 12px;
          color: #1e293b;
          font-size: 15px;
          font-weight: 500;
          margin-bottom: 16px;
        }

        .checkmark {
          width: 22px;
          height: 22px;
          background: #16a34a;
          color: white;
          border-radius: 50%;
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 12px;
          font-weight: bold;
          flex-shrink: 0;
        }

        @media (max-width: 768px) {
          .login-container { flex-direction: column; }
          .info-section { display: none; }
        }
      `}</style>

      <div className="login-container">
        <div className="form-section">
          <div className="logo">
            <div className="logo-icon">F</div>
            <span className="logo-text">Factura Inteligente</span>
          </div>

          <p className="subtitle">
            Facturación electrónica, simple y segura
          </p>

          <form onSubmit={handleSubmit}>
            <div className="form-group">
              <label htmlFor="email">Correo electrónico</label>
              <input
                type="email"
                id="email"
                placeholder="usuario@empresa.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>

            <div className="form-group">
              <label htmlFor="password">Contraseña</label>
              <input
                type="password"
                id="password"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />

              <a
                href="#forgot"
                className="forgot-pass"
                onClick={handleForgotPass}
              >
                ¿Olvidaste tu contraseña?
              </a>
            </div>

            <button
              type="submit"
              className="btn-submit"
              disabled={loading}
            >
              {loading ? 'Validando...' : 'Iniciar sesión'}
            </button>

            <p className="register-link">
              ¿No tienes una cuenta?{' '}
              <a href="#register" onClick={handleRegister}>
                Regístrate
              </a>
            </p>
          </form>
        </div>

        <div className="info-section">
          <div className="illustration-card">
            <div className="doc-badge">
              <h3>CFDI</h3>
            </div>
          </div>

          <ul className="features-list">
            <li><span className="checkmark">✓</span> Emite tus facturas</li>
            <li><span className="checkmark">✓</span> Cumple con el SAT</li>
            <li><span className="checkmark">✓</span> Consulta tus reportes</li>
            <li><span className="checkmark">✓</span> Haz crecer tu negocio</li>
          </ul>
        </div>
      </div>
    </div>
  );
}
