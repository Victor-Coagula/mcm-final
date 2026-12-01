const express = require("express");
const session = require("express-session");
const multer = require("multer");
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");

const app = express();
const PORT = process.env.PORT || 3000;

const PUBLIC_DIR = path.join(__dirname, "public");
// Em hospedagens com disco persistente, aponte DATA_DIR e UPLOAD_DIR para o disco.
const UPLOAD_DIR = path.resolve(process.env.UPLOAD_DIR || path.join(PUBLIC_DIR, "uploads"));
const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(__dirname, "data"));
const IS_PRODUCTION = process.env.NODE_ENV === "production";
const DATA_FILE = path.join(DATA_DIR, "posts.json");
const TEACHERS_FILE = path.join(DATA_DIR, "teachers.json");
const SETTINGS_FILE = path.join(DATA_DIR, "settings.json");
const USERS_FILE = path.join(DATA_DIR, "users.json");
const RESULTS_FILE = path.join(DATA_DIR, "results.json");
const EVENTS_FILE = path.join(DATA_DIR, "events.json");

const ADMIN_USER = process.env.ADMIN_USER;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD;
const SESSION_SECRET = process.env.SESSION_SECRET;

if (!ADMIN_USER || !ADMIN_PASSWORD || !SESSION_SECRET) {
  throw new Error("Defina ADMIN_USER, ADMIN_PASSWORD e SESSION_SECRET no ambiente antes de iniciar.");
}

if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR, { recursive: true });
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
function initializeDataFile(filePath, fallbackContents) {
  if (fs.existsSync(filePath)) return;

  const seedPath = path.join(__dirname, "data", path.basename(filePath));
  if (path.resolve(seedPath) !== path.resolve(filePath) && fs.existsSync(seedPath)) {
    fs.copyFileSync(seedPath, filePath);
    return;
  }

  fs.writeFileSync(filePath, fallbackContents);
}

initializeDataFile(DATA_FILE, JSON.stringify([
    {
      "id": crypto.randomUUID(),
      "title": "Bem-vindo ao nosso espaço de Taekwondo",
      "category": "Novidades",
      "content": "Aqui você pode divulgar treinos, campeonatos, graduações, eventos e conteúdos sobre Taekwondo.",
      "image": "",
      "createdAt": new Date().toISOString()
    }
  ], null, 2));
initializeDataFile(TEACHERS_FILE, "[]");
initializeDataFile(SETTINGS_FILE, JSON.stringify({ googleFormsUrl: "" }, null, 2));
initializeDataFile(USERS_FILE, "[]");
initializeDataFile(RESULTS_FILE, "[]");
initializeDataFile(EVENTS_FILE, "[]");

function readList(file) {
  return JSON.parse(fs.readFileSync(file, "utf-8"));
}

function saveList(file, items) {
  fs.writeFileSync(file, JSON.stringify(items, null, 2));
}

function normalizeUsername(username) {
  return username.toLowerCase();
}

function hashPassword(password, salt) {
  return crypto.scryptSync(password, salt, 64).toString("hex");
}

function readPosts() {
  return JSON.parse(fs.readFileSync(DATA_FILE, "utf-8"));
}

function readTeachers() {
  return JSON.parse(fs.readFileSync(TEACHERS_FILE, "utf-8"));
}

function saveTeachers(teachers) {
  fs.writeFileSync(TEACHERS_FILE, JSON.stringify(teachers, null, 2));
}

function readSettings() {
  return JSON.parse(fs.readFileSync(SETTINGS_FILE, "utf-8"));
}

function savePosts(posts) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(posts, null, 2));
}

function removeImageIfLocal(imageUrl) {
  if (!imageUrl || !imageUrl.startsWith("/uploads/")) return;
  const filename = path.basename(imageUrl);
  const fullPath = path.join(UPLOAD_DIR, filename);
  if (fs.existsSync(fullPath)) {
    try { fs.unlinkSync(fullPath); } catch {}
  }
}

const storage = multer.diskStorage({
  destination: (_, __, cb) => cb(null, UPLOAD_DIR),
  filename: (_, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, `${Date.now()}-${crypto.randomBytes(6).toString("hex")}${ext}`);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 8 * 1024 * 1024 },
  fileFilter: (_, file, cb) => {
    const allowed = ["image/jpeg", "image/png", "image/webp", "image/gif"];
    if (allowed.includes(file.mimetype)) cb(null, true);
    else cb(new Error("Formato de imagem não permitido."));
  }
});

