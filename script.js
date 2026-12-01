const grid = document.getElementById("postsGrid");
const searchInput = document.getElementById("search");
const categoryFilter = document.getElementById("categoryFilter");
const teachersGrid = document.getElementById("teachersGrid");
const teacherFormLink = document.getElementById("teacherFormLink");
document.getElementById("year").textContent = new Date().getFullYear();

let posts = [];

function escapeHtml(text = "") {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function formatDate(date) {
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "long",
    year: "numeric"
  }).format(new Date(date));
}

function renderPosts() {
  const term = searchInput.value.trim().toLowerCase();
  const category = categoryFilter.value;

  const filtered = posts.filter(post => {
    const matchesTerm =
      post.title.toLowerCase().includes(term) ||
      post.content.toLowerCase().includes(term) ||
      (post.category || "").toLowerCase().includes(term);

    const matchesCategory = !category || post.category === category;
    return matchesTerm && matchesCategory;
  });

  if (!filtered.length) {
    grid.innerHTML = `<p class="empty">Nenhuma publicação encontrada.</p>`;
    return;
  }

  grid.innerHTML = filtered.map(post => `
    <article class="post-card">
        ${
        post.image
            ? `<img class="post-image" src="${escapeHtml(post.image)}" alt="${escapeHtml(post.title)}" />`
          : `<div class="post-placeholder">TAEKWONDO</div>`
      }
      <div class="post-body">
          <div class="post-meta">${escapeHtml(post.category || "Geral")}</div>
          <h3>${escapeHtml(post.title)}</h3>
          <p>${escapeHtml(post.content)}</p>
          <div class="post-date">${formatDate(post.createdAt)}</div>
      </div>
    </article>
  `).join("");
}

function fillCategories() {
  const categories = [...new Set(posts.map(p => p.category).filter(Boolean))].sort();
  categoryFilter.innerHTML =
    `<option value="">Todas as categorias</option>` +
      categories.map(cat => `<option value="${escapeHtml(cat)}">${escapeHtml(cat)}</option>`).join("");
}

async function loadPosts() {
  try {
    const response = await fetch("/api/posts");
    posts = await response.json();
    fillCategories();
    renderPosts();
  } catch {
    grid.innerHTML = `<p class="empty">Não foi possível carregar as publicações.</p>`;
  }
}

async function loadTeachers() {
  try {
    const response = await fetch("/api/teachers");
    if (!response.ok) throw new Error("Falha ao carregar professores.");
    const teachers = await response.json();

    if (!teachers.length) {
      teachersGrid.innerHTML = `<p class="empty">As informações dos professores serão publicadas em breve.</p>`;
      return;
    }

    teachersGrid.innerHTML = teachers.map(teacher => `
      <article class="teacher-card">
        ${
          teacher.image
            ? `<img class="teacher-photo" src="${escapeHtml(teacher.image)}" alt="Foto de ${escapeHtml(teacher.name)}" />`
            : `<div class="teacher-photo teacher-placeholder" aria-hidden="true">MCM</div>`
        }
        <div class="teacher-info">
          <span class="teacher-graduation">${escapeHtml(teacher.graduation)}</span>
          <h3>${escapeHtml(teacher.name)}</h3>
          ${teacher.description ? `<p>${escapeHtml(teacher.description)}</p>` : ""}
        </div>
      </article>
    `).join("");
  } catch {
    teachersGrid.innerHTML = `<p class="empty">Não foi possível carregar os professores.</p>`;
  }
}

async function loadTeacherFormLink() {
  try {
    const response = await fetch("/api/settings");
    if (!response.ok) throw new Error("Falha ao carregar o link.");
    const settings = await response.json();
    if (settings.googleFormsUrl) {
      teacherFormLink.href = settings.googleFormsUrl;
      teacherFormLink.classList.remove("hidden");
    }
  } catch {
    teacherFormLink.classList.add("hidden");
  }
}

async function loadPublicLinks(endpoint, elementId, emptyMessage, action) {
  const list = document.getElementById(elementId);
  try {
    const response = await fetch(endpoint);
    if (!response.ok) throw new Error("Falha ao carregar.");
    const items = await response.json();
    if (!items.length) {
      list.innerHTML = `<p class="empty">${emptyMessage}</p>`;
      return;
    }
    list.innerHTML = items.map(item => `
      <a href="${escapeHtml(item.url)}" target="_blank" rel="noopener noreferrer" class="useful-link-card">
        <strong>${escapeHtml(item.title)}</strong><span>${action}</span>
      </a>
    `).join("");
  } catch {
    list.textContent = "Não foi possível carregar as informações.";
  }
}

searchInput.addEventListener("input", renderPosts);
categoryFilter.addEventListener("change", renderPosts);

loadPosts();
loadTeachers();
loadTeacherFormLink();
loadPublicLinks("/api/results", "resultsList", "Nenhum resultado publicado ainda.", "Ver resultado");
loadPublicLinks("/api/events", "eventsList", "Nenhum evento publicado ainda.", "Fazer inscrição");
