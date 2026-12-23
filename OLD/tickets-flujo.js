// --- BORRADOR DE SEGUIMIENTO Y SINCRONIZACIÓN ---
const DRAFT_SEG_PREFIX = "cj_draft_seg_";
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
  const files = Array.from(inputEvidencias.files || []);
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
    const files = Array.from(inputEvidSeguimiento.files || []);
    evidenciasSeguimientoPrep = await Promise.all(files.map(leerArchivo));
    actualizarContadorSeguimiento(evidenciasSeguimientoPrep.length);
    renderArchivos(evidenciasSeguimientoPrep, previewEvidSeguimiento);
  });
}

function comprimirImagenDataUrl(dataUrl, maxAncho = 1024, calidad = 0.72) {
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
    const enlace = item.urlOriginal || item.url || "";

    if (item.esImagen && srcImg) {
      const imgHtml = `<img src="${escapeHtml(srcImg)}" alt="${escapeHtml(item.nombre)}" data-url-original="${escapeHtml(enlace)}" class="evidencia-thumb" style="cursor:pointer;" loading="lazy" />`;
      const textoHtml = enlace
        ? `<a href="${escapeHtml(enlace)}" target="_blank" rel="noopener noreferrer">${escapeHtml(item.nombre)}</a>`
        : `<div class="evidencia-nombre">${escapeHtml(item.nombre)}</div>`;
      div.innerHTML = `${imgHtml}${textoHtml}`;
    } else if (enlace) {
      div.innerHTML = `<div class="preview-file-box">ARCHIVO</div><a href="${escapeHtml(enlace)}" target="_blank" rel="noopener noreferrer">${escapeHtml(item.nombre)}</a>`;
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
        const link = ev.urlOriginal || ev.url || ev.dataUrl || "";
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
      const data = await enviarAccionAPI({ accion: "crearTicket", ticket: nuevoTicketLocal });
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

    alertaCreacion.className = "alert alert-success";
    alertaCreacion.textContent = `Ticket ${folioFinal} registrado y asignado a ${departamento}.`;
    alertaCreacion.classList.remove("hidden");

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
            await enviarAccionAPI({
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
      await enviarAccionAPI({ accion: "restaurarTicket", folio });
      await cargarDatosDesdeSheets(false);
      renderPapeleraTickets();
      renderTarjetasTickets();
    }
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

  paginaTicketsMovil = 1;
  folioSeleccionado = null;
  mostrarVistaListadoTickets();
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
        t.folio, t.fechaRegistro, t.sucursal, t.departamento,
        normalizarPrioridad(t.prioridad), t.estado, t.titulo, t.descripcion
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

// --- DETALLE, APROBACIÓN, REASIGNACIÓN, REAPERTURA E HISTORIAL ---
const btnToggleReasignarArea = document.getElementById("btnToggleReasignarArea");
if (btnToggleReasignarArea) {
  btnToggleReasignarArea.addEventListener("click", () => {
    if (!folioSeleccionado || !sesion) return;
    const ticket = tickets.find((t) => t.folio === folioSeleccionado);
    if (!ticket) return;

    const esAdmin = sesion.rol === "admin";
    const deptoSesion = String(sesion.departamento || "").trim().toLowerCase();
    const deptoTicket = String(ticket.departamento || "").trim().toLowerCase();
    const puedeReasignar = esAdmin || (sesion.rol === "responsable" && deptoSesion === deptoTicket);
    if (!puedeReasignar) return;

    setEstadoFormularioReasignacion(!reasignacionAbierta, true);
  });
}

function abrirDetalle(folio, hacerScroll = true) {
  const ticket = tickets.find((t) => t.folio === folio);
  if (!ticket) return;

  folioSeleccionado = folio;
  const prio = normalizarPrioridad(ticket.prioridad);
  const antiguedad = calcularAntiguedadTicket(ticket.fechaRegistro, ticket.estado);
  const fechaRegistroFmt = formatearFechaHora12h(ticket.fechaRegistro);

  actualizarLogoAreaHeader(ticket.departamento);
  mostrarVistaDetalleTicket();

  const detFolioEl = document.getElementById("detFolio");
  if (detFolioEl) {
    detFolioEl.textContent = ticket.folio;
    detFolioEl.title = "Clic para copiar folio";
    detFolioEl.style.cursor = "pointer";
    detFolioEl.onclick = async () => {
      try {
        await navigator.clipboard.writeText(ticket.folio);
        const prev = ticket.folio;
        detFolioEl.textContent = `${prev} ✓`;
        setTimeout(() => { detFolioEl.textContent = prev; }, 1200);
      } catch (_) {}
    };
  }
  document.getElementById("detTitulo").textContent = ticket.titulo;
  document.getElementById("detMeta").textContent = `Sucursal: ${ticket.sucursal} | Depto: ${ticket.departamento} | Prioridad: ${prio} | Estado: ${ticket.estado} | Registro: ${fechaRegistroFmt}${antiguedad.texto ? ` (${antiguedad.texto})` : ""}`;
  document.getElementById("detDescripcion").textContent = ticket.descripcion;
  renderArchivos(ticket.evidencias, document.getElementById("detEvidencias"));

  const esAdmin = sesion.rol === "admin";
  const btnEliminarTicket = document.getElementById("btnEliminarTicket");
  if (btnEliminarTicket) {
    btnEliminarTicket.classList.toggle("hidden", !esAdmin);
  }

  const deptoSesion = String(sesion.departamento || "").trim().toLowerCase();
  const deptoTicket = String(ticket.departamento || "").trim().toLowerCase();
  const esRespDepto = sesion.rol === "responsable" && deptoSesion === deptoTicket;
  const puedeReasignar = esAdmin || esRespDepto;
  const esSucursalDuena = sesion.rol === "sucursal" && sesion.sucursal === ticket.sucursal;

  const reasignarBox = document.getElementById("adminReasignacionBox");
  if (reasignarBox) {
    if (puedeReasignar) {
      poblarSelectDepartamentos(document.getElementById("reasignarDepto"), false);
      document.getElementById("reasignarDepto").value = ticket.departamento;
      document.getElementById("reasignarPrioridad").value = prio;
      const campoPrio = document.getElementById("campoReasignarPrioridad");
      if (campoPrio) campoPrio.classList.toggle("hidden", !esAdmin);
      const inpMotivo = document.getElementById("motivoReasignacion");
      if (inpMotivo) inpMotivo.value = "";
    }
    const mantenerAbierto = !hacerScroll && reasignacionAbierta;
    setEstadoFormularioReasignacion(mantenerAbierto, puedeReasignar);
  }

  const reopenBox = document.getElementById("sucursalReopenBox");
  if (reopenBox) {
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
  renderHistorialLista(ul, ticket.historial, ticket.evidencias);

  const ticketCerrado = String(ticket.estado || "").trim().toLowerCase() === "cerrado";
  const formSeg = document.getElementById("formSeguimiento");
  const puedeActualizar = !ticketCerrado && (esAdmin || esRespDepto || esSucursalDuena);
  formSeg.classList.toggle("hidden", !puedeActualizar);

  const inpObsSeg = document.getElementById("obsSeguimiento");
  const btnSubmitSeg = formSeg.querySelector('button[type="submit"]');
  if (inpObsSeg) {
    inpObsSeg.disabled = ticketCerrado;
    inpObsSeg.value = ticketCerrado ? "" : (sessionStorage.getItem(claveBorradorSeguimiento(folio)) || "");
    inpObsSeg.oninput = () => {
      if (!ticketCerrado) {
        sessionStorage.setItem(claveBorradorSeguimiento(folio), inpObsSeg.value);
      }
    };
  }
  if (inputEvidSeguimiento) inputEvidSeguimiento.disabled = ticketCerrado;
  if (btnSubmitSeg) btnSubmitSeg.disabled = ticketCerrado;

  if (puedeActualizar) {
    const selEstado = document.getElementById("nuevoEstado");
    selEstado.value = ticket.estado;
    selEstado.classList.toggle("hidden", esSucursalDuena);
    selEstado.disabled = esSucursalDuena;
  }

  evidenciasSeguimientoPrep = [];
  actualizarContadorSeguimiento(0);
  if (previewEvidSeguimiento) previewEvidSeguimiento.innerHTML = "";
  if (inputEvidSeguimiento) inputEvidSeguimiento.value = "";

  if (hacerScroll) {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
}

const btnGuardarReasignacion = document.getElementById("btnGuardarReasignacion");
if (btnGuardarReasignacion) {
  btnGuardarReasignacion.addEventListener("click", async () => {
    if (!folioSeleccionado || !sesion) return;
    const ticket = tickets.find((t) => t.folio === folioSeleccionado);
    if (!ticket) return;

    const esAdmin = sesion.rol === "admin";
    const deptoSesion = String(sesion.departamento || "").trim().toLowerCase();
    const deptoTicket = String(ticket.departamento || "").trim().toLowerCase();
    const esRespDepto = sesion.rol === "responsable" && deptoSesion === deptoTicket;
    if (!esAdmin && !esRespDepto) return;

    const nuevoDepto = document.getElementById("reasignarDepto").value;
    const nuevaPrio = esAdmin ? normalizarPrioridad(document.getElementById("reasignarPrioridad").value) : normalizarPrioridad(ticket.prioridad);
    const motivo = (document.getElementById("motivoReasignacion")?.value || "").trim();
    const deptoAnterior = ticket.departamento;
    const prioAnterior = normalizarPrioridad(ticket.prioridad);

    if (!nuevoDepto || (nuevoDepto === deptoAnterior && nuevaPrio === prioAnterior)) return;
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
      const obs = motivo ? `${cambios.join(" • ")} — Motivo: ${motivo}` : `Actualización de asignación: ${cambios.join(" • ")}.`;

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

      setEstadoFormularioReasignacion(false, esAdmin || nuevoDepto === deptoAnterior);

      if (esRespDepto && nuevoDepto !== deptoAnterior) {
        folioSeleccionado = null;
        mostrarVistaListadoTickets();
      }

      renderTarjetasTickets();
      if (folioSeleccionado) abrirDetalle(folioSeleccionado, false);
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

    await ejecutarConCarga(btnReabrirTicket, "Reabriendo...", "Reabriendo ticket en Supabase...", async () => {
      const estadoAnterior = ticket.estado;
      const estadoNuevo = "En proceso";
      const fecha = fechaActual();
      const observacion = `Reabierto por sucursal: ${motivo}`;

      ticket.estado = estadoNuevo;
      ticket.historial = ticket.historial || [];
      ticket.historial.push({ fecha, responsable: sesion.nombre, estadoAnterior, estadoNuevo, observacion });

      const notifsReapertura = [
        {
          fecha,
          texto: `Ticket ${ticket.folio} REABIERTO por ${ticket.sucursal}: ${motivo}`,
          paraRol: "responsable",
          departamento: ticket.departamento,
          sucursal: ""
        },
        {
          fecha,
          texto: `Ticket ${ticket.folio} (${ticket.sucursal}) reabierto para ${ticket.departamento}.`,
          paraRol: "admin",
          departamento: "",
          sucursal: ""
        }
      ];
      notifsReapertura.forEach(agregarNotificacion);

      renderTarjetasTickets();
      abrirDetalle(folioSeleccionado, false);
      renderNotificaciones();

      if (API_URL) {
        await enviarAccionAPI({
          accion: "actualizarEstado",
          folio: ticket.folio,
          estadoAnterior,
          estadoNuevo,
          responsable: sesion.nombre,
          observacion,
          fecha,
          esReapertura: true,
          notificaciones: notifsReapertura
        });
      }
    });
  });
}

const btnEliminarTicket = document.getElementById("btnEliminarTicket");
if (btnEliminarTicket) {
  btnEliminarTicket.addEventListener("click", () => {
    if (!folioSeleccionado || !sesion || sesion.rol !== "admin") return;
    const ticket = tickets.find((t) => t.folio === folioSeleccionado);
    if (!ticket) return;

    abrirConfirmacionEliminar(
      `¿Seguro que deseas mover el ticket ${ticket.folio} ("${ticket.titulo}") a la papelera? Permanecerá 15 días antes de eliminarse.`,
      async () => {
        const folioAEliminar = ticket.folio;
        const fechaElim = new Date().toISOString();
        tickets = tickets.filter((t) => t.folio !== folioAEliminar);
        ticketsPapelera = [
          { ...ticket, eliminado_en: fechaElim, eliminadoEn: fechaElim, fechaEliminacion: fechaElim },
          ...ticketsPapelera.filter((p) => p.folio !== folioAEliminar)
        ];
        folioSeleccionado = null;

        mostrarVistaListadoTickets();

        actualizarLogoAreaHeader(document.getElementById("filtroDepto")?.value || "");
        renderTarjetasTickets();
        renderPapeleraTickets();

        if (API_URL) {
          await enviarAccionAPI({
            accion: "eliminarTicket",
            folio: folioAEliminar,
            eliminadoEn: fechaElim
          });
          await cargarDatosDesdeSheets(false);
          renderTarjetasTickets();
          renderPapeleraTickets();
        }
      }
    );
  });
}

document.getElementById("btnCerrarDetalle").addEventListener("click", () => {
  folioSeleccionado = null;
  mostrarVistaListadoTickets();
  actualizarLogoAreaHeader(document.getElementById("filtroDepto")?.value || "");
  renderTarjetasTickets();
  window.scrollTo({ top: 0, behavior: "smooth" });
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

  const ticket = tickets.find((t) => t.folio === folioSeleccionado);
  if (!ticket || String(ticket.estado || "").trim().toLowerCase() === "cerrado") {
    alert("Este ticket está cerrado y no admite nuevos mensajes ni evidencias.");
    return;
  }

  const esSucursalDuena = sesion.rol === "sucursal" && ticket.sucursal === sesion.sucursal;
  const btnSeg = e.currentTarget.querySelector('button[type="submit"]');
  const nuevoEstado = esSucursalDuena ? ticket.estado : document.getElementById("nuevoEstado").value;
  const obs = document.getElementById("obsSeguimiento").value.trim();

  if (nuevoEstado === "Cerrado" && evidenciasSeguimientoPrep.length === 0) {
    alert("Adjunta al menos una evidencia fotográfica para cerrar el ticket.");
    return;
  }

  const adjuntos = evidenciasSeguimientoPrep.map((ev) => ({ ...ev }));
  await cambiarEstadoTicket(folioSeleccionado, nuevoEstado, obs, btnSeg, adjuntos);

  sessionStorage.removeItem(claveBorradorSeguimiento(folioSeleccionado));
  document.getElementById("obsSeguimiento").value = "";
  evidenciasSeguimientoPrep = [];
  actualizarContadorSeguimiento(0);
  if (previewEvidSeguimiento) previewEvidSeguimiento.innerHTML = "";
  if (inputEvidSeguimiento) inputEvidSeguimiento.value = "";
});

async function cambiarEstadoTicket(folio, nuevoEstado, observacion, btnTrigger = null, nuevasEvidencias = []) {
  const ticket = tickets.find((t) => t.folio === folio);
  if (!ticket) return;
  if (String(ticket.estado || "").trim().toLowerCase() === "cerrado") {
    alert("Este ticket ya está cerrado; reábrelo primero para agregar seguimiento.");
    return;
  }

  await ejecutarConCarga(btnTrigger, "Actualizando...", "Actualizando estado, evidencias e historial...", async () => {
    const estadoAnterior = ticket.estado;
    const fecha = fechaActual();
    const evidenciasSubidas = await prepararEvidenciasParaSupabase(nuevasEvidencias, ticket.folio);
    const textoObs = evidenciasSubidas.length
      ? `${observacion || "Evidencia adjunta en seguimiento."} (${evidenciasSubidas.length} archivo${evidenciasSubidas.length === 1 ? "" : "s"})`
      : observacion;

    ticket.estado = nuevoEstado;
    ticket.evidencias = ticket.evidencias || [];
    ticket.evidencias.push(...evidenciasSubidas);
    ticket.historial = ticket.historial || [];
    const entradaHistorial = {
      fecha,
      responsable: sesion.nombre,
      estadoAnterior,
      estadoNuevo: nuevoEstado,
      observacion: textoObs,
      evidencias: evidenciasSubidas
    };
    ticket.historial.push(entradaHistorial);

    if (sesion.rol === "sucursal" && ticket.departamento) {
      agregarNotificacion({
        fecha,
        texto: `Sucursal ${ticket.sucursal} agregó evidencia en ${ticket.folio}.`,
        paraRol: "responsable",
        departamento: ticket.departamento,
        sucursal: ""
      });
    }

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
    abrirDetalle(folio, false);
    renderNotificaciones();

    if (API_URL) {
      const resp = await enviarAccionAPI({
        accion: "actualizarEstado",
        folio: ticket.folio,
        estadoAnterior,
        estadoNuevo: nuevoEstado,
        responsable: sesion.nombre,
        observacion: textoObs,
        fecha,
        evidencias: evidenciasSubidas
      });

      if (resp && resp.ok && Array.isArray(resp.evidencias)) {
        const limpias = resp.evidencias.map(sanitizarEvidenciaPersistente);
        ticket.evidencias = limpias;
        const subidasHist = Array.isArray(resp.evidenciasHistorial)
          ? resp.evidenciasHistorial.map(sanitizarEvidenciaPersistente)
          : limpias.slice(-evidenciasSubidas.length);
        entradaHistorial.evidencias = subidasHist;
        renderArchivos(ticket.evidencias, document.getElementById("detEvidencias"));
        renderHistorialLista(document.getElementById("detHistorial"), ticket.historial, ticket.evidencias);
      }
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
const detHistorialEl = document.getElementById("detHistorial");

function cerrarVisorEvidencia() {
  if (!modalVisorEvidencia) return;
  modalVisorEvidencia.classList.add("hidden");
  if (visorEvidenciaContenido) visorEvidenciaContenido.innerHTML = "";
}

function abrirVisorDesdeImagen(img) {
  if (!img || !modalVisorEvidencia) return;
  const src = img.getAttribute("src") || "";
  const enlace = img.dataset.urlOriginal || src;
  const nombre = img.getAttribute("alt") || "Evidencia adjunta";
  if (visorEvidenciaTitulo) visorEvidenciaTitulo.textContent = nombre;
  if (visorEvidenciaContenido) visorEvidenciaContenido.innerHTML = `<img src="${escapeHtml(src)}" alt="${escapeHtml(nombre)}" />`;
  if (visorEvidenciaEnlace) visorEvidenciaEnlace.href = enlace;
  modalVisorEvidencia.classList.remove("hidden");
}

function manejarClicEvidencia(e) {
  const img = e.target.closest("img");
  if (!img) return;
  e.preventDefault();
  e.stopPropagation();
  abrirVisorDesdeImagen(img);
}

if (detEvidenciasEl) detEvidenciasEl.addEventListener("click", manejarClicEvidencia);
if (detHistorialEl) detHistorialEl.addEventListener("click", manejarClicEvidencia);

if (btnCerrarVisorEvidencia) btnCerrarVisorEvidencia.addEventListener("click", cerrarVisorEvidencia);
if (btnListoVisorEvidencia) btnListoVisorEvidencia.addEventListener("click", cerrarVisorEvidencia);
if (modalVisorEvidencia) {
  modalVisorEvidencia.addEventListener("click", (e) => {
    if (e.target === modalVisorEvidencia) cerrarVisorEvidencia();
  });
}

document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape") return;
  const tag = document.activeElement?.tagName?.toLowerCase();
  if (tag === "input" || tag === "textarea" || tag === "select") return;

  if (modalVisorEvidencia && !modalVisorEvidencia.classList.contains("hidden")) {
    cerrarVisorEvidencia();
    return;
  }

  const panelDetalle = document.getElementById("panelDetalle");
  if (folioSeleccionado && panelDetalle && !panelDetalle.classList.contains("hidden")) {
    document.getElementById("btnCerrarDetalle")?.click();
  }
});

// --- NOTIFICACIONES ---
function agregarNotificacion(notif) {
  notificaciones.unshift({ id: Date.now() + Math.random(), leida: false, ...notif });
}

function notificacionesPorUsuario() {
  if (!sesion) return [];
  const deptoSesion = String(sesion.departamento || "").trim().toLowerCase();
  const sucSesion = String(sesion.sucursal || "").trim().toLowerCase();

  if (sesion.rol === "admin") {
    return notificaciones.filter((n) => String(n.paraRol || "").trim().toLowerCase() === "admin");
  }
  if (sesion.rol === "sucursal") {
    return notificaciones.filter(
      (n) => String(n.paraRol || "").trim().toLowerCase() === "sucursal" &&
        String(n.sucursal || "").trim().toLowerCase() === sucSesion
    );
  }
  if (sesion.rol === "responsable") {
    return notificaciones.filter(
      (n) => String(n.paraRol || "").trim().toLowerCase() === "responsable" &&
        String(n.departamento || "").trim().toLowerCase() === deptoSesion
    );
  }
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
    const fechaFmt = formatearFechaHora12h(n.fecha);
    li.innerHTML = `<div>${escapeHtml(n.texto)}</div><span class="muted">${escapeHtml(fechaFmt)}</span>`;
    lista.appendChild(li);
  });
}

document.getElementById("btnNotif").addEventListener("click", async (e) => {
  e.stopPropagation();
  const panel = document.getElementById("notifPanel");
  const seAbre = panel.classList.contains("hidden");
  panel.classList.toggle("hidden");
  if (seAbre && API_URL) await refrescarSilencioso();
});

document.getElementById("notifPanel").addEventListener("click", (e) => e.stopPropagation());
document.addEventListener("click", () => {
  const panel = document.getElementById("notifPanel");
  if (panel && !panel.classList.contains("hidden")) panel.classList.add("hidden");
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
  if (document.visibilityState && document.visibilityState !== "visible") return;

  try {
    const usuarioActual = String(sesion?.usuario || "").trim().toLowerCase();
    await cargarDatosDesdeSheets(false);

    if (!sesion) return;

    normalizarListaTicketsYPapelera();

    const listaUsuarios = Array.isArray(usuarios) ? usuarios : [];
    const actualizada = listaUsuarios.find(
      (u) => u && String(u.usuario || "").trim().toLowerCase() === usuarioActual
    );
    if (actualizada) sesion = actualizada;

    if (typeof renderTarjetasTickets === "function") renderTarjetasTickets();
    if (typeof renderNotificaciones === "function") renderNotificaciones();
    if (typeof renderPapeleraTickets === "function") renderPapeleraTickets();

    if (folioSeleccionado && typeof abrirDetalle === "function") {
      const existe = tickets.some((t) => t && t.folio === folioSeleccionado);
      if (existe) {
        abrirDetalle(folioSeleccionado, false);
      } else {
        folioSeleccionado = null;
        if (typeof mostrarVistaListadoTickets === "function") mostrarVistaListadoTickets();
      }
    }
    actualizarIndicadorSync();
  } catch (err) {
    console.error("Error en refresco automático:", err);
  }
}

function configurarPollingInteligente(intervaloMs = 60000) {
  if (intervaloPollingTickets) clearInterval(intervaloPollingTickets);
  intervaloPollingTickets = setInterval(() => {
    if (document.visibilityState === "visible") {
      refrescarSilencioso();
    }
  }, intervaloMs);

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && API_URL && sesion) {
      refrescarSilencioso();
    }
  });
}

window.configurarPollingInteligente = configurarPollingInteligente;
configurarPollingInteligente(60000);