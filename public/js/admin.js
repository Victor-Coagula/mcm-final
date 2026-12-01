const loginView = document.getElementById("loginView");
const dashboardView = document.getElementById("dashboardView");
const loginForm = document.getElementById("loginForm");
const postForm = document.getElementById("postForm");
const adminPosts = document.getElementById("adminPosts");
const formMessage = document.getElementById("formMessage");
const loginMessage = document.getElementById("loginMessage");
const cancelEditBtn = document.getElementById("cancelEditBtn");
const currentImageBox = document.getElementById("currentImageBox");
const currentImage = document.getElementById("currentImage");
const teacherForm = document.getElementById("teacherForm");
const teacherFormMessage = document.getElementById("teacherFormMessage");
const adminTeachers = document.getElementById("adminTeachers");
const currentTeacherImageBox = document.getElementById("currentTeacherImageBox");
const currentTeacherImage = document.getElementById("currentTeacherImage");
const changePasswordForm = document.getElementById("changePasswordForm");
const changePasswordMessage = document.getElementById("changePasswordMessage");

let posts = [];
let teachers = [];

function escapeHtml(text = "") {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function shortText(text, limit = 105) {
  return text.length > limit ? text.slice(0, limit) + "…" : text;
}

async function checkLogin() {
  const res = await fetch("/api/me");
  const data = await res.json();
  if (data.loggedIn) showDashboard();
  else showLogin();
}

function showLogin() {
  changePasswordForm.reset();
  document.getElementById("userForm").reset();
  document.getElementById("resultForm").reset();
  document.getElementById("eventForm").reset();
  loginForm.reset();
  loginView.classList.remove("hidden");
  dashboardView.classList.add("hidden");
}

function showDashboard() {
  loginView.classList.add("hidden");
  dashboardView.classList.remove("hidden");
  loadPosts();
  loadTeachers();
  document.dispatchEvent(new Event("dashboard-ready"));
}

document.querySelectorAll(".password-toggle").forEach(button => {
  const input = document.getElementById(button.getAttribute("aria-controls"));
  const label = button.getAttribute("aria-label").replace(/^Mostrar /, "");
  function setVisibility(visible) {
    input.type = visible ? "text" : "password";
    button.setAttribute("aria-pressed", String(visible));
    button.setAttribute("aria-label", `${visible ? "Ocultar" : "Mostrar"} ${label}`);
  }
  button.addEventListener("click", () => setVisibility(input.type === "password"));
  input.form.addEventListener("reset", () => setVisibility(false));
});

changePasswordForm.addEventListener("submit", async event => {
  event.preventDefault();
  const currentPassword = document.getElementById("currentPassword").value;
  const newPassword = document.getElementById("newPassword").value;
  const confirmPassword = document.getElementById("confirmPassword").value;
  changePasswordMessage.className = "message";
  if (newPassword !== confirmPassword) {
    changePasswordMessage.textContent = "As novas senhas não coincidem.";
    return;
  }
  changePasswordMessage.textContent = "Salvando...";
  try {
    const response = await fetch("/api/password", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ currentPassword, newPassword })
    });
    const data = await response.json();
    if (!response.ok) {
      if (response.status === 401) {
        showLogin();
        loginMessage.textContent = "Sua sessão expirou. Entre novamente.";
        return;
      }
      changePasswordMessage.textContent = data.error || "Não foi possível alterar a senha.";
      return;
    }
    changePasswordForm.reset();
    changePasswordMessage.className = "message success";
    changePasswordMessage.textContent = "Senha alterada com sucesso.";
  } catch {
    changePasswordMessage.textContent = "Não foi possível alterar a senha. Verifique a conexão.";
  }
});

document.querySelectorAll(".admin-tab").forEach(button => {
  button.addEventListener("click", () => {
    document.querySelectorAll(".admin-tab").forEach(tab => {
      const selected = tab === button;
      tab.classList.toggle("active", selected);
      tab.setAttribute("aria-selected", String(selected));
    });
    document.querySelectorAll(".admin-tab-panel").forEach(panel => panel.classList.add("hidden"));
    document.getElementById(`${button.dataset.tab}Tab`).classList.remove("hidden");
  });
});

loginForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  loginMessage.textContent = "Entrando...";

  const res = await fetch("/api/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      username: document.getElementById("username").value,
      password: document.getElementById("password").value
    })
  });

  const data = await res.json();

  if (!res.ok) {
    loginMessage.textContent = data.error || "Não foi possível entrar.";
    return;
  }

  loginMessage.textContent = "";
  showDashboard();
});

document.getElementById("logoutBtn").addEventListener("click", async () => {
  await fetch("/api/logout", { method: "POST" });
  showLogin();
});

document.getElementById("refreshBtn").addEventListener("click", loadPosts);

async function loadPosts() {
  const res = await fetch("/api/posts");
  posts = await res.json();
  renderPosts();
}

async function loadTeachers() {
  try {
    const res = await fetch("/api/teachers");
    teachers = await res.json();
    renderTeachers();
  } catch {
    adminTeachers.innerHTML = `<p class="empty">Não foi possível carregar os professores.</p>`;
  }
}

function renderTeachers() {
  if (!teachers.length) {
    adminTeachers.innerHTML = `<p class="empty">Nenhum professor cadastrado.</p>`;
    return;
  }

  adminTeachers.innerHTML = teachers.map(teacher => `
    <article class="admin-post">
      ${
        teacher.image
          ? `<img class="admin-thumb" src="${escapeHtml(teacher.image)}" alt="" />`
          : `<div class="admin-thumb placeholder">SEM FOTO</div>`
      }
      <div>
        <h3>${escapeHtml(teacher.name)}</h3>
        <p>${escapeHtml(teacher.graduation)}${teacher.description ? ` • ${escapeHtml(shortText(teacher.description))}` : ""}</p>
      </div>
      <div class="row-actions">
        <button class="mini-btn" type="button" onclick="editTeacher('${teacher.id}')">Editar</button>
        <button class="mini-btn delete" type="button" onclick="deleteTeacher('${teacher.id}')">Excluir</button>
      </div>
    </article>
  `).join("");
}

window.editTeacher = function(id) {
  const teacher = teachers.find(item => item.id === id);
  if (!teacher) return;

  document.getElementById("teacherId").value = teacher.id;
  document.getElementById("teacherName").value = teacher.name;
  document.getElementById("teacherGraduation").value = teacher.graduation;
  document.getElementById("teacherDescription").value = teacher.description || "";
  document.getElementById("teacherImage").value = "";
  document.getElementById("teacherFormTitle").textContent = "Editar professor";
  document.getElementById("cancelTeacherEditBtn").classList.remove("hidden");
  teacherFormMessage.textContent = "";

  if (teacher.image) {
    currentTeacherImage.src = teacher.image;
    currentTeacherImageBox.classList.remove("hidden");
  } else {
    currentTeacherImageBox.classList.add("hidden");
  }
  window.scrollTo({ top: 0, behavior: "smooth" });
};

window.deleteTeacher = async function(id) {
  const teacher = teachers.find(item => item.id === id);
  if (!teacher || !confirm(`Excluir o cadastro de "${teacher.name}"?`)) return;

  const res = await fetch(`/api/teachers/${id}`, { method: "DELETE" });
  const data = await res.json();
  if (!res.ok) {
    alert(data.error || "Erro ao excluir o professor.");
    return;
  }
  await loadTeachers();
  resetTeacherForm();
};

teacherForm.addEventListener("submit", async event => {
  event.preventDefault();
  const id = document.getElementById("teacherId").value;
  const formData = new FormData();
  formData.append("name", document.getElementById("teacherName").value);
  formData.append("graduation", document.getElementById("teacherGraduation").value);
  formData.append("description", document.getElementById("teacherDescription").value);
  const image = document.getElementById("teacherImage").files[0];
  if (image) formData.append("image", image);

  teacherFormMessage.className = "message";
  teacherFormMessage.textContent = "Salvando...";
  try {
    const res = await fetch(id ? `/api/teachers/${id}` : "/api/teachers", {
      method: id ? "PUT" : "POST",
      body: formData
    });
    const data = await res.json();
    if (!res.ok) {
      if (res.status === 401) return showLogin();
      teacherFormMessage.textContent = data.error || "Erro ao salvar o professor.";
      return;
    }

    await loadTeachers();
    resetTeacherForm();
    teacherFormMessage.className = "message success";
    teacherFormMessage.textContent = id ? "Professor atualizado!" : "Professor cadastrado!";
  } catch {
    teacherFormMessage.textContent = "Não foi possível salvar o professor.";
  }
});

