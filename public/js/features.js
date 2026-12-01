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
        <button class="mini-btn delete" type="button" data-id="${featureText(item.id)}">Excluir</button>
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

  form.addEventListener("submit", async event => {
    event.preventDefault();
    const fields = new FormData(form);
    const options = { method: "POST" };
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
      const response = await fetch(config.endpoint, options);
      const data = await response.json();
      if (!response.ok) {
        message.textContent = data.error || "Não foi possível salvar.";
        return;
      }
      form.reset();
      message.className = "message success";
      message.textContent = "Salvo com sucesso.";
      await loadFeature(config);
    } catch {
      message.textContent = "Não foi possível salvar. Verifique a conexão.";
    }
  });

  list.addEventListener("click", async event => {
    const button = event.target.closest("button[data-id]");
    if (!button || !confirm(`Excluir este ${config.kind}?`)) return;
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
      await loadFeature(config);
    } catch {
      message.className = "message";
      message.textContent = "Não foi possível excluir. Verifique a conexão.";
    }
  });
});

document.addEventListener("dashboard-ready", () => featureConfigs.forEach(loadFeature));
