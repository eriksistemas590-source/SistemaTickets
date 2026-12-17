// --- MODALES EDITAR Y ELIMINAR ---
let deptoEditandoId = null;
let sucursalEditandoId = null;
let usuarioEditandoIndex = null;
let accionConfirmarEliminar = null;

const modalEditarDepto = document.getElementById("modalEditarDepto");
const formEditarDepto = document.getElementById("formEditarDepto");

function cerrarModalDepto() {
  deptoEditandoId = null;
  formEditarDepto.reset();
  modalEditarDepto.classList.add("hidden");
}

document.getElementById("btnCerrarModalDepto").addEventListener("click", cerrarModalDepto);
document.getElementById("btnCancelarModalDepto").addEventListener("click", cerrarModalDepto);

function editarDepto(id) {
  if (!sesion || sesion.rol !== "admin") return;
  const depto = departamentos.find((d) => String(d.id) === String(id));
  if (!depto) return;

  deptoEditandoId = depto.id;
  document.getElementById("editDeptoNombre").value = depto.nombre;
  document.getElementById("editDeptoResp").value = depto.responsable;
  const inputLogo = document.getElementById("editDeptoLogo");
  if (inputLogo) inputLogo.value = "";
  renderPreviewLogoDepto(
  "previewEditDeptoLogo",
  depto.logoUrl || "",
  depto.logoUrl ? "Logo actual del departamento" : ""
);
  modalEditarDepto.classList.remove("hidden");
}

formEditarDepto.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!sesion || sesion.rol !== "admin" || deptoEditandoId === null) return;
  const btnGuardar = formEditarDepto.querySelector('button[type="submit"]');

  await ejecutarConCarga(btnGuardar, "Guardando...", "Guardando cambios de departamento...", async () => {
    const depto = departamentos.find((d) => String(d.id) === String(deptoEditandoId));
    if (!depto) return;

    const nuevoNombre = document.getElementById("editDeptoNombre").value.trim();
    const nuevoResp = document.getElementById("editDeptoResp").value.trim();
    if (!nuevoNombre) return;

    const inputLogoEdit = document.getElementById("editDeptoLogo");
    let logoData = null;
    if (inputLogoEdit && inputLogoEdit.files && inputLogoEdit.files[0]) {
      logoData = await leerArchivo(inputLogoEdit.files[0]);
      depto.logoUrl = logoData.dataUrl || depto.logoUrl || "";
    }

    const nombreAnterior = depto.nombre;
    depto.nombre = nuevoNombre;
    depto.responsable = nuevoResp || "Por asignar";

    if (nombreAnterior !== depto.nombre) {
      tickets.forEach((t) => {
        if (t.departamento === nombreAnterior) t.departamento = depto.nombre;
      });
      usuarios.forEach((u) => {
        if (u.departamento === nombreAnterior) u.departamento = depto.nombre;
      });
    }

    cerrarModalDepto();
    cargarSelectsDepartamentos();
    actualizarLogoAreaHeader(document.getElementById("filtroDepto")?.value || "");
    renderAdminPanel();
    renderTarjetasTickets();

    if (API_URL) {
      const resp = await enviarAccionAPI({
        accion: "editarDepartamento",
        departamento: { ...depto, logoData },
        nombreAnterior
      });
      if (resp && resp.ok && resp.logoUrl) {
        depto.logoUrl = resp.logoUrl;
        actualizarLogoAreaHeader(document.getElementById("filtroDepto")?.value || "");
        renderAdminPanel();
      }
    }
  });
});

const modalEditarSucursal = document.getElementById("modalEditarSucursal");
const formEditarSucursal = document.getElementById("formEditarSucursal");

function cerrarModalSucursal() {
  sucursalEditandoId = null;
  formEditarSucursal.reset();
  modalEditarSucursal.classList.add("hidden");
}

document.getElementById("btnCerrarModalSucursal").addEventListener("click", cerrarModalSucursal);
document.getElementById("btnCancelarModalSucursal").addEventListener("click", cerrarModalSucursal);

