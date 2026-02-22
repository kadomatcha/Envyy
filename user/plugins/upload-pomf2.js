import axios from 'axios'
import FormData from 'form-data'
import { delay } from 'baileys'
import { sendText, getBuff, react, botInfo } from '#helper'
import { fileTypeFromBuffer } from 'file-type'

/**
 * Upload ke Pomf2 (versi stabil)
 * @param {Buffer} buffer
 */
const uploadPomf2 = async (buffer) => {
  const ft = await fileTypeFromBuffer(buffer) || {
    ext: 'bin',
    mime: 'application/octet-stream'
  }

  const form = new FormData()
  form.append('files[]', buffer, {
    filename: `file_${Date.now()}.${ft.ext}`,
    contentType: ft.mime
  })

  const res = await axios.post(
    'https://pomf2.lain.la/upload.php',
    form,
    {
      headers: {
        ...form.getHeaders(),
        'User-Agent': 'Mozilla/5.0',
        'Accept': 'application/json'
      },
      maxBodyLength: Infinity,
      maxContentLength: Infinity
    }
  )

  const data =
    typeof res.data === 'string'
      ? JSON.parse(res.data)
      : res.data

  if (!data?.files?.[0]?.url) {
    throw new Error('Pomf2 upload gagal')
  }

  return data.files[0].url
}

/**
 * @param {import('../../system/types/plugin.js').HandlerParams} params
 */
async function handler({ m, q, jid, sock }) {
  const target = q || m
  const msg = target.message

  const isImage = msg?.imageMessage
  const isVideo = msg?.videoMessage
  const isSticker = msg?.stickerMessage

  if (!isImage && !isVideo && !isSticker)
    return sendText(sock, jid, '❌ mana media nya?', m)

  try {
    await react(sock, m, '🕒')

    const buffer = await getBuff(target)
    const url = await uploadPomf2(buffer)

    await sock.relayMessage(
      jid,
      {
        interactiveMessage: {
          body: {
            text:
              `✅ *Yey berhasil!*\n\n` +
              `📎 Link:\n${url}`
          },
          footer: { text: botInfo.sdn },
          nativeFlowMessage: {
            buttons: [
              {
                name: 'cta_copy',
                buttonParamsJson: JSON.stringify({
                  display_text: 'Salin link',
                  copy_code: url
                })
              },
              {
                name: 'cta_url',
                buttonParamsJson: JSON.stringify({
                  display_text: 'Buka media',
                  url: url
                })
              }
            ]
          }
        }
      },
      {
        quoted: m,
        additionalNodes: [
          {
            tag: 'biz',
            attrs: {},
            content: [
              {
                tag: 'interactive',
                attrs: { type: 'native_flow', v: '1' },
                content: [
                  {
                    tag: 'native_flow',
                    attrs: { v: '9', name: 'cta_copy' }
                  }
                ]
              }
            ]
          }
        ]
      }
    )

    await delay(1500)
    await react(sock, m, '✅')
  } catch (e) {
    console.error(e)
    await react(sock, m, '❌')
    await sendText(sock, jid, `❌ Gagal: ${e.message}`, m)
  }
}

handler.pluginName = 'pomf2 upload'
handler.description = 'Upload image/video/sticker ke Pomf2'
handler.command = ['pomf2']
handler.category = ['uploader']

handler.meta = {
  fileName: 'upload-pomf2.js',
  version: '1.1.0',
  author: 'Kado',
  note: 'tourl pomf2 stable'
}

export default handler