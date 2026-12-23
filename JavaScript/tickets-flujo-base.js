// --- BORRADOR DE SEGUIMIENTO Y SINCRONIZACIÓN ---
const DRAFT_SEG_PREFIX = "cj_draft_seg_";

const MAX_PDF_BYTES = 10 * 1024 * 1024; // 10 MB por PDF para proteger free tier
const MAX_IMG_BYTES = 8 * 1024 * 1024;  // 8 MB antes de compresión

function esUrlSeguraEvidencia(url) {
  const val = String(url || "").trim();
  if (!val) return false;
  if (/^https?:\/\//i.test(val)) return true;
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(val)) return true;
  return false;
}

function validarArchivosEvidencia(files) {
  const validos = [];
  const rechazados = [];
  for (const file of files) {
    const esPdf = file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
    const esImg = file.type.startsWith("image/");
    if (!esPdf && !esImg) {
      rechazados.push(`${file.name} (formato no permitido)`);
      continue;
    }
    if (esPdf && file.size > MAX_PDF_BYTES) {
      rechazados.push(`${file.name} (PDF > 10 MB)`);
      continue;
    }
    if (esImg && file.size > MAX_IMG_BYTES) {
      rechazados.push(`${file.name} (imagen > 8 MB)`);
      continue;
    }
    validos.push(file);
  }
  if (rechazados.length) {
    alert(`Se omitieron archivos por límite/formato:\n- ${rechazados.join("\n- ")}`);
  }
  return validos;
}

function limpiarDatosSensiblesLocales() {
  try {
    Object.keys(localStorage).forEach((k) => {
      if (k.startsWith(DRAFT_SEG_PREFIX) || k === COLA_REINTENTO_KEY) {
        localStorage.removeItem(k);
      }
    });
    sessionStorage.removeItem("cj_cache_catalogos_v1");
  } catch (_) {}
}
window.limpiarDatosSensiblesLocales = limpiarDatosSensiblesLocales;

let ultimaSyncTexto = "";
let intervaloPollingTickets = null;

function parsearFechaSegura(valor) {
  if (!valor) return null;
  if (valor instanceof Date) return Number.isNaN(valor.getTime()) ? null : valor;

  const str = String(valor).trim();
  const matchIsoEspacio = str.match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?$/);
  if (matchIsoEspacio) {
    const [, y, m, d, hh, mm, ss = "00"] = matchIsoEspacio;
    return new Date(Number(y), Number(m) - 1, Number(d), Number(hh), Number(mm), Number(ss));
  }

  const matchLatam = str.match(/^(\d{2})\/(\d{2})\/(\d{4})(?:[T ](\d{2}):(\d{2}))?$/);
  if (matchLatam) {
    const [, d, m, y, hh = "00", mm = "00"] = matchLatam;
    return new Date(Number(y), Number(m) - 1, Number(d), Number(hh), Number(mm), 0);
  }

  const dt = new Date(str);
  return Number.isNaN(dt.getTime()) ? null : dt;
}

function formatearFechaHora12h(valor = new Date(), incluirHora = true) {
  const dt = parsearFechaSegura(valor);
  if (!dt) return String(valor || "");

  const fecha = new Intl.DateTimeFormat("es-MX", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric"
  }).format(dt);

  if (!incluirHora) return fecha;

  const hora = new Intl.DateTimeFormat("es-MX", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true
  }).format(dt);

  return `${fecha} ${hora}`;
}

function claveBorradorSeguimiento(folio) {
  return `${DRAFT_SEG_PREFIX}${String(folio || "").trim()}`;
}

function actualizarIndicadorSync() {
  const hora = new Intl.DateTimeFormat("es-MX", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true
  }).format(new Date());
  ultimaSyncTexto = `Sync ${hora}`;
  let el = document.getElementById("indicadorSyncTickets");
  const refBtn = document.getElementById("btnRefrescarTickets");
  if (!el && refBtn?.parentElement) {
    el = document.createElement("span");
    el.id = "indicadorSyncTickets";
    el.className = "muted sync-badge";
    refBtn.insertAdjacentElement("beforebegin", el);
  }
  if (el) el.textContent = ultimaSyncTexto;
}

// --- EVIDENCIAS ---
const inputEvidencias = document.getElementById("evidencias");
const previewEvidencias = document.getElementById("previewEvidencias");

inputEvidencias.addEventListener("change", async () => {
  const files = validarArchivosEvidencia(Array.from(inputEvidencias.files || []));
  evidenciasPreparadas = await Promise.all(files.map(leerArchivo));
  renderArchivos(evidenciasPreparadas, previewEvidencias);
});

let evidenciasSeguimientoPrep = [];
const inputEvidSeguimiento = document.getElementById("evidenciasSeguimiento");
const previewEvidSeguimiento = document.getElementById("previewSeguimiento");
const evidSegCount = document.getElementById("evidSegCount");
const clipBtnSeguimiento = document.querySelector('label[for="evidenciasSeguimiento"]');

let ticketsPapelera = [];
const DIAS_RETENCION_PAPELERA = 15;

let paginaTicketsMovil = 1;
const TICKETS_POR_PAGINA_MOVIL = 5;

let reasignacionAbierta = false;

function setEstadoFormularioReasignacion(abierta, puedeReasignar) {
  reasignacionAbierta = Boolean(abierta && puedeReasignar);
  const btnToggle = document.getElementById("btnToggleReasignarArea");
  const reasignarBox = document.getElementById("adminReasignacionBox");

  if (btnToggle) {
    btnToggle.classList.toggle("hidden", !puedeReasignar);
    btnToggle.setAttribute("aria-expanded", String(reasignacionAbierta));
    btnToggle.textContent = reasignacionAbierta ? "Ocultar reasignación" : "Reasignar Area";
  }

  if (reasignarBox) {
    reasignarBox.classList.toggle("hidden", !reasignacionAbierta);
  }
}

function esVistaMovilTickets() {
  return window.innerWidth <= 768;
}

