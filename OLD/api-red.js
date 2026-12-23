// URL de implementación web de Google Apps Script:
const API_URL = "https://script.google.com/macros/s/AKfycbynb0RTmCDsSKwYFfUdsEemc3fL0et-QAMLsJ1Gof2QDLOpyB_Ya4NJPdqyvxrDSMmyig/exec";

let departamentos = [
  { id: 1, nombre: "Mantenimiento", responsable: "Resp. Mantenimiento", logoUrl: "" },
  { id: 2, nombre: "Mercadotecnia", responsable: "Resp. Mercadotecnia", logoUrl: "" },
  { id: 3, nombre: "Contabilidad", responsable: "Resp. Contabilidad", logoUrl: "" },
  { id: 4, nombre: "Departamento 4 (Por definir)", responsable: "Por asignar", logoUrl: "" },
  { id: 5, nombre: "Departamento 5 (Por definir)", responsable: "Por asignar", logoUrl: "" }
];

let sucursales = [
  { id: 1, nombre: "Sucursal Centro" },
  { id: 2, nombre: "Villa de Álvarez" },
  { id: 3, nombre: "Tercer Anillo" },
  { id: 4, nombre: "Manzanillo" }
];

const usuarios = [
  { usuario: "admin", pass: "1234", nombre: "Administrador General", rol: "admin", sucursal: "", departamento: "" },
  { usuario: "suc_centro", pass: "1234", nombre: "Gerente Sucursal Centro", rol: "sucursal", sucursal: "Sucursal Centro", departamento: "" },
  { usuario: "suc_villa", pass: "1234", nombre: "Gerente Villa de Álvarez", rol: "sucursal", sucursal: "Villa de Álvarez", departamento: "" },
  { usuario: "resp_mant", pass: "1234", nombre: "Responsable Mantenimiento", rol: "responsable", sucursal: "", departamento: "Mantenimiento" },
  { usuario: "resp_mkt", pass: "1234", nombre: "Responsable Mercadotecnia", rol: "responsable", sucursal: "", departamento: "Mercadotecnia" },
  { usuario: "resp_conta", pass: "1234", nombre: "Responsable Contabilidad", rol: "responsable", sucursal: "", departamento: "Contabilidad" }
];

let tickets = [
  {
    folio: "CJ-00101",
    fechaRegistro: "2026-12-07 09:15",
    sucursal: "Villa de Álvarez",
    departamento: "Mantenimiento",
    prioridad: "Alta",
    titulo: "Fuga de agua en área de lavado",
    descripcion: "Se presenta goteo constante debajo de la tarja principal desde el turno matutino.",
    estado: "Pendiente",
    evidencias: [],
    historial: [
      {
        fecha: "2026-12-07 09:15",
        responsable: "Gerente Villa de Álvarez",
        estadoAnterior: "—",
        estadoNuevo: "Pendiente",
        observacion: "Solicitud registrada por la sucursal."
      }
    ]
  },
  {
    folio: "CJ-00102",
    fechaRegistro: "2026-12-07 10:05",
    sucursal: "Sucursal Centro",
    departamento: "Mercadotecnia",
    prioridad: "Media",
    titulo: "Actualización de precios en menú digital",
    descripcion: "Solicitamos cambio de precio en combo de temporada en pantalla de mostrador.",
    estado: "Aprobado",
    evidencias: [],
    historial: [
      {
        fecha: "2026-12-07 10:05",
        responsable: "Gerente Sucursal Centro",
        estadoAnterior: "—",
        estadoNuevo: "Pendiente",
        observacion: "Solicitud registrada por la sucursal."
      },
      {
        fecha: "2026-12-07 10:20",
        responsable: "Administrador General",
        estadoAnterior: "Pendiente",
        estadoNuevo: "Aprobado",
        observacion: "Aprobado y asignado a Mercadotecnia."
      }
    ]
  }
];

let notificaciones = [
  {
    id: 1,
    fecha: "2026-12-07 09:15",
    texto: "Nuevo ticket CJ-00101 pendiente de aprobación (Villa de Álvarez).",
    paraRol: "admin",
    departamento: "",
    sucursal: "",
    leida: false
  },
  {
    id: 2,
    fecha: "2026-12-07 10:20",
    texto: "Ticket CJ-00102 aprobado y asignado a Mercadotecnia.",
    paraRol: "responsable",
    departamento: "Mercadotecnia",
    sucursal: "",
    leida: false
  },
  {
    id: 3,
    fecha: "2026-12-07 10:20",
    texto: "Tu ticket CJ-00102 cambió a estado Aprobado.",
    paraRol: "sucursal",
    departamento: "",
    sucursal: "Sucursal Centro",
    leida: false
  }
];

