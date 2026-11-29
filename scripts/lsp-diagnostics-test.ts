import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";

const projectRoot = process.argv[2]!;
const vizeBin = process.argv[3]!;
const relFile = process.argv[4]!;

const proc = spawn(vizeBin, ["lsp", "--stdio"], { cwd: projectRoot });

let buffer = Buffer.alloc(0);
let nextId = 1;
const pending = new Map<number, (msg: unknown) => void>();

function send(obj: Record<string, unknown>): void {
  const json = JSON.stringify(obj);
  const header = `Content-Length: ${Buffer.byteLength(json, "utf8")}\r\n\r\n`;
  proc.stdin.write(header + json);
}

function request(method: string, params: unknown): Promise<unknown> {
  const id = nextId++;
  return new Promise((resolve) => {
    pending.set(id, resolve);
    send({ jsonrpc: "2.0", id, method, params });
  });
}

function notify(method: string, params: unknown): void {
  send({ jsonrpc: "2.0", method, params });
}

proc.stdout.on("data", (chunk: Buffer) => {
  buffer = Buffer.concat([buffer, chunk]);
  for (;;) {
    const headerEnd = buffer.indexOf("\r\n\r\n");
    if (headerEnd === -1) break;
    const header = buffer.subarray(0, headerEnd).toString("utf8");
    const match = header.match(/Content-Length: (\d+)/i);
    if (!match) break;
    const length = Number(match[1]);
    const bodyStart = headerEnd + 4;
    if (buffer.length < bodyStart + length) break;
    const body = buffer.subarray(bodyStart, bodyStart + length).toString("utf8");
    buffer = buffer.subarray(bodyStart + length);
    const msg = JSON.parse(body) as { id?: number };
    if (msg.id !== undefined && pending.has(msg.id)) {
      pending.get(msg.id)!(msg);
      pending.delete(msg.id);
    } else {
      console.log("NOTIFICATION", JSON.stringify(msg));
    }
  }
});

proc.stderr.on("data", (d: Buffer) => console.error("STDERR", d.toString()));
proc.on("exit", (code) => console.error("SERVER EXITED", code));

const rootUri = `file://${projectRoot}`;
const filePath = `${projectRoot}/${relFile}`;

const initResult = await request("initialize", {
  processId: process.pid,
  rootUri,
  workspaceFolders: [{ uri: rootUri, name: "app" }],
  capabilities: {
    textDocument: {
      publishDiagnostics: { relatedInformation: true },
      synchronization: { didSave: true },
    },
  },
});
console.log("INIT_RESULT", JSON.stringify(initResult));
notify("initialized", {});

const content = readFileSync(filePath, "utf8");
notify("textDocument/didOpen", {
  textDocument: {
    uri: `file://${filePath}`,
    languageId: "vue",
    version: 1,
    text: content,
  },
});

setTimeout(() => {
  proc.kill();
  process.exit(0);
}, 12000);
