const btnShowLogin = document.getElementById("btnShowLogin");
const btnShowRegister = document.getElementById("btnShowRegister");
const formLogin = document.getElementById("formLogin");
const formRegister = document.getElementById("formRegister");
const loginError = document.getElementById("loginError");
const regMsg = document.getElementById("regMsg");

let credencialAdminSesion = null;

window.obtenerCredencialAdminSesion = () => credencialAdminSesion;
window.actualizarCredencialAdminSesion = (nuevaPass) => {
  if (!sesion || sesion.rol !== "admin") return;
  if (typeof nuevaPass === "string" && nuevaPass.trim()) {
    credencialAdminSesion = nuevaPass.trim();
  }
};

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

async function sincronizarUsuariosAdminSiAplica() {
  if (!sesion || sesion.rol !== "admin" || !credencialAdminSesion) return;
  if (typeof cargarUsuariosAdminSupabase !== "function") return;
  try {
    await cargarUsuariosAdminSupabase(sesion.usuario, credencialAdminSesion);
  } catch (err) {
    console.warn("No se pudo cargar la lista de usuarios admin:", err);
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

  await ejecutarConCarga(btnReg, "Creando cuenta...", "Registrando usuario en Supabase...", async () => {
    const nombre = document.getElementById("regNombre").value.trim();
    const usuario = document.getElementById("regUsuario").value.trim().toLowerCase();
    const pass = document.getElementById("regPassword").value;
    const rol = regRol.value;
    const sucursal = rol === "sucursal" ? document.getElementById("regSucursal").value : "";
    const departamento = rol === "responsable" ? document.getElementById("regDepto").value : "";

    try {
      const creado = await registrarUsuarioSupabaseRPC({
        usuario,
        pass,
        nombre,
        rol,
        sucursal,
        departamento
      });

      const nuevoUsuario = creado || { usuario, nombre, rol, sucursal, departamento };
      formRegister.reset();
      regRol.dispatchEvent(new Event("change"));
      regMsg.className = "alert alert-success";
      regMsg.textContent = `Cuenta creada para ${nombre}. Iniciando sesión...`;
      regMsg.classList.remove("hidden");
      setTimeout(() => iniciarSesion(nuevoUsuario), 500);
    } catch (err) {
      const msg = String(err?.message || "").toLowerCase().includes("existe")
        ? "Ese nombre de usuario ya existe. Elige otro."
        : (err?.message || "No se pudo registrar el usuario.");
      regMsg.className = "alert alert-error";
      regMsg.textContent = msg;
      regMsg.classList.remove("hidden");
    }
  });
});

formLogin.addEventListener("submit", async (e) => {
  e.preventDefault();
  const btnLogin = formLogin.querySelector('button[type="submit"]');

  await ejecutarConCarga(btnLogin, "Ingresando...", "Verificando credenciales...", async () => {
    const user = document.getElementById("loginUsuario").value.trim().toLowerCase();
    const pass = document.getElementById("loginPassword").value;

    const encontrado = await loginSupabaseRPC(user, pass);
    if (!encontrado) {
      credencialAdminSesion = null;
      loginError.textContent = "Usuario o contraseña incorrectos.";
      loginError.classList.remove("hidden");
      return;
    }

    credencialAdminSesion = encontrado.rol === "admin" ? pass : null;
    loginError.classList.add("hidden");
    await iniciarSesion(encontrado);
  });
});

