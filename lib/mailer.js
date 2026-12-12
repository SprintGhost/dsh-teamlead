/** 零依赖的 SMTP 发送（SSL + AUTH LOGIN），配置字段与 dsh-email-notify 对齐。 */

import net from 'node:net'
import tls from 'node:tls'

export function parseRecipients(value) {
  return String(value || '').split(/[,;，；\n]/).map((s) => s.trim()).filter(Boolean)
}

export function assertSendable(smtp) {
  const missing = []
  if (!smtp?.host?.trim()) missing.push('SMTP 服务器')
  if (!smtp?.user?.trim()) missing.push('发件邮箱')
  if (!smtp?.password?.trim()) missing.push('邮箱授权码')
  if (!smtp?.from?.trim()) missing.push('发件人地址')
  if (!smtp?.to?.trim()) missing.push('收件人')
  if (missing.length) throw new Error('邮件配置不完整：缺少 ' + missing.join('、'))
}

function b64(s) {
  return Buffer.from(s, 'utf8').toString('base64')
}

/** RFC 2047 编码非 ASCII 邮件头（如中文主题）。 */
function encodeHeader(s) {
  return `=?UTF-8?B?${Buffer.from(s, 'utf8').toString('base64')}?=`
}

function wrap76(s) {
  return (s.match(/.{1,76}/g) ?? []).join('\r\n')
}

function connectSocket(sock, host, port) {
  return new Promise((resolve, reject) => {
    const onError = (e) => reject(e)
    sock.once('error', onError)
    sock.connect(port, host, () => {
      sock.removeListener('error', onError)
      resolve()
    })
  })
}

/** 读完一整条 SMTP 应答（以「3 位码 + 空格」结尾），返回状态码。 */
function readReply(sock) {
  return new Promise((resolve, reject) => {
    let buf = ''
    const onData = (chunk) => {
      buf += chunk.toString('utf8')
      let idx
      while ((idx = buf.indexOf('\r\n')) >= 0) {
        const line = buf.slice(0, idx)
        buf = buf.slice(idx + 2)
        if (/^\d{3} /.test(line)) {
          cleanup()
          resolve(Number(line.slice(0, 3)))
          return
        }
      }
    }
    const onError = (e) => { cleanup(); reject(e) }
    const onClose = () => { cleanup(); reject(new Error('SMTP 连接被关闭')) }
    const cleanup = () => {
      sock.removeListener('data', onData)
      sock.removeListener('error', onError)
      sock.removeListener('close', onClose)
    }
    sock.on('data', onData)
    sock.on('error', onError)
    sock.on('close', onClose)
  })
}

async function command(sock, text, expect) {
  sock.write(`${text}\r\n`)
  const code = await readReply(sock)
  if (!expect.includes(code)) throw new Error(`SMTP 命令失败（${text.split(' ')[0]}）：${code}`)
  return code
}

export async function sendMail(smtp, message) {
  assertSendable(smtp)
  const recipients = parseRecipients(smtp.to)
  if (recipients.length === 0) throw new Error('邮件配置不完整：收件人为空')
  const host = smtp.host
  const port = smtp.port ?? 465
  const secure = smtp.secure !== false

  let sock
  let greeting
  if (secure) {
    sock = tls.connect({ host, port, servername: host, rejectUnauthorized: false })
    greeting = readReply(sock)
  } else {
    sock = new net.Socket()
    greeting = readReply(sock)
    await connectSocket(sock, host, port)
  }

  try {
    const code = await greeting
    if (code !== 220) throw new Error(`SMTP 连接失败：${code}`)
    await command(sock, `EHLO ${host}`, [250])
    await command(sock, 'AUTH LOGIN', [334])
    await command(sock, b64(smtp.user), [334])
    await command(sock, b64(smtp.password), [235])
    await command(sock, `MAIL FROM:<${smtp.from}>`, [250])
    for (const rcpt of recipients) {
      await command(sock, `RCPT TO:<${rcpt}>`, [250, 251])
    }
    await command(sock, 'DATA', [354])

    const payload = [
      `From: ${smtp.from}`,
      `To: ${recipients.join(', ')}`,
      `Subject: ${encodeHeader(message.subject)}`,
      'MIME-Version: 1.0',
      'Content-Type: text/plain; charset=UTF-8',
      'Content-Transfer-Encoding: base64',
      '',
      wrap76(Buffer.from(message.text, 'utf8').toString('base64')),
      '',
      '.',
    ].join('\r\n')
    sock.write(`${payload}\r\n`)
    const sent = await readReply(sock)
    if (sent !== 250) throw new Error(`SMTP 发送失败：${sent}`)
    await command(sock, 'QUIT', [221, 250]).catch(() => {})
  } finally {
    sock.destroy()
  }
}
