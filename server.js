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
const USERS_FILE = path.join(DATA_DIR, "users.json");
const OWNER_PASSWORD_FILE = path.join(DATA_DIR, "owner-password.json");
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

function validUsername(username) {
  return /^[\p{L}\p{N}_.-]{3,50}$/u.test(username);
}

function usernameTaken(username, users, excludeId) {
  return normalizeUsername(username) === normalizeUsername(ADMIN_USER) ||
    users.some(user => user.id !== excludeId && normalizeUsername(user.username) === normalizeUsername(username));
}

function hashPassword(password, salt) {
  return crypto.scryptSync(password, salt, 64).toString("hex");
}

function saveCredentials(file, data) {
  const tempFile = path.join(DATA_DIR, `.credentials-${crypto.randomUUID()}.tmp`);
  try {
    fs.writeFileSync(tempFile, JSON.stringify(data, null, 2), { mode: 0o600, flag: "wx" });
    fs.renameSync(tempFile, file);
  } finally {
    if (fs.existsSync(tempFile)) fs.unlinkSync(tempFile);
  }
}

function ownerCredentials() {
  if (!fs.existsSync(OWNER_PASSWORD_FILE)) return null;
  const credentials = JSON.parse(fs.readFileSync(OWNER_PASSWORD_FILE, "utf-8"));
  return credentials.username === ADMIN_USER ? credentials : null;
}

function passwordMatches(password, credentials) {
  const candidate = Buffer.from(hashPassword(password, credentials.salt), "hex");
  const expected = Buffer.from(credentials.passwordHash, "hex");
  return candidate.length === expected.length && crypto.timingSafeEqual(candidate, expected);
}

function ownerPasswordVersion() {
  const credentials = ownerCredentials();
  return credentials ? credentials.passwordHash : crypto.createHash("sha256").update(ADMIN_PASSWORD).digest("hex");
}

function isSessionActive(req) {
  if (!req.session || !req.session.loggedIn) return false;
  if (req.session.owner) {
    return req.session.username === ADMIN_USER && req.session.passwordVersion === ownerPasswordVersion();
  }
  const user = readList(USERS_FILE).find(item => item.id === req.session.userId);
  if (!user || req.session.passwordVersion !== user.passwordHash) return false;
  req.session.username = user.username;
  return true;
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
  if (isSessionActive(req)) return next();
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

function validDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith("0000")) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function readDates(body, includeExam) {
  const fields = includeExam ? ["registrationStart", "registrationEnd", "examDate"] : ["registrationStart", "registrationEnd"];
  const dates = {};
  for (const field of fields) {
    const value = body[field] === undefined ? "" : body[field];
    if (value !== "" && !validDate(value)) {
      return { error: "Informe datas válidas." };
    }
    dates[field] = value;
  }
  if (dates.registrationStart && dates.registrationEnd && dates.registrationEnd < dates.registrationStart) {
    return { error: "O término das inscrições não pode ser anterior ao início." };
  }
  return { dates };
}

function removeResultPdf(url) {
  if (!/^\/uploads\/resultado-[0-9a-f-]+\.pdf$/.test(url)) return;
  const file = path.join(UPLOAD_DIR, path.basename(url));
  if (fs.existsSync(file)) fs.unlinkSync(file);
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

function saveResult(req, res) {
  const results = readList(RESULTS_FILE);
  const index = req.params.id ? results.findIndex(item => item.id === req.params.id) : -1;
  if (req.params.id && index < 0) return res.status(404).json({ error: "Resultado não encontrado." });
  const previous = index >= 0 ? results[index] : null;
  const title = typeof req.body.title === "string" ? req.body.title.trim() : "";
  const url = typeof req.body.url === "string" ? req.body.url.trim() : "";
  const dateResult = readDates(req.body, true);
  if (dateResult.error) return res.status(400).json({ error: dateResult.error });
  const keepPdf = previous && /^\/uploads\/resultado-[0-9a-f-]+\.pdf$/.test(previous.url) && !url && !req.file;
  if (!title || (url && req.file) || (!url && !req.file && !keepPdf)) {
    return res.status(400).json({ error: "Informe o título e escolha um link ou um PDF." });
  }
  if (url && !validWebUrl(url)) {
    return res.status(400).json({ error: "Informe um link HTTP ou HTTPS válido." });
  }
  if (req.file && req.file.buffer.subarray(0, 5).toString("ascii") !== "%PDF-") {
    return res.status(400).json({ error: "O arquivo enviado não é um PDF válido." });
  }

  const result = { id: previous ? previous.id : crypto.randomUUID(), title, url: keepPdf ? previous.url : url, ...dateResult.dates };
  let pdfPath;
  if (req.file) {
    const filename = `resultado-${crypto.randomUUID()}.pdf`;
    pdfPath = path.join(UPLOAD_DIR, filename);
    fs.writeFileSync(pdfPath, req.file.buffer, { flag: "wx" });
    result.url = `/uploads/${filename}`;
  }
  try {
    if (previous) results[index] = result;
    else results.push(result);
    saveList(RESULTS_FILE, results);
  } catch (error) {
    if (pdfPath) fs.unlinkSync(pdfPath);
    throw error;
  }
  if (previous && previous.url !== result.url) removeResultPdf(previous.url);
  res.status(previous ? 200 : 201).json(result);
}

app.post("/api/results", requireAuth, pdfUpload.single("pdf"), saveResult);
app.put("/api/results/:id", requireAuth, pdfUpload.single("pdf"), saveResult);

app.delete("/api/results/:id", requireAuth, (req, res) => {
  const results = readList(RESULTS_FILE);
  const index = results.findIndex(item => item.id === req.params.id);
  if (index < 0) return res.status(404).json({ error: "Resultado não encontrado." });
  const [result] = results.splice(index, 1);
  saveList(RESULTS_FILE, results);
  removeResultPdf(result.url);
  res.json({ ok: true });
});

function saveEvent(req, res) {
  const events = readList(EVENTS_FILE);
  const index = req.params.id ? events.findIndex(item => item.id === req.params.id) : -1;
  if (req.params.id && index < 0) return res.status(404).json({ error: "Evento não encontrado." });
  const title = typeof req.body.title === "string" ? req.body.title.trim() : "";
  const url = typeof req.body.url === "string" ? req.body.url.trim() : "";
  const dateResult = readDates(req.body, false);
  if (dateResult.error) return res.status(400).json({ error: dateResult.error });
  if (!title || !validWebUrl(url)) {
    return res.status(400).json({ error: "Informe o nome do evento e um link HTTP ou HTTPS válido." });
  }
  const event = { id: index >= 0 ? events[index].id : crypto.randomUUID(), title, url, ...dateResult.dates };
  if (index >= 0) events[index] = event;
  else events.push(event);
  saveList(EVENTS_FILE, events);
  res.status(index >= 0 ? 200 : 201).json(event);
}

app.post("/api/events", requireAuth, saveEvent);
app.put("/api/events/:id", requireAuth, saveEvent);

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
  if (!validUsername(username) || password.length < 8 || password.length > 200) {
    return res.status(400).json({ error: "Use um usuário de 3 a 50 letras, números, ponto, hífen ou sublinhado e uma senha de 8 a 200 caracteres." });
  }
  const users = readList(USERS_FILE);
  if (usernameTaken(username, users)) {
    return res.status(409).json({ error: "Este usuário já existe." });
  }
  const salt = crypto.randomBytes(16).toString("hex");
  const user = { id: crypto.randomUUID(), username, salt, passwordHash: hashPassword(password, salt) };
  users.push(user);
  saveList(USERS_FILE, users);
  res.status(201).json({ id: user.id, username: user.username });
});

