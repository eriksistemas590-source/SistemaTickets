// URL de implementación web de Google Apps Script:
const API_URL = "https://script.google.com/macros/s/AKfycbw_f5hV88wtIXvFuCv-bqjxMVzFa9WNSAcsXbW1IesPSS0Je7mQ33yEju84y-ulylw_wQ/exec";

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

// --- SINCRONIZACIÓN Y ANIMACIONES DE CARGA ---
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
  // Evita encolar solo marcas de lectura si ya hay cambios importantes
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

    if (!resp.ok) {
      throw new Error(`HTTP ${resp.status}`);
    }

    const data = await resp.json();
    if (data && data.ok === false) {
      throw new Error(data.error || "Respuesta inválida de Apps Script");
    }

    return data;
  } catch (err) {
    const esTimeout = err && err.name === "AbortError";
    const motivo = esTimeout ? "tiempo de espera agotado" : "sin señal o error de red";
    console.error("Error en petición a Apps Script:", err);

    if (reintentarEnCola) {
      encolarOperacionFallida(payload, motivo);
    }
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
      if (!res || res.ok === false) {
        restantes.push(item);
      }
    }

    guardarColaPendientes(restantes);

    if (restantes.length === 0) {
      ocultarAvisoRed();
      await refrescarSilencioso();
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
if (btnReintentarCola) {
  btnReintentarCola.addEventListener("click", () => procesarColaPendientes(true));
}
if (btnCerrarNetToast) {
  btnCerrarNetToast.addEventListener("click", ocultarAvisoRed);
}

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
      departamentos = data.departamentos.map((d) => ({
        ...d,
        logoUrl: d.logoUrl || d.logo_url || ""
      }));
    }
    if (Array.isArray(data.sucursales) && data.sucursales.length) {
      sucursales = data.sucursales;
    }
    if (Array.isArray(data.usuarios) && data.usuarios.length) {
      usuarios.splice(0, usuarios.length, ...data.usuarios);
    }
    if (Array.isArray(data.tickets)) {
      tickets = data.tickets.map((t) => ({
        ...t,
        prioridad: normalizarPrioridad(t.prioridad)
      }));
    }
    if (Array.isArray(data.notificaciones)) {
      notificaciones = data.notificaciones;
    }
  } catch (err) {
    console.error("Error cargando datos desde Sheets:", err);
  } finally {
    if (mostrarIndicador) ocultarSync();
  }
}

// --- ALTERNAR LOGIN / REGISTRO ---
const btnShowLogin = document.getElementById("btnShowLogin");
const btnShowRegister = document.getElementById("btnShowRegister");
const formLogin = document.getElementById("formLogin");
const formRegister = document.getElementById("formRegister");
const loginError = document.getElementById("loginError");
const regMsg = document.getElementById("regMsg");

const btnToggleLoginPass = document.getElementById("btnToggleLoginPass");
const inputLoginPass = document.getElementById("loginPassword");
const iconEyeOpen = document.getElementById("iconEyeOpen");
const iconEyeClosed = document.getElementById("iconEyeClosed");

if (btnToggleLoginPass && inputLoginPass) {
  btnToggleLoginPass.addEventListener("click", () => {
    const estaOculta = inputLoginPass.type === "password";
    inputLoginPass.type = estaOculta ? "text" : "password";
    btnToggleLoginPass.title = estaOculta ? "Ocultar contraseña" : "Mostrar contraseña";

    if (iconEyeOpen && iconEyeClosed) {
      iconEyeOpen.classList.toggle("hidden", estaOculta);
      iconEyeClosed.classList.toggle("hidden", !estaOculta);
    }
  });
}
function resetearVisibilidadLoginPass() {
  if (!inputLoginPass) return;
  inputLoginPass.type = "password";
  if (btnToggleLoginPass) btnToggleLoginPass.title = "Mostrar contraseña";
  if (iconEyeOpen && iconEyeClosed) {
    iconEyeOpen.classList.remove("hidden");
    iconEyeClosed.classList.add("hidden");
  }
}

btnShowLogin.addEventListener("click", () => {
  btnShowLogin.classList.add("active");
  btnShowRegister.classList.remove("active");
  formLogin.classList.remove("hidden");
  formRegister.classList.add("hidden");
  loginError.classList.add("hidden");
});

btnShowRegister.addEventListener("click", async () => {
  await cargarDatosDesdeSheets(true);
  btnShowRegister.classList.add("active");
  btnShowLogin.classList.remove("active");
  formRegister.classList.remove("hidden");
  formLogin.classList.add("hidden");
  regMsg.classList.add("hidden");
  poblarSelectDepartamentos(document.getElementById("regDepto"), false);
  poblarSelectSucursales(document.getElementById("regSucursal"), false);
});

const regRol = document.getElementById("regRol");
regRol.addEventListener("change", () => {
  const esSucursal = regRol.value === "sucursal";
  document.getElementById("regCampoSucursal").classList.toggle("hidden", !esSucursal);
  document.getElementById("regCampoDepto").classList.toggle("hidden", esSucursal);
  document.getElementById("regSucursal").required = esSucursal;
  document.getElementById("regDepto").required = !esSucursal;
});

formRegister.addEventListener("submit", async (e) => {
  e.preventDefault();
  const btnReg = formRegister.querySelector('button[type="submit"]');

  await ejecutarConCarga(btnReg, "Creando cuenta...", "Registrando usuario en Google Sheets...", async () => {
    await cargarDatosDesdeSheets(false);

    const nombre = document.getElementById("regNombre").value.trim();
    const usuario = document.getElementById("regUsuario").value.trim().toLowerCase();
    const pass = document.getElementById("regPassword").value;
    const rol = regRol.value;
    const sucursal = rol === "sucursal" ? document.getElementById("regSucursal").value : "";
    const departamento = rol === "responsable" ? document.getElementById("regDepto").value : "";

    if (usuarios.some((u) => u.usuario.toLowerCase() === usuario)) {
      regMsg.className = "alert alert-error";
      regMsg.textContent = "Ese nombre de usuario ya existe. Elige otro.";
      regMsg.classList.remove("hidden");
      return;
    }

    const nuevoUsuario = { usuario, pass, nombre, rol, sucursal, departamento };
    usuarios.push(nuevoUsuario);
    await enviarAccionAPI({ accion: "registrarUsuario", usuario: nuevoUsuario });

    formRegister.reset();
    regRol.dispatchEvent(new Event("change"));
    regMsg.className = "alert alert-success";
    regMsg.textContent = `Cuenta creada para ${nombre}. Iniciando sesión...`;
    regMsg.classList.remove("hidden");

    setTimeout(() => iniciarSesion(nuevoUsuario), 500);
  });
});