// Atrás do proxy HTTPS da hospedagem (Render etc.): necessário para o cookie seguro de sessão.
if (IS_PRODUCTION) app.set("trust proxy", 1);
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(session({
  secret: SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    sameSite: "lax",
    secure: IS_PRODUCTION,
    maxAge: 1000 * 60 * 60 * 8
  }
}));
app.use("/uploads", express.static(UPLOAD_DIR));
app.use(express.static(PUBLIC_DIR));

app.get("/", (_, res) => {
  res.sendFile(path.join(__dirname, "index.html"));
});

app.get("/style.css", (_, res) => {
  res.sendFile(path.join(__dirname, "style.css"));
});

app.get("/script.js", (_, res) => {
  res.sendFile(path.join(__dirname, "script.js"));
});

function requireAuth(req, res, next) {
  if (req.session && req.session.loggedIn &&
      (req.session.owner || readList(USERS_FILE).some(user => user.id === req.session.userId))) return next();
  res.status(401).json({ error: "Não autorizado" });
}

function validWebUrl(value) {
  try {
    const url = new URL(value);
    return (url.protocol === "https:" || url.protocol === "http:") && !url.username && !url.password;
  } catch {
    return false;
  }
}

const pdfUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024 },
  fileFilter: (_, file, cb) => {
    if (path.extname(file.originalname).toLowerCase() === ".pdf" && file.mimetype === "application/pdf") cb(null, true);
    else cb(new Error("Envie um arquivo PDF válido."));
  }
});

app.get("/api/results", (req, res) => res.json(readList(RESULTS_FILE)));
app.get("/api/events", (req, res) => res.json(readList(EVENTS_FILE)));

app.post("/api/results", requireAuth, pdfUpload.single("pdf"), (req, res) => {
  const title = typeof req.body.title === "string" ? req.body.title.trim() : "";
  const url = typeof req.body.url === "string" ? req.body.url.trim() : "";
  if (!title || Boolean(url) === Boolean(req.file)) {
    return res.status(400).json({ error: "Informe o título e escolha um link ou um PDF." });
  }
  if (url && !validWebUrl(url)) {
    return res.status(400).json({ error: "Informe um link HTTP ou HTTPS válido." });
  }
  if (req.file && req.file.buffer.subarray(0, 5).toString("ascii") !== "%PDF-") {
    return res.status(400).json({ error: "O arquivo enviado não é um PDF válido." });
  }

  const result = { id: crypto.randomUUID(), title, url };
  let pdfPath;
  if (req.file) {
    const filename = `resultado-${crypto.randomUUID()}.pdf`;
    pdfPath = path.join(UPLOAD_DIR, filename);
    fs.writeFileSync(pdfPath, req.file.buffer, { flag: "wx" });
    result.url = `/uploads/${filename}`;
  }
  try {
    const results = readList(RESULTS_FILE);
    results.push(result);
    saveList(RESULTS_FILE, results);
  } catch (error) {
    if (pdfPath) fs.unlinkSync(pdfPath);
    throw error;
  }
  res.status(201).json(result);
});

app.delete("/api/results/:id", requireAuth, (req, res) => {
  const results = readList(RESULTS_FILE);
  const index = results.findIndex(item => item.id === req.params.id);
  if (index < 0) return res.status(404).json({ error: "Resultado não encontrado." });
  const [result] = results.splice(index, 1);
  saveList(RESULTS_FILE, results);
  if (/^\/uploads\/resultado-[0-9a-f-]+\.pdf$/.test(result.url)) {
    const file = path.join(UPLOAD_DIR, path.basename(result.url));
    if (fs.existsSync(file)) fs.unlinkSync(file);
  }
  res.json({ ok: true });
});

app.post("/api/events", requireAuth, (req, res) => {
  const title = typeof req.body.title === "string" ? req.body.title.trim() : "";
  const url = typeof req.body.url === "string" ? req.body.url.trim() : "";
  if (!title || !validWebUrl(url)) {
    return res.status(400).json({ error: "Informe o nome do evento e um link HTTP ou HTTPS válido." });
  }
  const event = { id: crypto.randomUUID(), title, url };
  const events = readList(EVENTS_FILE);
  events.push(event);
  saveList(EVENTS_FILE, events);
  res.status(201).json(event);
});

app.delete("/api/events/:id", requireAuth, (req, res) => {
  const events = readList(EVENTS_FILE);
  const index = events.findIndex(item => item.id === req.params.id);
  if (index < 0) return res.status(404).json({ error: "Evento não encontrado." });
  events.splice(index, 1);
  saveList(EVENTS_FILE, events);
  res.json({ ok: true });
});

