// index.js
const express = require("express");
const path = require("path");
const bodyParser = require("body-parser");
const session = require("express-session");
const { Pool } = require("pg");

const app = express();
const PORT = process.env.PORT || 3000;

// ===================== DB CONNECTION =====================
// Adjust this to your setup (local or Heroku/etc.)
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  // OR use individual fields instead:
  // user: process.env.DB_USER,
  // host: process.env.DB_HOST,
  // database: process.env.DB_NAME,
  // password: process.env.DB_PASS,
  // port: process.env.DB_PORT,
});

// ===================== APP SETUP =====================
app.set("view engine", "ejs");
// you keep ejs files directly in the project folder
app.set("views", __dirname);

app.use(bodyParser.urlencoded({ extended: false }));
app.use(express.static(path.join(__dirname, "public"))); // for /css/style.css and /images/...

app.use(
  session({
    secret: "super-secret-change-me",
    resave: false,
    saveUninitialized: false,
  })
);

// ===================== HELPERS =====================
function requireLogin(req, res, next) {
  if (!req.session.user) {
    return res.redirect("/login");
  }
  next();
}

function getMoodImage(emotionName) {
  if (!emotionName) return "neutral.png";

  const mood = emotionName.toLowerCase();

  if (mood.includes("happy") || mood.includes("excited")) {
    return "happy.png";
  } else if (mood.includes("sad") || mood.includes("down")) {
    return "sad.png";
  } else if (mood.includes("anxious") || mood.includes("nervous")) {
    return "anxious.png";
  } else if (mood.includes("angry")) {
    return "angry.png";
  } else if (mood.includes("calm")) {
    return "calm.png";
  }

  return "neutral.png";
}

// ===================== LANDING / HOME =====================
// Home route uses index.ejs as landing page (no user/entries)
app.get("/", (req, res) => {
  // If you want logged-in users to go straight to entries, you can:
  // if (req.session.user) return res.redirect("/entries");
  res.render("index", {
    user: null,
    entries: null,
    error_message: "",
    success_message: "",
  });
});

// ===================== AUTH (Security + Users) =====================
app.get("/login", (req, res) => {
  res.render("login", { error_message: "" });
});

app.post("/login", async (req, res) => {
  const { username, password } = req.body;

  try {
    const sql = `
      SELECT u.userid, u.firstname, u.lastname
      FROM Security s
      JOIN Users u ON u.userid = s.userid
      WHERE s.username = $1 AND s.password = $2
    `;
    const result = await pool.query(sql, [username, password]);

    if (result.rows.length === 0) {
      return res.render("login", {
        error_message: "Invalid username or password.",
      });
    }

    const user = result.rows[0];
    req.session.user = {
      id: user.userid,
      firstName: user.firstname,
      lastName: user.lastname,
    };

    res.redirect("/entries");
  } catch (err) {
    console.error("Error during login:", err);
    res.render("login", { error_message: "Error logging in." });
  }
});

app.get("/logout", (req, res) => {
  req.session.destroy(() => {
    res.redirect("/");
  });
});

// ===================== ENTRIES (Journal) =====================
// GET /entries – show index.ejs but with entries for logged-in user
app.get("/entries", requireLogin, async (req, res) => {
  const userId = req.session.user.id;

  try {
    const sql = `
      SELECT e.entryid,
             e.entrydate,
             e.entrydescription,
             e.dailyrating,
             e.goal,
             emo.emotion
      FROM Entries e
      LEFT JOIN Emotions emo ON e.emotionid = emo.emotionid
      WHERE e.userid = $1
      ORDER BY e.entrydate DESC, e.entryid DESC
    `;
    const result = await pool.query(sql, [userId]);

    const entries = result.rows.map((row) => ({
      ...row,
      moodimage: getMoodImage(row.emotion),
    }));

    res.render("index", {
      user: req.session.user,
      entries: entries,
      error_message: "",
      success_message: "",
    });
  } catch (err) {
    console.error("Error loading entries:", err);
    res.render("index", {
      user: req.session.user,
      entries: [],
      error_message: "Error loading entries.",
      success_message: "",
    });
  }
});

