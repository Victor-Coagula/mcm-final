const featureConfigs = [
  { form: "resultForm", list: "adminResults", message: "resultMessage", endpoint: "/api/results", empty: "Nenhum resultado publicado.", kind: "resultado" },
  { form: "eventForm", list: "adminEvents", message: "eventMessage", endpoint: "/api/events", empty: "Nenhum evento publicado.", kind: "evento" },
  { form: "userForm", list: "adminUsers", message: "userMessage", endpoint: "/api/users", empty: "Nenhum usuário adicional cadastrado.", kind: "usuário" }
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
          ${item.url ? `<p><a href="${featureText(item.url)}" target="_blank" rel="noopener noreferrer">Abrir link</a></p>` : ""}
        </div>
        <div class="row-actions">
          ${config.kind === "usuário" ? `<button class="mini-btn" type="button" data-action="edit" data-id="${featureText(item.id)}">Editar</button>` : ""}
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

  if (isUser) {
    form.addEventListener("reset", () => {
      document.getElementById("userId").value = "";
      document.getElementById("userFormTitle").textContent = "Adicionar usuário";
      document.getElementById("userPasswordLabel").textContent = "Senha";
      document.getElementById("userPasswordHelp").textContent = "Use pelo menos 8 caracteres.";
      document.getElementById("newUserPassword").required = true;
      document.getElementById("saveUserBtn").textContent = "Adicionar usuário";
      document.getElementById("cancelUserEditBtn").classList.add("hidden");
      message.textContent = "";
      message.className = "message";
    });
    document.getElementById("cancelUserEditBtn").addEventListener("click", () => form.reset());
  }

  form.addEventListener("submit", async event => {
    event.preventDefault();
    const fields = new FormData(form);
    const userId = isUser ? document.getElementById("userId").value : "";
    const options = { method: userId ? "PUT" : "POST" };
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
      const response = await fetch(userId ? `${config.endpoint}/${encodeURIComponent(userId)}` : config.endpoint, options);
      const data = await response.json();
      if (!response.ok) {
        message.textContent = data.error || "Não foi possível salvar.";
        return;
      }
      form.reset();
      message.className = "message success";
      message.textContent = userId ? "Usuário atualizado com sucesso." : "Salvo com sucesso.";
      await loadFeature(config);
    } catch {
      message.textContent = "Não foi possível salvar. Verifique a conexão.";
    }
  });

  list.addEventListener("click", async event => {
    const button = event.target.closest("button[data-id]");
    if (!button) return;
    if (isUser && button.dataset.action === "edit") {
      const user = (config.items || []).find(item => item.id === button.dataset.id);
      if (!user) return;
      form.reset();
      document.getElementById("userId").value = user.id;
      document.getElementById("userName").value = user.username;
      document.getElementById("userFormTitle").textContent = "Editar usuário";
      document.getElementById("userPasswordLabel").textContent = "Nova senha (opcional)";
      document.getElementById("userPasswordHelp").textContent = "Deixe em branco para manter a senha atual; uma nova senha encerra os outros acessos do usuário.";
      document.getElementById("newUserPassword").required = false;
      document.getElementById("saveUserBtn").textContent = "Salvar alterações";
      document.getElementById("cancelUserEditBtn").classList.remove("hidden");
      document.getElementById("userName").focus();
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
      if (isUser && document.getElementById("userId").value === button.dataset.id) {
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