// --- LOGIN Y DEMO ---
formLogin.addEventListener("submit", async (e) => {
  e.preventDefault();
  const btnLogin = formLogin.querySelector('button[type="submit"]');

  await ejecutarConCarga(btnLogin, "Ingresando...", "Verificando credenciales...", async () => {
    await cargarDatosDesdeSheets(false);

    const user = document.getElementById("loginUsuario").value.trim().toLowerCase();
    const pass = document.getElementById("loginPassword").value;
    const encontrado = usuarios.find((u) => u.usuario.toLowerCase() === user && u.pass === pass);

    if (!encontrado) {
      loginError.textContent = "Usuario o contraseña incorrectos.";
      loginError.classList.remove("hidden");
      return;
    }

    loginError.classList.add("hidden");
    await iniciarSesion(encontrado);
  });
});

document.querySelectorAll("[data-demo]").forEach((btn) => {
  btn.addEventListener("click", async () => {
    await ejecutarConCarga(btn, "Entrando...", "Cargando sesión de prueba...", async () => {
      await cargarDatosDesdeSheets(false);
      const tipo = btn.dataset.demo;
      const mapa = {
        admin: "admin",
        sucursal: "suc_centro",
        responsable: "resp_mant"
      };
      const u = usuarios.find((item) => item.usuario === mapa[tipo]);
      if (u) await iniciarSesion(u);
    });
  });
});

async function iniciarSesion(usuarioObj) {
  sesion = usuarioObj;
  document.getElementById("loginScreen").classList.add("hidden");
  document.getElementById("appShell").classList.remove("hidden");
  document.getElementById("panelDetalle").classList.add("hidden");
  folioSeleccionado = null;

  const rolTexto = {
    admin: "Administrador",
    sucursal: `Sucursal (${sesion.sucursal})`,
    responsable: `Responsable (${sesion.departamento})`
  }[sesion.rol];

  document.getElementById("sessionInfo").textContent = `${sesion.nombre} • ${rolTexto}`;

  cargarSelectsDepartamentos();
  cargarSelectsSucursales();
  configurarPermisosUI();
  actualizarLogoAreaHeader();
  renderTarjetasTickets();
  renderNotificaciones();
  if (typeof renderAdminPanel === "function") renderAdminPanel();
  iniciarPollingNotificaciones();

  if (API_URL) {
    await cargarDatosDesdeSheets(false);
    const actualizada = usuarios.find((u) => u.usuario.toLowerCase() === sesion.usuario.toLowerCase());
    if (actualizada) sesion = actualizada;
    cargarSelectsDepartamentos();
    cargarSelectsSucursales();
    configurarPermisosUI();
    actualizarLogoAreaHeader();
    renderTarjetasTickets();
    renderNotificaciones();
    if (typeof renderAdminPanel === "function") renderAdminPanel();

    if (typeof leerColaPendientes === "function" && leerColaPendientes().length > 0) {
      procesarColaPendientes(false);
    }
  }
}

document.getElementById("btnLogout").addEventListener("click", () => {
  if (intervaloNotif) {
    clearInterval(intervaloNotif);
    intervaloNotif = null;
  }
  sesion = null;
  limpiarFiltrosYSeleccion();
  resetearVisibilidadLoginPass();
  actualizarLogoAreaHeader("");
  document.getElementById("appShell").classList.add("hidden");
  document.getElementById("loginScreen").classList.remove("hidden");
  document.getElementById("notifPanel").classList.add("hidden");
  formLogin.reset();
});

function configurarPermisosUI() {
  const isAdmin = sesion.rol === "admin";
  const isSucursal = sesion.rol === "sucursal";
  const isResponsable = sesion.rol === "responsable";

  document.getElementById("btnTabNuevo").classList.toggle("hidden", isResponsable);
  document.getElementById("btnTabAdmin").classList.toggle("hidden", !isAdmin);

  const filtroSuc = document.getElementById("filtroSucursal");
  const formSuc = document.getElementById("sucursal");
  if (isSucursal) {
    filtroSuc.value = sesion.sucursal;
    filtroSuc.disabled = true;
    formSuc.value = sesion.sucursal;
    formSuc.disabled = true;
  } else {
    filtroSuc.disabled = false;
    formSuc.disabled = false;
  }

  const filtroDepto = document.getElementById("filtroDepto");
  if (isResponsable) {
    filtroDepto.value = sesion.departamento;
    filtroDepto.disabled = true;
  } else {
    filtroDepto.disabled = false;
  }

  const activeTab = document.querySelector(".tab-btn.active");
  if (!activeTab || activeTab.classList.contains("hidden")) {
    activarPestana("tab-tickets");
  }
}

function poblarSelectDepartamentos(selectEl, incluirTodos) {
  if (!selectEl) return;
  const valorActual = selectEl.value;
  selectEl.innerHTML = incluirTodos
    ? `<option value="">Todos los departamentos</option>`
    : `<option value="">Selecciona un departamento</option>`;

  departamentos.forEach((d) => {
    selectEl.innerHTML += `<option value="${escapeHtml(d.nombre)}">${escapeHtml(d.nombre)}</option>`;
  });

  if (valorActual && departamentos.some((d) => d.nombre === valorActual)) {
    selectEl.value = valorActual;
  }
}

function cargarSelectsDepartamentos() {
  poblarSelectDepartamentos(document.getElementById("departamento"), false);
  poblarSelectDepartamentos(document.getElementById("filtroDepto"), true);
  poblarSelectDepartamentos(document.getElementById("adminUserDepto"), false);
  poblarSelectDepartamentos(document.getElementById("editUserDepto"), false);
  poblarSelectDepartamentos(document.getElementById("reasignarDepto"), false);

  if (sesion && sesion.rol === "responsable") {
    document.getElementById("filtroDepto").value = sesion.departamento;
  }
}