function editarSucursal(id) {
  if (!sesion || sesion.rol !== "admin") return;
  const suc = sucursales.find((s) => String(s.id) === String(id));
  if (!suc) return;

  sucursalEditandoId = suc.id;
  document.getElementById("editSucursalNombre").value = suc.nombre;
  modalEditarSucursal.classList.remove("hidden");
}

formEditarSucursal.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!sesion || sesion.rol !== "admin" || sucursalEditandoId === null) return;
  const btnGuardar = formEditarSucursal.querySelector('button[type="submit"]');

  await ejecutarConCarga(btnGuardar, "Guardando...", "Guardando cambios de sucursal...", async () => {
    const suc = sucursales.find((s) => String(s.id) === String(sucursalEditandoId));
    if (!suc) return;

    const nuevoNombre = document.getElementById("editSucursalNombre").value.trim();
    if (!nuevoNombre) return;

    const nombreAnterior = suc.nombre;
    suc.nombre = nuevoNombre;

    if (nombreAnterior !== suc.nombre) {
      tickets.forEach((t) => {
        if (t.sucursal === nombreAnterior) t.sucursal = suc.nombre;
      });
      usuarios.forEach((u) => {
        if (u.sucursal === nombreAnterior) u.sucursal = suc.nombre;
      });
      if (sesion && sesion.sucursal === nombreAnterior) {
        sesion.sucursal = suc.nombre;
      }
    }

    cerrarModalSucursal();
    cargarSelectsSucursales();
    configurarPermisosUI();
    renderAdminPanel();
    renderTarjetasTickets();

    if (API_URL) {
      await enviarAccionAPI({ accion: "editarSucursal", sucursal: suc, nombreAnterior });
    }
  });
});

const modalEditarUsuario = document.getElementById("modalEditarUsuario");
const formEditarUsuario = document.getElementById("formEditarUsuario");
const editUserRol = document.getElementById("editUserRol");

function actualizarCamposRolEdicion() {
  const rol = editUserRol.value;
  document.getElementById("editCampoSucursal").classList.toggle("hidden", rol !== "sucursal");
  document.getElementById("editCampoDepto").classList.toggle("hidden", rol !== "responsable");
}

editUserRol.addEventListener("change", actualizarCamposRolEdicion);

function cerrarModalUsuario() {
  usuarioEditandoIndex = null;
  formEditarUsuario.reset();
  modalEditarUsuario.classList.add("hidden");
}

document.getElementById("btnCerrarModalUsuario").addEventListener("click", cerrarModalUsuario);
document.getElementById("btnCancelarModalUsuario").addEventListener("click", cerrarModalUsuario);

function editarUsuario(index) {
  if (!sesion || sesion.rol !== "admin") return;
  const u = usuarios[index];
  if (!u) return;

  usuarioEditandoIndex = index;
  poblarSelectDepartamentos(document.getElementById("editUserDepto"), false);
  poblarSelectSucursales(document.getElementById("editUserSucursal"), false);

  document.getElementById("editUserNombre").value = u.nombre;
  document.getElementById("editUserRol").value = u.rol;
  document.getElementById("editUserSucursal").value = u.sucursal || (sucursales[0]?.nombre || "");
  document.getElementById("editUserDepto").value = u.departamento || (departamentos[0]?.nombre || "");
  document.getElementById("editUserPass").value = "";

  actualizarCamposRolEdicion();
  modalEditarUsuario.classList.remove("hidden");
}

formEditarUsuario.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!sesion || sesion.rol !== "admin" || usuarioEditandoIndex === null) return;
  const btnGuardar = formEditarUsuario.querySelector('button[type="submit"]');

  await ejecutarConCarga(btnGuardar, "Guardando...", "Guardando cambios de usuario...", async () => {
    const u = usuarios[usuarioEditandoIndex];
    if (!u) return;

    const nuevoNombre = document.getElementById("editUserNombre").value.trim();
    const rolValido = editUserRol.value;
    const nuevaPass = document.getElementById("editUserPass").value;
    const nuevaSucursal = rolValido === "sucursal" ? document.getElementById("editUserSucursal").value : "";
    const nuevoDepto = rolValido === "responsable" ? document.getElementById("editUserDepto").value : "";

    if (!nuevoNombre) return;

    const eraLaSesionActual = sesion && sesion.usuario.toLowerCase() === u.usuario.toLowerCase();
    u.nombre = nuevoNombre;
    u.rol = rolValido;
    u.sucursal = nuevaSucursal;
    u.departamento = nuevoDepto;
    if (nuevaPass && nuevaPass.trim()) {
      u.pass = nuevaPass.trim();
    }

    cerrarModalUsuario();

    if (eraLaSesionActual) {
      sesion = u;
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
    }

    renderAdminPanel();

    if (API_URL) {
      await enviarAccionAPI({ accion: "editarUsuario", usuario: u });
    }
  });
});