function esTicketEliminado(t) {
  return Boolean(t && (t.eliminado_en || t.eliminadoEn || t.fechaEliminacion));
}

function normalizarListaTicketsYPapelera() {
  const todos = Array.isArray(tickets) ? tickets : [];
  const activos = [];
  const papelera = [];
  const vistosActivos = new Set();
  const vistosPapelera = new Set();

  for (const t of todos) {
    if (!t) continue;
    const folio = String(t.folio || "").trim();
    if (!folio) continue;

    if (esTicketEliminado(t)) {
      if (!vistosPapelera.has(folio)) {
        vistosPapelera.add(folio);
        papelera.push({
          ...t,
          fechaEliminacion: t.fechaEliminacion || t.eliminadoEn || t.eliminado_en
        });
      }
    } else if (!vistosActivos.has(folio)) {
      vistosActivos.add(folio);
      activos.push(t);
    }
  }

  for (const p of Array.isArray(ticketsPapelera) ? ticketsPapelera : []) {
    const folio = String(p?.folio || "").trim();
    if (!folio || vistosPapelera.has(folio) || vistosActivos.has(folio)) continue;
    vistosPapelera.add(folio);
    papelera.push({
      ...p,
      fechaEliminacion: p.fechaEliminacion || p.eliminadoEn || p.eliminado_en || fechaActual()
    });
  }

  window.tickets = tickets = activos;
  ticketsPapelera = papelera;
}

function actualizarContadorSeguimiento(cantidad) {
  if (evidSegCount) {
    evidSegCount.textContent = String(cantidad);
    evidSegCount.classList.toggle("hidden", cantidad === 0);
  }
  if (clipBtnSeguimiento) {
    clipBtnSeguimiento.classList.toggle("has-files", cantidad > 0);
  }
}

if (inputEvidSeguimiento) {
  inputEvidSeguimiento.addEventListener("change", async () => {
    const files = validarArchivosEvidencia(Array.from(inputEvidSeguimiento.files || []));
    evidenciasSeguimientoPrep = await Promise.all(files.map(leerArchivo));
    actualizarContadorSeguimiento(evidenciasSeguimientoPrep.length);
    renderArchivos(evidenciasSeguimientoPrep, previewEvidSeguimiento);
  });
}

