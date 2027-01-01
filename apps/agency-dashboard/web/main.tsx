import { StrictMode, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { api } from "./api";
import { Live } from "./Live";
import { Project } from "./Project";
import "./style.css";
import { Wizard } from "./Wizard";

const PAGES = [
  ["overview", "Overview"],
  ["new", "Create New Website"],
  ["projects", "Customer Projects"],
  ["live", "Live websites"],
  ["industries", "Industry Library"],
  ["templates", "Template Library"],
  ["components", "Component Library"],
  ["modules", "Functional Modules"],
  ["roadmap", "Not built yet"],
] as const;

const NOT_BUILT = [
  ["Customer admin panel, database, content management", 3],
  ["Visual website editor (drag and drop)", 4],
  ["Quotations and invoices (GST), coupons and courier booking for the online store", 6],
  ["AI website generator", 7],
  ["Deployment centre", 8],
  ["Agency business management, upgrades, analytics", 10],
] as const;

const seconds = (ms: number | null) => (ms === null ? "—" : `${(ms / 1000).toFixed(1)} s`);

function Overview({ projects, open }: { projects: any[]; open: (id: string) => void }) {
  const [metrics, setMetrics] = useState<any>(null);
  useEffect(() => {
    api("overview").then((r) => setMetrics(r.metrics));
  }, []);
  if (!metrics) return <p>Loading…</p>;
  const cards: [string, string | number][] = [
    ["Customer projects", metrics.total],
    ["Completed websites", metrics.completed],
    ["Under development", metrics.underDevelopment],
    ["Delivered", metrics.delivered],
    ["Published", metrics.published],
    ["Waiting for approval", metrics.pendingApproval],
    ["Failed quality checks", metrics.failedQc],
    ["Average generation", seconds(metrics.averageGenerationMs)],
    ["Average quality check", seconds(metrics.averageQcMs)],
    ["Average export", seconds(metrics.averageExportMs)],
    ["Paid service costs", "₹0 (none used)"],
  ];
  return (
    <section>
      <h1>Overview</h1>
      <div className="cards">
        {cards.map(([label, value]) => (
          <div className="stat" key={label}>
            <strong>{value}</strong>
            <span>{label}</span>
          </div>
        ))}
      </div>
      <h2>Recently changed</h2>
      <ProjectTable projects={[...projects].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 5)} open={open} />
    </section>
  );
}