// GET /entries/add – show add entry form
app.get("/entries/add", requireLogin, async (req, res) => {
  try {
    const emoResult = await pool.query(
      "SELECT emotionid, emotion FROM Emotions ORDER BY emotion;"
    );

    res.render("addEntry", {
      user: req.session.user,
      emotions: emoResult.rows,
      error_message: "",
    });
  } catch (err) {
    console.error("Error loading add entry form:", err);
    res.render("addEntry", {
      user: req.session.user,
      emotions: [],
      error_message: "Error loading form.",
    });
  }
});

// POST /entries/add – save new entry
app.post("/entries/add", requireLogin, async (req, res) => {
  const userId = req.session.user.id;
  const { entryDate, entryDescription, dailyRating, emotionID, goalFlag } =
    req.body;

  const goal = goalFlag === "on";

  try {
    const sql = `
      INSERT INTO Entries (userid, entrydate, entrydescription, dailyrating, emotionid, goal)
      VALUES ($1, $2, $3, $4, $5, $6)
    `;
    await pool.query(sql, [
      userId,
      entryDate,
      entryDescription,
      dailyRating,
      emotionID || null,
      goal,
    ]);

    res.redirect("/entries");
  } catch (err) {
    console.error("Error adding entry:", err);
    try {
      const emoResult = await pool.query(
        "SELECT emotionid, emotion FROM Emotions ORDER BY emotion;"
      );
      res.render("addEntry", {
        user: req.session.user,
        emotions: emoResult.rows,
        error_message: "Error saving entry.",
      });
    } catch {
      res.render("addEntry", {
        user: req.session.user,
        emotions: [],
        error_message: "Error saving entry.",
      });
    }
  }
});

// GET /entries/edit/:entryID – edit form
app.get("/entries/edit/:entryID", requireLogin, async (req, res) => {
  const entryId = req.params.entryID;
  const userId = req.session.user.id;

  try {
    const entrySql = `
      SELECT * FROM Entries
      WHERE entryid = $1 AND userid = $2
    `;
    const entryResult = await pool.query(entrySql, [entryId, userId]);

    if (entryResult.rows.length === 0) {
      return res.redirect("/entries");
    }

    const emoResult = await pool.query(
      "SELECT emotionid, emotion FROM Emotions ORDER BY emotion;"
    );

    res.render("editEntry", {
      user: req.session.user,
      entry: entryResult.rows[0],
      emotions: emoResult.rows,
      error_message: "",
    });
  } catch (err) {
    console.error("Error loading edit entry:", err);
    res.redirect("/entries");
  }
});

// POST /entries/edit/:entryID – update entry
app.post("/entries/edit/:entryID", requireLogin, async (req, res) => {
  const entryId = req.params.entryID;
  const userId = req.session.user.id;
  const { entryDate, entryDescription, dailyRating, emotionID, goalFlag } =
    req.body;
  const goal = goalFlag === "on";

  try {
    const sql = `
      UPDATE Entries
      SET entrydate = $1,
          entrydescription = $2,
          dailyrating = $3,
          emotionid = $4,
          goal = $5
      WHERE entryid = $6 AND userid = $7
    `;
    await pool.query(sql, [
      entryDate,
      entryDescription,
      dailyRating,
      emotionID || null,
      goal,
      entryId,
      userId,
    ]);

    res.redirect("/entries");
  } catch (err) {
    console.error("Error updating entry:", err);
    res.redirect("/entries");
  }
});

// POST /entries/delete/:entryID – delete entry (and its goals)
app.post("/entries/delete/:entryID", requireLogin, async (req, res) => {
  const entryId = req.params.entryID;
  const userId = req.session.user.id;

  try {
    await pool.query("DELETE FROM Goals WHERE entryid = $1", [entryId]);
    await pool.query(
      "DELETE FROM Entries WHERE entryid = $1 AND userid = $2",
      [entryId, userId]
    );
    res.redirect("/entries");
  } catch (err) {
    console.error("Error deleting entry:", err);
    res.redirect("/entries");
  }
});