function comprimirImagenDataUrl(dataUrl, maxAncho = 1024, calidad = 0.58) {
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
      if (esImagen && file.size > 300 * 1024) dataUrl = await comprimirImagenDataUrl(dataUrl);
      resolve({
        nombre: file.name,
        tipo: esImagen && file.size > 300 * 1024 ? "image/jpeg" : (file.type || "application/octet-stream"),
        esImagen,
        dataUrl,
        base64: dataUrl.split(",")[1] || ""
      });
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function dataUrlToFile(ev) {
  if (!ev?.dataUrl) return null;
  const partes = String(ev.dataUrl).split(",");
  if (partes.length < 2) return null;
  const mimeMatch = partes[0].match(/data:(.*?);base64/);
  const mime = mimeMatch?.[1] || ev.tipo || "application/octet-stream";
  const bytes = atob(partes[1]);
  const arr = new Uint8Array(bytes.length);
  for (let i = 0; i < bytes.length; i++) arr[i] = bytes.charCodeAt(i);
  return new File([arr], ev.nombre || "evidencia", { type: mime });
}

function sanitizarEvidenciaPersistente(ev) {
  const tieneEnlace = Boolean(ev?.url || ev?.urlOriginal);
  const limpio = {
    nombre: ev?.nombre || "Evidencia",
    tipo: ev?.tipo || "application/octet-stream",
    esImagen: Boolean(ev?.esImagen)
  };
  if (ev?.path || ev?.ruta) limpio.ruta = ev.path || ev.ruta;
  if (ev?.url) limpio.url = ev.url;
  if (ev?.urlOriginal || ev?.url) limpio.urlOriginal = ev.urlOriginal || ev.url;
  if (!tieneEnlace && ev?.dataUrl) limpio.dataUrl = ev.dataUrl;
  return limpio;
}

async function prepararEvidenciasParaSupabase(lista, folio) {
  if (!Array.isArray(lista) || !lista.length) return [];
  if (typeof subirEvidenciaStorage !== "function") {
    return lista.map((ev) => sanitizarEvidenciaPersistente(ev));
  }

  const resultado = [];
  for (const ev of lista) {
    if (ev?.url || ev?.urlOriginal) {
      resultado.push(sanitizarEvidenciaPersistente(ev));
      continue;
    }
    const file = dataUrlToFile(ev);
    if (!file) {
      resultado.push(sanitizarEvidenciaPersistente(ev));
      continue;
    }
    try {
      const subido = await subirEvidenciaStorage(file, folio);
      resultado.push(sanitizarEvidenciaPersistente({
        ...ev,
        ...subido,
        urlOriginal: subido?.url || subido?.urlOriginal || ""
      }));
    } catch (err) {
      console.warn("No se pudo subir evidencia a Storage, se conserva metadato:", err);
      resultado.push({ nombre: ev.nombre, tipo: ev.tipo, esImagen: ev.esImagen });
    }
  }
  return resultado;
}

function obtenerRutasEvidenciasTicket(ticket) {
  const rutas = new Set();
  const acumular = (ev) => {
    if (!ev) return;
    if (ev.ruta) rutas.add(String(ev.ruta));
    else if (ev.path) rutas.add(String(ev.path));
    else if (ev.url || ev.urlOriginal) rutas.add(String(ev.urlOriginal || ev.url));
  };

  (ticket?.evidencias || []).forEach(acumular);
  (ticket?.historial || []).forEach((h) => (h?.evidencias || []).forEach(acumular));
  return Array.from(rutas);
}

function renderArchivos(lista, contenedor) {
  contenedor.innerHTML = "";
  if (!lista || lista.length === 0) return;

  lista.forEach((item) => {
    const div = document.createElement("div");
    div.className = "preview-item";
    const srcImg = item.dataUrl || item.url || "";
    const rawEnlace = item.urlOriginal || item.url || "";
    const enlace = esUrlSeguraEvidencia(rawEnlace) ? rawEnlace : "";

    if (item.esImagen && srcImg) {
      const imgHtml = `<img src="${escapeHtml(srcImg)}" alt="${escapeHtml(item.nombre)}" data-url-original="${escapeHtml(enlace)}" class="evidencia-thumb" style="cursor:pointer;" loading="lazy" />`;
      const textoHtml = enlace
        ? `<a href="${escapeHtml(enlace)}" target="_blank" rel="noopener noreferrer">${escapeHtml(item.nombre)}</a>`
        : `<div class="evidencia-nombre">${escapeHtml(item.nombre)}</div>`;
      div.innerHTML = `${imgHtml}${textoHtml}`;
    } else if (enlace) {
      div.innerHTML = `<div class="preview-file-box">ARCHIVO</div><a href="${escapeHtml(enlace)}" target="_blank" rel="noopener">${escapeHtml(item.nombre)}</a>`;
    } else {
      div.innerHTML = `<div class="preview-file-box">PDF / DOC</div><div>${escapeHtml(item.nombre)}</div>`;
    }
    contenedor.appendChild(div);
  });
}

function renderHistorialLista(ul, historial, evidenciasTicket = []) {
  ul.innerHTML = "";
  const listaHist = historial || [];

  listaHist.forEach((h, idx) => {
    let evs = Array.isArray(h.evidencias) ? h.evidencias : [];

    if (evs.length === 0 && /\(\d+\s+archivo/i.test(String(h.observacion || "")) && Array.isArray(evidenciasTicket) && evidenciasTicket.length > 0) {
      const esUltimo = idx === listaHist.length - 1;
      if (esUltimo) evs = [evidenciasTicket[evidenciasTicket.length - 1]];
    }

    const adjuntosHtml = evs
      .map((ev) => {
        const src = ev.url || ev.dataUrl || "";
        const rawLink = ev.urlOriginal || ev.url || ev.dataUrl || "";
        const link = esUrlSeguraEvidencia(rawLink) ? rawLink : "";
        const nombre = escapeHtml(ev.nombre || "Evidencia");
        const thumb = ev.esImagen && src
          ? `<img src="${escapeHtml(src)}" alt="${nombre}" data-url-original="${escapeHtml(link)}" class="hist-thumb" style="cursor:pointer;" loading="lazy" />`
          : "";
        const btnLink = link
          ? `<a href="${escapeHtml(link)}" target="_blank" rel="noopener noreferrer" class="btn btn-secondary btn-sm">Ver archivo</a>`
          : `<span class="muted">${nombre} (sin enlace guardado)</span>`;
        return `<div class="hist-evidencia-item">${thumb}${btnLink}</div>`;
      })
      .join("");

    const li = document.createElement("li");
    const fechaFmt = formatearFechaHora12h(h.fecha);
    li.innerHTML = `<strong>${escapeHtml(h.responsable)}</strong> • <span class="muted">${escapeHtml(fechaFmt)}</span> • <span class="badge est-${String(h.estadoNuevo || "").toLowerCase().replace(/\s+/g, "-")}">${escapeHtml(h.estadoNuevo)}</span><br/>${escapeHtml(h.observacion)}${adjuntosHtml ? `<div class="hist-evidencias">${adjuntosHtml}</div>` : ""}`;
    ul.appendChild(li);
  });

  ul.scrollTop = ul.scrollHeight;
}

document.getElementById("btnLimpiar").addEventListener("click", () => {
  evidenciasPreparadas = [];
  previewEvidencias.innerHTML = "";
});

// --- NAVEGACIÓN ENTRE LISTADO Y APARTADO DE DETALLE ---
function setVisibilidadListadoTickets(visible) {
  const detalle = document.getElementById("panelDetalle");
  const seccionTickets = detalle?.closest("section, .tab-panel, .card") || detalle?.parentElement || document;

  const selectoresListado = [
    ".kpi-bar",
    ".filters-toolbar",
    ".filters-grid",
    "#panelFiltrosMovil",
    "#gridTickets",
    "#paginacionTickets"
  ];

  for (const sel of selectoresListado) {
    seccionTickets.querySelectorAll(sel).forEach((el) => {
      el.classList.toggle("hidden", !visible);
    });
  }

  const cardListado = document.getElementById("gridTickets")?.closest(".card");
  if (cardListado && !cardListado.contains(detalle)) {
    cardListado.classList.toggle("hidden", !visible);
  } else if (detalle?.parentElement) {
    Array.from(detalle.parentElement.children).forEach((hijo) => {
      if (hijo === detalle) return;
      const tieneHeader = hijo.matches?.(".card-header, .section-header, .panel-header") ||
        /solicitudes y seguimiento/i.test(hijo.textContent || "");
      if (tieneHeader && !hijo.contains(detalle)) {
        hijo.classList.toggle("hidden", !visible);
      }
    });
  }
}

function mostrarVistaListadoTickets() {
  const detalle = document.getElementById("panelDetalle");
  if (detalle) detalle.classList.add("hidden");
  setEstadoFormularioReasignacion(false, false);
  setVisibilidadListadoTickets(true);
}

function mostrarVistaDetalleTicket() {
  const detalle = document.getElementById("panelDetalle");
  setVisibilidadListadoTickets(false);
  if (detalle) detalle.classList.remove("hidden");
}

window.mostrarVistaListadoTickets = mostrarVistaListadoTickets;
window.mostrarVistaDetalleTicket = mostrarVistaDetalleTicket;

// --- CREAR TICKET ---
const formTicket = document.getElementById("formTicket");
const alertaCreacion = document.getElementById("alertaCreacion");

let timerAlertaCreacion = null;

function limpiarAlertaCreacion() {
  if (timerAlertaCreacion) {
    clearTimeout(timerAlertaCreacion);
    timerAlertaCreacion = null;
  }
  const el = document.getElementById("alertaCreacion");
  if (el) {
    el.textContent = "";
    el.classList.add("hidden");
  }
}
window.limpiarAlertaCreacion = limpiarAlertaCreacion;

function mostrarAlertaCreacionTemporal(mensaje, ms = 4500) {
  const el = document.getElementById("alertaCreacion");
  if (!el) return;
  if (timerAlertaCreacion) clearTimeout(timerAlertaCreacion);
  el.className = "alert alert-success";
  el.textContent = mensaje;
  el.classList.remove("hidden");
  timerAlertaCreacion = setTimeout(() => {
    limpiarAlertaCreacion();
  }, ms);
}

const btnSubmitTicket = formTicket.querySelector('button[type="submit"]');

formTicket.addEventListener("submit", async (e) => {
  e.preventDefault();

  const sucursalDraft = document.getElementById("sucursal").value;
  const tituloDraft = document.getElementById("titulo").value.trim().toLowerCase();
  if (tituloDraft.length >= 5 && Array.isArray(tickets)) {
    const posibleDuplicado = tickets.find((t) =>
      t &&
      t.sucursal === sucursalDraft &&
      t.estado !== "Cerrado" &&
      String(t.titulo || "").trim().toLowerCase().includes(tituloDraft.slice(0, 18))
    );
    if (posibleDuplicado) {
      const continuar = confirm(
        `Ya existe un ticket abierto similar en ${sucursalDraft} (${posibleDuplicado.folio}: "${posibleDuplicado.titulo}"). ¿Deseas crear otro de todas formas?`
      );
      if (!continuar) return;
    }
  }

  await ejecutarConCarga(btnSubmitTicket, "Guardando...", "Guardando ticket y evidencias en Supabase...", async () => {
    const sucursal = document.getElementById("sucursal").value;
    const departamento = document.getElementById("departamento").value;
    const prioridad = normalizarPrioridad(document.getElementById("prioridad")?.value || "Media");
    const titulo = document.getElementById("titulo").value.trim();
    const descripcion = document.getElementById("descripcion").value.trim();
    const fecha = fechaActual();

    let folioFinal = typeof obtenerSiguienteFolioSupabase === "function"
      ? await obtenerSiguienteFolioSupabase()
      : `CJ-${String(tickets.length + 103).padStart(5, "0")}`;

    const evidenciasSubidas = await prepararEvidenciasParaSupabase(evidenciasPreparadas, folioFinal);

    const nuevoTicketLocal = {
      folio: folioFinal,
      fechaRegistro: fecha,
      sucursal,
      departamento,
      prioridad,
      titulo,
      descripcion,
      estado: "Aprobado",
      eliminado_en: null,
      eliminadoEn: "",
      evidencias: evidenciasSubidas,
      historial: [
        {
          fecha,
          responsable: sesion.nombre,
          estadoAnterior: "—",
          estadoNuevo: "Aprobado",
          observacion: `Ticket creado (${prioridad}) y asignado directamente a ${departamento} por la sucursal.`,
          evidencias: evidenciasSubidas
        }
      ]
    };

    if (API_URL) {
      const data = await enviarAccionConRespaldo({ accion: "crearTicket", ticket: nuevoTicketLocal });
      if (data && data.ok) {
        if (data.folio) folioFinal = data.folio;
        nuevoTicketLocal.folio = folioFinal;
        if (Array.isArray(data.evidencias)) {
          const limpias = data.evidencias.map(sanitizarEvidenciaPersistente);
          nuevoTicketLocal.evidencias = limpias;
          if (nuevoTicketLocal.historial[0]) {
            nuevoTicketLocal.historial[0].evidencias = limpias;
          }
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

    mostrarAlertaCreacionTemporal(`Ticket ${folioFinal} registrado y asignado a ${departamento}.`, 4500);

    formTicket.reset();
    if (document.getElementById("prioridad")) document.getElementById("prioridad").value = "Media";
    if (sesion.rol === "sucursal") document.getElementById("sucursal").value = sesion.sucursal;
    evidenciasPreparadas = [];
    previewEvidencias.innerHTML = "";
    paginaTicketsMovil = 1;
    renderTarjetasTickets();
    renderNotificaciones();
  });
});

// --- FILTROS, KPIs, CSV Y TARJETAS ---
["filtroFolio", "filtroSucursal", "filtroDepto", "filtroEstado"].forEach((id) => {
  document.getElementById(id).addEventListener("input", () => {
    paginaTicketsMovil = 1;
    actualizarEstadoKpiActivo();
    renderTarjetasTickets();
  });
  document.getElementById(id).addEventListener("change", () => {
    if (id === "filtroDepto") actualizarLogoAreaHeader(document.getElementById("filtroDepto").value);
    paginaTicketsMovil = 1;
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

// --- PANEL COLAPSABLE DE FILTROS Y KPIs EN MÓVIL ---
const btnToggleFiltrosMovil = document.getElementById("btnToggleFiltrosMovil");
const panelFiltrosMovil = document.getElementById("panelFiltrosMovil");

function cerrarFiltrosMovil() {
  if (!btnToggleFiltrosMovil || !panelFiltrosMovil) return;
  panelFiltrosMovil.classList.remove("open");
  btnToggleFiltrosMovil.setAttribute("aria-expanded", "false");
  btnToggleFiltrosMovil.textContent = "Filtros";
}

if (btnToggleFiltrosMovil && panelFiltrosMovil) {
  btnToggleFiltrosMovil.addEventListener("click", () => {
    const seAbre = !panelFiltrosMovil.classList.contains("open");
    panelFiltrosMovil.classList.toggle("open", seAbre);
    btnToggleFiltrosMovil.setAttribute("aria-expanded", String(seAbre));
    btnToggleFiltrosMovil.textContent = seAbre ? "Ocultar filtros" : "Filtros";
  });

  window.addEventListener("resize", () => {
    if (window.innerWidth > 820) cerrarFiltrosMovil();
  });
}

let ultimoEstadoMovilTickets = esVistaMovilTickets();
window.addEventListener("resize", () => {
  const esMovil = esVistaMovilTickets();
  if (esMovil !== ultimoEstadoMovilTickets) {
    ultimoEstadoMovilTickets = esMovil;
    paginaTicketsMovil = 1;
    renderTarjetasTickets();
  }
});

document.querySelectorAll(".kpi-card").forEach((btn) => {
  btn.addEventListener("click", () => {
    const estadoTarget = btn.dataset.kpiEstado || "";
    const selectEstado = document.getElementById("filtroEstado");
    selectEstado.value = selectEstado.value === estadoTarget && estadoTarget !== "" ? "" : estadoTarget;
    paginaTicketsMovil = 1;
    actualizarEstadoKpiActivo();
    renderTarjetasTickets();
    if (window.innerWidth <= 820) cerrarFiltrosMovil();
  });
});

function ticketsVisiblesPorRol() {
  if (!sesion) return [];
  normalizarListaTicketsYPapelera();
  if (sesion.rol === "admin") return tickets;
  if (sesion.rol === "sucursal") return tickets.filter((t) => t.sucursal === sesion.sucursal);
  if (sesion.rol === "responsable") {
    const deptoSesion = String(sesion.departamento || "").trim().toLowerCase();
    return tickets.filter((t) => String(t.departamento || "").trim().toLowerCase() === deptoSesion && t.estado !== "Rechazado");
  }
  return [];
}

function obtenerTicketsFiltrados() {
  const q = document.getElementById("filtroFolio").value.trim().toLowerCase();
  const fSuc = document.getElementById("filtroSucursal").value;
  const fDep = document.getElementById("filtroDepto").value;
  const fEst = document.getElementById("filtroEstado").value;

  return ticketsVisiblesPorRol().filter((t) => {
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

function obtenerOcrearContenedorPaginacion(grid) {
  let paginacion = document.getElementById("paginacionTickets");
  if (!paginacion && grid?.parentElement) {
    paginacion = document.createElement("div");
    paginacion.id = "paginacionTickets";
    paginacion.className = "tickets-pagination";
    grid.insertAdjacentElement("afterend", paginacion);
  }
  return paginacion;
}

function renderPaginacionTickets(totalItems, totalPaginas, paginaActual, grid) {
  const paginacion = obtenerOcrearContenedorPaginacion(grid);
  if (!paginacion) return;

  if (!esVistaMovilTickets() || totalItems <= TICKETS_POR_PAGINA_MOVIL) {
    paginacion.innerHTML = "";
    paginacion.classList.add("hidden");
    return;
  }

  paginacion.classList.remove("hidden");
  paginacion.innerHTML = `
    <button type="button" class="btn btn-secondary btn-sm" id="btnPaginaAnterior" ${paginaActual <= 1 ? "disabled" : ""}>
      ← Anterior
    </button>
    <span class="tickets-pagination-info">
      Página ${paginaActual} de ${totalPaginas} (${totalItems})
    </span>
    <button type="button" class="btn btn-secondary btn-sm" id="btnPaginaSiguiente" ${paginaActual >= totalPaginas ? "disabled" : ""}>
      Siguiente →
    </button>
  `;

  document.getElementById("btnPaginaAnterior")?.addEventListener("click", () => {
    if (paginaTicketsMovil > 1) {
      paginaTicketsMovil -= 1;
      renderTarjetasTickets();
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  });

  document.getElementById("btnPaginaSiguiente")?.addEventListener("click", () => {
    if (paginaTicketsMovil < totalPaginas) {
      paginaTicketsMovil += 1;
      renderTarjetasTickets();
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  });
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
    paginaTicketsMovil = 1;
    renderPaginacionTickets(0, 1, 1, grid);
    grid.innerHTML = `<div class="empty-state">No hay tickets que coincidan con el filtro o perfil actual.</div>`;
    return;
  }

  let ticketsPagina = filtrados;
  let totalPaginas = 1;

  if (esVistaMovilTickets()) {
    totalPaginas = Math.max(1, Math.ceil(filtrados.length / TICKETS_POR_PAGINA_MOVIL));
    if (paginaTicketsMovil > totalPaginas) paginaTicketsMovil = totalPaginas;
    const inicio = (paginaTicketsMovil - 1) * TICKETS_POR_PAGINA_MOVIL;
    ticketsPagina = filtrados.slice(inicio, inicio + TICKETS_POR_PAGINA_MOVIL);
  } else {
    paginaTicketsMovil = 1;
  }

  renderPaginacionTickets(filtrados.length, totalPaginas, paginaTicketsMovil, grid);

  ticketsPagina.forEach((t) => {
    const prio = normalizarPrioridad(t.prioridad);
    const prioClass = `prio-${prio.toLowerCase()}`;
    const estClass = `est-${String(t.estado || "").toLowerCase().replace(/\s+/g, "-")}`;
    const antiguedad = calcularAntiguedadTicket(t.fechaRegistro, t.estado);
    const fechaRegistroFmt = formatearFechaHora12h(t.fechaRegistro);

    const card = document.createElement("article");
    card.className = `ticket-card ${prioClass}` + (t.folio === folioSeleccionado ? " active-card" : "");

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
        <p class="ticket-card-sub">${escapeHtml(t.sucursal)} • ${escapeHtml(fechaRegistroFmt)}</p>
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

    if (antiguedad.esAlerta) card.classList.add("has-sla-alert");
    card.addEventListener("click", () => {
      abrirDetalle(t.folio, true);
    });
    grid.appendChild(card);
  });
}

window.renderTarjetasTickets = renderTarjetasTickets;

// --- PAPELERA (15 DÍAS DE RETENCIÓN) ---
function calcularDiasRestantesPapelera(ticket) {
  const ref = ticket.fechaEliminacion || ticket.eliminadoEn || ticket.eliminado_en || ticket.fechaRegistro;
  const dt = parsearFechaSegura(ref);
  if (!dt) return DIAS_RETENCION_PAPELERA;
  const transcurridos = Math.floor((Date.now() - dt.getTime()) / (1000 * 60 * 60 * 24));
  return Math.max(0, DIAS_RETENCION_PAPELERA - transcurridos);
}

function renderPapeleraTickets() {
  const grid = document.getElementById("gridPapelera");
  if (!grid || !sesion || sesion.rol !== "admin") return;

  normalizarListaTicketsYPapelera();

  grid.innerHTML = "";
  if (!ticketsPapelera.length) {
    grid.innerHTML = `<div class="empty-state">La papelera está vacía.</div>`;
    return;
  }

  ticketsPapelera.forEach((t) => {
    const diasRestantes = calcularDiasRestantesPapelera(t);
    const card = document.createElement("article");
    card.className = "ticket-card";
    card.innerHTML = `
      <div>
        <div class="ticket-card-top">
          <span class="ticket-folio">${escapeHtml(t.folio)}</span>
          <span class="age-tag${diasRestantes <= 3 ? " sla-alerta" : ""}">Purga en ${diasRestantes} día${diasRestantes === 1 ? "" : "s"}</span>
        </div>
        <h3 class="ticket-card-title">${escapeHtml(t.titulo)}</h3>
        <p class="ticket-card-sub">${escapeHtml(t.sucursal)} • ${escapeHtml(t.departamento)}</p>
        <p class="ticket-card-desc" style="margin-top:8px;">${escapeHtml(t.descripcion)}</p>
      </div>
      <div class="ticket-card-footer" style="gap:8px;flex-wrap:wrap;">
        <button type="button" class="btn btn-secondary btn-sm btn-restaurar-ticket" data-folio="${escapeHtml(t.folio)}">Restaurar</button>
        <button type="button" class="btn btn-reject btn-sm btn-purgar-ticket" data-folio="${escapeHtml(t.folio)}">Eliminar definitivo</button>
      </div>
    `;

    card.querySelector(".btn-restaurar-ticket")?.addEventListener("click", async (ev) => {
      await restaurarTicketDesdePapelera(t.folio, ev.currentTarget);
    });

    card.querySelector(".btn-purgar-ticket")?.addEventListener("click", () => {
      abrirConfirmacionEliminar(
        `¿Eliminar permanentemente el ticket ${t.folio} ("${t.titulo}")? Esta acción no se puede deshacer.`,
        async () => {
          const rutasEvidencias = obtenerRutasEvidenciasTicket(t);
          ticketsPapelera = ticketsPapelera.filter((item) => item.folio !== t.folio);
          renderPapeleraTickets();

          if (typeof eliminarEvidenciasStorage === "function" && rutasEvidencias.length) {
            try {
              await eliminarEvidenciasStorage(t.folio, rutasEvidencias);
            } catch (err) {
              console.warn("No se pudieron limpiar evidencias en Storage:", err);
            }
          }

          if (API_URL) {
            await enviarAccionConRespaldo({
              accion: "eliminarTicketDefinitivo",
              folio: t.folio,
              evidencias: rutasEvidencias
            });
            await cargarDatosDesdeSheets(false);
            renderPapeleraTickets();
          }
        }
      );
    });

    grid.appendChild(card);
  });
}

window.renderPapeleraTickets = renderPapeleraTickets;

async function restaurarTicketDesdePapelera(folio, btnTrigger = null) {
  const idx = ticketsPapelera.findIndex((t) => t.folio === folio);
  if (idx === -1) return;

  await ejecutarConCarga(btnTrigger, "Restaurando...", "Restaurando ticket desde la papelera...", async () => {
    const [ticket] = ticketsPapelera.splice(idx, 1);
    delete ticket.fechaEliminacion;
    delete ticket.eliminadoEn;
    ticket.eliminado_en = null;
    tickets.unshift(ticket);

    renderPapeleraTickets();
    renderTarjetasTickets();

    if (API_URL) {
      await enviarAccionConRespaldo({ accion: "restaurarTicket", folio });
      await cargarDatosDesdeSheets(false);
      renderPapeleraTickets();
      renderTarjetasTickets();
    }
  });
}

function limpiarFiltrosYSeleccion() {
  limpiarAlertaCreacion();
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

  paginaTicketsMovil = 1;
  folioSeleccionado = null;
  mostrarVistaListadoTickets();
}

async function obtenerLogoExportacionBuffer() {
  const imgDom = document.querySelector(".login-logo-img");
  if (imgDom && imgDom.complete && imgDom.naturalWidth > 0) {
    try {
      const canvas = document.createElement("canvas");
      canvas.width = imgDom.naturalWidth;
      canvas.height = imgDom.naturalHeight;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(imgDom, 0, 0);
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.92));
      if (blob) return { buffer: await blob.arrayBuffer(), extension: "jpeg" };
    } catch (_) {}
  }

  const url = new URL("IMG/LOGOCARLS.jpg", window.location.href).href;
  const resp = await fetch(url);
  if (!resp.ok) return null;
  const blob = await resp.blob();
  const ext = (blob.type || "").includes("png") ? "png" : "jpeg";
  return { buffer: await blob.arrayBuffer(), extension: ext };
}

const btnExportarCsv = document.getElementById("btnExportarCsv");
if (btnExportarCsv) {
  btnExportarCsv.addEventListener("click", async () => {
    const lista = obtenerTicketsFiltrados();
    if (!lista.length) {
      alert("No hay tickets visibles para exportar.");
      return;
    }

    if (typeof ExcelJS === "undefined") {
      alert("No se cargó ExcelJS. Verifica el <script> en index.html.");
      return;
    }

    const filtroSuc = document.getElementById("filtroSucursal")?.value || "Todas";
    const filtroDep = document.getElementById("filtroDepto")?.value || "Todos";
    const filtroEst = document.getElementById("filtroEstado")?.value || "Todos";
    const filtroQ = document.getElementById("filtroFolio")?.value?.trim() || "Ninguno";

    const abiertos = lista.filter((t) => String(t.estado || "").toLowerCase() !== "cerrado").length;
    const cerrados = lista.length - abiertos;
    const altas = lista.filter((t) => normalizarPrioridad(t.prioridad) === "Alta").length;

    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet("Tickets", {
      views: [{ state: "frozen", ySplit: 5 }]
    });

    ws.getRow(1).height = 46;
    ws.getRow(2).height = 46;
    ws.mergeCells("A1:B2");

    const logoData = await obtenerLogoExportacionBuffer().catch(() => null);
    if (logoData?.buffer) {
      const imageId = wb.addImage({
        buffer: logoData.buffer,
        extension: logoData.extension
      });
      ws.addImage(imageId, {
        tl: { col: 0.14, row: 0.16 },
        ext: { width: 255, height: 108 }
      });
    }

    ws.mergeCells("C1:L1");
    const cellTitle = ws.getCell("C1");
    cellTitle.value = "Carl's Jr. — Reporte de Tickets";
    cellTitle.font = { name: "Calibri", size: 16, bold: true, color: { argb: "FF111827" } };
    cellTitle.alignment = { vertical: "middle", horizontal: "left" };

    ws.mergeCells("C2:L2");
    const cellMeta = ws.getCell("C2");
    cellMeta.value = `Generado: ${formatearFechaHora12h(new Date())} | Filtros: Sucursal=${filtroSuc}, Depto=${filtroDep}, Estado=${filtroEst}, Búsqueda=${filtroQ}`;
    cellMeta.font = { name: "Calibri", size: 10, color: { argb: "FF4B5563" } };
    cellMeta.alignment = { vertical: "middle", horizontal: "left", wrapText: true };

    const kpis = [
      ["A4", `Total: ${lista.length}`],
      ["B4", `Abiertos: ${abiertos}`],
      ["C4", `Cerrados: ${cerrados}`],
      ["D4", `Prioridad Alta: ${altas}`]
    ];
    for (const [ref, texto] of kpis) {
      const c = ws.getCell(ref);
      c.value = texto;
      c.font = { name: "Calibri", size: 11, bold: true, color: { argb: "FF111827" } };
      c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF9FAFB" } };
      c.border = {
        top: { style: "thin", color: { argb: "FFD1D5DB" } },
        bottom: { style: "thin", color: { argb: "FFD1D5DB" } },
        left: { style: "thin", color: { argb: "FFD1D5DB" } },
        right: { style: "thin", color: { argb: "FFD1D5DB" } }
      };
    }

    const headers = [
      "Folio", "Fecha Registro", "Sucursal", "Departamento", "Prioridad",
      "Estado", "Antigüedad", "Título", "Descripción", "Evid.", "Hist.", "Último Resp."
    ];
    const headerRow = ws.getRow(5);
    headerRow.height = 24;
    headers.forEach((h, idx) => {
      const cell = headerRow.getCell(idx + 1);
      cell.value = h;
      cell.font = { name: "Calibri", size: 11, bold: true, color: { argb: "FFFACC15" } };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF111827" } };
      cell.alignment = { vertical: "middle", horizontal: idx >= 9 ? "center" : "left" };
    });

    const widths = [18, 28, 20, 16, 12, 13, 14, 28, 44, 8, 8, 20];
    widths.forEach((w, i) => {
      ws.getColumn(i + 1).width = w;
    });

    lista.forEach((t, i) => {
      const prio = normalizarPrioridad(t.prioridad);
      const ant = calcularAntiguedadTicket(t.fechaRegistro, t.estado)?.texto || "—";
      const hist = Array.isArray(t.historial) ? t.historial : [];
      const ultimo = hist[hist.length - 1] || {};

      const row = ws.addRow([
        t.folio,
        formatearFechaHora12h(t.fechaRegistro),
        t.sucursal,
        t.departamento,
        prio,
        t.estado,
        ant,
        t.titulo,
        t.descripcion,
        (t.evidencias || []).length,
        hist.length,
        ultimo.responsable || "—"
      ]);

      const zebra = i % 2 === 1 ? "FFFAFAFA" : "FFFFFFFF";
      row.eachCell((cell, colNumber) => {
        cell.font = { name: "Calibri", size: 10.5, color: { argb: "FF111827" } };
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: zebra } };
        cell.alignment = {
          vertical: "top",
          wrapText: colNumber === 8 || colNumber === 9,
          horizontal: colNumber === 10 || colNumber === 11 ? "center" : "left"
        };
        cell.border = {
          top: { style: "thin", color: { argb: "FFD1D5DB" } },
          bottom: { style: "thin", color: { argb: "FFD1D5DB" } },
          left: { style: "thin", color: { argb: "FFD1D5DB" } },
          right: { style: "thin", color: { argb: "FFD1D5DB" } }
        };
      });

      row.getCell(1).font = { name: "Calibri", size: 10.5, bold: true, color: { argb: "FF111827" } };

      const prioCell = row.getCell(5);
      if (prio === "Alta") {
        prioCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFEE2E2" } };
        prioCell.font = { name: "Calibri", size: 10.5, bold: true, color: { argb: "FF991B1B" } };
      } else if (prio === "Media") {
        prioCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFEF9C3" } };
        prioCell.font = { name: "Calibri", size: 10.5, bold: true, color: { argb: "FF854D0E" } };
      }

      const est = String(t.estado || "").toLowerCase();
      const estCell = row.getCell(6);
      if (est === "cerrado") {
        estCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE5E7EB" } };
        estCell.font = { name: "Calibri", size: 10.5, bold: true, color: { argb: "FF374151" } };
      } else {
        estCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFDCFCE7" } };
        estCell.font = { name: "Calibri", size: 10.5, bold: true, color: { argb: "FF166534" } };
      }
    });

    const buffer = await wb.xlsx.writeBuffer();
    const blob = new Blob([buffer], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `tickets_${fechaActual().slice(0, 10)}.xlsx`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  });
}

const btnRefrescarTickets = document.getElementById("btnRefrescarTickets");
if (btnRefrescarTickets) {
  btnRefrescarTickets.addEventListener("click", async () => {
    await ejecutarConCarga(btnRefrescarTickets, "Actualizando...", "Sincronizando tickets desde Supabase...", async () => {
      await cargarDatosDesdeSheets(false);
      normalizarListaTicketsYPapelera();
      actualizarLogoAreaHeader(folioSeleccionado
        ? (tickets.find((t) => t.folio === folioSeleccionado)?.departamento || "")
        : (document.getElementById("filtroDepto")?.value || ""));
      renderNotificaciones();
      renderTarjetasTickets();
      renderPapeleraTickets();
      actualizarIndicadorSync();
      if (folioSeleccionado && tickets.some((t) => t.folio === folioSeleccionado)) {
        abrirDetalle(folioSeleccionado, false);
      } else {
        folioSeleccionado = null;
        mostrarVistaListadoTickets();
      }
    });
  });
}



// --- CACHÉ CORTA EN SESSIONSTORAGE & COLA DE REINTENTO (FREE TIER) ---
const CACHE_META_TTL_MS = 120000;
const COLA_REINTENTO_KEY = "cj_cola_reintentos_api_v1";

function guardarCacheCatalogos(payload) {
  try {
    sessionStorage.setItem("cj_cache_catalogos_v1", JSON.stringify({
      ts: Date.now(),
      payload
    }));
  } catch (_) {}
}

function leerCacheCatalogos() {
  try {
    const raw = sessionStorage.getItem("cj_cache_catalogos_v1");
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || (Date.now() - parsed.ts) > CACHE_META_TTL_MS) return null;
    return parsed.payload;
  } catch (_) {
    return null;
  }
}

function encolarReintentoAPI(accionPayload) {
  try {
    const actual = JSON.parse(localStorage.getItem(COLA_REINTENTO_KEY) || "[]");
    actual.push({ id: Date.now() + "_" + Math.random().toString(36).slice(2, 7), ts: Date.now(), payload: accionPayload });
    localStorage.setItem(COLA_REINTENTO_KEY, JSON.stringify(actual.slice(-50)));
  } catch (_) {}
}

async function procesarColaReintentosAPI() {
  if (!API_URL || typeof enviarAccionAPI !== "function") return;
  let cola = [];
  try {
    cola = JSON.parse(localStorage.getItem(COLA_REINTENTO_KEY) || "[]");
  } catch (_) {
    return;
  }
  if (!Array.isArray(cola) || !cola.length) return;

  const pendientes = [];
  for (const item of cola) {
    try {
      const resp = await enviarAccionAPI(item.payload);
      if (!(resp && resp.ok)) pendientes.push(item);
    } catch (_) {
      pendientes.push(item);
    }
  }
  try {
    localStorage.setItem(COLA_REINTENTO_KEY, JSON.stringify(pendientes));
  } catch (_) {}
}

async function enviarAccionConRespaldo(payload) {
  if (!API_URL) return { ok: true, local: true };
  try {
    const resp = await enviarAccionAPI(payload);
    if (resp && resp.ok === false && /quota|rate|limit|429|503/i.test(String(resp.error || resp.message || ""))) {
      encolarReintentoAPI(payload);
      if (typeof mostrarToastRed === "function") {
        mostrarToastRed("Sin conexión: acción guardada en cola pendiente de envío.");
      }
      return { ok: false, encolado: true };
    }
    return resp;
  } catch (err) {
    encolarReintentoAPI(payload);
      if (typeof mostrarToastRed === "function") {
        mostrarToastRed("Sin conexión: acción guardada en cola pendiente de envío.");
      }
    console.warn("API no disponible, acción guardada en cola local para reintento:", err);
    return { ok: false, encolado: true, error: err };
  }
}

window.guardarCacheCatalogos = guardarCacheCatalogos;
window.leerCacheCatalogos = leerCacheCatalogos;
window.encolarReintentoAPI = encolarReintentoAPI;
window.procesarColaReintentosAPI = procesarColaReintentosAPI;
window.enviarAccionConRespaldo = enviarAccionConRespaldo;

function prepararInicioPerfilEnTickets() {
  limpiarAlertaCreacion();
  if (typeof cerrarFiltrosMovil === "function") cerrarFiltrosMovil();
  if (typeof mostrarVistaListadoTickets === "function") mostrarVistaListadoTickets();

  const tabTickets = document.querySelector('[data-tab="tickets"], #tabTickets, [data-target="secTickets"]');
  if (tabTickets) {
    tabTickets.click();
  } else {
    document.querySelectorAll("[data-tab], .nav-tab, .tab-btn").forEach((btn) => {
      const txt = (btn.textContent || "").trim().toLowerCase();
      const esTickets = txt === "tickets" || btn.dataset.tab === "tickets";
      btn.classList.toggle("active", esTickets);
      btn.setAttribute("aria-selected", String(esTickets));
    });
    document.querySelectorAll(".tab-panel, [data-tab-panel], section[id^='sec']").forEach((sec) => {
      const id = (sec.id || "").toLowerCase();
      const esTicketsSec = id.includes("ticket") && !id.includes("crear") && !id.includes("detalle");
      if (sec.classList.contains("tab-panel") || sec.hasAttribute("data-tab-panel")) {
        sec.classList.toggle("hidden", !esTicketsSec);
      }
    });
  }
}
window.prepararInicioPerfilEnTickets = prepararInicioPerfilEnTickets;

function alCambiarOCerrarSesion() {
  limpiarAlertaCreacion();
  if (typeof limpiarDatosSensiblesLocales === "function") {
    limpiarDatosSensiblesLocales();
  }
  prepararInicioPerfilEnTickets();
}
window.alCambiarOCerrarSesion = alCambiarOCerrarSesion;

document.addEventListener("DOMContentLoaded", () => {
  const btnLogout = document.getElementById("btnLogout");
  if (btnLogout) {
    btnLogout.addEventListener("click", () => {
      limpiarAlertaCreacion();
    }, true);
  }
  document.querySelectorAll('[data-tab], .nav-tab, .tab-btn').forEach((btn) => {
    btn.addEventListener("click", () => {
      limpiarAlertaCreacion();
    });
  });
});