function ProjectTable({ projects, open }: { projects: any[]; open: (id: string) => void }) {
  if (!projects.length) return <p>No projects here yet.</p>;
  return (
    <table>
      <thead>
        <tr>
          <th>Project</th>
          <th>Business</th>
          <th>Customer</th>
          <th>Category</th>
          <th>Status</th>
          <th>Updated</th>
        </tr>
      </thead>
      <tbody>
        {projects.map((p) => (
          <tr key={p.id}>
            <td>
              <button type="button" className="link" onClick={() => open(p.id)}>
                {p.id}
              </button>
            </td>
            <td>{p.businessName}</td>
            <td>{p.customerName}</td>
            <td>{p.industryId}</td>
            <td>
              <span className={`status ${p.status}`}>{p.status}</span>
            </td>
            <td>{p.updatedAt.slice(0, 10)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Projects({ projects, open }: { projects: any[]; open: (id: string) => void }) {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [sort, setSort] = useState("updatedAt");
  const [archived, setArchived] = useState(false);
  const list = projects
    .filter((p) => p.archived === archived && (!status || p.status === status) && `${p.id} ${p.businessName} ${p.customerName} ${p.industryId}`.toLowerCase().includes(query.toLowerCase()))
    .sort((a, b) => (sort === "updatedAt" ? b.updatedAt.localeCompare(a.updatedAt) : String(a[sort]).localeCompare(String(b[sort]))));
  return (
    <section>
      <h1>Customer Projects</h1>
      <div className="buttons">
        <input type="search" placeholder="Search" aria-label="Search projects" value={query} onChange={(e) => setQuery(e.target.value)} />
        <select aria-label="Filter by status" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All statuses</option>
          {["draft", "generated", "qc-failed", "qc-passed", "approved", "exported", "delivered", "published"].map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        <select aria-label="Sort by" value={sort} onChange={(e) => setSort(e.target.value)}>
          <option value="updatedAt">Newest change</option>
          <option value="businessName">Business name</option>
          <option value="id">Project id</option>
        </select>
        <label className="check">
          <input type="checkbox" checked={archived} onChange={(e) => setArchived(e.target.checked)} /> Archived
        </label>
      </div>
      <ProjectTable projects={list} open={open} />
    </section>
  );
}

function Library({ page, registry }: { page: string; registry: any }) {
  if (page === "templates") {
    return (
      <section>
        <h1>Template Library ({registry.templates.length})</h1>
        <div className="templates">
          {registry.templates.map((t: any) => (
            <article className="template" key={t.id}>
              {t.preview ? <img src={t.preview} alt={`${t.name} preview`} loading="lazy" /> : <span className="noimg" />}
              <strong>
                {t.name} <small>v{t.version}</small>
              </strong>
              <small>{t.description}</small>
              <small>{t.components.length} component layouts · {t.pages.length} pages</small>
            </article>
          ))}
        </div>
      </section>
    );
  }
  const rows: [string, string[], string[][]] =
    page === "industries"
      ? [`Industry Library (${registry.industries.length})`, ["Category", "Industry", "Recommended template", "Review needed"], registry.industries.map((i: any) => [i.category, i.name, i.templates[0], i.complianceNotes.length ? "yes" : ""])]
      : page === "components"
        ? [`Component Library (${registry.components.length} sections)`, ["Section", "Layouts", "Version", "Purpose"], registry.components.map((c: any) => [c.type, c.variants.join(", "), c.version, c.description])]
        : [`Functional Modules (${registry.modules.filter((m: any) => m.status === "available").length} available of ${registry.modules.length})`, ["Module", "Status", "Phase", "Depends on"], registry.modules.map((m: any) => [m.name, m.status, String(m.phase), m.dependencies.join(", ")])];
  return (
    <section>
      <h1>{rows[0]}</h1>
      <table>
        <thead>
          <tr>
            {rows[1].map((h) => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows[2].map((r) => (
            <tr key={r.join("|")}>
              {r.map((c, i) => (
                <td key={i}>{c}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function App() {
  const [route, setRoute] = useState(() => location.hash.slice(1) || "overview");
  const [registry, setRegistry] = useState<any>(null);
  const [projects, setProjects] = useState<any[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    const change = () => setRoute(location.hash.slice(1) || "overview");
    addEventListener("hashchange", change);
    return () => removeEventListener("hashchange", change);
  }, []);
  useEffect(() => {
    api("registry")
      .then(setRegistry)
      .catch((e) => setError(e.message));
  }, []);
  useEffect(() => {
    if (route)
      api("projects")
        .then((r) => setProjects(r.projects))
        .catch((e) => setError(e.message));
  }, [route]);

  const open = (id: string) => {
    location.hash = id;
  };
  let body = <p>{error || "Loading…"}</p>;
  if (registry) {
    if (route.startsWith("CLIENT-")) body = <Project key={route} id={route} registry={registry} open={open} />;
    else if (route === "new")
      body = (
        <section>
          <h1>Create New Website</h1>
          <Wizard registry={registry} onSaved={(d) => open(d.record.id)} />
        </section>
      );
    else if (route === "projects") body = <Projects projects={projects} open={open} />;
    else if (route === "live") body = <Live open={open} />;
    else if (["industries", "templates", "components", "modules"].includes(route)) body = <Library page={route} registry={registry} />;
    else if (route === "roadmap")
      body = (
        <section>
          <h1>Not built yet</h1>
          <p>These parts are planned. They are listed so nothing looks finished when it is not.</p>
          <ul>
            {NOT_BUILT.map(([name, phase]) => (
              <li key={name}>
                {name} — Phase {phase}
              </li>
            ))}
          </ul>
        </section>
      );
    else body = <Overview projects={projects} open={open} />;
  }
  return (
    <div className="shell">
      <nav className="side" aria-label="Dashboard">
        <p className="logo">Website Engine</p>
        {PAGES.map(([key, label]) => (
          <a key={key} href={`#${key}`} aria-current={route === key ? "page" : undefined}>
            {label}
          </a>
        ))}
        <p className="private">Private · this computer only</p>
      </nav>
      <main>{body}</main>
    </div>
  );
}

createRoot(document.getElementById("root") as HTMLElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
