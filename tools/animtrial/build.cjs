process.chdir(__dirname);
const fs = require("fs"),
  read = (x) => fs.readFileSync(x, "utf8"),
  b = require("./brand/config.json"),
  old = read("../stop-review/GASP-Stop-Review.html");
const parts = old.slice(
  old.indexOf('<script id="engine">'),
  old.indexOf("</script>", old.indexOf('<script id="sample"')) + 9,
);
fs.writeFileSync(
  "AnimTrial.html",
  `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="Content-Security-Policy" content="worker-src blob:; default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'"><title>${b.name} · v0.5.0-beta.1</title><style>${read("src/style.css")}</style><body><main></main>${parts}
<script>const brand=${JSON.stringify(b)},logo=\`${read("brand/" + b.mark + ".svg")}\`;
${read("src/Recorder.js")}
${read("src/TrialCore.js")}
const core=createTrialCore(parseTrials);
const syntheticHashes=${JSON.stringify(
    [1, 2].map((i) =>
      require("crypto")
        .createHash("sha256")
        .update(fs.readFileSync("fixtures/T000" + i + ".json"))
        .digest("hex"),
    ),
  )};
${read("src/app.js")}
</script><!--
${read("../../LICENSE")}
--></body></html>`,
);
