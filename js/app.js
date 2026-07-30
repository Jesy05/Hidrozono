/* ============================================================
   Hidrozono · lógica de la app
   - Detección de anomalías sobre las lecturas (IA / análisis)
   - Calendario de mantenimiento preventivo (datos históricos)
   - Tutor de IA (Groq): el estudiante propone un plan de acción,
     la IA lo evalúa; si es bueno lo refina, si no lo corrige y guía
   - Reporte semanal a Mantenimiento
   ============================================================ */
(function () {
  const { ZONES, STUDENTS, HOURS } = window.HZ_DATA;
  const $ = s => document.querySelector(s);
  const $$ = s => Array.from(document.querySelectorAll(s));

  // ---------- ANÁLISIS / DETECCIÓN DE ANOMALÍAS ----------
  const median = arr => { const a = [...arr].sort((x, y) => x - y); const m = a.length >> 1; return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2; };
  const slope = arr => { // regresión lineal simple -> tendencia
    const n = arr.length, sx = (n - 1) * n / 2, sy = arr.reduce((a, b) => a + b, 0);
    const sxx = arr.reduce((a, _, i) => a + i * i, 0), sxy = arr.reduce((a, v, i) => a + i * v, 0);
    return (n * sxy - sx * sy) / (n * sxx - sx * sx);
  };
  // caudal nocturno (madrugada) = señal de fuga / baño abierto
  const nightFlow = z => {
    const nights = z.readings.filter((_, i) => { const h = (24 - HOURS % 24 + i) % 24; return h >= 1 && h < 5; });
    return median(nights);
  };

  function analyze(z) {
    const base = median(z.readings);
    const night = nightFlow(z);
    const trend = slope(z.readings);
    const peak = Math.max(...z.readings);
    let status = 'ok', severity = null, type = '', detail = '', wasted = 0;

    if (night > 2.5) { // flujo continuo de madrugada
      status = 'critical'; severity = 'critical'; type = 'Flujo continuo nocturno';
      detail = 'Consumo constante en horas sin actividad — patrón típico de baño descargando o fuga activa.';
      wasted = Math.round(night * 60 * 8); // L en 8 h nocturnas
    } else if (trend > 0.05) { // línea base sube
      status = 'warning'; severity = 'warning'; type = 'Tendencia ascendente';
      detail = 'El caudal base sube de forma sostenida — posible fuga en desarrollo aún no visible.';
      wasted = Math.round(trend * HOURS * 60 * 4);
    } else if (peak > base * 3.5) { // pico anómalo
      status = 'warning'; severity = 'warning'; type = 'Pico anómalo';
      detail = 'Un pico de caudal muy por encima de lo normal — válvula trabada o apertura no programada.';
      wasted = Math.round((peak - base) * 60 * 2);
    }
    return { z, base, night, trend, peak, status, severity, type, detail, wasted };
  }

  const analyses = ZONES.map(analyze);
  const anomalies = analyses.filter(a => a.severity);

  // ---------- MANTENIMIENTO PREVENTIVO (histórico) ----------
  function riskScore(a) {
    let s = 0;
    s += Math.min(a.z.lastMaint / 90, 1) * 40;      // tiempo desde última revisión
    s += Math.min(a.z.failures / 3, 1) * 25;        // fallas previas
    s += a.severity === 'critical' ? 35 : a.severity === 'warning' ? 20 : 0;
    s += Math.max(0, a.trend) * 60;                 // tendencia al alza
    return Math.min(100, Math.round(s));
  }
  function schedule() {
    const ranked = analyses.map(a => ({ a, risk: riskScore(a) })).sort((x, y) => y.risk - x.risk);
    const today = new Date();
    return ranked.map((r, i) => {
      const risk = r.risk >= 66 ? 'alta' : r.risk >= 40 ? 'media' : 'baja';
      const daysAhead = risk === 'alta' ? 1 + i : risk === 'media' ? 5 + i * 2 : 14 + i * 3;
      const d = new Date(today); d.setDate(today.getDate() + daysAhead);
      const reason = r.a.severity
        ? `${r.a.type} detectada · ${r.a.z.failures} falla(s) previa(s) · ${r.a.z.lastMaint} días sin revisión`
        : `Preventivo de rutina · ${r.a.z.lastMaint} días sin revisión`;
      return { zone: r.a.z.name, risk, reason, date: d };
    });
  }

  // ---------- RENDER ----------
  const fmt = n => n.toLocaleString('es-NI');
  function renderKpis() {
    $('#kpiZones').textContent = ZONES.length;
    $('#kpiAlerts').textContent = anomalies.length;
    const totalWaste = anomalies.reduce((s, a) => s + a.wasted, 0);
    $('#kpiWaste').textContent = fmt(totalWaste);
    // ahorro potencial mensual estimado (córdobas): litros -> m3 -> tarifa aprox C$/m3
    const m3month = totalWaste * 30 / 1000;
    $('#kpiSavings').textContent = 'C$ ' + fmt(Math.round(m3month * 35));
  }

  function renderZones() {
    const list = $('#zonesList'); list.innerHTML = '';
    analyses.forEach(a => {
      const el = document.createElement('div');
      el.className = 'zone'; el.tabIndex = 0; el.dataset.id = a.z.id;
      el.innerHTML = `<span class="dot ${a.status}"></span>
        <span class="zone-name">${a.z.name}</span>
        <span class="zone-flow">${a.z.readings[a.z.readings.length - 1]} L/min</span>`;
      el.addEventListener('click', () => selectZone(a.z.id));
      el.addEventListener('keypress', e => { if (e.key === 'Enter') selectZone(a.z.id); });
      list.appendChild(el);
    });
  }

  function selectZone(id) {
    $$('.zone').forEach(z => z.classList.toggle('active', z.dataset.id === id));
    const a = analyses.find(x => x.z.id === id);
    $('#chartTitle').textContent = 'Caudal · ' + a.z.name;
    $('#chartSub').textContent = a.severity
      ? `Anomalía: ${a.type}. La franja resalta el tramo irregular.`
      : 'Comportamiento dentro de lo normal en las últimas 48 h.';
    drawChart(a);
  }

  function drawChart(a) {
    const r = a.z.readings, W = 640, H = 220, pad = 28;
    const max = Math.max(...r) * 1.15, n = r.length;
    const x = i => pad + (i / (n - 1)) * (W - pad * 2);
    const y = v => H - pad - (v / max) * (H - pad * 2);
    let path = r.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(' ');
    let area = path + ` L${x(n - 1)} ${H - pad} L${x(0)} ${H - pad} Z`;
    // banda de anomalía (últimas horas si hay severidad)
    let band = '';
    if (a.severity) {
      const from = a.type === 'Pico anómalo' ? n - 21 : Math.floor(n * 0.6);
      band = `<rect x="${x(from)}" y="${pad}" width="${W - pad - x(from)}" height="${H - pad * 2}" fill="rgba(229,72,77,.12)"/>`;
    }
    // guías horizontales
    let grid = '';
    for (let g = 0; g <= 3; g++) { const gy = pad + g * (H - pad * 2) / 3; grid += `<line x1="${pad}" y1="${gy}" x2="${W - pad}" y2="${gy}" stroke="rgba(140,193,233,.12)"/>`; }
    $('#chartArea').innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Gráfico de caudal">
      <defs><linearGradient id="fill" x1="0" x2="0" y1="0" y2="1">
        <stop offset="0" stop-color="#438BC4" stop-opacity=".35"/><stop offset="1" stop-color="#438BC4" stop-opacity="0"/>
      </linearGradient></defs>
      ${grid}${band}
      <path d="${area}" fill="url(#fill)"/>
      <path d="${path}" fill="none" stroke="#8CC1E9" stroke-width="2.2" stroke-linejoin="round"/>
    </svg>`;
    $('#chartLegend').innerHTML = `<span><i style="background:#8CC1E9"></i>Caudal (L/min)</span>` +
      (a.severity ? `<span><i style="background:rgba(229,72,77,.6)"></i>Tramo con anomalía</span>` : '');
  }

  function renderMaint() {
    const list = $('#maintList'); list.innerHTML = '';
    schedule().forEach(m => {
      const el = document.createElement('div'); el.className = 'maint';
      const dd = m.date.toLocaleDateString('es-NI', { day: '2-digit' });
      const mm = m.date.toLocaleDateString('es-NI', { month: 'short' });
      el.innerHTML = `<div class="maint-date">${dd}<small>${mm}</small></div>
        <div class="maint-body"><b>${m.zone}</b><p>${m.reason}</p></div>
        <span class="risk ${m.risk}">${m.risk}</span>`;
      list.appendChild(el);
    });
  }

  // ---------- TUTOR DE IA (Groq) ----------
  const KEY_STORE = 'hz_groq_key';
  const getKey = () => sessionStorage.getItem(KEY_STORE) || '';
  function refreshKeyStatus() {
    const s = $('#keyStatus');
    if (getKey()) { s.textContent = 'Tutor en vivo activo ✓'; s.classList.add('live'); }
    else { s.textContent = 'Modo demo (sin key)'; s.classList.remove('live'); }
  }

  async function evaluatePlan(anomaly, studentText) {
    const key = getKey();
    if (!key) return mockEvaluate(anomaly, studentText);
    const sys = `Eres el tutor de IA del Programa Hidrozono de la UAM. Evalúas el plan de acción que un estudiante de ingeniería propone frente a una anomalía de agua en el campus. Sé exigente pero formativo. Responde SOLO con JSON válido, sin texto extra, con este formato:
{"veredicto":"bien"|"mejorable","puntaje":0-100,"refinado":"si el plan es bueno, su versión mejorada y priorizada; si no, el plan correcto paso a paso","explicacion":"por qué, en 2-3 frases, guiando al estudiante"}`;
    const usr = `ANOMALÍA:
- Zona: ${anomaly.z.name}
- Tipo: ${anomaly.type}
- Detalle: ${anomaly.detail}
- Agua estimada en riesgo: ${anomaly.wasted} L/día

PLAN PROPUESTO POR EL ESTUDIANTE:
"${studentText}"

Evalúa el plan.`;
    try {
      const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + key },
        body: JSON.stringify({
          model: 'llama-3.3-70b-versatile', temperature: 0.4, max_tokens: 700,
          messages: [{ role: 'system', content: sys }, { role: 'user', content: usr }]
        })
      });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = await res.json();
      let txt = (data.choices?.[0]?.message?.content || '').replace(/```json|```/g, '').trim();
      return JSON.parse(txt);
    } catch (e) {
      return { veredicto: 'mejorable', puntaje: 0, refinado: '', explicacion: 'No se pudo contactar al tutor en vivo (' + e.message + '). Revisa la key o usa el modo demo.' };
    }
  }

  // Evaluador local (sin key) — heurística simple para que la demo funcione siempre
  function mockEvaluate(anomaly, t) {
    const s = t.toLowerCase();
    const keys = ['cerrar', 'válvula', 'valvula', 'aislar', 'mantenimiento', 'reporte', 'verificar', 'inspeccion', 'inspección', 'llave', 'medir', 'notificar', 'prioridad'];
    const hits = keys.filter(k => s.includes(k)).length;
    const good = t.trim().length > 40 && hits >= 2;
    const puntaje = Math.min(96, 45 + hits * 12 + Math.min(t.length, 120) / 6 | 0);
    const refinados = {
      'Flujo continuo nocturno': 'Plan correcto: 1) Notificar a Mantenimiento de inmediato (prioridad alta). 2) Aislar cerrando la llave de paso del ramal del baño. 3) Verificar físicamente el fluxómetro/válvula del inodoro. 4) Registrar en el reporte semanal con litros estimados.',
      'Tendencia ascendente': 'Plan correcto: 1) Programar inspección del tramo antes de que la fuga sea visible. 2) Comparar con el histórico para confirmar la tendencia. 3) Revisar juntas y conexiones del ramal. 4) Dejar seguimiento en el próximo reporte.',
      'Pico anómalo': 'Plan correcto: 1) Verificar la válvula/electroválvula de riego. 2) Confirmar que no fue apertura programada. 3) Ajustar el horario de riego. 4) Registrar el evento.'
    };
    return {
      veredicto: good ? 'bien' : 'mejorable', puntaje: good ? puntaje : Math.min(58, puntaje),
      refinado: refinados[anomaly.type] || 'Aísla la fuente, notifica a Mantenimiento y regístralo en el reporte.',
      explicacion: good
        ? 'Buen enfoque: identificas la acción inmediata y el registro. El tutor lo refina priorizando y agregando el paso de aislamiento.'
        : 'Falta concretar la acción inmediata (aislar/cerrar), a quién notificar y el registro en el reporte. Guíate por el plan de referencia.'
    };
  }

  let sessionScore = 0, sessionCases = 0;
  function renderExercises() {
    const list = $('#exercisesList'); list.innerHTML = '';
    if (!anomalies.length) { list.innerHTML = '<p class="report-placeholder">Sin anomalías activas ahora mismo. 🎉</p>'; return; }
    anomalies.forEach((a, idx) => {
      const el = document.createElement('div');
      el.className = 'exercise sev-' + a.severity;
      el.innerHTML = `
        <div class="ex-top">
          <div><div class="ex-zone">${a.z.name}</div><p class="ex-desc">${a.detail}</p></div>
          <span class="badge ${a.severity}">${a.type}</span>
        </div>
        <div class="ex-meta"><span>Agua en riesgo: <b>${fmt(a.wasted)} L/día</b></span>
          <span>Material tubería: <b>${a.z.material}</b></span>
          <span>Última revisión: <b>hace ${a.z.lastMaint} d</b></span></div>
        <div class="ex-answer">
          <label for="ans${idx}" style="font-size:.82rem;color:var(--ink-soft)">¿Cuál es el mejor plan de acción?</label>
          <textarea id="ans${idx}" placeholder="Escribe tu plan: qué haces primero, a quién notificas, cómo lo registras…"></textarea>
          <div class="ex-actions">
            <button class="btn btn-primary" data-idx="${idx}">Enviar al tutor</button>
            <span class="thinking" id="think${idx}" hidden>El tutor está evaluando…</span>
          </div>
          <div class="tutor-out" id="tut${idx}"></div>
        </div>`;
      list.appendChild(el);
    });
    $$('#exercisesList .btn-primary').forEach(btn => {
      btn.addEventListener('click', async () => {
        const idx = +btn.dataset.idx, a = anomalies[idx];
        const txt = $('#ans' + idx).value.trim();
        if (txt.length < 8) { $('#ans' + idx).focus(); return; }
        btn.disabled = true; $('#think' + idx).hidden = false;
        const r = await evaluatePlan(a, txt);
        $('#think' + idx).hidden = true; btn.disabled = false;
        const out = $('#tut' + idx);
        const good = r.veredicto === 'bien';
        out.innerHTML = `<div class="tutor-verdict">
            <span class="score ${good ? 'verdict-good' : 'verdict-bad'}">${r.puntaje}/100</span>
            <span>${good ? '✅ Buen plan — el tutor lo refina' : '📝 Mejorable — el tutor te guía'}</span></div>
          <h4>${good ? 'Versión refinada' : 'Plan correcto'}</h4><p>${r.refinado || '—'}</p>
          <h4>Retroalimentación</h4><p>${r.explicacion || '—'}</p>`;
        out.classList.add('show');
        // acumula puntaje de sesión -> vista profesor + KPI
        sessionScore = Math.round((sessionScore * sessionCases + r.puntaje) / (sessionCases + 1));
        sessionCases++;
        $('#kpiScore').textContent = sessionScore;
        const self = STUDENTS.find(s => s.isSelf); if (self) { self.score = sessionScore; self.cases = sessionCases; }
        renderEval();
      });
    });
  }

  // ---------- REPORTE SEMANAL ----------
  function renderReport() {
    const today = new Date().toLocaleDateString('es-NI', { day: '2-digit', month: 'long', year: 'numeric' });
    let out = `REPORTE SEMANAL · Programa Hidrozono UAM\nFecha: ${today}\nEquipo: Redes Aneuronales\n\n`;
    out += `Zonas monitoreadas: ${ZONES.length}   |   Anomalías activas: ${anomalies.length}\n`;
    out += `Agua total en riesgo: ${fmt(anomalies.reduce((s, a) => s + a.wasted, 0))} L/día\n\n`;
    out += `ANOMALÍAS DETECTADAS\n`;
    anomalies.forEach((a, i) => {
      out += `${i + 1}. ${a.z.name} — ${a.type} (${a.severity.toUpperCase()})\n   ${a.detail}\n   Agua en riesgo: ${fmt(a.wasted)} L/día\n`;
    });
    out += `\nPRÓXIMO MANTENIMIENTO PRIORITARIO\n`;
    schedule().filter(m => m.risk !== 'baja').slice(0, 3).forEach(m => {
      out += `• ${m.date.toLocaleDateString('es-NI', { day: '2-digit', month: 'short' })} — ${m.zone} (riesgo ${m.risk})\n`;
    });
    out += `\nEntregado a: Departamento de Mantenimiento, UAM.`;
    $('#reportOut').textContent = out;
  }

  // ---------- VISTA PROFESOR ----------
  function renderEval() {
    const ranked = [...STUDENTS].sort((a, b) => b.score - a.score);
    const board = $('#evalBoard'); board.innerHTML = '';
    ranked.forEach((s, i) => {
      const el = document.createElement('div');
      el.className = 'eval-row' + (i < 5 ? ' top' : '');
      el.innerHTML = `<span class="eval-rank">${i + 1}</span>
        <span class="eval-name">${s.name}${s.isSelf ? '' : ''}<small>${s.career}</small></span>
        <span class="eval-score">${s.score} pts · ${s.cases} casos</span>
        ${i < 5 ? '<span class="eval-tag">Pasantía</span>' : '<span></span>'}`;
      board.appendChild(el);
    });
  }

  // ---------- ROLES ----------
  function applyRole(role) {
    $$('[data-role]').forEach(el => {
      const roles = el.dataset.role.split(' ');
      el.hidden = !roles.includes(role);
    });
  }

  // ---------- CLOCK ----------
  function tick() {
    $('#liveClock').textContent = new Date().toLocaleTimeString('es-NI', { hour12: false });
  }

  // ---------- INIT ----------
  function init() {
    renderKpis(); renderZones(); renderMaint(); renderExercises(); renderReport(); renderEval();
    selectZone('banos-a2');
    refreshKeyStatus();
    applyRole('estudiante');
    tick(); setInterval(tick, 1000);

    $('#roleSelect').addEventListener('change', e => applyRole(e.target.value));
    $('#btnSaveKey').addEventListener('click', () => {
      const v = $('#groqKey').value.trim();
      if (v) sessionStorage.setItem(KEY_STORE, v); else sessionStorage.removeItem(KEY_STORE);
      $('#groqKey').value = '';
      refreshKeyStatus();
    });
    $('#btnReport').addEventListener('click', renderReport);
  }
  document.addEventListener('DOMContentLoaded', init);
})();