app.put("/api/users/:id", requireAuth, (req, res) => {
  const username = typeof req.body.username === "string" ? req.body.username.trim() : "";
  const password = req.body.password === undefined ? "" : req.body.password;
  if (!validUsername(username)) {
    return res.status(400).json({ error: "Use um usuário de 3 a 50 letras, números, ponto, hífen ou sublinhado." });
  }
  if (typeof password !== "string" || (password && (password.length < 8 || password.length > 200))) {
    return res.status(400).json({ error: "A nova senha deve ter entre 8 e 200 caracteres." });
  }

  const users = readList(USERS_FILE);
  const user = users.find(item => item.id === req.params.id);
  if (!user) return res.status(404).json({ error: "Usuário não encontrado." });
  if (usernameTaken(username, users, user.id)) {
    return res.status(409).json({ error: "Este usuário já existe." });
  }

  user.username = username;
  if (password) {
    user.salt = crypto.randomBytes(16).toString("hex");
    user.passwordHash = hashPassword(password, user.salt);
  }
  saveCredentials(USERS_FILE, users);
  if (req.session.userId === user.id) {
    req.session.username = user.username;
    req.session.passwordVersion = user.passwordHash;
  }
  res.json({ id: user.id, username: user.username });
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
  const credentials = ownerCredentials();
  const owner = username === ADMIN_USER &&
    (credentials ? passwordMatches(password, credentials) : password === ADMIN_PASSWORD);
  const user = readList(USERS_FILE).find(item => normalizeUsername(item.username) === normalizeUsername(username.trim()));
  const matches = user && passwordMatches(password, user);
  if (!owner && !matches) return res.status(401).json({ error: "Usuário ou senha inválidos" });
  req.session.regenerate(error => {
    if (error) return res.status(500).json({ error: "Não foi possível iniciar a sessão." });
    req.session.loggedIn = true;
    req.session.owner = owner;
    req.session.userId = owner ? null : user.id;
    req.session.username = owner ? ADMIN_USER : user.username;
    req.session.passwordVersion = owner ? ownerPasswordVersion() : user.passwordHash;
    res.json({ ok: true, username: req.session.username });
  });
});

app.put("/api/password", requireAuth, (req, res) => {
  const currentPassword = typeof req.body.currentPassword === "string" ? req.body.currentPassword : "";
  const newPassword = typeof req.body.newPassword === "string" ? req.body.newPassword : "";
  if (currentPassword.length > 200 || newPassword.length < 8 || newPassword.length > 200) {
    return res.status(400).json({ error: "A nova senha deve ter entre 8 e 200 caracteres." });
  }

  const users = readList(USERS_FILE);
  const user = req.session.owner ? null : users.find(item => item.id === req.session.userId);
  const credentials = req.session.owner ? ownerCredentials() : user;
  const matches = credentials ? passwordMatches(currentPassword, credentials) : currentPassword === ADMIN_PASSWORD;
  if (!matches) return res.status(400).json({ error: "Senha atual incorreta." });
  if (currentPassword === newPassword) {
    return res.status(400).json({ error: "A nova senha deve ser diferente da senha atual." });
  }

  const salt = crypto.randomBytes(16).toString("hex");
  const passwordHash = hashPassword(newPassword, salt);
  if (req.session.owner) {
    saveCredentials(OWNER_PASSWORD_FILE, { username: ADMIN_USER, salt, passwordHash });
  } else {
    user.salt = salt;
    user.passwordHash = passwordHash;
    saveCredentials(USERS_FILE, users);
  }
  req.session.passwordVersion = passwordHash;
  res.json({ ok: true });
});

app.post("/api/logout", (req, res) => {
  req.session.destroy(() => res.json({ ok: true }));
});

app.get("/api/me", (req, res) => {
  const active = isSessionActive(req);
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