const modalConfirmarEliminar = document.getElementById("modalConfirmarEliminar");
const btnConfirmarEliminar = document.getElementById("btnConfirmarEliminar");

function abrirConfirmacionEliminar(mensaje, callback) {
  accionConfirmarEliminar = callback;
  document.getElementById("confirmEliminarTexto").textContent = mensaje;
  modalConfirmarEliminar.classList.remove("hidden");
}

function cerrarModalEliminar() {
  accionConfirmarEliminar = null;
  modalConfirmarEliminar.classList.add("hidden");
}

document.getElementById("btnCerrarModalEliminar").addEventListener("click", cerrarModalEliminar);
document.getElementById("btnCancelarEliminar").addEventListener("click", cerrarModalEliminar);

btnConfirmarEliminar.addEventListener("click", async () => {
  await ejecutarConCarga(btnConfirmarEliminar, "Eliminando...", "Eliminando registro en Google Sheets...", async () => {
    if (typeof accionConfirmarEliminar === "function") {
      const fn = accionConfirmarEliminar;
      cerrarModalEliminar();
      await fn();
    }
  });
});

function eliminarDepto(id) {
  if (!sesion || sesion.rol !== "admin") return;
  const depto = departamentos.find((d) => String(d.id) === String(id));
  if (!depto) return;

  const tieneTickets = tickets.some((t) => t.departamento === depto.nombre);
  if (tieneTickets) {
    alert(`No puedes eliminar "${depto.nombre}" porque tiene tickets asignados. Reasígnalos o edita el departamento.`);
    return;
  }

  abrirConfirmacionEliminar(
    `¿Seguro que deseas eliminar el departamento "${depto.nombre}"? Esta acción no se puede deshacer.`,
    async () => {
      departamentos = departamentos.filter((d) => String(d.id) !== String(id));
      cargarSelectsDepartamentos();
      actualizarLogoAreaHeader(document.getElementById("filtroDepto")?.value || "");
      renderAdminPanel();
      if (API_URL) {
        await enviarAccionAPI({ accion: "eliminarDepartamento", id: depto.id, nombre: depto.nombre });
      }
    }
  );
}

function eliminarSucursal(id) {
  if (!sesion || sesion.rol !== "admin") return;
  const suc = sucursales.find((s) => String(s.id) === String(id));
  if (!suc) return;

  const tieneTickets = tickets.some((t) => t.sucursal === suc.nombre);
  const tieneUsuarios = usuarios.some((u) => u.sucursal === suc.nombre);
  if (tieneTickets || tieneUsuarios) {
    alert(`No puedes eliminar "${suc.nombre}" porque tiene tickets o usuarios asignados.`);
    return;
  }

  abrirConfirmacionEliminar(
    `¿Seguro que deseas eliminar la sucursal "${suc.nombre}"? Esta acción no se puede deshacer.`,
    async () => {
      sucursales = sucursales.filter((s) => String(s.id) !== String(id));
      cargarSelectsSucursales();
      renderAdminPanel();
      if (API_URL) {
        await enviarAccionAPI({ accion: "eliminarSucursal", id: suc.id, nombre: suc.nombre });
      }
    }
  );
}

function eliminarUsuario(index) {
  if (!sesion || sesion.rol !== "admin") return;
  const u = usuarios[index];
  if (!u) return;

  if (sesion.usuario.toLowerCase() === u.usuario.toLowerCase()) {
    alert("No puedes eliminar el usuario con el que tienes sesión iniciada.");
    return;
  }

  abrirConfirmacionEliminar(
    `¿Seguro que deseas eliminar al usuario "${u.nombre}" (@${u.usuario})? Perderá el acceso al sistema.`,
    async () => {
      usuarios.splice(index, 1);
      renderAdminPanel();
      if (API_URL) {
        await enviarAccionAPI({ accion: "eliminarUsuario", usuario: u.usuario });
      }
    }
  );
}