app.get("/api/users", requireAuth, (req, res) => {
  res.json(readList(USERS_FILE).map(({ id, username }) => ({ id, username })));
});

app.post("/api/users", requireAuth, (req, res) => {
  const username = typeof req.body.username === "string" ? req.body.username.trim() : "";
  const password = typeof req.body.password === "string" ? req.body.password : "";
  if (!/^[\p{L}\p{N}_.-]{3,50}$/u.test(username) || password.length < 8 || password.length > 200) {
    return res.status(400).json({ error: "Use um usuário de 3 a 50 letras, números, ponto, hífen ou sublinhado e uma senha de 8 a 200 caracteres." });
  }
  const users = readList(USERS_FILE);
  if (normalizeUsername(username) === normalizeUsername(ADMIN_USER) ||
      users.some(user => normalizeUsername(user.username) === normalizeUsername(username))) {
    return res.status(409).json({ error: "Este usuário já existe." });
  }
  const salt = crypto.randomBytes(16).toString("hex");
  const user = { id: crypto.randomUUID(), username, salt, passwordHash: hashPassword(password, salt) };
  users.push(user);
  saveList(USERS_FILE, users);
  res.status(201).json({ id: user.id, username: user.username });
});

app.delete("/api/users/:id", requireAuth, (req, res) => {
  const users = readList(USERS_FILE);
  const index = users.findIndex(user => user.id === req.params.id);
  if (index < 0) return res.status(404).json({ error: "Usuário não encontrado." });
  if (req.session.userId === req.params.id) {
    return res.status(400).json({ error: "Você não pode excluir seu próprio usuário." });
  }
  users.splice(index, 1);
  saveList(USERS_FILE, users);
  res.json({ ok: true });
});

app.get("/api/posts", (req, res) => {
  const posts = readPosts().sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  res.json(posts);
});

app.get("/api/teachers", (req, res) => {
  res.json(readTeachers());
});

app.get("/api/settings", (req, res) => {
  res.json({ googleFormsUrl: readSettings().googleFormsUrl || "" });
});

app.put("/api/settings", requireAuth, (req, res) => {
  const googleFormsUrl = (req.body.googleFormsUrl || "").trim();

  if (googleFormsUrl) {
    let parsedUrl;
    try {
      parsedUrl = new URL(googleFormsUrl);
    } catch {
      return res.status(400).json({ error: "Informe um link válido do Google Forms." });
    }

    const isGoogleForms =
      parsedUrl.protocol === "https:" &&
      ((parsedUrl.hostname === "docs.google.com" && parsedUrl.pathname.startsWith("/forms/")) ||
        parsedUrl.hostname === "forms.gle");
    if (!isGoogleForms) {
      return res.status(400).json({ error: "Use um link HTTPS do Google Forms." });
    }
  }

  const settings = { ...readSettings(), googleFormsUrl };
  fs.writeFileSync(SETTINGS_FILE, JSON.stringify(settings, null, 2));
  res.json({ googleFormsUrl: settings.googleFormsUrl });
});

app.post("/api/teachers", requireAuth, upload.single("image"), (req, res) => {
  const name = (req.body.name || "").trim();
  const graduation = (req.body.graduation || "").trim();
  const description = (req.body.description || "").trim();

  if (!name || !graduation) {
    if (req.file) removeImageIfLocal(`/uploads/${req.file.filename}`);
    return res.status(400).json({ error: "Nome e graduação são obrigatórios." });
  }

  const teacher = {
    id: crypto.randomUUID(),
    name,
    graduation,
    description,
    image: req.file ? `/uploads/${req.file.filename}` : ""
  };
  const teachers = readTeachers();
  teachers.push(teacher);
  saveTeachers(teachers);
  res.status(201).json(teacher);
});

app.put("/api/teachers/:id", requireAuth, upload.single("image"), (req, res) => {
  const teachers = readTeachers();
  const index = teachers.findIndex(teacher => teacher.id === req.params.id);
  if (index === -1) {
    if (req.file) removeImageIfLocal(`/uploads/${req.file.filename}`);
    return res.status(404).json({ error: "Professor não encontrado." });
  }

  const current = teachers[index];
  const updated = {
    ...current,
    name: (req.body.name || current.name).trim(),
    graduation: (req.body.graduation || current.graduation).trim(),
    description: (req.body.description || "").trim()
  };
  if (!updated.name || !updated.graduation) {
    if (req.file) removeImageIfLocal(`/uploads/${req.file.filename}`);
    return res.status(400).json({ error: "Nome e graduação são obrigatórios." });
  }

  if (req.file) {
    removeImageIfLocal(current.image);
    updated.image = `/uploads/${req.file.filename}`;
  }

  teachers[index] = updated;
  saveTeachers(teachers);
  res.json(updated);
});

