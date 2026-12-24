"use strict";
const { check, eq, done } = require("./check.js").suite();
const { stamp } = require("../tools/stamp.js");
const html = require("fs").readFileSync(require("path").join(__dirname, "../index.html"), "utf8");

check("index.html asks for the newest files (if not, run: npm run stamp)", stamp(html) === html);
eq("all six of them", (html.match(/\?v=[0-9a-f]{8}"/g) || []).length, 6);
done();
