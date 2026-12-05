import React, { useEffect, useState } from 'react';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  ArcElement,
  Tooltip,
  Legend
} from 'chart.js';
import { Bar, Doughnut } from 'react-chartjs-2';
import './DashboardCharts.css';

ChartJS.register(
  CategoryScale,
  LinearScale,
  BarElement,
  ArcElement,
  Tooltip,
  Legend
);

const API_URL = 'http://localhost:8000';

const formatoMoneda = (valor) =>
  new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'MXN'
  }).format(Number(valor || 0));

export function DashboardCharts() {
  const [indicadores, setIndicadores] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();

    const consultarDashboard = async () => {
      try {
        setCargando(true);
        setError('');

        const token = localStorage.getItem('token');
        if (!token) {
          throw new Error('No se encontró el token de sesión. Inicia sesión nuevamente.');
        }

        const response = await fetch(`${API_URL}/api/dashboard/resumen`, {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: 'application/json'
          },
          signal: controller.signal
        });

        if (response.status === 401) {
          throw new Error('Tu sesión expiró. Inicia sesión nuevamente.');
        }
        if (response.status === 403) {
          throw new Error('No tienes permisos para consultar el dashboard.');
        }
        if (!response.ok) {
          throw new Error('No fue posible consultar los indicadores.');
        }

        const data = await response.json();
        setIndicadores(data);
      } catch (err) {
        if (err.name !== 'AbortError') {
          setError(err.message || 'Ocurrió un error al consultar el dashboard.');
        }
      } finally {
        if (!controller.signal.aborted) {
          setCargando(false);
        }
      }
    };

    consultarDashboard();
    return () => controller.abort();
  }, []);

  if (cargando) {
    return <div className="dashboard-loading">Consultando información del dashboard...</div>;
  }

  if (error) {
    return (
      <div className="dashboard-error">
        <p>{error}</p>
        <button onClick={() => window.location.reload()}>Reintentar</button>
      </div>
    );
  }

  if (!indicadores) {
    return <p>No hay información disponible.</p>;
  }

  const esAdmin = indicadores.rol === 'admin';

  // 1. Tarjetas métricas con 'Facturas pendientes'
  const tarjetas = [
    {
      titulo: 'Total facturado',
      valor: formatoMoneda(indicadores.total_facturado),
      icono: '💰'
    },
    {
      titulo: 'Facturas emitidas',
      valor: indicadores.facturas_emitidas ?? 0,
      icono: '📄'
    },
    {
      titulo: 'Facturas vigentes',
      valor: indicadores.facturas_vigentes ?? 0,
      icono: '✅'
    },
    {
      titulo: 'Facturas pendientes',
      valor: indicadores.facturas_pendientes ?? 0,
      icono: '⏳'
    },
    {
      titulo: 'Facturas canceladas',
      valor: indicadores.facturas_canceladas ?? 0,
      icono: '❌'
    }
  ];

  if (esAdmin && indicadores.clientes_registrados !== undefined) {
    tarjetas.push({
      titulo: 'Clientes registrados',
      valor: indicadores.clientes_registrados,
      icono: '👥'
    });
  }

  if (esAdmin && indicadores.usuarios_registrados !== undefined) {
    tarjetas.push({
      titulo: 'Usuarios registrados',
      valor: indicadores.usuarios_registrados,
      icono: '👤'
    });
  }

  // 2. Gráfica de barras incluyendo 'Pendientes' en rojo (#dc2626)
  const datosBarras = {
    labels: ['Emitidas', 'Vigentes', 'Pendientes', 'Canceladas'],
    datasets: [
      {
        label: 'Número de facturas',
        data: [
          indicadores.facturas_emitidas || 0,
          indicadores.facturas_vigentes || 0,
          indicadores.facturas_pendientes || 0,
          indicadores.facturas_canceladas || 0
        ],
        backgroundColor: [
          '#3b82f6', // Emitidas (Azul)
          '#22c55e', // Vigentes / Timbradas (Verde)
          '#dc2626', // Pendientes (Rojo)
          '#64748b'  // Canceladas (Gris)
        ],
        borderRadius: 6
      }
    ]
  };

  // 3. Gráfica de dona dividida por estado
  const datosDona = {
    labels: ['Vigentes', 'Pendientes', 'Canceladas'],
    datasets: [
      {
        data: [
          indicadores.facturas_vigentes || 0,
          indicadores.facturas_pendientes || 0,
          indicadores.facturas_canceladas || 0
        ],
        backgroundColor: [
          '#22c55e', // Verde
          '#dc2626', // Rojo
          '#64748b'  // Gris
        ],
        borderWidth: 0
      }
    ]
  };

  const opcionesBarras = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        display: false
      }
    },
    scales: {
      y: {
        beginAtZero: true,
        ticks: {
          precision: 0
        }
      }
    }
  };

  const opcionesDona = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        position: 'bottom'
      }
    }
  };

  return (
    <div className="dashboard-container">
      <div className="dashboard-header">
        <div>
          <h2>Dashboard</h2>
          <p>Resumen periodo {indicadores.periodo}</p>
        </div>

        <span className={`dashboard-role ${esAdmin ? 'admin' : 'facturador'}`}>
          {esAdmin ? 'Administrador' : 'Facturador'}
        </span>
      </div>

      <div className="dashboard-cards">
        {tarjetas.map((tarjeta) => (
          <div className="dashboard-card" key={tarjeta.titulo}>
            <div className="dashboard-card-icon">{tarjeta.icono}</div>
            <div>
              <p>{tarjeta.titulo}</p>
              <h3>{tarjeta.valor}</h3>
            </div>
          </div>
        ))}
      </div>

      <div className="dashboard-charts">
        <div className="chart-container">
          <h3>Resumen de facturas</h3>
          <div className="chart-content">
            <Bar data={datosBarras} options={opcionesBarras} />
          </div>
        </div>

        <div className="chart-container">
          <h3>Estado de las facturas</h3>
          <div className="chart-content">
            <Doughnut data={datosDona} options={opcionesDona} />
          </div>
        </div>
      </div>

      <p className="dashboard-scope">
        {esAdmin
          ? 'Mostrando información global de la empresa.'
          : 'Mostrando exclusivamente tus propias facturas.'}
      </p>
    </div>
  );
}