async function iniciarSesion(usuarioObj) {
  sesion = usuarioObj;
  cerrarMenuHamburguesa();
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
  actualizarLogoAreaHeader(sesion.rol === "responsable" ? sesion.departamento : "");
  if (typeof renderTarjetasTickets === "function") renderTarjetasTickets();
  if (typeof renderPapeleraTickets === "function") renderPapeleraTickets();
  if (typeof renderNotificaciones === "function") renderNotificaciones();
  if (typeof renderAdminPanel === "function") renderAdminPanel();
  sincronizarPosicionSalir();
  iniciarPollingNotificaciones();

  if (API_URL) {
    await cargarDatosDesdeSheets(false);
    await sincronizarUsuariosAdminSiAplica();
    cargarSelectsDepartamentos();
    cargarSelectsSucursales();
    configurarPermisosUI();
    actualizarLogoAreaHeader(sesion.rol === "responsable" ? sesion.departamento : "");
    if (typeof renderTarjetasTickets === "function") renderTarjetasTickets();
    if (typeof renderPapeleraTickets === "function") renderPapeleraTickets();
    if (typeof renderNotificaciones === "function") renderNotificaciones();
    if (typeof renderAdminPanel === "function") renderAdminPanel();
    sincronizarPosicionSalir();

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
  credencialAdminSesion = null;
  cerrarMenuHamburguesa();
  restaurarSalirEnTopbar();
  if (typeof limpiarFiltrosYSeleccion === "function") limpiarFiltrosYSeleccion();
  resetearVisibilidadLoginPass();
  actualizarLogoAreaHeader("");
  document.getElementById("appShell").classList.add("hidden");
  document.getElementById("loginScreen").classList.remove("hidden");
  document.getElementById("notifPanel").classList.add("hidden");
  formLogin.reset();
});

function configurarPermisosUI() {
  if (!sesion) return;

  const isSucursal = sesion.rol === "sucursal";
  const isResponsable = sesion.rol === "responsable";
  const isAdmin = sesion.rol === "admin";

  document.getElementById("btnTabNuevo").classList.toggle("hidden", isResponsable);
  document.getElementById("btnTabAdmin").classList.toggle("hidden", !isAdmin);
  document.getElementById("btnTabPapelera")?.classList.toggle("hidden", !isAdmin);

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
  if (!activeTab || activeTab.classList.contains("hidden")) activarPestana("tab-tickets");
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
  if (valorActual && departamentos.some((d) => d.nombre === valorActual)) selectEl.value = valorActual;
}

