/**
 * A small mail sender (SMTP) for short plain-text messages to one person, using only Node.
 * The connection is encrypted and the server's certificate is checked, except for a mail
 * program on this computer.
 */
import { randomBytes } from "node:crypto";
import { connect as openPlain, isIP, type Socket } from "node:net";
import { connect as openSecure } from "node:tls";

export interface MailServer {
  host: string;
  port: number;
  security: "starttls" | "tls" | "none";
  user: string;
  password: string;
  from: string;
}

export interface Mail {
  to: string;
  fromName: string;
  subject: string;
  text: string;
}

export class SendError extends Error {
  constructor(
    message: string,
    /** True when trying again cannot help */
    readonly permanent = false,
  ) {
    super(message);
  }
}

const TIMEOUT_MS = 20_000;
/** One address, in plain characters, with nothing that could add a second one or a header */
const ADDRESS = /^[!#-'*+\-/-9=?A-Z^-~.]+@[A-Za-z0-9.-]+\.[A-Za-z0-9-]+$/;

/** Text in a header, whatever its language (RFC 2047) */
function encoded(text: string): string {
  const words: string[] = [""];
  for (const character of text.replace(/\s+/g, " ").trim()) {
    if (Buffer.byteLength(words.at(-1) + character) > 45) words.push("");
    words[words.length - 1] += character;
  }
  return words.map((w) => `=?UTF-8?B?${Buffer.from(w).toString("base64")}?=`).join("\r\n ");
}

export function composeMail(from: string, mail: Mail, now = Date.now()): string {
  const domain = from.slice(from.lastIndexOf("@") + 1);
  const headers = [
    `From: ${encoded(mail.fromName)} <${from}>`,
    `To: <${mail.to}>`,
    `Subject: ${encoded(mail.subject)}`,
    `Date: ${new Date(now).toUTCString().replace("GMT", "+0000")}`,
    `Message-ID: <${randomBytes(16).toString("hex")}@${domain}>`,
    "MIME-Version: 1.0",
    "Content-Type: text/plain; charset=utf-8",
    "Content-Transfer-Encoding: base64",
    "Auto-Submitted: auto-generated",
  ];
  // Encoded lines never begin with a dot, so nothing in the text can end the message early.
  const body = Buffer.from(mail.text.replace(/\r?\n/g, "\r\n")).toString("base64").replace(/.{1,76}/g, "$&\r\n");
  return `${headers.join("\r\n")}\r\n\r\n${body}`;
}

interface Reply {
  code: number;
  text: string;
}

function listen(socket: Socket) {
  let text = "";
  const ready: Reply[] = [];
  let failure: Error | undefined;
  let wake = () => {};
  const read = (chunk: Buffer) => {
    text += chunk.toString("utf8");
    if (text.length > 64_000) failure = new Error("the mail server sent too much");
    for (let match = /^(?:\d{3}-[^\n]*\n)*(\d{3})(?: [^\n]*)?\n/.exec(text); match; match = /^(?:\d{3}-[^\n]*\n)*(\d{3})(?: [^\n]*)?\n/.exec(text)) {
      ready.push({ code: Number(match[1]), text: match[0] });
      text = text.slice(match[0].length);
    }
    wake();
  };
  const end = (error?: Error) => {
    failure ??= error ?? new Error("the mail server closed the connection");
    wake();
  };
  socket.on("data", read);
  socket.on("error", end);
  socket.on("close", () => end());
  return {
    async next(): Promise<Reply> {
      while (!ready.length) {
        if (failure) throw failure;
        await new Promise<void>((done) => {
          wake = done;
        });
      }
      return ready.shift() as Reply;
    },
    unread: () => ready.length > 0 || text.length > 0,
    stop: () => socket.off("data", read),
  };
}

export async function sendMail(server: MailServer, mail: Mail, now = Date.now()): Promise<void> {
  if (!ADDRESS.test(mail.to)) throw new SendError("this email address cannot be written to", true);
  if (!ADDRESS.test(server.from)) throw new SendError("MAIL_FROM is not a plain email address");
  const name = isIP(server.host) ? undefined : server.host;
  let socket: Socket = server.security === "tls" ? openSecure({ host: server.host, port: server.port, servername: name }) : openPlain({ host: server.host, port: server.port });
  const sockets = [socket];
  const timer = setTimeout(() => {
    for (const s of sockets) s.destroy(new Error("the mail server did not answer in time"));
  }, TIMEOUT_MS);
  try {
    let replies = listen(socket);
    /** `final`: a refusal here is about this message, so it is not tried again. */
    const expect = async (step: string, codes: number[], final = false) => {
      const reply = await replies.next();
      if (codes.includes(reply.code)) return reply;
      throw new SendError(`the mail server refused ${step}: ${reply.text.replace(/\s+/g, " ").trim().slice(0, 200)}`, final && reply.code >= 500);
    };
    const say = (line: string, step: string, codes: number[], final = false) => {
      socket.write(`${line}\r\n`);
      return expect(step, codes, final);
    };
    const greet = `EHLO ${server.from.slice(server.from.lastIndexOf("@") + 1)}`;

    await expect("the connection", [220]);
    let features = (await say(greet, "the greeting", [250])).text;
    if (server.security === "starttls") {
      await say("STARTTLS", "encryption", [220]);
      // Anything already waiting was sent without encryption and must not be believed.
      if (replies.unread()) throw new SendError("the mail server sent unexpected data before encryption");
      replies.stop();
      socket = openSecure({ socket, servername: name, host: server.host });
      sockets.push(socket);
      replies = listen(socket);
      features = (await say(greet, "the greeting", [250])).text;
    }
    if (server.user) {
      const base64 = (value: string) => Buffer.from(value).toString("base64");
      const methods = /^250[ -]AUTH[ =]([^\r\n]*)/im.exec(features)?.[1]?.toUpperCase() ?? "";
      if (methods.includes("PLAIN")) await say(`AUTH PLAIN ${base64(`\0${server.user}\0${server.password}`)}`, "the sign-in", [235]);
      else if (methods.includes("LOGIN")) {
        await say("AUTH LOGIN", "the sign-in", [334]);
        await say(base64(server.user), "the sign-in", [334]);
        await say(base64(server.password), "the sign-in", [235]);
      } else throw new SendError("the mail server offers no sign-in method this website supports");
    }
    await say(`MAIL FROM:<${server.from}>`, "the sender", [250]);
    await say(`RCPT TO:<${mail.to}>`, "the recipient", [250, 251], true);
    await say("DATA", "the message", [354]);
    await say(`${composeMail(server.from, mail, now)}.`, "the message", [250], true);
    socket.write("QUIT\r\n");
  } catch (error) {
    throw error instanceof SendError ? error : new SendError(`email could not be sent: ${(error as Error).message}`);
  } finally {
    clearTimeout(timer);
    for (const s of sockets.reverse()) s.end();
    setTimeout(() => {
      for (const s of sockets) s.destroy();
    }, 1000).unref();
  }
}