let sesion = null;
let evidenciasPreparadas = [];
let folioSeleccionado = null;
let peticionesActivas = 0;
let intervaloNotif = null;

function escapeHtml(str) {
  return String(str || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function generarFolioLocal() {
  const num = tickets.length + 103;
  return `CJ-${String(num).padStart(5, "0")}`;
}

function fechaActual() {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}`;
}

function calcularAntiguedadTicket(fechaStr, estado) {
  if (!fechaStr) return { texto: "", esAlerta: false };
  const normalizada = String(fechaStr).trim().replace(" ", "T");
  const fechaObj = new Date(normalizada);
  if (Number.isNaN(fechaObj.getTime())) return { texto: "", esAlerta: false };

  const diffMs = Math.max(0, Date.now() - fechaObj.getTime());
  const mins = Math.floor(diffMs / 60000);
  const horas = Math.floor(diffMs / 3600000);
  const dias = Math.floor(diffMs / 86400000);

  let texto = "Hace unos momentos";
  if (dias >= 1) {
    texto = `Hace ${dias} ${dias === 1 ? "día" : "días"}`;
  } else if (horas >= 1) {
    texto = `Hace ${horas} ${horas === 1 ? "hora" : "horas"}`;
  } else if (mins >= 1) {
    texto = `Hace ${mins} min`;
  }

  const esActivo = estado !== "Cerrado" && estado !== "Rechazado";
  const esAlerta = esActivo && horas >= 24;
  return { texto, esAlerta };
}

function normalizarPrioridad(prio) {
  const p = String(prio || "Media").trim();
  if (p === "Alta" || p === "Media" || p === "Baja") return p;
  return "Media";
}

function mostrarSync(texto = "Sincronizando con Google Sheets...") {
  peticionesActivas++;
  const bar = document.getElementById("syncIndicator");
  const label = document.getElementById("syncText");
  if (label) label.textContent = texto;
  if (bar) bar.classList.remove("hidden");
}

function ocultarSync() {
  peticionesActivas = Math.max(0, peticionesActivas - 1);
  if (peticionesActivas === 0) {
    const bar = document.getElementById("syncIndicator");
    if (bar) bar.classList.add("hidden");
  }
}

function setBotonCargando(btn, cargando, textoCargando = "Guardando...") {
  if (!btn) return;
  if (cargando) {
    if (!btn.dataset.textoOriginal) {
      btn.dataset.textoOriginal = btn.innerHTML;
    }
    btn.disabled = true;
    btn.classList.add("is-loading");
    btn.innerHTML = `<span class="spinner"></span>${escapeHtml(textoCargando)}`;
  } else {
    btn.disabled = false;
    btn.classList.remove("is-loading");
    if (btn.dataset.textoOriginal) {
      btn.innerHTML = btn.dataset.textoOriginal;
    }
  }
}

async function ejecutarConCarga(btn, textoCargando, mensajeSync, fn) {
  setBotonCargando(btn, true, textoCargando);
  if (API_URL) mostrarSync(mensajeSync);
  try {
    return await fn();
  } finally {
    if (API_URL) ocultarSync();
    setBotonCargando(btn, false);
  }
}

const COLA_PENDIENTES_KEY = "carlsjr_tickets_cola_pendientes_v1";
let reintentandoCola = false;

function leerColaPendientes() {
  try {
    const raw = localStorage.getItem(COLA_PENDIENTES_KEY);
    const parsed = JSON.parse(raw || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function guardarColaPendientes(cola) {
  try {
    localStorage.setItem(COLA_PENDIENTES_KEY, JSON.stringify(cola.slice(-40)));
  } catch (err) {
    console.warn("No se pudo guardar la cola local:", err);
  }
}

function mostrarAvisoRed(mensaje, esAdvertencia = false, mostrarReintentar = true) {
  const toast = document.getElementById("netToast");
  const texto = document.getElementById("netToastText");
  const btnRetry = document.getElementById("btnReintentarCola");
  if (!toast || !texto) return;

  texto.textContent = mensaje;
  toast.classList.toggle("is-warn", esAdvertencia);
  if (btnRetry) btnRetry.classList.toggle("hidden", !mostrarReintentar);
  toast.classList.remove("hidden");
}

function ocultarAvisoRed() {
  const toast = document.getElementById("netToast");
  if (toast) toast.classList.add("hidden");
}

function encolarOperacionFallida(payload, motivo = "Error de red") {
  if (!payload || payload.accion === "marcarNotificacionesLeidas") return;

  const cola = leerColaPendientes();
  const firma = JSON.stringify({ accion: payload.accion, folio: payload.folio || "", fecha: payload.fecha || "" });
  const yaExiste = cola.some((item) => item.firma === firma);
  if (!yaExiste) {
    cola.push({
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      firma,
      motivo,
      payload
    });
    guardarColaPendientes(cola);
  }

  mostrarAvisoRed(
    `Sin sincronizar con Sheets (${motivo}). Guardado en respaldo local (${cola.length} pendiente${cola.length === 1 ? "" : "s"}).`,
    false,
    true
  );
}

async function enviarAccionAPI(payload, { reintentarEnCola = true, timeoutMs = 15000 } = {}) {
  if (!API_URL) return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const resp = await fetch(API_URL, {
      method: "POST",
      body: JSON.stringify(payload),
      signal: controller.signal
    });

    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const data = await resp.json();
    if (data && data.ok === false) {
      throw new Error(data.error || "Respuesta inválida de Apps Script");
    }
    return data;
  } catch (err) {
    const esTimeout = err && err.name === "AbortError";
    const motivo = esTimeout ? "tiempo de espera agotado" : "sin señal o error de red";
    console.error("Error en petición a Apps Script:", err);
    if (reintentarEnCola) encolarOperacionFallida(payload, motivo);
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function procesarColaPendientes(manual = false) {
  if (!API_URL || reintentandoCola) return;
  const cola = leerColaPendientes();
  if (!cola.length) {
    ocultarAvisoRed();
    return;
  }

  reintentandoCola = true;
  if (manual) mostrarSync("Reintentando respaldos pendientes...");

  try {
    const restantes = [];
    for (const item of cola) {
      const res = await enviarAccionAPI(item.payload, { reintentarEnCola: false, timeoutMs: 18000 });
      if (!res || res.ok === false) restantes.push(item);
    }

    guardarColaPendientes(restantes);
    if (restantes.length === 0) {
      ocultarAvisoRed();
      if (typeof refrescarSilencioso === "function") await refrescarSilencioso();
    } else {
      mostrarAvisoRed(
        `Aún quedan ${restantes.length} cambio${restantes.length === 1 ? "" : "s"} por sincronizar. Verifica el Wi-Fi de sucursal.`,
        false,
        true
      );
    }
  } finally {
    reintentandoCola = false;
    if (manual) ocultarSync();
  }
}

const btnReintentarCola = document.getElementById("btnReintentarCola");
const btnCerrarNetToast = document.getElementById("btnCerrarNetToast");
if (btnReintentarCola) btnReintentarCola.addEventListener("click", () => procesarColaPendientes(true));
if (btnCerrarNetToast) btnCerrarNetToast.addEventListener("click", ocultarAvisoRed);

window.addEventListener("online", () => {
  if (leerColaPendientes().length > 0) {
    mostrarAvisoRed("Conexión recuperada. Sincronizando respaldos...", true, false);
    procesarColaPendientes(false);
  }
});

async function cargarDatosDesdeSheets(mostrarIndicador = false) {
  if (!API_URL) return;
  if (mostrarIndicador) mostrarSync("Cargando datos desde Google Sheets...");
  try {
    const res = await fetch(`${API_URL}?nocache=1&t=${Date.now()}`);
    const data = await res.json();
    if (!data.ok) return;

    if (Array.isArray(data.departamentos) && data.departamentos.length) {
      departamentos = data.departamentos.map((d) => ({ ...d, logoUrl: d.logoUrl || d.logo_url || "" }));
    }
    if (Array.isArray(data.sucursales) && data.sucursales.length) sucursales = data.sucursales;
    if (Array.isArray(data.usuarios) && data.usuarios.length) usuarios.splice(0, usuarios.length, ...data.usuarios);
    if (Array.isArray(data.tickets)) {
      tickets = data.tickets.map((t) => ({ ...t, prioridad: normalizarPrioridad(t.prioridad) }));
    }
    if (Array.isArray(data.notificaciones)) notificaciones = data.notificaciones;
  } catch (err) {
    console.error("Error cargando datos desde Sheets:", err);
  } finally {
    if (mostrarIndicador) ocultarSync();
  }
}