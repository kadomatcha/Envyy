import axios from 'axios'
import FormData from 'form-data'
import { delay } from 'baileys'
import { sendText, getBuff, react, botInfo } from '#helper'
import { uploaderGofile } from '../scrape/gofile.js'
/**
 * @param {import('../../system/types/plugin.js').HandlerParams} params
 */
async function handler({ m, q, jid, sock }) {
  const target = q || m
  const msg = target.message

  const isImage = msg?.imageMessage
  const isSticker = msg?.stickerMessage && !msg?.stickerMessage?.isAnimated // non-animated sticker
  const isViewOnce = msg?.viewOnceMessage?.message?.imageMessage // foto sekali lihat

  // Khusus gambar aja
  if (!isImage && !isSticker && !isViewOnce) {
    return sendText(sock, jid, 
      '❌ *Khusus Gambar!*\n\n' +
      'Uploader ini cuma buat gambar:\n' +
      '• Foto (jpg, png, etc)\n' +
      '• Sticker biasa (webp)\n' +
      '• View once photo\n\n' +
      'Reply gambar/sticker dengan command `.gofile`', m
    )
  }

  try {
    await react(sock, m, '🖼️')

    // Ambil buffer dari pesan
    let buffer
    if (isViewOnce) {
      // Handle view once message
      const viewMsg = msg.viewOnceMessage.message.imageMessage
      buffer = await getBuff({ message: { imageMessage: viewMsg } })
    } else {
      buffer = await getBuff(target)
    }
    
    // Upload ke Gofile via anabot API
    const url = await uploaderGofile(buffer)

    // Tipe gambar
    let imageType = '📸 Foto'
    if (isSticker) imageType = '🎴 Sticker'
    else if (isViewOnce) imageType = '👀 View Once Photo'

    await sock.relayMessage(
      jid,
      {
        interactiveMessage: {
          body: {
            text:
              `✅ *Gambar berhasil diupload!*\n\n` +
              `${imageType}\n` +
              `👤 Uploader: ${m.pushName}\n` +
              `🔗 Link: ${url}\n\n` +
              `_Link langsung ke gofile.io_`
          },
          footer: { text: botInfo.sdn },
          nativeFlowMessage: {
            buttons: [
              {
                name: 'cta_copy',
                buttonParamsJson: JSON.stringify({
                  display_text: '📋 Salin Link Gambar',
                  copy_code: url
                })
              },
              {
                name: 'cta_url',
                buttonParamsJson: JSON.stringify({
                  display_text: '🖼️ Lihat Gambar',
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
    console.error('❌ Gofile upload error:', e)
    await react(sock, m, '❌')
    
    // Error message yang lebih friendly
    let errorMsg = e.message
    if (errorMsg.includes('Need image')) {
      errorMsg = 'File harus berupa gambar (jpg, png, webp, etc)!'
    }
    
    await sendText(sock, jid, `❌ Gagal upload gambar: ${errorMsg}`, m)
  }
}

handler.pluginName = 'Gofile Uploader'
handler.description = 'Upload image/sticker ke Gofile'
handler.command = ['gofile']
handler.category = ['uploader']

handler.meta = {
  fileName: 'upload-gofile.js',
  version: '1.0.0',
  author: 'Kado (modified)',
  note: 'Khusus upload gambar ke gofile.io via anabot API'
}

export default handler