/** A stand-in mail server on this computer: it records what is sent and nothing leaves the computer. */
import { type AddressInfo, createServer as createTcp } from "node:net";

export interface Mail {
  to: string;
  subject: string;
  text: string;
}

export async function fakeMail() {
  const mails: Mail[] = [];
  const signIns: string[] = [];
  const state = { recipient: "250 fine" };
  const server = createTcp((socket) => {
    let text = "";
    let to = "";
    let data = false;
    socket.on("error", () => {});
    socket.write("220 stand-in\r\n");
    socket.on("data", (chunk) => {
      text += chunk.toString("utf8");
      for (;;) {
        if (data) {
          const end = text.indexOf("\r\n.\r\n");
          if (end < 0) return;
          const [head = "", body = ""] = text.slice(0, end).split("\r\n\r\n");
          const subject = [...(/^Subject: ((?:.*)(?:\r\n .*)*)/m.exec(head)?.[1] ?? "").matchAll(/=\?UTF-8\?B\?([^?]*)\?=/g)].map((m) => Buffer.from(m[1] as string, "base64"));
          mails.push({ to, subject: Buffer.concat(subject).toString("utf8"), text: Buffer.from(body, "base64").toString("utf8") });
          text = text.slice(end + 5);
          data = false;
          socket.write("250 accepted\r\n");
          continue;
        }
        const end = text.indexOf("\r\n");
        if (end < 0) return;
        const line = text.slice(0, end);
        text = text.slice(end + 2);
        if (line.startsWith("EHLO")) socket.write("250-stand-in\r\n250 AUTH PLAIN LOGIN\r\n");
        else if (line.startsWith("AUTH PLAIN ")) {
          signIns.push(Buffer.from(line.slice(11), "base64").toString("utf8"));
          socket.write("235 signed in\r\n");
        } else if (line.startsWith("MAIL FROM")) socket.write("250 fine\r\n");
        else if (line.startsWith("RCPT TO")) {
          to = line.slice(line.indexOf("<") + 1, line.indexOf(">"));
          socket.write(`${state.recipient}\r\n`);
        } else if (line === "DATA") {
          data = true;
          socket.write("354 go on\r\n");
        } else if (line === "QUIT") socket.end("221 bye\r\n");
        else socket.write("500 unknown\r\n");
      }
    });
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  return { mails, signIns, state, port: (server.address() as AddressInfo).port, close: () => new Promise((done) => server.close(done)) };
}
