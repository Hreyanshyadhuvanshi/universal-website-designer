/** One search for a person in everything the website keeps: a customer calls, and staff see their bookings, orders and enquiries. */
import { dateFormat } from "../../../formats";
import type { AppContext } from "../../app";
import { peopleOf } from "../../contract";
import type { AppRequest, AppResponse } from "../../http";
import { adminPage } from "../../views";

/** Newest first, for each kind of record */
const SHOWN = 20;
const FEWEST = { letters: 2, digits: 4 };
// What a phone number may hold besides digits (phoneSchema)
const DIGITS_ONLY = "replace(replace(replace(replace(replace(phone, ' ', ''), '-', ''), '(', ''), ')', ''), '+', '')";

export const FindForm = ({ value = "" }: { value?: string }) => (
  <form method="get" action="/admin/find" className="actions">
    <label>
      Search by name, phone or email
      <input type="search" name="q" defaultValue={value} maxLength={100} />
    </label>
    <button type="submit">Search</button>
  </form>
);

interface Found {
  id: number;
  who: string;
  phone: string;
  email: string;
  number: string | null;
  day: string | number;
  status: string;
}

export async function findPage(request: AppRequest, app: AppContext): Promise<AppResponse> {
  const q = (request.query.get("q") ?? "").trim().slice(0, 100);
  const digits = q.replace(/\D/g, "");
  // The last ten digits, so that a number is found with and without its country code.
  const byPhone = /^[\d\s()+-]+$/.test(q);
  const enough = byPhone ? digits.length >= FEWEST.digits : q.length >= FEWEST.letters;
  const like = byPhone ? `%${digits.slice(-10)}%` : `%${q.replace(/[\\%_]/g, "\\$&")}%`;
  // "#12", "12" and "0012" are all number 12.
  const short = q.replace(/^#?0*(?=\d+$)/, "");
  const sources = peopleOf(app.modules, request.session!.user.role);
  const numbered = sources.filter((s) => s.number).map((s) => s.label);
  const date = (day: string | number) =>
    dateFormat("en-IN", { dateStyle: "medium", timeZone: typeof day === "string" ? "UTC" : app.config.env.DISPLAY_TIME_ZONE }).format(typeof day === "string" ? Date.parse(day) : day);
  const groups: { label: string; path: string; rows: Found[] }[] = [];
  if (q)
    for (const { table, who, path, label, day = "created_at", phone = true, email = "email", number, shortNumber } of sources) {
      const wanted: [string, string][] = [];
      if (enough) for (const column of byPhone ? [phone && DIGITS_ONLY] : [who, email]) if (column) wanted.push([`${column} LIKE ? ESCAPE '\\'`, like]);
      if (number) wanted.push([`${number} = ? COLLATE NOCASE`, q], [`CAST(${shortNumber} AS TEXT) = ?`, short]);
      if (!wanted.length) continue;
      // Table and columns are fixed in the code of the module, never from a visitor.
      const rows = await app.db.all<Found>(
        `SELECT id, ${who} AS who, ${phone ? "phone" : "''"} AS phone, ${email || "''"} AS email, ${number ?? "NULL"} AS number, ${day} AS day, status FROM ${table} WHERE ${wanted.map(([sql]) => sql).join(" OR ")} ORDER BY id DESC LIMIT ?`,
        ...wanted.map(([, value]) => value),
        SHOWN + 1,
      );
      if (rows.length) groups.push({ label, path, rows });
    }
  return adminPage(app, request, {
    title: "Find a customer",
    main: (
      <>
        <FindForm value={q} />
        {numbered.length ? (
          <p className="hint">
            <span>Also found by their number:</span>{" "}
            {numbered.map((label, i) => (
              <span key={label}>
                {i ? ", " : ""}
                <span>{label}</span>
              </span>
            ))}
          </p>
        ) : null}
        {q && !enough && !groups.length ? <p>Type at least 2 letters of the name or email, or 4 digits of the phone number.</p> : null}
        {enough && !groups.length ? <p>Nothing found for this search.</p> : null}
        {groups.map(({ label, path, rows }) => (
          <section key={path}>
            <h2>{label}</h2>
            <div className="scroll inbox">
              <table>
                <thead>
                  <tr>
                    <th scope="col">Name</th>
                    <th scope="col">Phone</th>
                    <th scope="col">Email</th>
                    <th scope="col">Date</th>
                    <th scope="col">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.slice(0, SHOWN).map((r) => (
                    <tr key={r.id}>
                      <td>
                        <a href={`${path}/${r.id}`}>{r.who || `#${r.id}`}</a>
                        {r.number ? <small> {r.number}</small> : null}
                      </td>
                      <td>{r.phone}</td>
                      <td>{r.email}</td>
                      <td>{r.day ? date(r.day) : ""}</td>
                      <td>{r.status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {rows.length > SHOWN ? <p className="hint">There are more; only the newest 20 are shown.</p> : null}
          </section>
        ))}
      </>
    ),
  });
}