window.editarDepto = editarDepto;
window.eliminarDepto = eliminarDepto;
window.editarSucursal = editarSucursal;
window.eliminarSucursal = eliminarSucursal;
window.editarUsuario = editarUsuario;
window.eliminarUsuario = eliminarUsuario;

// --- PANEL ADMIN: AGREGAR DEPARTAMENTOS, SUCURSALES Y USUARIOS ---
const formNuevoDepto = document.getElementById("formNuevoDepto");
document.getElementById("btnToggleFormDepto").addEventListener("click", () => {
  formNuevoDepto.classList.toggle("hidden");
});
document.getElementById("btnCancelarDepto").addEventListener("click", () => {
  formNuevoDepto.reset();
  formNuevoDepto.classList.add("hidden");
});

formNuevoDepto.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!sesion || sesion.rol !== "admin") return;
  const btnGuardar = formNuevoDepto.querySelector('button[type="submit"]');

  await ejecutarConCarga(btnGuardar, "Guardando...", "Guardando departamento en Google Sheets...", async () => {
    const nombre = document.getElementById("nuevoDeptoNombre").value.trim();
    const responsable = document.getElementById("nuevoDeptoResp").value.trim();
    if (!nombre) return;

    if (departamentos.some((d) => d.nombre.toLowerCase() === nombre.toLowerCase())) {
      alert("Ya existe un departamento con ese nombre.");
      return;
    }

    const inputLogoNuevo = document.getElementById("nuevoDeptoLogo");
    let logoData = null;
    let logoUrlLocal = "";
    if (inputLogoNuevo && inputLogoNuevo.files && inputLogoNuevo.files[0]) {
      logoData = await leerArchivo(inputLogoNuevo.files[0]);
      logoUrlLocal = logoData.dataUrl || "";
    }

    const nuevoDepto = {
      id: Date.now(),
      nombre,
      responsable: responsable || "Por asignar",
      logoUrl: logoUrlLocal,
      logoData
    };

    departamentos.push(nuevoDepto);
    formNuevoDepto.reset();
    formNuevoDepto.classList.add("hidden");
    cargarSelectsDepartamentos();
    actualizarLogoAreaHeader(document.getElementById("filtroDepto")?.value || "");
    renderAdminPanel();

    if (API_URL) {
      const resp = await enviarAccionAPI({ accion: "crearDepartamento", departamento: nuevoDepto });
      if (resp && resp.ok && resp.logoUrl) {
        nuevoDepto.logoUrl = resp.logoUrl;
        actualizarLogoAreaHeader(document.getElementById("filtroDepto")?.value || "");
        renderAdminPanel();
      }
    }
  });
});

const formNuevaSucursal = document.getElementById("formNuevaSucursal");
document.getElementById("btnToggleFormSucursal").addEventListener("click", () => {
  formNuevaSucursal.classList.toggle("hidden");
});
document.getElementById("btnCancelarSucursal").addEventListener("click", () => {
  formNuevaSucursal.reset();
  formNuevaSucursal.classList.add("hidden");
});

formNuevaSucursal.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!sesion || sesion.rol !== "admin") return;
  const btnGuardar = formNuevaSucursal.querySelector('button[type="submit"]');

  await ejecutarConCarga(btnGuardar, "Guardando...", "Guardando sucursal en Google Sheets...", async () => {
    const nombre = document.getElementById("nuevaSucursalNombre").value.trim();
    if (!nombre) return;

    if (sucursales.some((s) => s.nombre.toLowerCase() === nombre.toLowerCase())) {
      alert("Ya existe una sucursal con ese nombre.");
      return;
    }

    const nuevaSucursal = {
      id: Date.now(),
      nombre
    };

    sucursales.push(nuevaSucursal);
    formNuevaSucursal.reset();
    formNuevaSucursal.classList.add("hidden");
    cargarSelectsSucursales();
    renderAdminPanel();

    if (API_URL) {
      await enviarAccionAPI({ accion: "crearSucursal", sucursal: nuevaSucursal });
    }
  });
});

