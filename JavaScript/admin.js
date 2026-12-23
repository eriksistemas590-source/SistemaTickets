// --- MODALES EDITAR Y ELIMINAR ---
let deptoEditandoId = null;
let sucursalEditandoId = null;
let usuarioEditandoIndex = null;
let accionConfirmarEliminar = null;

function leerCredencialAdminActual() {
  return typeof window.obtenerCredencialAdminSesion === "function"
    ? window.obtenerCredencialAdminSesion() || ""
    : "";
}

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
  renderPreviewLogoDepto("previewEditSucursalLogo", "");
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

  const inputLogo = document.getElementById("editSucursalLogo");
  if (inputLogo) inputLogo.value = "";
  renderPreviewLogoDepto(
    "previewEditSucursalLogo",
    suc.logoUrl || "",
    suc.logoUrl ? "Logo actual de la sucursal" : ""
  );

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

    const inputLogoEdit = document.getElementById("editSucursalLogo");
    let logoData = null;
    if (inputLogoEdit && inputLogoEdit.files && inputLogoEdit.files[0]) {
      logoData = await leerArchivo(inputLogoEdit.files[0]);
      suc.logoUrl = logoData.dataUrl || suc.logoUrl || "";
    }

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
      const resp = await enviarAccionAPI({
        accion: "editarSucursal",
        sucursal: { ...suc, logoData },
        nombreAnterior
      });
      if (resp && resp.ok && resp.logoUrl) {
        suc.logoUrl = resp.logoUrl;
        renderAdminPanel();
      }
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
  const lista = Array.isArray(window.usuarios) ? window.usuarios : usuarios;
  const u = lista[index];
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
    const lista = Array.isArray(window.usuarios) ? window.usuarios : usuarios;
    const u = lista[usuarioEditandoIndex];
    if (!u) return;

    const nuevoNombre = document.getElementById("editUserNombre").value.trim();
    const rolValido = editUserRol.value;
    const nuevaPass = document.getElementById("editUserPass").value;
    const nuevaSucursal = rolValido === "sucursal" ? document.getElementById("editUserSucursal").value : "";
    const nuevoDepto = rolValido === "responsable" ? document.getElementById("editUserDepto").value : "";

    if (!nuevoNombre) return;

    const eraLaSesionActual =
      sesion && String(sesion.usuario || "").toLowerCase() === String(u.usuario || "").toLowerCase();
    const payloadUsuario = {
      usuario: u.usuario,
      nombre: nuevoNombre,
      rol: rolValido,
      sucursal: nuevaSucursal,
      departamento: nuevoDepto
    };
    const passLimpia = nuevaPass && nuevaPass.trim() ? nuevaPass.trim() : "";
    if (passLimpia) {
      payloadUsuario.pass = passLimpia;
    }

    const adminPassActual = leerCredencialAdminActual();
    if (API_URL && !adminPassActual) {
      alert("Tu credencial de administrador en sesión no está disponible. Vuelve a iniciar sesión.");
      return;
    }

    if (API_URL) {
      await enviarAccionAPI({
        accion: "editarUsuario",
        adminUsuario: sesion.usuario,
        adminPass: adminPassActual,
        usuario: payloadUsuario
      });
    }

    u.nombre = nuevoNombre;
    u.rol = rolValido;
    u.sucursal = nuevaSucursal;
    u.departamento = nuevoDepto;

    cerrarModalUsuario();

    if (eraLaSesionActual) {
      sesion = { ...sesion, ...payloadUsuario };
      if (passLimpia && typeof window.actualizarCredencialAdminSesion === "function") {
        window.actualizarCredencialAdminSesion(passLimpia);
      }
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

    if (API_URL && typeof sincronizarUsuariosAdminSiAplica === "function") {
      await sincronizarUsuariosAdminSiAplica();
    }
    renderAdminPanel();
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
  await ejecutarConCarga(btnConfirmarEliminar, "Eliminando...", "Eliminando registro en Supabase...", async () => {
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
  const lista = Array.isArray(window.usuarios) ? window.usuarios : usuarios;
  const u = lista[index];
  if (!u) return;

  if (String(sesion.usuario || "").toLowerCase() === String(u.usuario || "").toLowerCase()) {
    alert("No puedes eliminar el usuario con el que tienes sesión iniciada.");
    return;
  }

  abrirConfirmacionEliminar(
    `¿Seguro que deseas eliminar al usuario "${u.nombre}" (@${u.usuario})? Perderá el acceso al sistema.`,
    async () => {
      const adminPassActual = leerCredencialAdminActual();
      if (API_URL && !adminPassActual) {
        alert("Tu credencial de administrador en sesión no está disponible. Vuelve a iniciar sesión.");
        return;
      }

      if (API_URL) {
        await enviarAccionAPI({
          accion: "eliminarUsuario",
          adminUsuario: sesion.usuario,
          adminPass: adminPassActual,
          usuario: u.usuario
        });
        if (typeof sincronizarUsuariosAdminSiAplica === "function") {
          await sincronizarUsuariosAdminSiAplica();
        } else {
          lista.splice(index, 1);
          window.usuarios = usuarios = lista;
        }
      } else {
        lista.splice(index, 1);
        window.usuarios = usuarios = lista;
      }
      renderAdminPanel();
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
  renderPreviewLogoDepto("previewNuevoDeptoLogo", "");
  formNuevoDepto.classList.add("hidden");
});

formNuevoDepto.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!sesion || sesion.rol !== "admin") return;
  const btnGuardar = formNuevoDepto.querySelector('button[type="submit"]');

  await ejecutarConCarga(btnGuardar, "Guardando...", "Guardando departamento en Supabase...", async () => {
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
    renderPreviewLogoDepto("previewNuevoDeptoLogo", "");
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
  renderPreviewLogoDepto("previewNuevaSucursalLogo", "");
  formNuevaSucursal.classList.add("hidden");
});

formNuevaSucursal.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!sesion || sesion.rol !== "admin") return;
  const btnGuardar = formNuevaSucursal.querySelector('button[type="submit"]');

  await ejecutarConCarga(btnGuardar, "Guardando...", "Guardando sucursal en Supabase...", async () => {
    const nombre = document.getElementById("nuevaSucursalNombre").value.trim();
    if (!nombre) return;

    if (sucursales.some((s) => s.nombre.toLowerCase() === nombre.toLowerCase())) {
      alert("Ya existe una sucursal con ese nombre.");
      return;
    }

    const inputLogoNuevo = document.getElementById("nuevaSucursalLogo");
    let logoData = null;
    let logoUrlLocal = "";
    if (inputLogoNuevo && inputLogoNuevo.files && inputLogoNuevo.files[0]) {
      logoData = await leerArchivo(inputLogoNuevo.files[0]);
      logoUrlLocal = logoData.dataUrl || "";
    }

    const nuevaSucursal = {
      id: Date.now(),
      nombre,
      logoUrl: logoUrlLocal,
      logoData
    };

    sucursales.push(nuevaSucursal);
    formNuevaSucursal.reset();
    renderPreviewLogoDepto("previewNuevaSucursalLogo", "");
    formNuevaSucursal.classList.add("hidden");
    cargarSelectsSucursales();
    renderAdminPanel();

    if (API_URL) {
      const resp = await enviarAccionAPI({ accion: "crearSucursal", sucursal: nuevaSucursal });
      if (resp && resp.ok && resp.logoUrl) {
        nuevaSucursal.logoUrl = resp.logoUrl;
        renderAdminPanel();
      }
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

  await ejecutarConCarga(btnGuardar, "Guardando...", "Registrando usuario en Supabase...", async () => {
    const nombre = document.getElementById("adminUserNombre").value.trim();
    const usuario = document.getElementById("adminUserLogin").value.trim().toLowerCase();
    const pass = document.getElementById("adminUserPass").value;
    const rol = adminUserRol.value;
    const sucursal = rol === "sucursal" ? document.getElementById("adminUserSucursal").value : "";
    const departamento = rol === "responsable" ? document.getElementById("adminUserDepto").value : "";

    const lista = Array.isArray(window.usuarios) ? window.usuarios : usuarios;
    if (lista.some((u) => String(u.usuario || "").toLowerCase() === usuario)) {
      alert("Ese usuario ya existe.");
      return;
    }

    const nuevoUsuario = { usuario, pass, nombre, rol, sucursal, departamento };

    if (API_URL) {
      const adminPassActual = leerCredencialAdminActual();
      if (!adminPassActual) {
        alert("Tu credencial de administrador en sesión no está disponible. Vuelve a iniciar sesión.");
        return;
      }
      await enviarAccionAPI({
        accion: "registrarUsuario",
        esAdmin: true,
        adminUsuario: sesion.usuario,
        adminPass: adminPassActual,
        usuario: nuevoUsuario
      });
      if (typeof sincronizarUsuariosAdminSiAplica === "function") {
        await sincronizarUsuariosAdminSiAplica();
      } else {
        lista.push({ usuario, nombre, rol, sucursal, departamento });
        window.usuarios = usuarios = lista;
      }
    } else {
      lista.push({ usuario, nombre, rol, sucursal, departamento });
      window.usuarios = usuarios = lista;
    }

    formNuevoUsuario.reset();
    adminUserRol.dispatchEvent(new Event("change"));
    formNuevoUsuario.classList.add("hidden");
    renderAdminPanel();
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

const inputNuevaSucursalLogo = document.getElementById("nuevaSucursalLogo");
if (inputNuevaSucursalLogo) {
  inputNuevaSucursalLogo.addEventListener("change", async () => {
    const file = inputNuevaSucursalLogo.files && inputNuevaSucursalLogo.files[0];
    if (!file) {
      renderPreviewLogoDepto("previewNuevaSucursalLogo", "");
      return;
    }
    const data = await leerArchivo(file);
    renderPreviewLogoDepto("previewNuevaSucursalLogo", data.dataUrl, `Archivo seleccionado: ${file.name}`);
  });
}

const inputEditSucursalLogo = document.getElementById("editSucursalLogo");
if (inputEditSucursalLogo) {
  inputEditSucursalLogo.addEventListener("change", async () => {
    const file = inputEditSucursalLogo.files && inputEditSucursalLogo.files[0];
    if (!file) {
      const actual = sucursales.find((s) => String(s.id) === String(sucursalEditandoId));
      renderPreviewLogoDepto("previewEditSucursalLogo", actual?.logoUrl || "", "Logo actual de la sucursal");
      return;
    }
    const data = await leerArchivo(file);
    renderPreviewLogoDepto("previewEditSucursalLogo", data.dataUrl, `Nuevo logo: ${file.name}`);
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
      const miniaturaLogo = s.logoUrl
        ? `<img src="${escapeHtml(s.logoUrl)}" alt="${escapeHtml(s.nombre)}" style="width:28px;height:28px;object-fit:cover;border-radius:6px;vertical-align:middle;margin-right:8px;" />`
        : "";

      div.innerHTML = `
        <div>
          ${miniaturaLogo}<strong>${escapeHtml(s.nombre)}</strong>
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
    const listaUsuarios = Array.isArray(window.usuarios) ? window.usuarios : usuarios;
    const logoCarls = typeof LOGO_CARLS_JR !== "undefined" ? LOGO_CARLS_JR : "/IMG/LOGOCARLS.jpg";

    if (!listaUsuarios.length) {
      contUsers.innerHTML = `<div class="muted">Sin usuarios cargados (verifica tu sesión de administrador).</div>`;
      return;
    }

    listaUsuarios.forEach((u, index) => {
      const alcance = u.sucursal || u.departamento || "Global";
      const esUsuarioActual = Boolean(
        sesion && String(sesion.usuario || "").toLowerCase() === String(u.usuario || "").toLowerCase()
      );
      const avatarAdmin = u.rol === "admin"
        ? `<img src="${escapeHtml(logoCarls)}" alt="Carl's Jr." class="user-role-logo" />`
        : "";

      const div = document.createElement("div");
      div.className = "admin-item";
      div.innerHTML = `
        <div>
          ${avatarAdmin}<strong>${escapeHtml(u.nombre)}</strong> <span class="muted">(@${escapeHtml(u.usuario)})</span><br/>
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

// --- MENÚ "OPCIONES" EN MÓVIL PARA CUENTAS Y DEPARTAMENTOS ---
const btnOpcionesAdmin = document.getElementById("btnOpcionesAdmin");
const menuOpcionesAdmin = document.getElementById("menuOpcionesAdmin");
const adminSeccionActual = document.getElementById("adminSeccionActual");
const adminCardsMovil = document.querySelectorAll("#tab-admin .admin-section-card[data-admin-section]");
const adminOptionItems = document.querySelectorAll("#menuOpcionesAdmin .admin-option-item");

const NOMBRES_SECCION_ADMIN = {
  departamentos: "Departamentos",
  sucursales: "Sucursales",
  usuarios: "Usuarios y permisos"
};

function cerrarMenuOpcionesAdmin() {
  if (!menuOpcionesAdmin || !btnOpcionesAdmin) return;
  menuOpcionesAdmin.classList.add("hidden");
  btnOpcionesAdmin.setAttribute("aria-expanded", "false");
}

function seleccionarSeccionAdminMovil(target) {
  const seccionValida = NOMBRES_SECCION_ADMIN[target] ? target : "departamentos";

  adminCardsMovil.forEach((card) => {
    card.classList.toggle("is-mobile-active", card.dataset.adminSection === seccionValida);
  });

  adminOptionItems.forEach((item) => {
    item.classList.toggle("active", item.dataset.adminTarget === seccionValida);
  });

  if (adminSeccionActual) {
    adminSeccionActual.textContent = NOMBRES_SECCION_ADMIN[seccionValida];
  }
}

if (btnOpcionesAdmin && menuOpcionesAdmin) {
  seleccionarSeccionAdminMovil("departamentos");

  btnOpcionesAdmin.addEventListener("click", (e) => {
    e.stopPropagation();
    const seAbre = menuOpcionesAdmin.classList.contains("hidden");
    menuOpcionesAdmin.classList.toggle("hidden", !seAbre);
    btnOpcionesAdmin.setAttribute("aria-expanded", String(seAbre));
  });

  adminOptionItems.forEach((item) => {
    item.addEventListener("click", () => {
      seleccionarSeccionAdminMovil(item.dataset.adminTarget);
      cerrarMenuOpcionesAdmin();
    });
  });

  document.addEventListener("click", (e) => {
    if (!e.target.closest(".admin-mobile-menu-wrap")) {
      cerrarMenuOpcionesAdmin();
    }
  });

  window.addEventListener("resize", () => {
    if (window.innerWidth > 820) cerrarMenuOpcionesAdmin();
  });
}