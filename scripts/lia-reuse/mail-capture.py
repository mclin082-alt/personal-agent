"""Local-only synthetic SMTP capture; never forwards mail or logs its content."""

import asyncio
import json
from email import policy
from email.parser import BytesParser

MESSAGES = []


async def smtp(reader, writer):
    writer.write(b"220 local synthetic mail sink\r\n")
    await writer.drain()
    recipient = ""
    while line := await reader.readline():
        command = line.decode(errors="replace").strip()
        verb = command.split(" ", 1)[0].upper()
        if verb in ("EHLO", "HELO"):
            writer.write(b"250-local\r\n250 8BITMIME\r\n")
        elif verb == "RCPT":
            recipient = command.split(":", 1)[-1].strip().strip("<>")
            writer.write(b"250 OK\r\n" if recipient.endswith("@example.org") else b"550 synthetic recipients only\r\n")
        elif verb == "DATA":
            writer.write(b"354 End with dot\r\n")
            await writer.drain()
            chunks = []
            while (part := await reader.readline()) not in (b".\r\n", b".\n", b""):
                chunks.append(part[1:] if part.startswith(b"..") else part)
            parsed = BytesParser(policy=policy.default).parsebytes(b"".join(chunks))
            bodies = [part.get_content() for part in parsed.walk() if part.get_content_type() in ("text/plain", "text/html")]
            MESSAGES.append({"recipient": recipient, "subject": str(parsed.get("Subject", "")), "body": "\n".join(bodies)})
            writer.write(b"250 Captured locally\r\n")
        elif verb == "QUIT":
            writer.write(b"221 Bye\r\n")
            break
        else:
            writer.write(b"250 OK\r\n")
        await writer.drain()
    await writer.drain()
    writer.close()
    await writer.wait_closed()


async def http(reader, writer):
    await reader.readuntil(b"\r\n\r\n")
    payload = json.dumps(MESSAGES).encode()
    writer.write(b"HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nCache-Control: no-store\r\nConnection: close\r\nContent-Length: " + str(len(payload)).encode() + b"\r\n\r\n" + payload)
    await writer.drain()
    writer.close()
    await writer.wait_closed()


async def main():
    smtp_server = await asyncio.start_server(smtp, "0.0.0.0", 1025)
    http_server = await asyncio.start_server(http, "0.0.0.0", 8026)
    async with smtp_server, http_server:
        await asyncio.gather(smtp_server.serve_forever(), http_server.serve_forever())


asyncio.run(main())