const formNuevoUsuario = document.getElementById("formNuevoUsuario");
const adminUserRol = document.getElementById("adminUserRol");

document.getElementById("btnToggleFormUsuario").addEventListener("click", () => {
  cargarSelectsDepartamentos();
  cargarSelectsSucursales();
  formNuevoUsuario.classList.toggle("hidden");
});

document.getElementById("btnCancelarUsuario").addEventListener("click", () => {
  formNuevoUsuario.reset();
  adminUserRol.dispatchEvent(new Event("change"));
  formNuevoUsuario.classList.add("hidden");
});

adminUserRol.addEventListener("change", () => {
  const rol = adminUserRol.value;
  document.getElementById("adminCampoSucursal").classList.toggle("hidden", rol !== "sucursal");
  document.getElementById("adminCampoDepto").classList.toggle("hidden", rol !== "responsable");
});

formNuevoUsuario.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!sesion || sesion.rol !== "admin") return;
  const btnGuardar = formNuevoUsuario.querySelector('button[type="submit"]');

  await ejecutarConCarga(btnGuardar, "Guardando...", "Registrando usuario en Google Sheets...", async () => {
    const nombre = document.getElementById("adminUserNombre").value.trim();
    const usuario = document.getElementById("adminUserLogin").value.trim().toLowerCase();
    const pass = document.getElementById("adminUserPass").value;
    const rol = adminUserRol.value;
    const sucursal = rol === "sucursal" ? document.getElementById("adminUserSucursal").value : "";
    const departamento = rol === "responsable" ? document.getElementById("adminUserDepto").value : "";

    if (usuarios.some((u) => u.usuario.toLowerCase() === usuario)) {
      alert("Ese usuario ya existe.");
      return;
    }

    const nuevoUsuario = { usuario, pass, nombre, rol, sucursal, departamento };

    usuarios.push(nuevoUsuario);
    formNuevoUsuario.reset();
    adminUserRol.dispatchEvent(new Event("change"));
    formNuevoUsuario.classList.add("hidden");
    renderAdminPanel();

    if (API_URL) {
      await enviarAccionAPI({ accion: "registrarUsuario", usuario: nuevoUsuario });
    }
  });
});

function renderPreviewLogoDepto(contenedorId, src, texto = "Vista previa del logo") {
  const box = document.getElementById(contenedorId);
  if (!box) return;
  if (!src) {
    box.innerHTML = "";
    box.classList.add("hidden");
    return;
  }
  box.classList.remove("hidden");
  box.innerHTML = `
    <img src="${escapeHtml(src)}" alt="${escapeHtml(texto)}" />
    <span>${escapeHtml(texto)}</span>
  `;
}

const inputNuevoDeptoLogo = document.getElementById("nuevoDeptoLogo");
if (inputNuevoDeptoLogo) {
  inputNuevoDeptoLogo.addEventListener("change", async () => {
    const file = inputNuevoDeptoLogo.files && inputNuevoDeptoLogo.files[0];
    if (!file) {
      renderPreviewLogoDepto("previewNuevoDeptoLogo", "");
      return;
    }
    const data = await leerArchivo(file);
    renderPreviewLogoDepto("previewNuevoDeptoLogo", data.dataUrl, `Archivo seleccionado: ${file.name}`);
  });
}

const inputEditDeptoLogo = document.getElementById("editDeptoLogo");
if (inputEditDeptoLogo) {
  inputEditDeptoLogo.addEventListener("change", async () => {
    const file = inputEditDeptoLogo.files && inputEditDeptoLogo.files[0];
    if (!file) {
      const actual = departamentos.find((d) => String(d.id) === String(deptoEditandoId));
      renderPreviewLogoDepto("previewEditDeptoLogo", actual?.logoUrl || "", "Logo actual del departamento");
      return;
    }
    const data = await leerArchivo(file);
    renderPreviewLogoDepto("previewEditDeptoLogo", data.dataUrl, `Nuevo logo: ${file.name}`);
  });
}