function poblarSelectSucursales(selectEl, incluirTodos = false) {
  if (!selectEl) return;
  const valorActual = selectEl.value;
  selectEl.innerHTML = incluirTodos
    ? `<option value="">Todas las sucursales</option>`
    : `<option value="">Selecciona una sucursal</option>`;

  sucursales.forEach((s) => {
    selectEl.innerHTML += `<option value="${escapeHtml(s.nombre)}">${escapeHtml(s.nombre)}</option>`;
  });

  if (valorActual && sucursales.some((s) => s.nombre === valorActual)) {
    selectEl.value = valorActual;
  }
}

function cargarSelectsSucursales() {
  poblarSelectSucursales(document.getElementById("sucursal"), false);
  poblarSelectSucursales(document.getElementById("filtroSucursal"), true);
  poblarSelectSucursales(document.getElementById("regSucursal"), false);
  poblarSelectSucursales(document.getElementById("adminUserSucursal"), false);
  poblarSelectSucursales(document.getElementById("editUserSucursal"), false);

  if (sesion && sesion.rol === "sucursal") {
    document.getElementById("sucursal").value = sesion.sucursal;
    document.getElementById("filtroSucursal").value = sesion.sucursal;
  }
}

function actualizarLogoAreaHeader(nombreDepto = "") {
  const badge = document.getElementById("appBrandBadge");
  if (!badge) return;

  let deptoObjetivo = String(nombreDepto || "").trim();
  if (!deptoObjetivo && sesion && sesion.rol === "responsable") {
    deptoObjetivo = String(sesion.departamento || "").trim();
  }

  const deptoObj = deptoObjetivo
    ? departamentos.find((d) => d.nombre.trim().toLowerCase() === deptoObjetivo.toLowerCase())
    : null;

  const siglas = deptoObj && deptoObj.nombre
    ? (deptoObj.nombre.trim().split(/\s+/).length > 1
        ? (deptoObj.nombre.trim().split(/\s+/)[0][0] + deptoObj.nombre.trim().split(/\s+/)[1][0]).toUpperCase()
        : deptoObj.nombre.trim().slice(0, 2).toUpperCase())
    : "CJ";

  if (deptoObj && deptoObj.logoUrl) {
    badge.style.background = "#ffffff";
    badge.innerHTML = `<img src="${escapeHtml(deptoObj.logoUrl)}" alt="${escapeHtml(deptoObj.nombre)}" onerror="this.parentElement.style.background='var(--primary)';this.parentElement.textContent='${escapeHtml(siglas)}';" />`;
    return;
  }

  badge.style.background = "var(--primary)";
  badge.textContent = siglas;
}

// --- PESTAÑAS ---
document.querySelectorAll(".tab-btn").forEach((btn) => {
  btn.addEventListener("click", () => activarPestana(btn.dataset.tab));
});

async function activarPestana(tabId) {
  document.querySelectorAll(".tab-btn").forEach((b) => {
    b.classList.toggle("active", b.dataset.tab === tabId);
  });
  document.querySelectorAll(".tab-panel").forEach((p) => {
    p.classList.toggle("active", p.id === tabId);
  });

  if (tabId === "tab-tickets") {
    cargarSelectsDepartamentos();
    cargarSelectsSucursales();
    configurarPermisosUI();
    actualizarLogoAreaHeader();
    renderTarjetasTickets();
    renderNotificaciones();
    if (API_URL) await refrescarSilencioso();
  }

  if (tabId === "tab-nuevo") {
    cargarSelectsDepartamentos();
    cargarSelectsSucursales();
    configurarPermisosUI();
    if (sesion && sesion.rol === "sucursal") {
      actualizarLogoAreaHeader("");
    }
  }

  if (tabId === "tab-admin") {
    cargarSelectsDepartamentos();
    cargarSelectsSucursales();
    if (typeof renderAdminPanel === "function") renderAdminPanel();
    if (API_URL) {
      await cargarDatosDesdeSheets(true);
      cargarSelectsDepartamentos();
      cargarSelectsSucursales();
      actualizarLogoAreaHeader(document.getElementById("filtroDepto")?.value || "");
      if (typeof renderAdminPanel === "function") renderAdminPanel();
    }
  }
}

// --- EVIDENCIAS ---
const inputEvidencias = document.getElementById("evidencias");
const previewEvidencias = document.getElementById("previewEvidencias");

inputEvidencias.addEventListener("change", async () => {
  const files = Array.from(inputEvidencias.files || []);
  evidenciasPreparadas = await Promise.all(files.map(leerArchivo));
  renderArchivos(evidenciasPreparadas, previewEvidencias);
});

function comprimirImagenDataUrl(dataUrl, maxAncho = 1200, calidad = 0.8) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const escala = img.width > maxAncho ? maxAncho / img.width : 1;
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(img.width * escala);
      canvas.height = Math.round(img.height * escala);
      const ctx = canvas.getContext("2d");
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL("image/jpeg", calidad));
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

