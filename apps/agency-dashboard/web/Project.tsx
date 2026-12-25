import { useCallback, useEffect, useRef, useState } from "react";
import { type ApiError, api } from "./api";
import { Wizard } from "./Wizard";

const TABS = ["Preview", "Details", "Content (JSON)", "Quality", "Delivery", "History"] as const;
const DEVICES = { Desktop: 1280, Tablet: 768, Mobile: 390 } as const;

/** Shows the site at a true device width, scaled down to fit the available space. */
function PreviewFrame({ src, width }: { src: string; width: number }) {
  const box = useRef<HTMLDivElement>(null);
  const [space, setSpace] = useState(width);
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => entry && setSpace(entry.contentRect.width));
    if (box.current) observer.observe(box.current);
    return () => observer.disconnect();
  }, []);
  const scale = Math.min(1, space / width);
  const height = Math.max(480, window.innerHeight * 0.7);
  return (
    <div className="frame">
      <div ref={box}>
        <div style={{ width: width * scale, height, margin: "0 auto", overflow: "hidden" }}>
          <iframe title="Website preview" src={src} style={{ width, height: height / scale, transform: `scale(${scale})` }} sandbox="allow-same-origin allow-popups" />
        </div>
      </div>
    </div>
  );
}

export function Project({ id, registry, open }: { id: string; registry: any; open: (id: string) => void }) {
  const [detail, setDetail] = useState<any>(null);
  const [tab, setTab] = useState<(typeof TABS)[number]>("Preview");
  const [device, setDevice] = useState<keyof typeof DEVICES>("Desktop");
  const [running, setRunning] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [json, setJson] = useState("");
  const [approver, setApprover] = useState("");
  const [frame, setFrame] = useState(0);

  const show = useCallback((d: any) => {
    setDetail(d);
    setJson(d.site ? JSON.stringify(d.site, null, 2) : "");
    setFrame((n) => n + 1);
  }, []);

  useEffect(() => {
    setDetail(null);
    api(`projects/${id}`)
      .then(show)
      .catch((e) => setError(e.message));
  }, [id, show]);

  async function run(label: string, name: string, body: Record<string, unknown> = {}) {
    setRunning(label);
    setError("");
    setNotice("");
    try {
      const result = await api(`projects/${id}/actions/${name}`, "POST", body);
      if (name === "duplicate") return open(result.record.id);
      show(result);
      if (result.exportResult) setNotice(result.exportResult.verified ? "Package created and verified in a clean folder." : "Export verification FAILED. See the Delivery tab report.");
      else setNotice(`${label}: done`);
    } catch (e) {
      const failure = e as ApiError;
      if (failure.conflict && name === "generate" && window.confirm(`${failure.message}\n\nReplace the edited version?`)) return run(label, name, { overwrite: true });
      setError(failure.message);
    } finally {
      setRunning("");
    }
  }

  async function saveJson() {
    setError("");
    try {
      show(await api(`projects/${id}/site`, "PUT", { site: JSON.parse(json) }));
      setNotice("Configuration saved. Run the quality check again.");
    } catch (e) {
      setError((e as Error).message);
    }
  }

  if (!detail) return <p>{error || "Loading…"}</p>;
  const { record, qc } = detail;
  const generated = !!detail.site;
  return (
    <section>
      <header className="project-head">
        <div>
          <h1>{record.businessName}</h1>
          <p>
            {record.id} · {record.customerName} · <span className={`status ${record.status}`}>{record.status}</span>
            {record.archived ? " · archived" : ""}
          </p>
        </div>
        <div className="buttons">
          <button type="button" className="primary" disabled={!!running} onClick={() => run("Generate", "generate")}>
            {generated ? "Regenerate" : "Generate website"}
          </button>
          <button type="button" disabled={!!running || !generated} onClick={() => run("Quality check", "qc")}>
            Run quality check
          </button>
          <button type="button" disabled={!!running} onClick={() => run("Backup", "backup")}>
            Back up
          </button>
          <button type="button" disabled={!!running} onClick={() => run("Duplicate", "duplicate", { customerName: window.prompt("Customer name for the copy", `Copy of ${record.customerName}`) ?? "" })}>
            Duplicate
          </button>
          <button type="button" disabled={!!running} onClick={() => run("Archive", "archive", { archived: !record.archived })}>
            {record.archived ? "Unarchive" : "Archive"}
          </button>
        </div>
      </header>
      {running ? <p className="notice" role="status">{running} is running… (quality check and export take a little while)</p> : null}
      {notice ? <p className="notice" role="status">{notice}</p> : null}
      {error ? <pre className="error" role="alert">{error}</pre> : null}
      {record.generated?.notes.length ? (
        <details className="notes">
          <summary>{record.generated.notes.length} generation notes</summary>
          <ul>
            {record.generated.notes.map((n: string) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
        </details>
      ) : null}
      <nav className="tabs">
        {TABS.map((t) => (
          <button type="button" key={t} aria-current={tab === t} onClick={() => setTab(t)}>
            {t}
          </button>
        ))}
      </nav>

      {tab === "Preview" ? (
        generated ? (
          <>
            <div className="buttons">
              {(Object.keys(DEVICES) as (keyof typeof DEVICES)[]).map((d) => (
                <button type="button" key={d} aria-pressed={device === d} onClick={() => setDevice(d)}>
                  {d}
                </button>
              ))}
              <button type="button" onClick={() => run("Rebuild preview", "preview")}>Rebuild</button>
              <a href={`/preview/${id}/`} target="_blank" rel="noreferrer">
                Open in new tab
              </a>
            </div>
            <PreviewFrame key={frame} src={`/preview/${id}/`} width={DEVICES[device]} />
          </>
        ) : (
          <p>Generate the website to see a preview.</p>
        )
      ) : null}

      {tab === "Details" ? (
        <Wizard
          key={record.updatedAt}
          registry={registry}
          initial={detail.input}
          projectId={id}
          onSaved={(d) => {
            show(d);
            setNotice("Details saved. Press Regenerate to apply them to the website.");
          }}
        />
      ) : null}

      {tab === "Content (JSON)" ? (
        <>
          <p className="hint">Direct editing of the website configuration. Invalid changes are refused and every save keeps the previous version. A visual editor is planned for Phase 4.</p>
          <textarea className="json" spellCheck={false} value={json} onChange={(e) => setJson(e.target.value)} aria-label="Website configuration" />
          <button type="button" className="primary" disabled={!generated || !!running} onClick={saveJson}>
            Save configuration
          </button>
        </>
      ) : null}

      {tab === "Quality" ? (
        qc ? (
          <>
            <p>
              <strong>{qc.deliveryReady ? "Automated checks passed" : "Not ready for delivery"}</strong>
              {detail.qcCurrent ? "" : " — the website changed after this report; run it again."} ({(qc.durationMs / 1000).toFixed(1)} s)
            </p>
            {qc.needed?.length ? (
              <>
                <h2>Ask the customer for</h2>
                <ul>
                  {qc.needed.map((n: { item: string; pages: string[] }) => (
                    <li key={n.item}>
                      {n.item} <small>({n.pages.join(", ")})</small>
                    </li>
                  ))}
                </ul>
              </>
            ) : null}
            <table>
              <thead>
                <tr>
                  <th>Result</th>
                  <th>Check</th>
                  <th>Detail</th>
                </tr>
              </thead>
              <tbody>
                {qc.checks.map((c: any) => (
                  <tr key={c.name}>
                    <td>
                      <span className={`result r-${c.result.replace(/ /g, "-").toLowerCase()}`}>{c.result}</span>
                    </td>
                    <td>{c.name}</td>
                    <td>{c.detail}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="shots">
              {qc.screenshots.filter((s: string) => /-home\.png$/.test(s)).map((s: string) => (
                <a key={s} href={`/qc/${id}/${s}`} target="_blank" rel="noreferrer">
                  <img src={`/qc/${id}/${s}`} alt={s} />
                  <small>{s}</small>
                </a>
              ))}
            </div>
          </>
        ) : (
          <p>No quality report yet.</p>
        )
      ) : null}

      {tab === "Delivery" ? (
        <>
          <h2>Final approval</h2>
          {detail.approved ? (
            <p>
              Approved by <strong>{record.approval.by}</strong> on {record.approval.at.slice(0, 10)}.
            </p>
          ) : (
            <div className="buttons">
              <input placeholder="Your name" value={approver} onChange={(e) => setApprover(e.target.value)} aria-label="Approver name" />
              <button type="button" disabled={!approver.trim() || !!running} onClick={() => run("Approval", "approve", { by: approver })}>
                I checked the website — approve
              </button>
            </div>
          )}
          <h2>Export</h2>
          <div className="buttons">
            <button type="button" disabled={!!running || !detail.qcCurrent} onClick={() => run("Draft export", "export", { draft: true })}>
              Export draft ZIP
            </button>
            <button type="button" className="primary" disabled={!!running || !detail.approved} onClick={() => run("Delivery export", "export")}>
              Create delivery ZIP
            </button>
          </div>
          <table>
            <thead>
              <tr>
                <th>Package</th>
                <th>Verified</th>
                <th>Time</th>
              </tr>
            </thead>
            <tbody>
              {[...record.exports].reverse().map((e: any) => (
                <tr key={e.at}>
                  <td>
                    <a href={`/download/${e.file}`}>{e.file.split("/").pop()}</a>
                    {!e.draft && e.verified && !detail.currentDeliveries.includes(e.file) ? <strong> — old, do not send</strong> : null}
                  </td>
                  <td>{e.verified ? "yes" : "NO"}</td>
                  <td>{(e.durationMs / 1000).toFixed(1)} s</td>
                </tr>
              ))}
            </tbody>
          </table>
          <h2>After delivery</h2>
          <div className="buttons">
            <button type="button" disabled={!!running || !detail.currentDeliveries.length} onClick={() => run("Mark delivered", "delivery", { delivered: true })}>
              Mark as delivered
            </button>
            <button type="button"
              disabled={!!running || !detail.currentDeliveries.length}
              onClick={() => {
                const url = window.prompt("Published website address");
                if (url) run("Mark published", "delivery", { publishedUrl: url });
              }}
            >
              Record published address
            </button>
          </div>
        </>
      ) : null}

      {tab === "History" ? (
        <>
          <h2>Website versions</h2>
          <ul className="rows">
            {detail.versions.map((v: string) => (
              <li key={v}>
                {v} <button type="button" onClick={() => run("Restore version", "restore-version", { name: v })}>Restore</button>
              </li>
            ))}
          </ul>
          <h2>Backups</h2>
          <ul className="rows">
            {detail.backups.map((b: string) => (
              <li key={b}>
                {b}{" "}
                <button type="button" onClick={() => window.confirm("Restore this backup? The current state is backed up first.") && run("Restore backup", "restore-backup", { name: b })}>Restore</button>
              </li>
            ))}
          </ul>
          <h2>Activity</h2>
          <pre>{detail.log.join("\n")}</pre>
        </>
      ) : null}
    </section>
  );
}
