require('dotenv').config();
const express = require("express");
const session = require("express-session");
let path = require("path");
let bodyParser = require("body-parser");
let app = express();
app.set("view engine", "ejs");
app.use("/css", express.static(path.join(__dirname, "css")));
const port = process.env.PORT || 3000;

app.use(
    session(
        {
    secret: process.env.SESSION_SECRET || 'fallback-secret-key',
    resave: false,
    saveUninitialized: false,
        }
    )
);

const knex = require("knex")({
    client: "pg",
    connection: {
        host : process.env.DB_HOST || "localhost",
        user : process.env.DB_USER || "postgres",
        password : process.env.DB_PASSWORD || "admin",
        database : process.env.DB_NAME || "project3",
        port : process.env.DB_PORT || 5432
    }
});

app.use(express.urlencoded({extended: true}));

app.use((req, res, next) => {
    // Skip authentication for login routes
    if (req.path === '/' || req.path === '/login' || req.path === '/logout' || req.path === '/newUser') {
        //continue with the request path
        return next();
    }
    
    // Check if user is logged in for all other routes
    if (req.session.isLoggedIn) {
        //notice no return because nothing below it
        next(); // User is logged in, continue
    } 
    else {
        res.render("login", { error_message: "Please log in to access this page" });
    }
});

app.get("/", (req, res) => {
    // Check if user is logged in
    if (req.session.isLoggedIn) {        
        res.render("index");
    } 
    else {
        res.render("login", { error_message: "" });
    }
});

app.post("/login", (req, res) => {
    let sName = req.body.username;
    let sPassword = req.body.password;

    knex.select("username", "password")
        .from("users")
        .where("username", sName)
        .andWhere("password", sPassword)
        .then(users => {
            // Check if a user was found with matching username AND password
            if (users.length > 0) {
                req.session.isLoggedIn = true;
                req.session.username = sName;
                res.redirect("/");
            } else {
                // No matching user found
                res.render("login", { error_message: "Invalid login" });
            }
        })
        .catch(err => {
            console.error("Login error:", err);
            res.render("login", { error_message: "Invalid login" });
        });
});

app.get("/newUser", (req, res) => {
    res.render("newUser");
});

app.post("/newUser", (req, res) => {
    const {first_name, username, password} = req.body;
    const newuser = {
        first_name,
        username,
        password
    }
    knex("users")
        .insert(newuser)
        .then(users => {
            res.render("login");
        })
});

app.listen(port, () => {
    console.log("The server is listening");
});