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
      Search by name or phone
      <input type="search" name="q" defaultValue={value} maxLength={100} />
    </label>
    <button type="submit">Search</button>
  </form>
);

interface Found {
  id: number;
  who: string;
  phone: string;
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
  const date = (day: string | number) =>
    dateFormat("en-IN", { dateStyle: "medium", timeZone: typeof day === "string" ? "UTC" : app.config.env.DISPLAY_TIME_ZONE }).format(typeof day === "string" ? Date.parse(day) : day);
  const groups: { label: string; path: string; rows: Found[] }[] = [];
  if (enough)
    for (const { table, who, path, label, day = "created_at", phone = true } of peopleOf(app.modules, request.session!.user.role)) {
      if (byPhone && !phone) continue;
      // Table and columns are fixed in the code of the module, never from a visitor.
      const rows = await app.db.all<Found>(
        `SELECT id, ${who} AS who, ${phone ? "phone" : "''"} AS phone, ${day} AS day, status FROM ${table} WHERE ${byPhone ? DIGITS_ONLY : who} LIKE ? ESCAPE '\\' ORDER BY id DESC LIMIT ?`,
        like,
        SHOWN + 1,
      );
      if (rows.length) groups.push({ label, path, rows });
    }
  return adminPage(app, request, {
    title: "Find a customer",
    main: (
      <>
        <FindForm value={q} />
        {q && !enough ? <p>Type at least 2 letters of the name or 4 digits of the phone number.</p> : null}
        {enough && !groups.length ? <p>Nobody found with this name or phone.</p> : null}
        {groups.map(({ label, path, rows }) => (
          <section key={path}>
            <h2>{label}</h2>
            <div className="scroll inbox">
              <table>
                <thead>
                  <tr>
                    <th scope="col">Name</th>
                    <th scope="col">Phone</th>
                    <th scope="col">Date</th>
                    <th scope="col">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.slice(0, SHOWN).map((r) => (
                    <tr key={r.id}>
                      <td>
                        <a href={`${path}/${r.id}`}>{r.who || `#${r.id}`}</a>
                      </td>
                      <td>{r.phone}</td>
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