function renderAdminPanel() {
  const contDeptos = document.getElementById("listaDeptos");
  const contSucs = document.getElementById("listaSucursales");
  const contUsers = document.getElementById("listaUsuarios");

  if (contDeptos) {
    contDeptos.innerHTML = "";
    departamentos.forEach((d) => {
      const div = document.createElement("div");
      div.className = "admin-item";
      const miniaturaLogo = d.logoUrl
        ? `<img src="${escapeHtml(d.logoUrl)}" alt="${escapeHtml(d.nombre)}" style="width:28px;height:28px;object-fit:cover;border-radius:6px;vertical-align:middle;margin-right:8px;" />`
        : "";

      div.innerHTML = `
        <div>
          ${miniaturaLogo}<strong>${escapeHtml(d.nombre)}</strong><br/>
          <span class="muted">Responsable: ${escapeHtml(d.responsable)}</span>
        </div>
        <div class="admin-actions"></div>
      `;

      const actions = div.querySelector(".admin-actions");

      const btnEdit = document.createElement("button");
      btnEdit.type = "button";
      btnEdit.className = "btn btn-secondary btn-sm";
      btnEdit.textContent = "Editar";
      btnEdit.addEventListener("click", () => editarDepto(d.id));

      const btnDel = document.createElement("button");
      btnDel.type = "button";
      btnDel.className = "btn btn-danger-outline btn-sm";
      btnDel.textContent = "Eliminar";
      btnDel.addEventListener("click", () => eliminarDepto(d.id));

      actions.append(btnEdit, btnDel);
      contDeptos.appendChild(div);
    });
  }

  if (contSucs) {
    contSucs.innerHTML = "";
    sucursales.forEach((s) => {
      const div = document.createElement("div");
      div.className = "admin-item";
      div.innerHTML = `
        <div>
          <strong>${escapeHtml(s.nombre)}</strong>
        </div>
        <div class="admin-actions"></div>
      `;

      const actions = div.querySelector(".admin-actions");

      const btnEdit = document.createElement("button");
      btnEdit.type = "button";
      btnEdit.className = "btn btn-secondary btn-sm";
      btnEdit.textContent = "Editar";
      btnEdit.addEventListener("click", () => editarSucursal(s.id));

      const btnDel = document.createElement("button");
      btnDel.type = "button";
      btnDel.className = "btn btn-danger-outline btn-sm";
      btnDel.textContent = "Eliminar";
      btnDel.addEventListener("click", () => eliminarSucursal(s.id));

      actions.append(btnEdit, btnDel);
      contSucs.appendChild(div);
    });
  }

  if (contUsers) {
    contUsers.innerHTML = "";
    usuarios.forEach((u, index) => {
      const alcance = u.sucursal || u.departamento || "Global";
      const esUsuarioActual = Boolean(sesion && sesion.usuario.toLowerCase() === u.usuario.toLowerCase());

      const div = document.createElement("div");
      div.className = "admin-item";
      div.innerHTML = `
        <div>
          <strong>${escapeHtml(u.nombre)}</strong> <span class="muted">(@${escapeHtml(u.usuario)})</span><br/>
          <span class="muted">Rol: ${escapeHtml(u.rol)} • Alcance: ${escapeHtml(alcance)}</span>
        </div>
        <div class="admin-actions"></div>
      `;

      const actions = div.querySelector(".admin-actions");

      const btnEdit = document.createElement("button");
      btnEdit.type = "button";
      btnEdit.className = "btn btn-secondary btn-sm";
      btnEdit.textContent = "Editar";
      btnEdit.addEventListener("click", () => editarUsuario(index));

      const btnDel = document.createElement("button");
      btnDel.type = "button";
      btnDel.className = "btn btn-danger-outline btn-sm";
      btnDel.textContent = "Eliminar";
      if (esUsuarioActual) {
        btnDel.disabled = true;
        btnDel.title = "No puedes eliminar tu propia sesión activa";
      }
      btnDel.addEventListener("click", () => eliminarUsuario(index));

      actions.append(btnEdit, btnDel);
      contUsers.appendChild(div);
    });
  }
}