app.delete("/api/teachers/:id", requireAuth, (req, res) => {
  const teachers = readTeachers();
  const index = teachers.findIndex(teacher => teacher.id === req.params.id);
  if (index === -1) return res.status(404).json({ error: "Professor não encontrado." });

  const [deleted] = teachers.splice(index, 1);
  removeImageIfLocal(deleted.image);
  saveTeachers(teachers);
  res.json({ ok: true });
});

app.post("/api/login", (req, res) => {
  const { username, password } = req.body;
  if (typeof username !== "string" || typeof password !== "string" || password.length > 200) {
    return res.status(401).json({ error: "Usuário ou senha inválidos" });
  }
  const owner = username === ADMIN_USER && password === ADMIN_PASSWORD;
  const user = readList(USERS_FILE).find(item => normalizeUsername(item.username) === normalizeUsername(username.trim()));
  const matches = user && crypto.timingSafeEqual(
    Buffer.from(hashPassword(password, user.salt), "hex"),
    Buffer.from(user.passwordHash, "hex")
  );
  if (!owner && !matches) return res.status(401).json({ error: "Usuário ou senha inválidos" });
  req.session.regenerate(error => {
    if (error) return res.status(500).json({ error: "Não foi possível iniciar a sessão." });
    req.session.loggedIn = true;
    req.session.owner = owner;
    req.session.userId = owner ? null : user.id;
    req.session.username = owner ? ADMIN_USER : user.username;
    res.json({ ok: true, username: req.session.username });
  });
});

app.post("/api/logout", (req, res) => {
  req.session.destroy(() => res.json({ ok: true }));
});

app.get("/api/me", (req, res) => {
  const active = Boolean(req.session && req.session.loggedIn &&
    (req.session.owner || readList(USERS_FILE).some(user => user.id === req.session.userId)));
  res.json({
    loggedIn: active,
    username: active ? req.session.username : null
  });
});

app.post("/api/posts", requireAuth, upload.single("image"), (req, res) => {
  const { title, category, content } = req.body;

  if (!title || !content) {
    if (req.file) removeImageIfLocal(`/uploads/${req.file.filename}`);
    return res.status(400).json({ error: "Título e conteúdo são obrigatórios." });
  }

  const posts = readPosts();
  const post = {
    id: crypto.randomUUID(),
    title: title.trim(),
    category: (category || "Geral").trim(),
    content: content.trim(),
    image: req.file ? `/uploads/${req.file.filename}` : "",
    createdAt: new Date().toISOString()
  };

  posts.push(post);
  savePosts(posts);
  res.status(201).json(post);
});

app.put("/api/posts/:id", requireAuth, upload.single("image"), (req, res) => {
  const posts = readPosts();
  const index = posts.findIndex(p => p.id === req.params.id);

  if (index === -1) {
    if (req.file) removeImageIfLocal(`/uploads/${req.file.filename}`);
    return res.status(404).json({ error: "Post não encontrado." });
  }

  const oldPost = posts[index];
  const updated = {
    ...oldPost,
    title: (req.body.title || oldPost.title).trim(),
    category: (req.body.category || oldPost.category || "Geral").trim(),
    content: (req.body.content || oldPost.content).trim()
  };

  if (req.file) {
    removeImageIfLocal(oldPost.image);
    updated.image = `/uploads/${req.file.filename}`;
  }

  if (req.body.removeImage === "true") {
    removeImageIfLocal(updated.image);
    updated.image = "";
  }

  posts[index] = updated;
  savePosts(posts);
  res.json(updated);
});

app.delete("/api/posts/:id", requireAuth, (req, res) => {
  const posts = readPosts();
  const index = posts.findIndex(p => p.id === req.params.id);
  if (index === -1) return res.status(404).json({ error: "Post não encontrado." });

  const [deleted] = posts.splice(index, 1);
  removeImageIfLocal(deleted.image);
  savePosts(posts);
  res.json({ ok: true });
});

app.get("/admin", (_, res) => {
  res.sendFile(path.join(PUBLIC_DIR, "admin.html"));
});

app.use((err, req, res, next) => {
  console.error(err);
  res.status(400).json({ error: err.message || "Ocorreu um erro." });
});

app.listen(PORT, () => {
  console.log(`Site rodando em http://localhost:${PORT}`);
  console.log(`Painel: http://localhost:${PORT}/admin`);
});
