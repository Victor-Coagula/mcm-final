const featureConfigs = [
  { form: "resultForm", list: "adminResults", message: "resultMessage", endpoint: "/api/results", empty: "Nenhum resultado publicado.", kind: "resultado", editId: "resultId", titleId: "resultFormTitle", saveId: "saveResultBtn", cancelId: "cancelResultEditBtn", initialTitle: "Resultados dos exames", initialButton: "Publicar resultado" },
  { form: "eventForm", list: "adminEvents", message: "eventMessage", endpoint: "/api/events", empty: "Nenhum evento publicado.", kind: "evento", editId: "eventId", titleId: "eventFormTitle", saveId: "saveEventBtn", cancelId: "cancelEventEditBtn", initialTitle: "Adicionar evento", initialButton: "Publicar evento" },
  { form: "userForm", list: "adminUsers", message: "userMessage", endpoint: "/api/users", empty: "Nenhum usuário adicional cadastrado.", kind: "usuário", editId: "userId", titleId: "userFormTitle", saveId: "saveUserBtn", cancelId: "cancelUserEditBtn", initialTitle: "Adicionar usuário", initialButton: "Adicionar usuário" }
];

function featureText(text) {
  return escapeHtml(text);
}

async function loadFeature(config) {
  const list = document.getElementById(config.list);
  try {
    const response = await fetch(config.endpoint);
    if (!response.ok) throw new Error("Falha ao carregar.");
    const items = await response.json();
    config.items = items;
    if (!items.length) {
      list.innerHTML = `<p class="empty">${config.empty}</p>`;
      return;
    }
    list.innerHTML = items.map(item => `
      <article class="feature-item">
        <div>
          <strong>${featureText(item.title || item.username)}</strong>
          ${describeSchedule(item, config.kind === "resultado").map(line => `<p>${featureText(line)}</p>`).join("")}
          ${item.url ? `<p><a href="${featureText(item.url)}" target="_blank" rel="noopener noreferrer">Abrir link</a></p>` : ""}
        </div>
        <div class="row-actions">
          <button class="mini-btn" type="button" data-action="edit" data-id="${featureText(item.id)}">Editar</button>
          <button class="mini-btn delete" type="button" data-action="delete" data-id="${featureText(item.id)}">Excluir</button>
        </div>
      </article>
    `).join("");
  } catch {
    list.textContent = `Não foi possível carregar: ${config.kind}.`;
  }
}

featureConfigs.forEach(config => {
  const form = document.getElementById(config.form);
  const message = document.getElementById(config.message);
  const list = document.getElementById(config.list);
  const isUser = config.kind === "usuário";

  form.addEventListener("reset", () => {
    document.getElementById(config.editId).value = "";
    document.getElementById(config.titleId).textContent = config.initialTitle;
    document.getElementById(config.saveId).textContent = config.initialButton;
    document.getElementById(config.cancelId).classList.add("hidden");
    if (isUser) {
      document.getElementById("userPasswordLabel").textContent = "Senha";
      document.getElementById("userPasswordHelp").textContent = "Use pelo menos 8 caracteres.";
      document.getElementById("newUserPassword").required = true;
    }
    message.textContent = "";
    message.className = "message";
  });
  document.getElementById(config.cancelId).addEventListener("click", () => form.reset());

  form.addEventListener("submit", async event => {
    event.preventDefault();
    const fields = new FormData(form);
    const editId = document.getElementById(config.editId).value;
    const options = { method: editId ? "PUT" : "POST" };
    if (config.kind === "resultado") {
      if (!fields.get("pdf").size) fields.delete("pdf");
      options.body = fields;
    } else {
      options.headers = { "Content-Type": "application/json" };
      options.body = JSON.stringify(Object.fromEntries(fields.entries()));
    }
    message.className = "message";
    message.textContent = "Salvando...";
    try {
      const response = await fetch(editId ? `${config.endpoint}/${encodeURIComponent(editId)}` : config.endpoint, options);
      const data = await response.json();
      if (!response.ok) {
        message.textContent = data.error || "Não foi possível salvar.";
        return;
      }
      form.reset();
      message.className = "message success";
      message.textContent = editId ? "Atualizado com sucesso." : "Salvo com sucesso.";
      await loadFeature(config);
    } catch {
      message.textContent = "Não foi possível salvar. Verifique a conexão.";
    }
  });

  list.addEventListener("click", async event => {
    const button = event.target.closest("button[data-id]");
    if (!button) return;
    if (button.dataset.action === "edit") {
      const item = (config.items || []).find(entry => entry.id === button.dataset.id);
      if (!item) return;
      form.reset();
      document.getElementById(config.editId).value = item.id;
      document.getElementById(config.titleId).textContent = `Editar ${config.kind}`;
      document.getElementById(config.saveId).textContent = "Salvar alterações";
      document.getElementById(config.cancelId).classList.remove("hidden");
      if (isUser) {
        document.getElementById("userName").value = item.username;
        document.getElementById("userPasswordLabel").textContent = "Nova senha (opcional)";
        document.getElementById("userPasswordHelp").textContent = "Deixe em branco para manter a senha atual; uma nova senha encerra os outros acessos do usuário.";
        document.getElementById("newUserPassword").required = false;
        document.getElementById("userName").focus();
      } else {
        form.elements.namedItem("title").value = item.title;
        form.elements.namedItem("url").value = item.url.startsWith("/uploads/") ? "" : item.url;
        for (const field of ["registrationStart", "registrationEnd", "examDate"]) {
          const input = form.elements.namedItem(field);
          if (input) input.value = item[field] || "";
        }
        form.elements.namedItem("title").focus();
      }
      return;
    }
    if (button.dataset.action !== "delete" || !confirm(`Excluir este ${config.kind}?`)) return;
    try {
      const response = await fetch(`${config.endpoint}/${encodeURIComponent(button.dataset.id)}`, { method: "DELETE" });
      const data = await response.json();
      if (!response.ok) {
        message.className = "message";
        message.textContent = data.error || "Não foi possível excluir.";
        return;
      }
      message.className = "message success";
      message.textContent = "Excluído com sucesso.";
      if (document.getElementById(config.editId).value === button.dataset.id) {
        form.reset();
        message.className = "message success";
        message.textContent = "Excluído com sucesso.";
      }
      await loadFeature(config);
    } catch {
      message.className = "message";
      message.textContent = "Não foi possível excluir. Verifique a conexão.";
    }
  });
});

document.addEventListener("dashboard-ready", () => featureConfigs.forEach(loadFeature));
checkLogin();
