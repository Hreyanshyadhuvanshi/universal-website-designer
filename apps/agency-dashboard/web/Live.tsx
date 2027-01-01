import { useEffect, useState } from "react";
import { api } from "./api";

type Result = "PASS" | "WARNING" | "FAIL";
interface Website {
  id: string;
  businessName: string;
  url?: string;
  hasDatabase: boolean;
  hasServer: boolean;
  copy?: { hours: number; tooOld: boolean };
}
interface Known {
  hasPassword: boolean;
  websites: Website[];
}

const Badge = ({ result }: { result: Result }) => <span className={`result r-${result.toLowerCase()}`}>{result}</span>;
const age = (hours: number) => (hours < 48 ? `${hours} hours ago` : `${Math.round(hours / 24)} days ago`);

function Backup({ website: w, error }: { website: Website; error?: string }) {
  if (!w.hasDatabase) return <>Not needed: this website has no database</>;
  if (!w.hasServer)
    return (
      <>
        <Badge result="WARNING" /> The server is not known here yet. Once, in a terminal: <code>npm run uwe -- server {w.id} --address user@host</code>
      </>
    );
  const last = w.copy ? `newest copy made ${age(w.copy.hours)}` : "no copy on this computer yet";
  return (
    <>
      <Badge result={error ? "FAIL" : !w.copy || w.copy.tooOld ? "WARNING" : "PASS"} /> {error ? `${error} (${last})` : last}
    </>
  );
}

export function Live({ open }: { open: (id: string) => void }) {
  const [known, setKnown] = useState<Known>();
  const [answers, setAnswers] = useState<Record<string, { result: Result; detail: string }>>({});
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const [checked, setChecked] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  const run = async (label: string, task: () => Promise<void>) => {
    setBusy(label);
    setError("");
    await task().catch((e) => setError(e.message));
    setBusy("");
  };
  const check = () =>
    run("check", async () => {
      const { results } = await api("live/check", "POST");
      setAnswers(Object.fromEntries(results.map((r: any) => [r.id, r])));
      setChecked(new Date().toLocaleTimeString());
    });
  const fetchBackups = () =>
    run("backups", async () => {
      const { results, ...now } = await api("live/backups", "POST");
      setErrors(Object.fromEntries(results.map((r: any) => [r.id, r.error])));
      setKnown(now);
    });
  useEffect(() => {
    api<Known>("live")
      .then((now) => {
        setKnown(now);
        if (now.websites.some((w) => w.url)) check();
      })
      .catch((e) => setError(e.message));
  }, []);

  return (
    <section>
      <h1>Live websites</h1>
      {error ? (
        <p className="error" role="alert">
          {error}
        </p>
      ) : null}
      {!known ? error ? null : <p>Loading…</p> : null}
      {known && !known.websites.length ? <p>No website is live yet. Enter the published address in the project after the delivery, and the website appears here.</p> : null}
      {known?.websites.length ? (
        <>
          <div className="buttons">
            <button type="button" className="primary" disabled={!!busy || !known.websites.some((w) => w.url)} onClick={check}>
              {busy === "check" ? "Checking…" : "Check now"}
            </button>
            <button type="button" disabled={!!busy || !known.hasPassword || !known.websites.some((w) => w.hasServer)} onClick={fetchBackups}>
              {busy === "backups" ? "Fetching…" : "Fetch backups now"}
            </button>
            <span role="status">{busy === "backups" ? "A large database can take some minutes." : checked ? `Last checked at ${checked}` : ""}</span>
          </div>
          {known.hasPassword ? null : (
            <p className="warn">
              Choose the password for the backups first, in a terminal: <code>npm run uwe -- backup-password</code>
            </p>
          )}
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  <th>Website</th>
                  <th>Does it answer?</th>
                  <th>Database backup on this computer</th>
                </tr>
              </thead>
              <tbody>
                {known.websites.map((w) => {
                  const answer = answers[w.id];
                  return (
                    <tr key={w.id}>
                      <td>
                        <button type="button" className="link" onClick={() => open(w.id)}>
                          {w.businessName}
                        </button>
                        <br />
                        {w.url ? (
                          <a href={w.url} target="_blank" rel="noreferrer">
                            {w.url}
                          </a>
                        ) : (
                          w.id
                        )}
                      </td>
                      <td>
                        {answer ? (
                          <>
                            <Badge result={answer.result} /> {answer.detail}
                          </>
                        ) : w.url ? (
                          busy === "check" ? "Checking…" : "Not checked"
                        ) : (
                          "No published address entered yet"
                        )}
                      </td>
                      <td>
                        <Backup website={w} error={errors[w.id]} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p>Nothing here runs by itself: a website is checked when this page opens or the button is pressed.</p>
        </>
      ) : null}
    </section>
  );
}
