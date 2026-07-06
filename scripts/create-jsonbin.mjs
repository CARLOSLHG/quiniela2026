import fs from "node:fs/promises";

const apiKey = process.env.JSONBIN_MASTER_KEY || process.env.JSONBIN_ACCESS_KEY;
const headerName = process.env.JSONBIN_MASTER_KEY ? "X-Master-Key" : "X-Access-Key";

if (!apiKey) {
  console.error("Define JSONBIN_MASTER_KEY o JSONBIN_ACCESS_KEY antes de ejecutar.");
  process.exit(1);
}

const seed = JSON.parse(await fs.readFile("jsonbin.seed.json", "utf8"));

const response = await fetch("https://api.jsonbin.io/v3/b", {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    [headerName]: apiKey,
    "X-Bin-Name": "quiniela2026",
    "X-Bin-Private": "true",
  },
  body: JSON.stringify(seed),
});

const payload = await response.json().catch(() => ({}));

if (!response.ok) {
  console.error(payload.message || `JSONBin respondio ${response.status}`);
  process.exit(1);
}

console.log("Bin creado correctamente.");
console.log(`VITE_JSONBIN_BIN_ID=${payload.metadata.id}`);
console.log("Guarda este id en GitHub Secrets y en tu .env local.");