function leerArchivo(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = async () => {
      let dataUrl = reader.result;
      const esImagen = file.type.startsWith("image/");
      if (esImagen && file.size > 400 * 1024) {
        dataUrl = await comprimirImagenDataUrl(dataUrl);
      }
      resolve({
        nombre: file.name,
        tipo: esImagen && file.size > 400 * 1024 ? "image/jpeg" : (file.type || "application/octet-stream"),
        esImagen,
        dataUrl,
        base64: dataUrl.split(",")[1] || ""
      });
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function renderArchivos(lista, contenedor) {
  contenedor.innerHTML = "";
  if (!lista || lista.length === 0) return;

  lista.forEach((item) => {
    const div = document.createElement("div");
    div.className = "preview-item";
    const srcImg = item.dataUrl || item.url || "";
    const enlace = item.urlOriginal || item.url || "";

    if (item.esImagen && srcImg) {
      const imgHtml = `<img src="${escapeHtml(srcImg)}" alt="${escapeHtml(item.nombre)}" loading="lazy" />`;
      const textoHtml = enlace
        ? `<a href="${escapeHtml(enlace)}" target="_blank" rel="noopener">${escapeHtml(item.nombre)}</a>`
        : `<div>${escapeHtml(item.nombre)}</div>`;
      div.innerHTML = enlace
        ? `<a href="${escapeHtml(enlace)}" target="_blank" rel="noopener">${imgHtml}</a>${textoHtml}`
        : `${imgHtml}${textoHtml}`;
    } else if (enlace) {
      div.innerHTML = `<div class="preview-file-box">ARCHIVO</div><a href="${escapeHtml(enlace)}" target="_blank" rel="noopener">${escapeHtml(item.nombre)}</a>`;
    } else {
      div.innerHTML = `<div class="preview-file-box">PDF / DOC</div><div>${escapeHtml(item.nombre)}</div>`;
    }
    contenedor.appendChild(div);
  });
}

document.getElementById("btnLimpiar").addEventListener("click", () => {
  evidenciasPreparadas = [];
  previewEvidencias.innerHTML = "";
});

// --- CREAR TICKET ---
const formTicket = document.getElementById("formTicket");
const alertaCreacion = document.getElementById("alertaCreacion");
const btnSubmitTicket = formTicket.querySelector('button[type="submit"]');

formTicket.addEventListener("submit", async (e) => {
  e.preventDefault();

  await ejecutarConCarga(btnSubmitTicket, "Guardando...", "Guardando ticket y evidencias en Google Sheets...", async () => {
    const sucursal = document.getElementById("sucursal").value;
    const departamento = document.getElementById("departamento").value;
    const prioridad = normalizarPrioridad(document.getElementById("prioridad")?.value || "Media");
    const titulo = document.getElementById("titulo").value.trim();
    const descripcion = document.getElementById("descripcion").value.trim();
    const fecha = fechaActual();

    let folioFinal = generarFolioLocal();

    const nuevoTicketLocal = {
      folio: folioFinal,
      fechaRegistro: fecha,
      sucursal,
      departamento,
      prioridad,
      titulo,
      descripcion,
      estado: "Aprobado",
      evidencias: evidenciasPreparadas.map((ev) => ({ ...ev })),
      historial: [
        {
          fecha,
          responsable: sesion.nombre,
          estadoAnterior: "—",
          estadoNuevo: "Aprobado",
          observacion: `Ticket creado (${prioridad}) y asignado directamente a ${departamento} por la sucursal.`
        }
      ]
    };

    if (API_URL) {
      const data = await enviarAccionAPI({ accion: "crearTicket", ticket: nuevoTicketLocal });
      if (data && data.ok) {
        if (data.folio) folioFinal = data.folio;
        nuevoTicketLocal.folio = folioFinal;
        if (Array.isArray(data.evidencias)) {
          nuevoTicketLocal.evidencias = data.evidencias;
        }
      }
    }

    tickets.unshift(nuevoTicketLocal);
  agregarNotificacion({
      fecha,
      texto: `Nuevo ticket ${folioFinal} [${prioridad}] asignado a ${departamento} desde ${sucursal}.`,
      paraRol: "responsable",
      departamento,
      sucursal: ""
    });
    agregarNotificacion({
      fecha,
      texto: `Sucursal ${sucursal} levantó ${folioFinal} directo a ${departamento}.`,
      paraRol: "admin",
      departamento: "",
      sucursal: ""
    });

    alertaCreacion.className = "alert alert-success";
    alertaCreacion.textContent = `Ticket ${folioFinal} registrado en estado Pendiente.`;
    alertaCreacion.classList.remove("hidden");

    formTicket.reset();
    if (document.getElementById("prioridad")) {
      document.getElementById("prioridad").value = "Media";
    }
    if (sesion.rol === "sucursal") {
      document.getElementById("sucursal").value = sesion.sucursal;
    }
    evidenciasPreparadas = [];
    previewEvidencias.innerHTML = "";
    renderTarjetasTickets();
    renderNotificaciones();
  });
});

// --- FILTROS, KPIs, CSV Y TARJETAS ---
["filtroFolio", "filtroSucursal", "filtroDepto", "filtroEstado"].forEach((id) => {
  document.getElementById(id).addEventListener("input", () => {
    actualizarEstadoKpiActivo();
    renderTarjetasTickets();
  });
  document.getElementById(id).addEventListener("change", () => {
    if (id === "filtroDepto") {
      actualizarLogoAreaHeader(document.getElementById("filtroDepto").value);
    }
    actualizarEstadoKpiActivo();
    renderTarjetasTickets();
  });
});

function actualizarEstadoKpiActivo() {
  const estadoActual = document.getElementById("filtroEstado").value;
  document.querySelectorAll(".kpi-card").forEach((btn) => {
    btn.classList.toggle("active-kpi", btn.dataset.kpiEstado === estadoActual);
  });
}

document.querySelectorAll(".kpi-card").forEach((btn) => {
  btn.addEventListener("click", () => {
    const estadoTarget = btn.dataset.kpiEstado || "";
    const selectEstado = document.getElementById("filtroEstado");
    selectEstado.value = selectEstado.value === estadoTarget && estadoTarget !== "" ? "" : estadoTarget;
    actualizarEstadoKpiActivo();
    renderTarjetasTickets();
  });
});

function ticketsVisiblesPorRol() {
  if (!sesion) return [];
  if (sesion.rol === "admin") return tickets;
  if (sesion.rol === "sucursal") return tickets.filter((t) => t.sucursal === sesion.sucursal);
  if (sesion.rol === "responsable") {
    return tickets.filter((t) => t.departamento === sesion.departamento && t.estado !== "Rechazado");
  }
  return [];
}

function obtenerTicketsFiltrados() {
  const q = document.getElementById("filtroFolio").value.trim().toLowerCase();
  const fSuc = document.getElementById("filtroSucursal").value;
  const fDep = document.getElementById("filtroDepto").value;
  const fEst = document.getElementById("filtroEstado").value;

  const base = ticketsVisiblesPorRol();
  return base.filter((t) => {
    const matchTexto = !q || t.folio.toLowerCase().includes(q) || t.titulo.toLowerCase().includes(q);
    const matchSuc = !fSuc || t.sucursal === fSuc;
    const matchDep = !fDep || t.departamento === fDep;
    const matchEst = !fEst || t.estado === fEst;
    return matchTexto && matchSuc && matchDep && matchEst;
  });
}

function actualizarKpis(baseTickets) {
  const elTotal = document.getElementById("kpiTotal");
  const elPend = document.getElementById("kpiPendiente");
  const elProc = document.getElementById("kpiProceso");
  const elCerr = document.getElementById("kpiCerrado");
  if (!elTotal) return;

  elTotal.textContent = baseTickets.length;
  elPend.textContent = baseTickets.filter((t) => t.estado === "Pendiente").length;
  elProc.textContent = baseTickets.filter((t) => t.estado === "En proceso" || t.estado === "Aprobado").length;
  elCerr.textContent = baseTickets.filter((t) => t.estado === "Cerrado").length;
}

function renderTarjetasTickets() {
  const grid = document.getElementById("gridTickets");
  if (!grid || !sesion) return;

  const base = ticketsVisiblesPorRol();
  actualizarKpis(base);
  actualizarEstadoKpiActivo();

  const filtrados = obtenerTicketsFiltrados();

  grid.innerHTML = "";
  if (filtrados.length === 0) {
    grid.innerHTML = `<div class="empty-state">No hay tickets que coincidan con el filtro o perfil actual.</div>`;
    return;
  }

  filtrados.forEach((t) => {
    const card = document.createElement("article");
    card.className = "ticket-card" + (t.folio === folioSeleccionado ? " active-card" : "");
    const estClass = `est-${t.estado.toLowerCase().replace(/\s+/g, "-")}`;
    const prio = normalizarPrioridad(t.prioridad);
    const prioClass = `prio-${prio.toLowerCase()}`;
    const antiguedad = calcularAntiguedadTicket(t.fechaRegistro, t.estado);

    card.innerHTML = `
      <div>
        <div class="ticket-card-top">
          <span class="ticket-folio">${escapeHtml(t.folio)}</span>
          <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;">
            <span class="prio-badge ${prioClass}">${escapeHtml(prio)}</span>
            <span class="dept-tag">${escapeHtml(t.departamento)}</span>
          </div>
        </div>
        <h3 class="ticket-card-title">${escapeHtml(t.titulo)}</h3>
        <p class="ticket-card-sub">${escapeHtml(t.sucursal)} • ${escapeHtml(t.fechaRegistro)}</p>
        <p class="ticket-card-desc" style="margin-top:8px;">${escapeHtml(t.descripcion)}</p>
      </div>
      <div>
        <div style="margin-bottom:8px;display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;">
          <span class="badge ${estClass}">${escapeHtml(t.estado)}</span>
          ${antiguedad.texto ? `<span class="age-tag${antiguedad.esAlerta ? " sla-alerta" : ""}">${escapeHtml(antiguedad.texto)}</span>` : ""}
        </div>
        <div class="ticket-card-footer">
         <span>📎 ${(t.evidencias || []).length} • 📜 ${(t.historial || []).length}</span>
          <strong>Ver historial →</strong>
        </div>
      </div>
    `;

    if (antiguedad.esAlerta) {
      card.classList.add("has-sla-alert");
    }

    card.addEventListener("click", () => {
      abrirDetalle(t.folio);
      renderTarjetasTickets();
    });

    grid.appendChild(card);
  });
}

function limpiarFiltrosYSeleccion() {
  const filtroFolio = document.getElementById("filtroFolio");
  const filtroSucursal = document.getElementById("filtroSucursal");
  const filtroDepto = document.getElementById("filtroDepto");
  const filtroEstado = document.getElementById("filtroEstado");

  if (filtroFolio) filtroFolio.value = "";
  if (filtroSucursal && sesion?.rol !== "sucursal") filtroSucursal.value = "";
  if (filtroDepto && sesion?.rol !== "responsable") filtroDepto.value = "";
  if (filtroEstado) filtroEstado.value = "";

  document.querySelectorAll(".kpi-card").forEach((btn) => {
    btn.classList.toggle("active-kpi", (btn.dataset.kpiEstado || "") === "");
  });

  folioSeleccionado = null;
  const panelDetalle = document.getElementById("panelDetalle");
  if (panelDetalle) panelDetalle.classList.add("hidden");
}

const btnExportarCsv = document.getElementById("btnExportarCsv");
if (btnExportarCsv) {
  btnExportarCsv.addEventListener("click", () => {
    const lista = obtenerTicketsFiltrados();
    if (!lista.length) {
      alert("No hay tickets visibles para exportar.");
      return;
    }

    const encabezados = ["Folio", "Fecha Registro", "Sucursal", "Departamento", "Prioridad", "Estado", "Titulo", "Descripcion"];
    const escaparCsv = (val) => `"${String(val || "").replaceAll('"', '""')}"`;

    const lineas = [
      encabezados.map(escaparCsv).join(","),
      ...lista.map((t) => [
        t.folio,
        t.fechaRegistro,
        t.sucursal,
        t.departamento,
        normalizarPrioridad(t.prioridad),
        t.estado,
        t.titulo,
        t.descripcion
      ].map(escaparCsv).join(","))
    ];

    const blob = new Blob(["\uFEFF" + lineas.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `tickets_${fechaActual().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  });
}

const btnRefrescarTickets = document.getElementById("btnRefrescarTickets");
if (btnRefrescarTickets) {
  btnRefrescarTickets.addEventListener("click", async () => {
    await ejecutarConCarga(
      btnRefrescarTickets,
      "Actualizando...",
      "Sincronizando tickets desde Google Sheets...",
      async () => {
        await cargarDatosDesdeSheets(false);
        actualizarLogoAreaHeader(folioSeleccionado
          ? (tickets.find((t) => t.folio === folioSeleccionado)?.departamento || "")
          : (document.getElementById("filtroDepto")?.value || ""));
        renderNotificaciones();
        renderTarjetasTickets();
      }
    );
  });
}

// --- DETALLE, APROBACIÓN, REASIGNACIÓN E HISTORIAL ---
function abrirDetalle(folio) {
  const ticket = tickets.find((t) => t.folio === folio);
  if (!ticket) return;

  folioSeleccionado = folio;
  const prio = normalizarPrioridad(ticket.prioridad);
  const antiguedad = calcularAntiguedadTicket(ticket.fechaRegistro, ticket.estado);

  actualizarLogoAreaHeader(ticket.departamento);

  document.getElementById("panelDetalle").classList.remove("hidden");
  document.getElementById("detFolio").textContent = ticket.folio;
  document.getElementById("detTitulo").textContent = ticket.titulo;
  document.getElementById("detMeta").textContent = `Sucursal: ${ticket.sucursal} | Depto: ${ticket.departamento} | Prioridad: ${prio} | Estado: ${ticket.estado} | Registro: ${ticket.fechaRegistro}${antiguedad.texto ? ` (${antiguedad.texto})` : ""}`;
  document.getElementById("detDescripcion").textContent = ticket.descripcion;
  renderArchivos(ticket.evidencias, document.getElementById("detEvidencias"));

  const esAdmin = sesion.rol === "admin";
  const esRespDepto = sesion.rol === "responsable" && sesion.departamento === ticket.departamento;
  const puedeReasignar = esAdmin || esRespDepto;

  const reasignarBox = document.getElementById("adminReasignacionBox");
  if (reasignarBox) {
    reasignarBox.classList.toggle("hidden", !puedeReasignar);
    if (puedeReasignar) {
      poblarSelectDepartamentos(document.getElementById("reasignarDepto"), false);
      document.getElementById("reasignarDepto").value = ticket.departamento;
      document.getElementById("reasignarPrioridad").value = prio;
      const campoPrio = document.getElementById("campoReasignarPrioridad");
      if (campoPrio) campoPrio.classList.toggle("hidden", !esAdmin);
      const inpMotivo = document.getElementById("motivoReasignacion");
      if (inpMotivo) inpMotivo.value = "";
    }
  }

  const reopenBox = document.getElementById("sucursalReopenBox");
  if (reopenBox) {
    const esSucursalDuena = sesion.rol === "sucursal" && sesion.sucursal === ticket.sucursal;
    const estadosReabribles = ["Cerrado", "Atendido", "Rechazado"];
    reopenBox.classList.toggle("hidden", !(esSucursalDuena && estadosReabribles.includes(ticket.estado)));
    const inpReabrir = document.getElementById("motivoReapertura");
    if (inpReabrir) inpReabrir.value = "";
  }

  const approvalBox = document.getElementById("adminApprovalBox");
  const mostrarAprobacion = esAdmin && ticket.estado === "Pendiente";
  approvalBox.classList.toggle("hidden", !mostrarAprobacion);
  document.getElementById("obsAprobacion").value = "";

  const ul = document.getElementById("detHistorial");
  ul.innerHTML = "";
  (ticket.historial || []).forEach((h) => {
    const li = document.createElement("li");
    li.innerHTML = `<strong>${escapeHtml(h.responsable)}</strong> • <span class="muted">${escapeHtml(h.fecha)}</span> • <span class="badge est-${h.estadoNuevo.toLowerCase().replace(/\s+/g, "-")}">${escapeHtml(h.estadoNuevo)}</span><br/>${escapeHtml(h.observacion)}`;
    ul.appendChild(li);
  });

  const formSeg = document.getElementById("formSeguimiento");
  const puedeActualizar = esAdmin || esRespDepto;
  formSeg.classList.toggle("hidden", !puedeActualizar);
  if (puedeActualizar) {
    document.getElementById("nuevoEstado").value = ticket.estado;
  }

  document.getElementById("panelDetalle").scrollIntoView({ behavior: "smooth" });
}

const btnGuardarReasignacion = document.getElementById("btnGuardarReasignacion");
if (btnGuardarReasignacion) {
  btnGuardarReasignacion.addEventListener("click", async () => {
    if (!folioSeleccionado || !sesion) return;
    const ticket = tickets.find((t) => t.folio === folioSeleccionado);
    if (!ticket) return;

    const esAdmin = sesion.rol === "admin";
    const esRespDepto = sesion.rol === "responsable" && sesion.departamento === ticket.departamento;
    if (!esAdmin && !esRespDepto) return;

    const nuevoDepto = document.getElementById("reasignarDepto").value;
    const nuevaPrio = esAdmin
      ? normalizarPrioridad(document.getElementById("reasignarPrioridad").value)
      : normalizarPrioridad(ticket.prioridad);
    const motivo = (document.getElementById("motivoReasignacion")?.value || "").trim();

    const deptoAnterior = ticket.departamento;
    const prioAnterior = normalizarPrioridad(ticket.prioridad);

    if (!nuevoDepto || (nuevoDepto === deptoAnterior && nuevaPrio === prioAnterior)) {
      return;
    }

    if (nuevoDepto !== deptoAnterior && !motivo && !esAdmin) {
      alert("Indica el motivo por el cual reasignas el ticket a otro departamento.");
      return;
    }

    await ejecutarConCarga(btnGuardarReasignacion, "Guardando...", "Guardando reasignación y prioridad...", async () => {
      const fecha = fechaActual();
      ticket.departamento = nuevoDepto;
      ticket.prioridad = nuevaPrio;

      const cambios = [];
      if (nuevoDepto !== deptoAnterior) cambios.push(`Departamento: ${deptoAnterior} → ${nuevoDepto}`);
      if (nuevaPrio !== prioAnterior) cambios.push(`Prioridad: ${prioAnterior} → ${nuevaPrio}`);
      const obs = motivo
        ? `${cambios.join(" • ")} — Motivo: ${motivo}`
        : `Actualización de asignación: ${cambios.join(" • ")}.`;

      ticket.historial = ticket.historial || [];
      ticket.historial.push({
        fecha,
        responsable: sesion.nombre,
        estadoAnterior: ticket.estado,
        estadoNuevo: ticket.estado,
        observacion: obs
      });

      if (nuevoDepto !== deptoAnterior) {
        agregarNotificacion({
          fecha,
          texto: `Ticket ${ticket.folio} reasignado de ${deptoAnterior} a ${nuevoDepto}${motivo ? ` (${motivo})` : ""}.`,
          paraRol: "responsable",
          departamento: nuevoDepto,
          sucursal: ""
        });
        agregarNotificacion({
          fecha,
          texto: `Ticket ${ticket.folio} reasignado de ${deptoAnterior} a ${nuevoDepto} por ${sesion.nombre}.`,
          paraRol: "admin",
          departamento: "",
          sucursal: ""
        });
      }

      agregarNotificacion({
        fecha,
        texto: `Tu ticket ${ticket.folio} fue reasignado a ${nuevoDepto}.`,
        paraRol: "sucursal",
        departamento: "",
        sucursal: ticket.sucursal
      });

      if (esRespDepto && nuevoDepto !== deptoAnterior) {
        folioSeleccionado = null;
        document.getElementById("panelDetalle").classList.add("hidden");
      }

      renderTarjetasTickets();
      if (folioSeleccionado) abrirDetalle(folioSeleccionado);
      renderNotificaciones();

      if (API_URL) {
        await enviarAccionAPI({
          accion: "reasignarTicket",
          folio: ticket.folio,
          departamento: nuevoDepto,
          prioridad: nuevaPrio,
          responsable: sesion.nombre,
          observacion: obs,
          fecha
        });
      }
    });
  });
}

const btnReabrirTicket = document.getElementById("btnReabrirTicket");
if (btnReabrirTicket) {
  btnReabrirTicket.addEventListener("click", async () => {
    if (!folioSeleccionado || !sesion || sesion.rol !== "sucursal") return;
    const ticket = tickets.find((t) => t.folio === folioSeleccionado);
    if (!ticket || ticket.sucursal !== sesion.sucursal) return;

    const motivo = (document.getElementById("motivoReapertura")?.value || "").trim();
    if (!motivo) {
      alert("Escribe el motivo de la reapertura antes de continuar.");
      return;
    }

    await ejecutarConCarga(btnReabrirTicket, "Reabriendo...", "Reabriendo ticket en Google Sheets...", async () => {
      const estadoAnterior = ticket.estado;
      const estadoNuevo = "En proceso";
      const fecha = fechaActual();
      const observacion = `Reabierto por sucursal: ${motivo}`;

      ticket.estado = estadoNuevo;
      ticket.historial = ticket.historial || [];
      ticket.historial.push({
        fecha,
        responsable: sesion.nombre,
        estadoAnterior,
        estadoNuevo,
        observacion
      });

      agregarNotificacion({
        fecha,
        texto: `Ticket ${ticket.folio} REABIERTO por ${ticket.sucursal}: ${motivo}`,
        paraRol: "responsable",
        departamento: ticket.departamento,
        sucursal: ""
      });
      agregarNotificacion({
        fecha,
        texto: `Ticket ${ticket.folio} (${ticket.sucursal}) reabierto para ${ticket.departamento}.`,
        paraRol: "admin",
        departamento: "",
        sucursal: ""
      });

      renderTarjetasTickets();
      abrirDetalle(folioSeleccionado);
      renderNotificaciones();

      if (API_URL) {
        await enviarAccionAPI({
          accion: "actualizarEstado",
          folio: ticket.folio,
          estadoAnterior,
          estadoNuevo,
          responsable: sesion.nombre,
          observacion,
          fecha
        });
      }
    });
  });
}

document.getElementById("btnCerrarDetalle").addEventListener("click", () => {
  document.getElementById("panelDetalle").classList.add("hidden");
  folioSeleccionado = null;
  actualizarLogoAreaHeader(document.getElementById("filtroDepto")?.value || "");
  renderTarjetasTickets();
});

document.getElementById("btnAprobarTicket").addEventListener("click", async (e) => {
  if (!folioSeleccionado || sesion.rol !== "admin") return;
  const obs = document.getElementById("obsAprobacion").value.trim() || "Aprobado por Administrador y asignado al departamento.";
  await cambiarEstadoTicket(folioSeleccionado, "Aprobado", obs, e.currentTarget);
});

document.getElementById("btnRechazarTicket").addEventListener("click", async (e) => {
  if (!folioSeleccionado || sesion.rol !== "admin") return;
  const obs = document.getElementById("obsAprobacion").value.trim();
  if (!obs) {
    alert("Escribe el motivo del rechazo antes de rechazar el ticket.");
    return;
  }
  await cambiarEstadoTicket(folioSeleccionado, "Rechazado", obs, e.currentTarget);
});

document.getElementById("formSeguimiento").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!folioSeleccionado) return;
  const btnSeg = e.currentTarget.querySelector('button[type="submit"]');
  const nuevoEstado = document.getElementById("nuevoEstado").value;
  const obs = document.getElementById("obsSeguimiento").value.trim();
  await cambiarEstadoTicket(folioSeleccionado, nuevoEstado, obs, btnSeg);
  document.getElementById("obsSeguimiento").value = "";
});

async function cambiarEstadoTicket(folio, nuevoEstado, observacion, btnTrigger = null) {
  const ticket = tickets.find((t) => t.folio === folio);
  if (!ticket) return;

  await ejecutarConCarga(btnTrigger, "Actualizando...", "Actualizando estado e historial en Google Sheets...", async () => {
    const estadoAnterior = ticket.estado;
    const fecha = fechaActual();

    ticket.estado = nuevoEstado;
    ticket.historial = ticket.historial || [];
    ticket.historial.push({
      fecha,
      responsable: sesion.nombre,
      estadoAnterior,
      estadoNuevo: nuevoEstado,
      observacion
    });

    agregarNotificacion({
      fecha,
      texto: `Ticket ${ticket.folio} (${ticket.sucursal}) cambió de ${estadoAnterior} a ${nuevoEstado}.`,
      paraRol: "sucursal",
      departamento: "",
      sucursal: ticket.sucursal
    });

    if (nuevoEstado === "Aprobado") {
      agregarNotificacion({
        fecha,
        texto: `Ticket ${ticket.folio} aprobado y asignado a ${ticket.departamento}.`,
        paraRol: "responsable",
        departamento: ticket.departamento,
        sucursal: ""
      });
    }

    renderTarjetasTickets();
    abrirDetalle(folio);
    renderNotificaciones();

    if (API_URL) {
      await enviarAccionAPI({
        accion: "actualizarEstado",
        folio: ticket.folio,
        estadoAnterior,
        estadoNuevo: nuevoEstado,
        responsable: sesion.nombre,
        observacion,
        fecha
      });
    }
  });
}

// --- VISOR RÁPIDO DE EVIDENCIAS ---
const modalVisorEvidencia = document.getElementById("modalVisorEvidencia");
const visorEvidenciaTitulo = document.getElementById("visorEvidenciaTitulo");
const visorEvidenciaContenido = document.getElementById("visorEvidenciaContenido");
const visorEvidenciaEnlace = document.getElementById("visorEvidenciaEnlace");
const btnCerrarVisorEvidencia = document.getElementById("btnCerrarVisorEvidencia");
const btnListoVisorEvidencia = document.getElementById("btnListoVisorEvidencia");
const detEvidenciasEl = document.getElementById("detEvidencias");

function cerrarVisorEvidencia() {
  if (!modalVisorEvidencia) return;
  modalVisorEvidencia.classList.add("hidden");
  if (visorEvidenciaContenido) visorEvidenciaContenido.innerHTML = "";
}

if (detEvidenciasEl) {
  detEvidenciasEl.addEventListener("click", (e) => {
    const img = e.target.closest("img");
    if (!img || !modalVisorEvidencia) return;
    const src = img.getAttribute("src") || "";
    const nombre = img.getAttribute("alt") || "Evidencia adjunta";
    if (visorEvidenciaTitulo) visorEvidenciaTitulo.textContent = nombre;
    if (visorEvidenciaContenido) {
      visorEvidenciaContenido.innerHTML = `<img src="${escapeHtml(src)}" alt="${escapeHtml(nombre)}" />`;
    }
    if (visorEvidenciaEnlace) {
      visorEvidenciaEnlace.href = src;
    }
    modalVisorEvidencia.classList.remove("hidden");
  });
}

if (btnCerrarVisorEvidencia) btnCerrarVisorEvidencia.addEventListener("click", cerrarVisorEvidencia);
if (btnListoVisorEvidencia) btnListoVisorEvidencia.addEventListener("click", cerrarVisorEvidencia);
if (modalVisorEvidencia) {
  modalVisorEvidencia.addEventListener("click", (e) => {
    if (e.target === modalVisorEvidencia) cerrarVisorEvidencia();
  });
}

// --- NOTIFICACIONES ---
function agregarNotificacion(notif) {
  notificaciones.unshift({
    id: Date.now() + Math.random(),
    leida: false,
    ...notif
  });
}

function notificacionesPorUsuario() {
  if (!sesion) return [];
  if (sesion.rol === "admin") return notificaciones.filter((n) => n.paraRol === "admin");
  if (sesion.rol === "sucursal") return notificaciones.filter((n) => n.paraRol === "sucursal" && n.sucursal === sesion.sucursal);
  if (sesion.rol === "responsable") return notificaciones.filter((n) => n.paraRol === "responsable" && n.departamento === sesion.departamento);
  return [];
}

function renderNotificaciones() {
  const lista = document.getElementById("notifList");
  const badge = document.getElementById("notifBadge");
  const items = notificacionesPorUsuario();
  const sinLeer = items.filter((i) => !i.leida).length;

  badge.textContent = sinLeer;
  badge.classList.toggle("hidden", sinLeer === 0);

  lista.innerHTML = "";
  if (items.length === 0) {
    lista.innerHTML = `<li class="notif-item">Sin notificaciones recientes.</li>`;
    return;
  }

  items.slice(0, 15).forEach((n) => {
    const li = document.createElement("li");
    li.className = "notif-item" + (n.leida ? "" : " unread");
    li.innerHTML = `<div>${escapeHtml(n.texto)}</div><span class="muted">${escapeHtml(n.fecha)}</span>`;
    lista.appendChild(li);
  });
}

document.getElementById("btnNotif").addEventListener("click", async (e) => {
  e.stopPropagation();
  const panel = document.getElementById("notifPanel");
  const seAbre = panel.classList.contains("hidden");
  panel.classList.toggle("hidden");
  if (seAbre && API_URL) {
    await refrescarSilencioso();
  }
});

document.getElementById("notifPanel").addEventListener("click", (e) => {
  e.stopPropagation();
});

document.addEventListener("click", () => {
  const panel = document.getElementById("notifPanel");
  if (panel && !panel.classList.contains("hidden")) {
    panel.classList.add("hidden");
  }
});

document.getElementById("btnMarcarLeidas").addEventListener("click", async (e) => {
  if (!sesion) return;
  await ejecutarConCarga(e.currentTarget, "Actualizando...", "Marcando notificaciones como leídas...", async () => {
    const items = notificacionesPorUsuario();
    items.forEach((n) => { n.leida = true; });
    renderNotificaciones();

    if (API_URL) {
      await enviarAccionAPI({
        accion: "marcarNotificacionesLeidas",
        rol: sesion.rol,
        sucursal: sesion.sucursal || "",
        departamento: sesion.departamento || ""
      });
    }
  });
});

async function refrescarSilencioso() {
  if (!API_URL || !sesion) return;
  try {
    const res = await fetch(`${API_URL}?t=${Date.now()}`);
    const data = await res.json();
    if (!data.ok) return;

    if (Array.isArray(data.tickets)) {
      tickets = data.tickets.map((t) => ({
        ...t,
        prioridad: normalizarPrioridad(t.prioridad)
      }));
    }
    if (Array.isArray(data.notificaciones)) notificaciones = data.notificaciones;
    if (Array.isArray(data.departamentos) && data.departamentos.length) {
      departamentos = data.departamentos.map((d) => ({
        ...d,
        logoUrl: d.logoUrl || d.logo_url || ""
      }));
    }
    if (Array.isArray(data.sucursales) && data.sucursales.length) sucursales = data.sucursales;

    actualizarLogoAreaHeader(folioSeleccionado
      ? (tickets.find((t) => t.folio === folioSeleccionado)?.departamento || "")
      : (document.getElementById("filtroDepto")?.value || ""));
    renderNotificaciones();
    renderTarjetasTickets();
    if (typeof renderAdminPanel === "function") renderAdminPanel();

    if (folioSeleccionado && tickets.some((t) => t.folio === folioSeleccionado)) {
      const ticketActual = tickets.find((t) => t.folio === folioSeleccionado);
      if (ticketActual) {
        const prio = normalizarPrioridad(ticketActual.prioridad);
        const antiguedad = calcularAntiguedadTicket(ticketActual.fechaRegistro, ticketActual.estado);
        document.getElementById("detMeta").textContent = `Sucursal: ${ticketActual.sucursal} | Depto: ${ticketActual.departamento} | Prioridad: ${prio} | Estado: ${ticketActual.estado} | Registro: ${ticketActual.fechaRegistro}${antiguedad.texto ? ` (${antiguedad.texto})` : ""}`;
        renderArchivos(ticketActual.evidencias, document.getElementById("detEvidencias"));
        const ul = document.getElementById("detHistorial");
        ul.innerHTML = "";
        (ticketActual.historial || []).forEach((h) => {
          const li = document.createElement("li");
          li.innerHTML = `<strong>${escapeHtml(h.responsable)}</strong> • <span class="muted">${escapeHtml(h.fecha)}</span> • <span class="badge est-${h.estadoNuevo.toLowerCase().replace(/\s+/g, "-")}">${escapeHtml(h.estadoNuevo)}</span><br/>${escapeHtml(h.observacion)}`;
          ul.appendChild(li);
        });
      }
    }
  } catch (err) {
    console.error("Error en refresco automático:", err);
  }
}

function iniciarPollingNotificaciones() {
  if (intervaloNotif) clearInterval(intervaloNotif);
  intervaloNotif = setInterval(() => {
    if (!document.hidden) {
      refrescarSilencioso();
    }
  }, 25000);
}