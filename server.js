import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import { createRequestHandler } from "@react-router/express";

const root = path.dirname(fileURLToPath(import.meta.url));

if (!process.env.DATABASE_URL) {
  console.error(
    "DATABASE_URL is missing. Add it in the Hostinger environment variables, then restart.",
  );
  process.exit(1);
}

execFileSync("npx", ["prisma", "migrate", "deploy"], {
  cwd: root,
  stdio: "inherit",
});

const build = await import("./build/server/index.js");
const app = express();

app.disable("x-powered-by");
app.set("trust proxy", 1);
app.use(
  express.static(path.join(root, "build/client"), {
    immutable: true,
    maxAge: "1y",
  }),
);
app.all("*", createRequestHandler({ build }));

const port = Number(process.env.PORT) || 3000;
app.listen(port, () => {
  console.log(`MAALI survey app listening on ${port}`);
});