document.getElementById("cancelTeacherEditBtn").addEventListener("click", resetTeacherForm);
document.getElementById("refreshTeachersBtn").addEventListener("click", loadTeachers);

function resetTeacherForm() {
  teacherForm.reset();
  document.getElementById("teacherId").value = "";
  document.getElementById("teacherFormTitle").textContent = "Adicionar professor";
  document.getElementById("cancelTeacherEditBtn").classList.add("hidden");
  currentTeacherImageBox.classList.add("hidden");
  teacherFormMessage.textContent = "";
  teacherFormMessage.className = "message";
}

function renderPosts() {
  if (!posts.length) {
    adminPosts.innerHTML = `<p class="empty">Nenhuma publicação ainda.</p>`;
    return;
  }

  adminPosts.innerHTML = posts.map(post => `
    <article class="admin-post">
      ${
        post.image
          ? `<img class="admin-thumb" src="${escapeHtml(post.image)}" alt="" />`
          : `<div class="admin-thumb placeholder">SEM FOTO</div>`
      }
      <div>
        <h3>${escapeHtml(post.title)}</h3>
        <p>${escapeHtml(post.category || "Geral")} • ${escapeHtml(shortText(post.content))}</p>
      </div>
      <div class="row-actions">
        <button class="mini-btn" onclick="editPost('${post.id}')">Editar</button>
        <button class="mini-btn delete" onclick="deletePost('${post.id}')">Excluir</button>
      </div>
    </article>
  `).join("");
}

window.editPost = function(id) {
  const post = posts.find(p => p.id === id);
  if (!post) return;

  document.getElementById("postId").value = post.id;
  document.getElementById("title").value = post.title;
  document.getElementById("category").value = post.category || "Geral";
  document.getElementById("content").value = post.content;
  document.getElementById("removeImage").checked = false;
  document.getElementById("image").value = "";
  document.getElementById("formTitle").textContent = "Editar publicação";
  cancelEditBtn.classList.remove("hidden");

  if (post.image) {
    currentImage.src = post.image;
    currentImageBox.classList.remove("hidden");
  } else {
    currentImageBox.classList.add("hidden");
  }

  window.scrollTo({ top: 0, behavior: "smooth" });
};

window.deletePost = async function(id) {
  const post = posts.find(p => p.id === id);
  if (!post) return;

  const confirmed = confirm(`Excluir a publicação "${post.title}"?`);
  if (!confirmed) return;

  const res = await fetch(`/api/posts/${id}`, { method: "DELETE" });
  const data = await res.json();

  if (!res.ok) {
    alert(data.error || "Erro ao excluir.");
    return;
  }

  await loadPosts();
  resetForm();
};

postForm.addEventListener("submit", async (e) => {
  e.preventDefault();

  const id = document.getElementById("postId").value;
  const formData = new FormData();
  formData.append("title", document.getElementById("title").value);
  formData.append("category", document.getElementById("category").value);
  formData.append("content", document.getElementById("content").value);

  const imageFile = document.getElementById("image").files[0];
  if (imageFile) formData.append("image", imageFile);

  if (document.getElementById("removeImage").checked) {
    formData.append("removeImage", "true");
  }

  formMessage.className = "message";
  formMessage.textContent = "Salvando...";

  const res = await fetch(id ? `/api/posts/${id}` : "/api/posts", {
    method: id ? "PUT" : "POST",
    body: formData
  });

  const data = await res.json();

  if (!res.ok) {
    if (res.status === 401) {
      showLogin();
      return;
    }
    formMessage.textContent = data.error || "Erro ao salvar.";
    return;
  }

  formMessage.className = "message success";
  formMessage.textContent = id ? "Publicação atualizada!" : "Publicação criada!";

  await loadPosts();

  setTimeout(() => {
    resetForm();
  }, 800);
});

cancelEditBtn.addEventListener("click", resetForm);

function resetForm() {
  postForm.reset();
  document.getElementById("postId").value = "";
  document.getElementById("formTitle").textContent = "Nova publicação";
  cancelEditBtn.classList.add("hidden");
  currentImageBox.classList.add("hidden");
  formMessage.textContent = "";
  formMessage.className = "message";
}
