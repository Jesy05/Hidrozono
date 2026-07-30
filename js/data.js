/* ============================================================
   Hidrozono · datos simulados
   Simula la red de sensores IoT del campus UAM: cada zona tiene
   48 horas de lecturas de caudal (L/min) + historial para el
   mantenimiento preventivo. En producción esto vendría de la
   base de datos que alimentan los ESP32 (sensor acústico + caudal).
   ============================================================ */
(function () {
  const HOURS = 48;

  // Perfil típico de consumo por hora del día (0 = madrugada, pico en horas de clase)
  const dayProfile = h => {
    const t = h % 24;
    if (t >= 0 && t < 6) return 0.06;      // madrugada: casi nada
    if (t >= 6 && t < 8) return 0.4;
    if (t >= 8 && t < 12) return 1.0;      // mañana pico
    if (t >= 12 && t < 14) return 0.8;     // almuerzo
    if (t >= 14 && t < 18) return 0.95;    // tarde pico
    if (t >= 18 && t < 21) return 0.45;
    return 0.12;
  };

  function series(base, anomaly) {
    const out = [];
    for (let i = 0; i < HOURS; i++) {
      const hourOfDay = (24 - HOURS % 24 + i) % 24;
      let v = base * dayProfile(hourOfDay);
      v += (Math.random() - 0.5) * base * 0.12;      // ruido
      if (anomaly) v = anomaly(i, v, hourOfDay);
      out.push(Math.max(0, +v.toFixed(2)));
    }
    return out;
  }

  const ZONES = [
    {
      id: 'copernico', name: 'Edificio Copérnico', material: 'PVC', base: 9,
      lastMaint: 41, failures: 0,
      anomaly: null
    },
    {
      id: 'banos-a2', name: 'Baños · Bloque A, 2º piso', material: 'PVC', base: 6,
      lastMaint: 88, failures: 2,
      // baño que sigue descargando: flujo continuo aún de madrugada, últimas ~14h
      anomaly: (i, v, h) => (i > HOURS - 14) ? Math.max(v, 4.2 + Math.random() * 0.5) : v
    },
    {
      id: 'cafeteria', name: 'Cafetería', material: 'metal', base: 11,
      lastMaint: 63, failures: 1,
      // fuga en desarrollo: línea base sube poco a poco
      anomaly: (i, v) => v + (i / HOURS) * 3.4
    },
    {
      id: 'labs-ing', name: 'Laboratorios de Ingeniería', material: 'metal', base: 8,
      lastMaint: 22, failures: 0, anomaly: null
    },
    {
      id: 'biblioteca', name: 'Biblioteca', material: 'PVC', base: 5,
      lastMaint: 35, failures: 0, anomaly: null
    },
    {
      id: 'riego', name: 'Riego · Jardines centrales', material: 'PVC', base: 7,
      lastMaint: 70, failures: 1,
      // pico repentino: válvula trabada una noche
      anomaly: (i, v, h) => (i === HOURS - 20 || i === HOURS - 19) ? v + 9 : v
    },
    {
      id: 'deportes', name: 'Complejo deportivo', material: 'metal', base: 6,
      lastMaint: 50, failures: 0, anomaly: null
    },
    {
      id: 'aulas-b', name: 'Aulas · Bloque B', material: 'PVC', base: 4,
      lastMaint: 29, failures: 0, anomaly: null
    }
  ];

  ZONES.forEach(z => { z.readings = series(z.base, z.anomaly); });

  // Estudiantes simulados para la vista del profesor (evaluación)
  const STUDENTS = [
    { name: 'A. Martínez', career: 'Ing. en Sistemas', score: 92, cases: 14 },
    { name: 'R. Gutiérrez', career: 'Ing. Industrial', score: 88, cases: 13 },
    { name: 'L. Sánchez', career: 'Ing. Industrial', score: 85, cases: 12 },
    { name: 'M. Flores', career: 'Arquitectura', score: 81, cases: 11 },
    { name: 'D. Cruz', career: 'Ing. en Sistemas', score: 79, cases: 12 },
    { name: 'Tú (sesión actual)', career: 'Programa Hidrozono', score: 0, cases: 0, isSelf: true },
    { name: 'P. Ramírez', career: 'Ing. Industrial', score: 68, cases: 9 },
    { name: 'S. Obando', career: 'Arquitectura', score: 61, cases: 8 }
  ];

  window.HZ_DATA = { ZONES, STUDENTS, HOURS };
})();
