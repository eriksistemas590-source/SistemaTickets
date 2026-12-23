// Configuración de tu proyecto Supabase (URL y publishable key)
const SUPABASE_URL = "https://iypjunadazsklpisjogk.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_MKXFX_6NFXr5HyMKgh6khg_C29YUWCe";
const COLA_PENDIENTES_KEY = "carlsjr_tickets_cola_pendientes_v1";

// Bandera de compatibilidad para auth-ui.js / tickets-flujo.js / admin.js
const API_URL = SUPABASE_URL;

const supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// Estado global en memoria (reemplaza el estado que antes vivía en api-red.js)
var usuarios = [];
var departamentos = [];
var sucursales = [];
var tickets = [];
var historial = [];
var notificaciones = [];
var sesion = null;
var evidenciasPreparadas = [];
var folioSeleccionado = null;
var peticionesActivas = 0;
var intervaloNotif = null;
var reintentandoCola = false;

function escapeHtml(str) {
  return String(str || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function fechaActual() {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}`;
}

function formatFechaLocal(date = new Date()) {
  const pad = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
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
  const lower = p.toLowerCase();
  if (lower === "high" || lower === "urgente") return "Alta";
  if (lower === "low") return "Baja";
  return "Media";
}

function mostrarSync(texto = "Sincronizando con Supabase...") {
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

async function ejecutarConCarga(arg1, arg2, arg3, arg4) {
  let boton = null;
  let textoBoton = "";
  let textoSync = "";
  let fn = null;

  if (typeof arg1 === "function") {
    fn = arg1;
  } else if (typeof arg2 === "function") {
    boton = arg1;
    fn = arg2;
  } else if (typeof arg3 === "function") {
    boton = arg1;
    textoBoton = arg2 || "";
    fn = arg3;
  } else {
    boton = arg1;
    textoBoton = arg2 || "";
    textoSync = arg3 || "";
    fn = arg4;
  }

  if (typeof fn !== "function") {
    throw new TypeError("ejecutarConCarga requiere una función callback");
  }

  setBotonCargando(boton, true, textoBoton || "Procesando...");
  if (API_URL && textoSync) mostrarSync(textoSync);
  try {
    return await fn();
  } finally {
    if (API_URL && textoSync) ocultarSync();
    setBotonCargando(boton, false);
  }
}

function parseJsonArray(valor) {
  if (Array.isArray(valor)) return valor;
  if (!valor || typeof valor !== "string") return [];
  try {
    const parsed = JSON.parse(valor);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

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

function contieneCredencialesSensibles(payload) {
  const raw = JSON.stringify(payload || "").toLowerCase();
  return raw.includes('"pass"') || raw.includes('"password"');
}

function encolarOperacionFallida(payload, motivo = "Error de red") {
  const accion = payload?.action || payload?.accion;
  if (!payload || accion === "marcarNotificacionesLeidas") return;
  if (contieneCredencialesSensibles(payload)) return;

  const cola = leerColaPendientes();
  const firma = JSON.stringify({ accion, folio: payload.folio || "", fecha: payload.fecha || "" });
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
    `Sin sincronizar con Supabase (${motivo}). Guardado en respaldo local (${cola.length} pendiente${cola.length === 1 ? "" : "s"}).`,
    false,
    true
  );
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

// --- AUTH SEGURO POR RPC (PGCRYPTO) ---
async function loginSupabaseRPC(usuario, pass) {
  const { data, error } = await supabaseClient.rpc("login_usuario", {
    p_usuario: String(usuario || "").trim().toLowerCase(),
    p_pass: String(pass || "")
  });
  if (error) throw error;
  const fila = Array.isArray(data) ? data[0] : data;
  if (!fila || !fila.usuario) return null;
  return {
    usuario: fila.usuario,
    nombre: fila.nombre,
    rol: fila.rol,
    sucursal: fila.sucursal || "",
    departamento: fila.departamento || ""
  };
}

async function registrarUsuarioSupabaseRPC({ usuario, pass, nombre, rol, sucursal, departamento }) {
  const { data, error } = await supabaseClient.rpc("registrar_usuario_seguro", {
    p_usuario: String(usuario || "").trim().toLowerCase(),
    p_pass: String(pass || ""),
    p_nombre: String(nombre || "").trim(),
    p_rol: String(rol || "sucursal").trim().toLowerCase(),
    p_sucursal: String(sucursal || "").trim(),
    p_departamento: String(departamento || "").trim()
  });
  if (error) throw error;
  const fila = Array.isArray(data) ? data[0] : data;
  return fila || null;
}

async function cargarUsuariosAdminSupabase(adminUsuario, adminPass) {
  const { data, error } = await supabaseClient.rpc("listar_usuarios_admin", {
    p_admin_usuario: String(adminUsuario || "").trim().toLowerCase(),
    p_admin_pass: String(adminPass || "")
  });
  if (error) throw error;
  const lista = Array.isArray(data) ? data : [];
  window.usuarios = usuarios = lista;
  return lista;
}

async function adminCrearUsuarioRPC(adminUsuario, adminPass, u) {
  const { data, error } = await supabaseClient.rpc("admin_crear_usuario", {
    p_admin_usuario: String(adminUsuario || "").trim().toLowerCase(),
    p_admin_pass: String(adminPass || ""),
    p_usuario: String(u.usuario || "").trim().toLowerCase(),
    p_pass: String(u.pass || ""),
    p_nombre: String(u.nombre || "").trim(),
    p_rol: String(u.rol || "sucursal").trim().toLowerCase(),
    p_sucursal: String(u.sucursal || "").trim(),
    p_departamento: String(u.departamento || "").trim()
  });
  if (error) throw error;
  return Array.isArray(data) ? data[0] : data;
}

async function adminEditarUsuarioRPC(adminUsuario, adminPass, u) {
  const { data, error } = await supabaseClient.rpc("admin_editar_usuario", {
    p_admin_usuario: String(adminUsuario || "").trim().toLowerCase(),
    p_admin_pass: String(adminPass || ""),
    p_usuario: String(u.usuario || "").trim().toLowerCase(),
    p_nombre: String(u.nombre || "").trim(),
    p_rol: String(u.rol || "sucursal").trim().toLowerCase(),
    p_sucursal: String(u.sucursal || "").trim(),
    p_departamento: String(u.departamento || "").trim(),
    p_pass: String(u.pass || "")
  });
  if (error) throw error;
  return Array.isArray(data) ? data[0] : data;
}

async function adminEliminarUsuarioRPC(adminUsuario, adminPass, targetUsuario) {
  const { error } = await supabaseClient.rpc("admin_eliminar_usuario", {
    p_admin_usuario: String(adminUsuario || "").trim().toLowerCase(),
    p_admin_pass: String(adminPass || ""),
    p_usuario: String(targetUsuario || "").trim().toLowerCase()
  });
  if (error) throw error;
}

// Lectura principal sin consultar directamente la tabla usuarios desde el cliente
async function cargarDatosDesdeSheets(mostrarIndicador = false) {
  if (mostrarIndicador) mostrarSync("Cargando datos desde Supabase...");
  try {
    const [
      deptosRes,
      sucursalesRes,
      ticketsRes,
      historialRes,
      notifRes
    ] = await Promise.all([
      supabaseClient.from("departamentos").select("*").order("nombre"),
      supabaseClient.from("sucursales").select("*").order("nombre"),
      supabaseClient.from("tickets").select("*").order("fecha_registro", { ascending: false }),
      supabaseClient.from("historial").select("*").order("fecha", { ascending: true }),
      supabaseClient.from("notificaciones").select("*").order("fecha", { ascending: false })
    ]);

    for (const res of [deptosRes, sucursalesRes, ticketsRes, historialRes, notifRes]) {
      if (res.error) throw new Error(res.error.message);
    }

    const historialPorFolio = {};
    for (const h of historialRes.data || []) {
      const folio = String(h.folio || "").trim();
      if (!historialPorFolio[folio]) historialPorFolio[folio] = [];
      historialPorFolio[folio].push({
        id_historial: h.id_historial || h.id,
        folio,
        fecha: h.fecha || "",
        responsable: h.responsable || "",
        estado_anterior: h.estado_anterior || "—",
        estadoAnterior: h.estado_anterior || "—",
        estado_nuevo: h.estado_nuevo || "",
        estadoNuevo: h.estado_nuevo || "",
        observacion: h.observacion || "",
        evidencias: parseJsonArray(h.evidencias_json)
      });
    }

    const ticketsMapeados = (ticketsRes.data || []).map((t) => {
      const evidencias = parseJsonArray(t.evidencias_json);
      return {
        id: t.id,
        folio: t.folio,
        fecha_registro: t.fecha_registro,
        fechaRegistro: t.fecha_registro,
        sucursal: t.sucursal,
        departamento: t.departamento,
        titulo: t.titulo,
        descripcion: t.descripcion,
        estado: t.estado,
        prioridad: normalizarPrioridad(t.prioridad),
        ultima_actualizacion: t.ultima_actualizacion,
        eliminado_en: t.eliminado_en || null,
        eliminadoEn: t.eliminado_en || "",
        evidencias,
        historial: historialPorFolio[t.folio] || []
      };
    });

    const departamentosMapeados = (deptosRes.data || []).map((d) => ({
      ...d,
      logoUrl: d.logo_url || d.logoUrl || ""
    }));

    const sucursalesMapeadas = (sucursalesRes.data || []).map((s) => ({
      ...s,
      logoUrl: s.logo_url || s.logoUrl || ""
    }));

    const notificacionesMapeadas = (notifRes.data || []).map((n) => ({
      ...n,
      paraRol: String(n.para_rol || "").trim().toLowerCase(),
      leida: Boolean(n.leida)
    }));

    window.departamentos = departamentos = departamentosMapeados;
    window.sucursales = sucursales = sucursalesMapeadas;
    window.usuarios = usuarios = Array.isArray(usuarios) ? usuarios : [];
    window.tickets = tickets = ticketsMapeados;
    window.historial = historial = historialRes.data || [];
    window.notificaciones = notificaciones = notificacionesMapeadas;

    return {
      departamentos,
      sucursales,
      usuarios,
      tickets,
      historial,
      notificaciones
    };
  } finally {
    if (mostrarIndicador) ocultarSync();
  }
}

async function obtenerSiguienteFolioSupabase() {
  const { data, error } = await supabaseClient.rpc("siguiente_folio_cj");
  if (!error && data) return String(data);
  const num = tickets.length + 103;
  return `CJ-${String(num).padStart(5, "0")}`;
}

async function insertarHistorialSupabase({ folio, responsable, estadoAnterior, estadoNuevo, observacion, evidencias }) {
  const idHist = `HIS-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  const { error } = await supabaseClient.from("historial").insert({
    id_historial: idHist,
    folio,
    fecha: formatFechaLocal(),
    responsable: responsable || "Sistema",
    estado_anterior: estadoAnterior ?? "—",
    estado_nuevo: estadoNuevo ?? "",
    observacion: observacion || "",
    evidencias_json: evidencias || []
  });
  if (error) throw error;
}

async function insertarNotificacionSupabase({ fecha, texto, paraRol, departamento = "", sucursal = "" }) {
  const idNot = `NOT-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  const { error } = await supabaseClient.from("notificaciones").insert({
    id: idNot,
    fecha: fecha || formatFechaLocal(),
    texto,
    para_rol: String(paraRol || "admin").trim().toLowerCase(),
    departamento: String(departamento || "").trim(),
    sucursal: String(sucursal || "").trim(),
    leida: false
  });
  if (error) throw error;
}

// Escritura unificada alineada con tu Apps Script y módulos frontend
async function enviarAccionAPI(payload, { allowQueue = true, reintentarEnCola = true } = {}) {
  const usarCola = allowQueue && reintentarEnCola && !contieneCredencialesSensibles(payload);
  try {
    const accion = payload.action || payload.accion;
    const ahoraIso = new Date().toISOString();
    const fechaLocal = formatFechaLocal();

    if (accion === "crearTicket") {
      const t = payload.ticket || payload;
      const folio = t.folio || (await obtenerSiguienteFolioSupabase());
      const sucursal = String(t.sucursal || "").trim();
      const departamento = String(t.departamento || "").trim();
      const prioridad = normalizarPrioridad(t.prioridad);
      const titulo = String(t.titulo || "").trim();
      const descripcion = String(t.descripcion || "").trim();
      const estado = String(t.estado || "Aprobado").trim();
      const evidencias = Array.isArray(t.evidencias) ? t.evidencias : [];

      const { error: errTicket } = await supabaseClient.from("tickets").insert({
        folio,
        fecha_registro: t.fechaRegistro || ahoraIso,
        ultima_actualizacion: ahoraIso,
        sucursal,
        departamento,
        titulo,
        descripcion,
        estado,
        prioridad,
        evidencias_json: evidencias,
        eliminado_en: null
      });
      if (errTicket) throw errTicket;

      const primerHist = (t.historial && t.historial[0]) || {};
      await insertarHistorialSupabase({
        folio,
        responsable: primerHist.responsable || payload.responsable || sucursal || "Sistema",
        estadoAnterior: "—",
        estadoNuevo: estado,
        observacion: primerHist.observacion || payload.observacion || `Ticket creado (${prioridad}) y asignado a ${departamento}.`,
        evidencias
      });

      await insertarNotificacionSupabase({
        fecha: fechaLocal,
        texto: `Sucursal ${sucursal} levantó ${folio} (${titulo}) directo a ${departamento}.`,
        paraRol: "admin"
      });
      if (departamento) {
        await insertarNotificacionSupabase({
          fecha: fechaLocal,
          texto: `Nuevo ticket ${folio} [${prioridad}] asignado a ${departamento} desde ${sucursal}.`,
          paraRol: "responsable",
          departamento
        });
      }

      return { ok: true, folio, evidencias };
    }

    if (accion === "actualizarEstado" || accion === "actualizarTicket") {
      const folio = String(payload.folio || "").trim();
      const nuevoEstado = String(payload.estadoNuevo ?? payload.estado ?? "").trim();
      const observacion = String(payload.observacion || "").trim();
      const responsable = String(payload.responsable || "Sistema").trim();
      const evidenciasNuevas = Array.isArray(payload.evidencias) ? payload.evidencias : [];

      const { data: actual, error: errRead } = await supabaseClient
        .from("tickets")
        .select("estado, departamento, sucursal, prioridad, evidencias_json, eliminado_en")
        .eq("folio", folio)
        .single();
      if (errRead) throw errRead;

      const estadoAnterior = payload.estadoAnterior ?? payload.estado_anterior ?? actual.estado ?? "—";
      const evidenciasActuales = parseJsonArray(actual.evidencias_json);
      const evidenciasFinales = evidenciasNuevas.length ? evidenciasActuales.concat(evidenciasNuevas) : evidenciasActuales;

      const updateData = { ultima_actualizacion: ahoraIso };
      if (nuevoEstado) updateData.estado = nuevoEstado;
      if (payload.prioridad !== undefined) updateData.prioridad = normalizarPrioridad(payload.prioridad);
      if (payload.departamento !== undefined) updateData.departamento = payload.departamento;
      if (payload.eliminado_en !== undefined) updateData.eliminado_en = payload.eliminado_en;
      if (evidenciasNuevas.length) updateData.evidencias_json = evidenciasFinales;

      const { error: errUpd } = await supabaseClient.from("tickets").update(updateData).eq("folio", folio);
      if (errUpd) throw errUpd;

      if (payload.registrarHistorial !== false) {
        await insertarHistorialSupabase({
          folio,
          responsable,
          estadoAnterior,
          estadoNuevo: nuevoEstado || actual.estado,
          observacion,
          evidencias: evidenciasNuevas
        });
      }

      if (Array.isArray(payload.notificaciones) && payload.notificaciones.length) {
        for (const n of payload.notificaciones) {
          await insertarNotificacionSupabase({
            fecha: n.fecha || fechaLocal,
            texto: String(n.texto || ""),
            paraRol: n.paraRol || n.para_rol || "admin",
            departamento: n.departamento || "",
            sucursal: n.sucursal || ""
          });
        }
      } else if (payload.esReapertura) {
        if (actual.departamento) {
          await insertarNotificacionSupabase({
            fecha: fechaLocal,
            texto: `Ticket ${folio} REABIERTO por ${actual.sucursal}: ${observacion}`,
            paraRol: "responsable",
            departamento: actual.departamento
          });
        }
        await insertarNotificacionSupabase({
          fecha: fechaLocal,
          texto: `Ticket ${folio} (${actual.sucursal}) reabierto para ${actual.departamento}.`,
          paraRol: "admin"
        });
      } else {
        if (actual.sucursal) {
          await insertarNotificacionSupabase({
            fecha: fechaLocal,
            texto: `Ticket ${folio} (${actual.sucursal}) cambió de ${estadoAnterior} a ${nuevoEstado || actual.estado}.`,
            paraRol: "sucursal",
            sucursal: actual.sucursal
          });
        }
        if ((nuevoEstado || actual.estado) === "Aprobado" && actual.departamento) {
          await insertarNotificacionSupabase({
            fecha: fechaLocal,
            texto: `Ticket ${folio} aprobado y asignado a ${actual.departamento}.`,
            paraRol: "responsable",
            departamento: actual.departamento
          });
        }
      }

      return { ok: true, folio, estado: nuevoEstado || actual.estado, evidencias: evidenciasFinales, evidenciasHistorial: evidenciasNuevas };
    }

    if (accion === "reasignarTicket") {
      const folio = String(payload.folio || "").trim();
      const nuevoDepto = String(payload.departamento || "").trim();
      const nuevaPrio = normalizarPrioridad(payload.prioridad);
      const responsable = String(payload.responsable || "Administrador").trim();
      const observacion = String(payload.observacion || "").trim();

      const { data: actual, error: errRead } = await supabaseClient
        .from("tickets")
        .select("estado, sucursal")
        .eq("folio", folio)
        .single();
      if (errRead) throw errRead;

      const updateData = { ultima_actualizacion: ahoraIso, prioridad: nuevaPrio };
      if (nuevoDepto) updateData.departamento = nuevoDepto;

      const { error } = await supabaseClient.from("tickets").update(updateData).eq("folio", folio);
      if (error) throw error;

      await insertarHistorialSupabase({
        folio,
        responsable,
        estadoAnterior: actual.estado,
        estadoNuevo: actual.estado,
        observacion: observacion || `Reasignado a ${nuevoDepto} • Prioridad: ${nuevaPrio}`,
        evidencias: []
      });

      if (nuevoDepto) {
        await insertarNotificacionSupabase({
          fecha: fechaLocal,
          texto: `Ticket ${folio} reasignado a ${nuevoDepto} (Prioridad: ${nuevaPrio}).`,
          paraRol: "responsable",
          departamento: nuevoDepto
        });
      }
      await insertarNotificacionSupabase({
        fecha: fechaLocal,
        texto: `Ticket ${folio} reasignado a ${nuevoDepto} por ${responsable}.`,
        paraRol: "admin"
      });
      if (actual.sucursal) {
        await insertarNotificacionSupabase({
          fecha: fechaLocal,
          texto: `Tu ticket ${folio} fue reasignado a ${nuevoDepto}.`,
          paraRol: "sucursal",
          sucursal: actual.sucursal
        });
      }

      return { ok: true, folio };
    }

    if (accion === "eliminarTicket") {
      const folio = String(payload.folio || "").trim();
      const { error } = await supabaseClient
        .from("tickets")
        .update({ eliminado_en: ahoraIso, ultima_actualizacion: ahoraIso })
        .eq("folio", folio);
      if (error) throw error;
      return { ok: true, folio, eliminadoEn: ahoraIso };
    }

    if (accion === "restaurarTicket") {
      const folio = String(payload.folio || "").trim();
      const { error } = await supabaseClient
        .from("tickets")
        .update({ eliminado_en: null, ultima_actualizacion: ahoraIso })
        .eq("folio", folio);
      if (error) throw error;
      return { ok: true, folio };
    }

    if (accion === "eliminarTicketDefinitivo") {
      const folio = String(payload.folio || "").trim();
      await supabaseClient.from("historial").delete().eq("folio", folio);
      const { error } = await supabaseClient.from("tickets").delete().eq("folio", folio);
      if (error) throw error;
      return { ok: true, folio };
    }

    if (accion === "marcarNotificacionLeida") {
      const { error } = await supabaseClient.from("notificaciones").update({ leida: true }).eq("id", payload.id);
      if (error) throw error;
      return { ok: true };
    }

    if (accion === "marcarNotificacionesLeidas") {
      const rol = String(payload.rol || "").trim().toLowerCase();
      let query = supabaseClient.from("notificaciones").update({ leida: true }).eq("leida", false);
      if (rol === "sucursal") {
        query = query.eq("para_rol", "sucursal").eq("sucursal", String(payload.sucursal || "").trim());
      } else if (rol === "responsable") {
        query = query.eq("para_rol", "responsable").eq("departamento", String(payload.departamento || "").trim());
      } else if (rol === "admin") {
        query = query.eq("para_rol", "admin");
      }
      const { error } = await query;
      if (error) throw error;
      return { ok: true };
    }

    if (accion === "registrarUsuario") {
      const u = payload.usuario || payload;
      if (payload.esAdmin && payload.adminUsuario && payload.adminPass) {
        const creado = await adminCrearUsuarioRPC(payload.adminUsuario, payload.adminPass, u);
        return { ok: true, usuario: creado };
      }
      const creado = await registrarUsuarioSupabaseRPC(u);
      return { ok: true, usuario: creado };
    }

    if (accion === "editarUsuario" || accion === "guardarUsuario") {
      const u = payload.usuario || payload;
      if (!payload.adminUsuario || !payload.adminPass) {
        throw new Error("Se requieren credenciales de administrador para editar usuarios.");
      }
      const editado = await adminEditarUsuarioRPC(payload.adminUsuario, payload.adminPass, u);
      return { ok: true, usuario: editado };
    }

    if (accion === "eliminarUsuario") {
      const target = String(payload.usuario || "").trim().toLowerCase();
      if (!payload.adminUsuario || !payload.adminPass) {
        throw new Error("Se requieren credenciales de administrador para eliminar usuarios.");
      }
      await adminEliminarUsuarioRPC(payload.adminUsuario, payload.adminPass, target);
      return { ok: true };
    }

    if (accion === "crearDepartamento" || accion === "editarDepartamento" || accion === "guardarDepartamento") {
      const d = payload.departamento || payload;
      const fila = {
        nombre: String(d.nombre || "").trim(),
        responsable: String(d.responsable || "Por asignar").trim(),
        logo_url: d.logoUrl || d.logo_url || ""
      };
      if (d.id) fila.id = d.id;

      const { error } = d.id
        ? await supabaseClient.from("departamentos").update(fila).eq("id", d.id)
        : await supabaseClient.from("departamentos").upsert(fila, { onConflict: "nombre" });
      if (error) throw error;

      const nombreAnterior = String(payload.nombreAnterior || "").trim();
      if (nombreAnterior && fila.nombre && nombreAnterior !== fila.nombre) {
        await supabaseClient.from("tickets").update({ departamento: fila.nombre }).eq("departamento", nombreAnterior);
        await supabaseClient.from("usuarios").update({ departamento: fila.nombre }).eq("departamento", nombreAnterior);
      }
      return { ok: true, id: d.id, logoUrl: fila.logo_url };
    }

    if (accion === "eliminarDepartamento") {
      const { error } = await supabaseClient.from("departamentos").delete().eq("id", payload.id);
      if (error) throw error;
      return { ok: true };
    }

    if (accion === "crearSucursal" || accion === "editarSucursal" || accion === "guardarSucursal") {
      const s = payload.sucursal || payload;
      const fila = {
        nombre: String(s.nombre || "").trim(),
        logo_url: s.logoUrl || s.logo_url || ""
      };
      if (s.id) fila.id = s.id;

      const { error } = s.id
        ? await supabaseClient.from("sucursales").update(fila).eq("id", s.id)
        : await supabaseClient.from("sucursales").upsert(fila, { onConflict: "nombre" });
      if (error) throw error;

      const nombreAnterior = String(payload.nombreAnterior || "").trim();
      if (nombreAnterior && fila.nombre && nombreAnterior !== fila.nombre) {
        await supabaseClient.from("tickets").update({ sucursal: fila.nombre }).eq("sucursal", nombreAnterior);
        await supabaseClient.from("usuarios").update({ sucursal: fila.nombre }).eq("sucursal", nombreAnterior);
        await supabaseClient.from("notificaciones").update({ sucursal: fila.nombre }).eq("sucursal", nombreAnterior);
      }
      return { ok: true, id: s.id, logoUrl: fila.logo_url };
    }

    if (accion === "eliminarSucursal") {
      const { error } = await supabaseClient.from("sucursales").delete().eq("id", payload.id);
      if (error) throw error;
      return { ok: true };
    }

    throw new Error(`Acción no soportada en api-supabase.js: ${accion}`);
  } catch (err) {
    if (usarCola && (!navigator.onLine || /fetch|network/i.test(err?.message || ""))) {
      encolarOperacionFallida(payload, "sin señal o error de red");
      return { ok: true, queued: true };
    }
    throw err;
  }
}

async function procesarColaPendientes(manual = false) {
  if (!API_URL || reintentandoCola) return { procesados: 0, pendientes: 0 };
  const cola = leerColaPendientes().filter((item) => !contieneCredencialesSensibles(item?.payload));
  guardarColaPendientes(cola);
  if (!cola.length) {
    ocultarAvisoRed();
    return { procesados: 0, pendientes: 0 };
  }

  reintentandoCola = true;
  if (manual) mostrarSync("Reintentando respaldos pendientes...");

  try {
    const restantes = [];
    let procesados = 0;

    for (const item of cola) {
      try {
        const res = await enviarAccionAPI(item.payload, { allowQueue: false, reintentarEnCola: false });
        if (!res || res.ok === false) {
          restantes.push(item);
        } else {
          procesados += 1;
        }
      } catch {
        restantes.push(item);
      }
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
    return { procesados, pendientes: restantes.length };
  } finally {
    reintentandoCola = false;
    if (manual) ocultarSync();
  }
}

async function subirEvidenciaStorage(file, folio, bucket = "evidencias") {
  const ruta = `${folio}/${Date.now()}-${file.name.replace(/\s+/g, "_")}`;
  const { error } = await supabaseClient.storage
    .from(bucket)
    .upload(ruta, file, { upsert: false });
  if (error) throw error;

  const { data } = supabaseClient.storage.from(bucket).getPublicUrl(ruta);
  return {
    nombre: file.name,
    tipo: file.type || "application/octet-stream",
    esImagen: /^image\//i.test(file.type || ""),
    url: data.publicUrl,
    path: ruta
  };
}