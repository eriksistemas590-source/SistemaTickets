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
