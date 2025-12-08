// ================================
// Mental Health Journal Web App
// NEW PROJECT – BUILT IN TEACHER STYLE
// Includes: Login, Signup, Add Entry, View Entries, Mood Tracker
// ======================================

require("dotenv").config();
const path = require("path");
const express = require("express");
const session = require("express-session");
const knex = require("knex");

const app = express();

// ======================================
// DATABASE PLACEHOLDER (Postgres via Knex)
// ======================================
// TODO: Update these once your actual Postgres DB is created.
// For now this keeps the app running even without a real DB.
const db = knex({
  client: "pg",
  connection: process.env.DATABASE_URL || {
    host: process.env.DB_HOST || "localhost",      // TODO
    user: process.env.DB_USER || "your_user",      // TODO
    password: process.env.DB_PASSWORD || "your_pw",// TODO
    database: process.env.DB_NAME || "your_db",     // TODO
    port: process.env.DB_PORT || 5432
  }
});

/*
EXPECTED TABLES FOR THIS CODE (create later in Postgres)
------------------------------------------
USERS
- userid (serial pk)
- first_name (text)
- username (text unique)
- password (text)

MOODS (optional table if you want dynamic images)
- moodid (serial pk)
- moodname (text)
- moodimage (text filename)

ENTRIES
- entryid (serial pk)
- userid (fk)
- entrydate (date)
- moodid (fk OR text mood)
- entrytext (text)
*/


// SCRIPTS
/* CREATE TABLE users (
    userid SERIAL PRIMARY KEY,
    first_name TEXT NOT NULL,
    username TEXT UNIQUE NOT NULL,
    password TEXT NOT NULL
);
CREATE TABLE moods (
    moodid SERIAL PRIMARY KEY,
    moodname TEXT NOT NULL,
    moodimage TEXT       -- filename stored in /public/images
);
INSERT INTO moods (moodname, moodimage) VALUES
('Happy', 'happy.png'),
('Sad', 'sad.png'),
('Angry', 'angry.png'),
('Calm', 'calm.png');
CREATE TABLE entries (
    entryid SERIAL PRIMARY KEY,
    userid INTEGER NOT NULL REFERENCES users(userid) ON DELETE CASCADE,

    entrydate DATE NOT NULL,

    moodid INTEGER REFERENCES moods(moodid),
    entrytext TEXT NOT NULL,

    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
*/


// ======================================
// APP CONFIG
// ======================================

app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));

app.use(express.urlencoded({ extended: true }));

app.use(
  session({
    secret: "super-secret-key", // TODO: move to .env
    resave: false,
    saveUninitialized: false
  })
);

app.use(express.static(path.join(__dirname, "public")));

// Make user available in EJS
app.use((req, res, next) => {
  res.locals.currentUser = req.session.user || null;
  next();
});

// Middleware: Only logged-in users allowed
function requireLogin(req, res, next) {
  if (!req.session.user) return res.redirect("/login");
  next();
}

// ======================================
// ROUTES
// ======================================

// -------------------------
// Landing Page
// -------------------------
app.get("/", (req, res) => {
  res.render("index");
});

// -------------------------
// Login Page
// -------------------------
app.get("/login", (req, res) => {
  res.render("login", { error: "" });
});

app.post("/login", async (req, res) => {
  const { username, password } = req.body;

  try {
    // TODO: Update to real DB column names when created
    const user = await db("users")
      .where({ username, password })
      .first();

    if (!user) {
      return res.render("login", { error: "Invalid credentials" });
    }

    req.session.user = {
      userid: user.userid,
      firstName: user.first_name,
      username: user.username
    };

    res.redirect("/entries");
  } catch (err) {
    console.log("LOGIN ERROR:", err);
    res.render("login", { error: "Server error. Check DB connection." });
  }
});

// -------------------------
// Create New User
// -------------------------
app.get("/newUser", (req, res) => {
  res.render("newUser", { error: "" });
});

app.post("/newUser", async (req, res) => {
  const { first_name, username, password } = req.body;

  try {
    // TODO: Ensure table + columns exist
    const [newUser] = await db("users")
      .insert({ first_name, username, password })
      .returning(["userid", "first_name", "username"]);

    req.session.user = {
      userid: newUser.userid,
      firstName: newUser.first_name,
      username: newUser.username
    };

    res.redirect("/entries");
  } catch (err) {
    console.log("CREATE USER ERROR:", err);
    res.render("newUser", { error: "Username may already exist." });
  }
});

// -------------------------
// View All Entries
// -------------------------
app.get("/entries", requireLogin, async (req, res) => {
  try {
    // TODO: update once Postgres table exists
    const entries = await db("entries")
      .where("userid", req.session.user.userid)
      .orderBy("entrydate", "desc");

    res.render("viewEntries", { entries });
  } catch (err) {
    console.log("ENTRIES ERROR:", err);
    res.send("Error loading entries (check DB).");
  }
});

// -------------------------
// Add New Entry Page
// -------------------------
app.get("/entries/new", requireLogin, async (req, res) => {
  try {
    // TODO: If using mood table, load moods here.
    const moods = []; // placeholder
    res.render("addEntry", { moods, error: "" });
  } catch (err) {
    res.send("Error loading new entry page.");
  }
});

// -------------------------
// Add New Entry (POST)
// -------------------------
app.post("/entries/new", requireLogin, async (req, res) => {
  const { entrydate, mood, entrytext } = req.body;

  try {
    // TODO: Update fields to match your SQL schema
    await db("entries").insert({
      userid: req.session.user.userid,
      entrydate,
      moodid: mood || null,
      entrytext
    });

    res.redirect("/entries");
  } catch (err) {
    console.log("ADD ENTRY ERROR:", err);
    res.send("Error saving entry (check DB).");
  }
});

// -------------------------
// Mood Tracker (chart view)
// -------------------------
app.get("/mood", requireLogin, async (req, res) => {
  try {
    // TODO: Pull moods + dates for charting
    const data = []; // placeholder
    res.render("moodTracker", { data });
  } catch (err) {
    res.send("Error loading mood tracker.");
  }
});

// -------------------------
// Logout
// -------------------------
app.get("/logout", (req, res) => {
  req.session.destroy(() => {
    res.redirect("/");
  });
});

// ======================================
// START SERVER
// ======================================
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Server running on ${PORT}`));
