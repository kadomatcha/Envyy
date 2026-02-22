import axios from 'axios'
import FormData from 'form-data'
import { delay } from 'baileys'
import { sendText, getBuff, react, botInfo } from '#helper'
import { fileTypeFromBuffer } from 'file-type'

/**
 * Upload ke Catbox
 * @param {Buffer} buffer
 */
const uploadCatbox = async (buffer) => {
  const ft = await fileTypeFromBuffer(buffer) || {
    ext: 'bin',
    mime: 'application/octet-stream'
  }

  const form = new FormData()
  form.append('reqtype', 'fileupload')
  form.append('fileToUpload', buffer, {
    filename: `file_${Date.now()}.${ft.ext}`,
    contentType: ft.mime
  })

  const res = await axios.post(
    'https://catbox.moe/user/api.php',
    form,
    {
      headers: form.getHeaders(),
      maxBodyLength: Infinity,
      maxContentLength: Infinity
    }
  )

  // catbox balikin plain text URL
  const url = res.data?.toString().trim()

  if (!url || !url.startsWith('http')) {
    throw new Error('Catbox upload gagal')
  }

  return url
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
  const isAudio = msg?.audioMessage

  if (!isImage && !isVideo && !isSticker && !isAudio)
    return sendText(sock, jid, 'ga valid... support gambar video stiker dan audio', m)

  try {
    await react(sock, m, '🕒')

    const buffer = await getBuff(target)
    const url = await uploadCatbox(buffer)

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

handler.pluginName = 'catbox upload'
handler.description = 'Upload image/video/sticker ke Catbox'
handler.command = ['catbox']
handler.category = ['uploader']

handler.meta = {
  fileName: 'upload-catbox.js',
  version: '1.0.0',
  author: 'Kado',
  note: 'tourl catbox'
}

export default handler