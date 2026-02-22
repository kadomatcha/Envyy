import axios from 'axios'
import mime from 'mime-types'
import { delay } from 'baileys'
import { getBuff, sendText, react, botInfo } from '#helper'

const OWNER = 'kadomatcha'
const REPO = 'Uploader-File'
const BRANCH = 'main'
const TOKEN = process.env.GITHUB_TOKEN   // ambil dari env

/**
 * @param {import('../../system/types/plugin.js').HandlerParams} params
 */
async function handler({ m, q, text, jid, sock }) {

  if (!TOKEN)
    return sendText(sock, jid, '❌ GITHUB_TOKEN belum diset di .env', m)

  const target = q || m
  const msg = target.message

  const mimeType =
    msg?.imageMessage?.mimetype ||
    msg?.videoMessage?.mimetype ||
    msg?.audioMessage?.mimetype ||
    msg?.documentMessage?.mimetype ||
    ''

  if (!mimeType && !q?.text)
    return sendText(sock, jid, `❌ reply media / teks`, m)

  let buffer, filename, ext

  if (mimeType) {
    buffer = await getBuff(target)
    ext = mime.extension(mimeType) || 'bin'
    filename = text
      ? text.includes('.') ? text : `${text}.${ext}`
      : `file_${Date.now()}.${ext}`
  } else {
    buffer = Buffer.from(q.text, 'utf-8')
    ext = 'txt'
    filename = text?.endsWith('.txt')
      ? text
      : `${text || 'text_' + Date.now()}.txt`
  }

  try {
    await react(sock, m, '🕒')

    const path = `uploads/${filename}`
    const api = `https://api.github.com/repos/${OWNER}/${REPO}/contents/${path}`

    const { data } = await axios.put(
      api,
      {
        message: `upload: ${filename}`,
        content: buffer.toString('base64'),
        branch: BRANCH
      },
      {
        headers: {
          Authorization: `Bearer ${TOKEN}`,
          Accept: 'application/vnd.github+json'
        }
      }
    )

    const url = data.content.download_url

    await sock.sendMessage(jid, {
      text:
        `✅ Upload berhasil\n\n` +
        `📄 File: ${filename}\n` +
        `📦 Size: ${buffer.length} byte\n` +
        `🔗 ${url}`
    }, { quoted: m })

    await delay(1000)
    await react(sock, m, '✅')

  } catch (e) {
    console.error(e?.response?.data || e)
    await react(sock, m, '❌')
    await sendText(sock, jid, '❌ gagal upload ke GitHub.', m)
  }
}

handler.pluginName = 'github uploader'
handler.description = 'Upload media ke github'
handler.command = ['tourl']
handler.category = ['uploader']

handler.meta = {
  fileName: 'upload-tourl.js',
  version: '1.1.0',
  author: 'Kado',
  note: 'env github token'
}

export default handler