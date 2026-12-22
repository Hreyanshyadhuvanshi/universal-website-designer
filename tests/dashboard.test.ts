import { request } from "node:http";
import { createDashboard } from "../apps/agency-dashboard/server/app";
import { afterAll, beforeAll, expect, it } from "vitest";
import { minimalInput, tempData } from "./helpers";

let data: ReturnType<typeof tempData>;
const server = createDashboard();
let port = 0;

beforeAll(async () => {
  data = tempData();
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  port = (server.address() as { port: number }).port;
});
afterAll(() => {
  server.close();
  data.cleanup();
});

function call(path: string, options: { method?: string; headers?: Record<string, string>; body?: unknown } = {}): Promise<{ status: number; body: string }> {
  return new Promise((done, fail) => {
    const req = request({ host: "127.0.0.1", port, path, method: options.method ?? "GET", headers: options.headers }, (res) => {
      let body = "";
      res.on("data", (d) => (body += d));
      res.on("end", () => done({ status: res.statusCode ?? 0, body }));
    });
    req.on("error", fail);
    req.end(options.body === undefined ? undefined : JSON.stringify(options.body));
  });
}

const post = (headers: Record<string, string>) => call("/api/projects", { method: "POST", headers, body: { input: minimalInput } });

it("refuses forged requests", async () => {
  expect((await post({})).status).toBe(403);
  expect((await post({ "x-uwe-dashboard": "1", origin: "https://evil.example" })).status).toBe(403);
  expect((await call("/api/projects", { headers: { host: "evil.example" } })).status).toBe(403);
});

it("creates a project for the real dashboard", async () => {
  const created = await post({ "x-uwe-dashboard": "1", origin: `http://127.0.0.1:${port}` });
  expect(created.status).toBe(201);
  expect(JSON.parse(created.body).record.id).toBe("CLIENT-0001");
});

it("does not serve files outside its folders", async () => {
  for (const path of ["/preview/CLIENT-0001/..%2f..%2fproject.json", "/preview/CLIENT-0001/%2e%2e/%2e%2e/project.json", "/download/CLIENT-0001/..%2f..%2fx.zip"]) {
    const result = await call(path);
    expect(result.status, path).toBeGreaterThanOrEqual(400);
    expect(result.body).not.toContain("customerName");
  }
});

it("accepts only a plain project id, so one project's address cannot reach another", async () => {
  for (const id of ["CLIENT-0001%2f..%2fCLIENT-0002", "..%2fCLIENT-0001", "CLIENT-0001x", "CLIENT-1", "%2e%2e"]) {
    const result = await call(`/api/projects/${id}`);
    expect(result.status, id).toBeGreaterThanOrEqual(400);
    expect(result.body).not.toContain("customerName");
  }
});
