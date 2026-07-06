const binId = process.env.VITE_JSONBIN_BIN_ID || process.env.JSONBIN_BIN_ID;
const accessKey = process.env.VITE_JSONBIN_ACCESS_KEY || process.env.JSONBIN_ACCESS_KEY;

if (!binId || !accessKey) {
  console.error("Define VITE_JSONBIN_BIN_ID y VITE_JSONBIN_ACCESS_KEY antes de ejecutar.");
  process.exit(1);
}

const apiRoot = `https://api.jsonbin.io/v3/b/${binId}`;

const readResponse = await fetch(`${apiRoot}/latest`, {
  headers: { "X-Access-Key": accessKey },
});

const readPayload = await readResponse.json().catch(() => ({}));

if (!readResponse.ok) {
  console.error(readPayload.message || `Lectura fallo con ${readResponse.status}`);
  process.exit(1);
}

const record = readPayload.record ?? readPayload;
const nextRecord = {
  ...record,
  connectionTest: {
    ok: true,
    checkedAt: new Date().toISOString(),
  },
};

const writeResponse = await fetch(apiRoot, {
  method: "PUT",
  headers: {
    "Content-Type": "application/json",
    "X-Access-Key": accessKey,
    "X-Bin-Versioning": "true",
  },
  body: JSON.stringify(nextRecord),
});

const writePayload = await writeResponse.json().catch(() => ({}));

if (!writeResponse.ok) {
  console.error(writePayload.message || `Escritura fallo con ${writeResponse.status}`);
  process.exit(1);
}

console.log("Conexion JSONBin correcta: lectura y escritura funcionando.");