function cargarSelectsDepartamentos() {
  poblarSelectDepartamentos(document.getElementById("departamento"), false);
  poblarSelectDepartamentos(document.getElementById("filtroDepto"), true);
  poblarSelectDepartamentos(document.getElementById("adminUserDepto"), false);
  poblarSelectDepartamentos(document.getElementById("editUserDepto"), false);
  poblarSelectDepartamentos(document.getElementById("reasignarDepto"), false);
  if (sesion && sesion.rol === "responsable") document.getElementById("filtroDepto").value = sesion.departamento;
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
  if (valorActual && sucursales.some((s) => s.nombre === valorActual)) selectEl.value = valorActual;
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

const LOGO_CARLS_JR = "IMG/LOGOCARLS.jpg";

function obtenerDepartamentoLogoEfectivo(departamentoNombre = "") {
  if (departamentoNombre) return departamentoNombre;
  if (sesion?.rol === "responsable") {
    return document.getElementById("filtroDepto")?.value || sesion.departamento || "";
  }
  return "";
}

function actualizarLogoAreaHeader(departamentoNombre = "") {
  const badge = document.getElementById("appBrandBadge");
  if (!badge) return;

  const esAdmin = sesion && sesion.rol === "admin";
  const esResponsable = sesion && sesion.rol === "responsable";

  if (esAdmin) {
    badge.classList.add("is-admin-brand");
    badge.innerHTML = `<img src="${escapeHtml(LOGO_CARLS_JR)}" alt="Carl's Jr." />`;
    return;
  }

  badge.classList.remove("is-admin-brand");

  const deptoEfectivo = obtenerDepartamentoLogoEfectivo(departamentoNombre);
  const norm = (v) => String(v || "").trim().toLowerCase();
  const listaDeptos = typeof departamentos !== "undefined" ? departamentos : [];
  const listaSucs = typeof sucursales !== "undefined" ? sucursales : [];

  const deptoObj = deptoEfectivo
    ? listaDeptos.find((d) => norm(d.nombre) === norm(deptoEfectivo))
    : null;

  const sucObj = sesion?.rol === "sucursal"
    ? listaSucs.find((s) => norm(s.nombre) === norm(sesion.sucursal))
    : null;

  const logoUrl =
    deptoObj?.logoUrl || deptoObj?.logo_url || deptoObj?.logo ||
    sucObj?.logoUrl || sucObj?.logo_url || sucObj?.logo ||
    "";

  if (logoUrl) {
    const alt = deptoObj?.nombre || sucObj?.nombre || "Logo";
    badge.innerHTML = `<img src="${escapeHtml(logoUrl)}" alt="${escapeHtml(alt)}" />`;
    const img = badge.querySelector("img");
    if (img) {
      img.addEventListener("error", () => {
        if (esResponsable) {
          badge.classList.add("is-admin-brand");
          badge.innerHTML = `<img src="${escapeHtml(LOGO_CARLS_JR)}" alt="Carl's Jr." />`;
        } else {
          badge.innerHTML = "CJ";
        }
      }, { once: true });
    }
    return;
  }

  if (esResponsable) {
    badge.classList.add("is-admin-brand");
    badge.innerHTML = `<img src="${escapeHtml(LOGO_CARLS_JR)}" alt="Carl's Jr." />`;
    return;
  }

  badge.textContent = "CJ";
}

// --- MENÚ HAMBURGUESA (MÓVIL) ---
const btnMenuHamburguesa = document.getElementById("btnMenuHamburguesa");
const navTabs = document.getElementById("navTabs");

// --- REUBICAR "SALIR" DENTRO DEL MENÚ HAMBURGUESA CUANDO NO CABE ---
const topbarContentEl = document.querySelector(".topbar-content");
const topbarActionsEl = document.querySelector(".topbar-actions");
const btnLogoutEl = document.getElementById("btnLogout");
let logoutMenuItem = null;

function asegurarItemSalirEnMenu() {
  if (!navTabs || !btnLogoutEl) return;
  if (!logoutMenuItem) {
    logoutMenuItem = document.createElement("div");
    logoutMenuItem.className = "nav-logout-item";
    logoutMenuItem.style.marginTop = "6px";
    logoutMenuItem.style.paddingTop = "6px";
    logoutMenuItem.style.borderTop = "1px solid rgba(255, 255, 255, 0.14)";
  }
  btnLogoutEl.classList.remove("btn-sm");
  btnLogoutEl.classList.add("btn-block");
  logoutMenuItem.appendChild(btnLogoutEl);
  if (!logoutMenuItem.isConnected) {
    navTabs.appendChild(logoutMenuItem);
  }
}

function restaurarSalirEnTopbar() {
  if (!topbarActionsEl || !btnLogoutEl) return;
  btnLogoutEl.classList.remove("btn-block");
  btnLogoutEl.classList.add("btn-sm");
  if (btnMenuHamburguesa && btnMenuHamburguesa.parentNode === topbarActionsEl) {
    topbarActionsEl.insertBefore(btnLogoutEl, btnMenuHamburguesa);
  } else {
    topbarActionsEl.appendChild(btnLogoutEl);
  }
  if (logoutMenuItem && logoutMenuItem.parentNode) {
    logoutMenuItem.remove();
  }
}

function sincronizarPosicionSalir() {
  if (!topbarContentEl || !topbarActionsEl || !btnLogoutEl) return;

  const esMovil = window.innerWidth <= 820;
  if (esMovil) {
    asegurarItemSalirEnMenu();
    return;
  }

  if (logoutMenuItem && logoutMenuItem.contains(btnLogoutEl)) {
    restaurarSalirEnTopbar();
  }

  const hayDesborde = topbarContentEl.scrollWidth > topbarContentEl.clientWidth + 1;
  if (hayDesborde) {
    asegurarItemSalirEnMenu();
  }
}

function cerrarMenuHamburguesa() {
  if (!navTabs || !btnMenuHamburguesa) return;
  navTabs.classList.remove("open");
  btnMenuHamburguesa.setAttribute("aria-expanded", "false");
  btnMenuHamburguesa.textContent = "☰";
}

if (btnMenuHamburguesa && navTabs) {
  btnMenuHamburguesa.addEventListener("click", (e) => {
    e.stopPropagation();
    sincronizarPosicionSalir();
    const seAbre = !navTabs.classList.contains("open");
    navTabs.classList.toggle("open", seAbre);
    btnMenuHamburguesa.setAttribute("aria-expanded", String(seAbre));
    btnMenuHamburguesa.textContent = seAbre ? "✕" : "☰";
    if (seAbre) {
      const notifPanel = document.getElementById("notifPanel");
      if (notifPanel) notifPanel.classList.add("hidden");
    }
  });

  document.addEventListener("click", (e) => {
    if (!e.target.closest("#navTabs") && !e.target.closest("#btnMenuHamburguesa")) {
      cerrarMenuHamburguesa();
    }
  });

  window.addEventListener("resize", () => {
    sincronizarPosicionSalir();
    if (window.innerWidth > 820) cerrarMenuHamburguesa();
  });

  if (typeof ResizeObserver !== "undefined" && topbarContentEl) {
    const roTopbar = new ResizeObserver(() => sincronizarPosicionSalir());
    roTopbar.observe(topbarContentEl);
  }
}

document.addEventListener("DOMContentLoaded", sincronizarPosicionSalir);

document.querySelectorAll(".tab-btn").forEach((btn) => {
  btn.addEventListener("click", () => activarPestana(btn.dataset.tab));
});

async function activarPestana(tabId) {
  if (tabId === "tab-papelera" && sesion?.rol !== "admin") {
    tabId = "tab-tickets";
  }

  document.querySelectorAll(".tab-btn").forEach((b) => b.classList.toggle("active", b.dataset.tab === tabId));
  document.querySelectorAll(".tab-panel").forEach((p) => p.classList.toggle("active", p.id === tabId));
  cerrarMenuHamburguesa();

  if (tabId === "tab-tickets") {
    cargarSelectsDepartamentos();
    cargarSelectsSucursales();
    configurarPermisosUI();
    actualizarLogoAreaHeader(
      document.getElementById("filtroDepto")?.value ||
      (sesion?.rol === "responsable" ? sesion.departamento : "")
    );
    if (typeof renderTarjetasTickets === "function") renderTarjetasTickets();
    if (typeof renderNotificaciones === "function") renderNotificaciones();
    if (API_URL && typeof refrescarSilencioso === "function") await refrescarSilencioso();
  }

  if (tabId === "tab-nuevo") {
    cargarSelectsDepartamentos();
    cargarSelectsSucursales();
    configurarPermisosUI();
    if (sesion && sesion.rol === "sucursal") actualizarLogoAreaHeader("");
  }

  if (tabId === "tab-admin") {
    cargarSelectsDepartamentos();
    cargarSelectsSucursales();
    await sincronizarUsuariosAdminSiAplica();
    if (typeof renderAdminPanel === "function") renderAdminPanel();
    if (API_URL) {
      await cargarDatosDesdeSheets(true);
      await sincronizarUsuariosAdminSiAplica();
      cargarSelectsDepartamentos();
      cargarSelectsSucursales();
      actualizarLogoAreaHeader(document.getElementById("filtroDepto")?.value || "");
      if (typeof renderAdminPanel === "function") renderAdminPanel();
    }
  }

  if (tabId === "tab-papelera") {
    actualizarLogoAreaHeader(
      document.getElementById("filtroDepto")?.value ||
      (sesion?.rol === "responsable" ? sesion.departamento : "")
    );
    if (typeof renderPapeleraTickets === "function") renderPapeleraTickets();
    if (API_URL && typeof cargarDatosDesdeSheets === "function") {
      await cargarDatosDesdeSheets(true);
      if (typeof renderPapeleraTickets === "function") renderPapeleraTickets();
    }
  }
}

function iniciarPollingNotificaciones() {
  if (intervaloNotif) clearInterval(intervaloNotif);
  intervaloNotif = setInterval(() => {
    if (!document.hidden && typeof refrescarSilencioso === "function") refrescarSilencioso();
  }, 25000);
}