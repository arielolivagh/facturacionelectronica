
import React, { useState } from 'react';
import LoginView from './components/LoginView';
import CapturaFacturaView from './components/CapturaFacturaView';
import ConsultaFacturasView from './components/ConsultaFacturasView';
import NuevoClienteView from './components/NuevoClienteView';
import NuevoUsuarioView from './components/NuevoUsuarioView';
import NotasView from './components/ConsultaNotasView';
import { DashboardCharts } from './components/DashboardCharts';
import './App.css';

const menuItems = [
  {
    id: 'inicio',
    label: 'Inicio',
    icon: '⌂',
    roles: ['admin', 'superadmin']
  },
  {
    id: 'facturas',
    label: 'Facturas',
    icon: '▣',
    roles: ['facturador', 'admin', 'contador']
  },
  {
    id: 'clientes',
    label: 'Clientes',
    icon: '♙',
    roles: ['facturador']
  },
  {
    id: 'usuarios',
    label: 'Usuarios',
    icon: '♟',
    roles: ['admin', 'superadmin']
  },
  {
    id: 'reportes',
    label: 'Reportes',
    icon: '♟',
    roles: ['admin', 'facturador']
  },
  {
    id: 'notas',
    label: 'Notas',
    icon: '♟',
    roles: ['admin', 'facturador']
  }
];

export default function App() {
  const [token, setToken] = useState(
    localStorage.getItem('token')
  );

  const [usuario, setUsuario] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('usuario')) || null;
    } catch {
      return null;
    }
  });

  const rol = usuario?.rol?.toLowerCase();

  const menuUsuario = menuItems.filter(item =>
    item.roles.includes(rol)
  );

  const [vista, setVista] = useState(() => {
    const rolInicial = (() => {
      try {
        return JSON.parse(localStorage.getItem('usuario'))?.rol?.toLowerCase();
      } catch {
        return null;
      }
    })();

    return ['admin', 'superadmin'].includes(rolInicial)
      ? 'inicio'
      : 'facturas';
  });

if (!token || !usuario) {
    return (
        <LoginView
            onLogin={(resultado) => {

                const nuevoToken = resultado.access_token;

                if (!nuevoToken) {
                    console.error("No se recibió el JWT");
                    return;
                }

                localStorage.setItem('token', nuevoToken);

                localStorage.setItem(
                    'usuario',
                    JSON.stringify(resultado.usuario)
                );

                setUsuario(resultado.usuario);
                setToken(nuevoToken);

                const rolLogin =
                    resultado.usuario.rol?.toLowerCase();

                setVista(
                    ['admin', 'superadmin'].includes(rolLogin)
                        ? 'inicio'
                        : 'facturas'
                );
            }}
        />
    );
}

  const cerrarSesion = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('usuario');
    setUsuario(null);
    setToken(null);
  };

  // Validar permisos de navegación.
  const cambiarVista = (nuevaVista) => {
    const opcionPermitida = menuUsuario.some(
      item => item.id === nuevaVista
    );

    if (opcionPermitida || nuevaVista === 'captura') {
      if (nuevaVista === 'captura' && rol !== 'facturador') return;
      setVista(nuevaVista);
    }
  };

  const renderVista = () => {
    // Protección adicional de las vistas.
    if (
      !menuUsuario.some(item => item.id === vista) &&
      !(vista === 'captura' && rol === 'facturador')
    ) {
      return <h2>No tienes permisos para acceder a este módulo.</h2>;
    }

    switch (vista) {
      case 'inicio':
      case 'reportes':
        return <DashboardCharts />;

      case 'facturas':
        return <ConsultaFacturasView />;

      case 'captura':
        return <CapturaFacturaView />;

      case 'clientes':
        return <NuevoClienteView />;

      case 'usuarios':
        return <NuevoUsuarioView />;

      case 'notas':
        return <NotasView />;


      case 'configuracion':
        return (
          <section className="placeholder-panel">
            <h1>Configuración</h1>
            <p>Administra las preferencias de FacturaPro.</p>
          </section>
        );

      default:
        return <h2>Vista no disponible</h2>;
    }
  };

  const nombreRol = {
    superadmin: 'Superadministrador',
    admin: 'Administrador',
    facturador: 'Facturador',
    contador: 'Contador'
  };

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">✦</div>
          <span>Factura Inteligente</span>
        </div>

        <nav className="sidebar-nav" aria-label="Navegación principal">
          {menuUsuario.map((item) => (
            <button
              type="button"
              key={item.id}
              className={`nav-item ${vista === item.id ? 'active' : ''}`}
              onClick={() => cambiarVista(item.id)}
              aria-current={vista === item.id ? 'page' : undefined}
            >
              <span className="nav-icon" aria-hidden="true">
                {item.icon}
              </span>
              <span>{item.label}</span>
            </button>
          ))}
        </nav>

        <button
          type="button"
          className="logout-button"
          onClick={cerrarSesion}
        >
          <span className="nav-icon" aria-hidden="true">⇥</span>
          <span>Cerrar sesión</span>
        </button>
      </aside>

      <div className="main-shell">
        <header className="top-header">
          <div className="mobile-brand">
            <span className="brand-mark">✦</span>
            <strong>Factura Inteligente</strong>
          </div>

          <div className="header-spacer" />

          {vista === 'facturas' && rol === 'facturador' && (
            <button
              className="new-invoice-button"
              onClick={() => cambiarVista('captura')}
            >
              + Nueva factura
            </button>
          )}

          <div className="profile">
            <div className="profile-avatar">
              {usuario.nombre?.charAt(0).toUpperCase() || 'U'}
            </div>

            <div>
              <strong>{usuario.nombre || 'Usuario'}</strong>
              <span>{nombreRol[rol] || 'Usuario'}</span>
            </div>
          </div>
        </header>

        <main className="main-content">
          {renderVista()}
        </main>
      </div>
    </div>
  );
}