// ===================== GOALS =====================
// List goals for one entry
app.get("/entries/:entryID/goals", requireLogin, async (req, res) => {
  const entryId = req.params.entryID;
  const userId = req.session.user.id;

  try {
    const entrySql = `
      SELECT * FROM Entries
      WHERE entryid = $1 AND userid = $2
    `;
    const entryResult = await pool.query(entrySql, [entryId, userId]);
    if (entryResult.rows.length === 0) {
      return res.redirect("/entries");
    }

    const goalsSql = `
      SELECT * FROM Goals
      WHERE entryid = $1
      ORDER BY goalstartdate;
    `;
    const goalsResult = await pool.query(goalsSql, [entryId]);

    res.render("goals", {
      user: req.session.user,
      entry: entryResult.rows[0],
      goals: goalsResult.rows,
      error_message: "",
      success_message: "",
    });
  } catch (err) {
    console.error("Error loading goals:", err);
    res.redirect("/entries");
  }
});

// Add goal form
app.get("/entries/:entryID/goals/add", requireLogin, async (req, res) => {
  const entryId = req.params.entryID;
  const userId = req.session.user.id;

  try {
    const entrySql = `
      SELECT * FROM Entries
      WHERE entryid = $1 AND userid = $2
    `;
    const entryResult = await pool.query(entrySql, [entryId, userId]);
    if (entryResult.rows.length === 0) {
      return res.redirect("/entries");
    }

    res.render("addGoal", {
      user: req.session.user,
      entry: entryResult.rows[0],
      error_message: "",
    });
  } catch (err) {
    console.error("Error loading add goal form:", err);
    res.redirect("/entries");
  }
});

// Save new goal
app.post("/entries/:entryID/goals/add", requireLogin, async (req, res) => {
  const entryId = req.params.entryID;
  const { goalDescription, goalStartDate, goalEndDate } = req.body;

  try {
    const sql = `
      INSERT INTO Goals (entryid, goaldescription, goalstartdate, goalenddate)
      VALUES ($1, $2, $3, $4)
    `;
    await pool.query(sql, [
      entryId,
      goalDescription,
      goalStartDate,
      goalEndDate,
    ]);

    res.redirect(`/entries/${entryId}/goals`);
  } catch (err) {
    console.error("Error adding goal:", err);
    res.redirect(`/entries/${entryId}/goals`);
  }
});

// Edit goal form
app.get("/goals/edit/:goalID", requireLogin, async (req, res) => {
  const goalId = req.params.goalID;

  try {
    const sql = `
      SELECT g.*, e.userid
      FROM Goals g
      JOIN Entries e ON e.entryid = g.entryid
      WHERE g.goalid = $1
    `;
    const result = await pool.query(sql, [goalId]);

    if (result.rows.length === 0) {
      return res.redirect("/entries");
    }

    const goal = result.rows[0];

    if (goal.userid !== req.session.user.id) {
      return res.redirect("/entries");
    }

    res.render("editGoal", {
      user: req.session.user,
      goal: goal,
      error_message: "",
    });
  } catch (err) {
    console.error("Error loading edit goal:", err);
    res.redirect("/entries");
  }
});

// Save edited goal
app.post("/goals/edit/:goalID", requireLogin, async (req, res) => {
  const goalId = req.params.goalID;
  const { goalDescription, goalStartDate, goalEndDate } = req.body;

  try {
    const sql = `
      UPDATE Goals
      SET goaldescription = $1,
          goalstartdate = $2,
          goalenddate = $3
      WHERE goalid = $4
    `;
    await pool.query(sql, [
      goalDescription,
      goalStartDate,
      goalEndDate,
      goalId,
    ]);

    const entryResult = await pool.query(
      "SELECT entryid FROM Goals WHERE goalid = $1",
      [goalId]
    );
    const entryId = entryResult.rows[0].entryid;

    res.redirect(`/entries/${entryId}/goals`);
  } catch (err) {
    console.error("Error updating goal:", err);
    res.redirect("/entries");
  }
});

// Delete goal
app.post("/goals/delete/:goalID", requireLogin, async (req, res) => {
  const goalId = req.params.goalID;

  try {
    const entryResult = await pool.query(
      "SELECT entryid FROM Goals WHERE goalid = $1",
      [goalId]
    );
    if (entryResult.rows.length === 0) {
      return res.redirect("/entries");
    }

    const entryId = entryResult.rows[0].entryid;

    await pool.query("DELETE FROM Goals WHERE goalid = $1", [goalId]);

    res.redirect(`/entries/${entryId}/goals`);
  } catch (err) {
    console.error("Error deleting goal:", err);
    res.redirect("/entries");
  }
});

// ===================== START SERVER =====================
app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
