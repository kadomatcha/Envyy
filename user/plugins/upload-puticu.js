import axios from 'axios'
import FormData from 'form-data'
import { delay } from 'baileys'
import { sendText, getBuff, react, botInfo } from '#helper'
import { uploaderPuticu } from '../scrape/puticu.js'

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
  const isDocument = msg?.documentMessage

  if (!isImage && !isVideo && !isSticker && !isAudio && !isDocument)
    return sendText(sock, jid, '❌ mana media nya?', m)

  try {
    await react(sock, m, '🕒')

    // Ambil buffer dari pesan
    const buffer = await getBuff(target)
    
    // Upload ke PutiCU pake fungsi yang udah dibuat
    const url = await uploaderPuticu(buffer)

    // Tipe file buat display
    let fileType = '📁 Media'
    let emoji = '📁'
    if (isImage) { emoji = '📷'; fileType = 'Image' }
    else if (isVideo) { emoji = '🎥'; fileType = 'Video' }
    else if (isSticker) { emoji = '🃏'; fileType = 'Sticker' }
    else if (isAudio) { emoji = '🎵'; fileType = 'Audio' }
    else if (isDocument) { emoji = '📄'; fileType = 'Document' }

    await sock.relayMessage(
      jid,
      {
        interactiveMessage: {
          body: {
            text:
              `✅ *Upload berhasil ke PutiCU!*\n\n` +
              `${emoji} Tipe: ${fileType}\n` +
              `👤 Pengirim: ${m.pushName}\n` +
              `🔗 Link: ${url}\n\n` +
              `_Link udah otomatis ke copy, tinggal paste aja!_`
          },
          footer: { text: botInfo.sdn },
          nativeFlowMessage: {
            buttons: [
              {
                name: 'cta_copy',
                buttonParamsJson: JSON.stringify({
                  display_text: '📋 Salin Link',
                  copy_code: url
                })
              },
              {
                name: 'cta_url',
                buttonParamsJson: JSON.stringify({
                  display_text: '🔗 Buka Link',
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
    console.error('❌ PutiCU upload error:', e)
    await react(sock, m, '❌')
    await sendText(sock, jid, `❌ Gagal upload: ${e.message}`, m)
  }
}

handler.pluginName = 'PutiCU Uploader'
handler.description = 'Upload image/video/sticker/audio/document ke PutiCU'
handler.command = ['puticu']
handler.category = ['uploader']

handler.meta = {
  fileName: 'upload-puticu.js',
  version: '1.0.0',
  author: 'Kado (modified)',
  note: 'Upload'
}

export default handler