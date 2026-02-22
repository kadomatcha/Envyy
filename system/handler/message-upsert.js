// local import
import {
  getErrorLine,
  sendText,
  pluginHelpSerialize,
  userManager,
  prefixManager,
  pluginManager,
  store,
  bot,
  dirPovCwd
} from '../helper.js'

import serialize from '../serialize.js'
import consoleMessage from '../console-message.js'
import { Permission } from '../manager-user.js'

// node import
import { isJidGroup, isLidUser } from 'baileys'

const lockText = 'yes istirahat :v'
const unlockText = 'kerja lagii..'

/**
 * unwrap edit protocol (type 14)
 * baileys: msg.message.protocolMessage.editedMessage
 * key remoteJid+id harus pake key lama yang diedit
 */
const unwrapEditedMessage = (msg) => {
  const pm = msg?.message?.protocolMessage
  if (!pm || pm.type !== 14) return null

  const edited = pm.editedMessage
  const key = pm.key
  if (!edited || !key?.remoteJid || !key?.id) return null

  return {
    ...msg,
    key: {
      ...msg.key,
      remoteJid: key.remoteJid,
      id: key.id
    },
    message: edited
  }
}

const normalizeButtons = (m) => {
  if (m.type === 'buttonsResponseMessage') {
    m.buttonId = m.msg?.selectedButtonId || ''
    m.body = m.buttonId
  } else if (m.type === 'listResponseMessage') {
    m.buttonId = m.msg?.singleSelectReply?.selectedRowId || ''
    m.body = m.buttonId
  } else if (
    m.type === 'interactiveResponseMessage' &&
    m.msg?.nativeFlowResponseMessage?.paramsJson
  ) {
    try {
      const params = JSON.parse(m.msg.nativeFlowResponseMessage.paramsJson || '{}')
      m.buttonId =
        params.id ||
        params.selected_row_id ||
        params.selectedId ||
        params.rowId ||
        ''
      m.body = m.buttonId
    } catch {}
  } else if (m.type === 'templateButtonReplyMessage') {
    m.buttonId =
      m.msg?.selectedId ||
      m.msg?.selectedDisplayText ||
      ''
    m.body = m.buttonId
  }

  if (!m.text && m.body) m.text = m.body
  return m
}

export default async function messageUpsertHandler(sock, bem, messageStore) {
  const { messages, type } = bem

  const handleProtocol = (IWMI) => {
    const pm = IWMI.message?.protocolMessage
    if (!pm) return false

    const ptype = pm.type

    // delete
    if (ptype === 0) {
      const jid = pm.key?.remoteJid || IWMI.key?.remoteJid
      const id = pm.key?.id
      if (jid && id) {
        messageStore?.deleteMessage?.(jid, id)
      }
      console.log(`[protocol] hapus (${type}) oleh ${IWMI.pushName || 'unknown'}`)
      return true
    }

    // edit
    if (ptype === 14) {
      const editedMsg = unwrapEditedMessage(IWMI)
      if (editedMsg) {
        const jid = editedMsg.key?.remoteJid
        const id = editedMsg.key?.id
        if (jid && id) {
          const ok = messageStore?.editMessage?.(jid, id, editedMsg)
          if (!ok) messageStore?.saveMessage?.(editedMsg)
        }
      }
      console.log(`[protocol] edit (${type})`)
      return true
    }

    console.log(`[protocol] unhandle (${type})`, ptype)
    return true
  }

  const handleOne = async (IWMI, modeLabel) => {
    // stubtype
    if (IWMI.messageStubType) {
      console.log(`[${modeLabel}] unhandle messageStubType`)
      return
    }

    // protocol message
    if (IWMI.message?.protocolMessage) {
      handleProtocol(IWMI)
      return
    }

    // empty message
    if (!IWMI.message) {
      console.log(`[${modeLabel}] empty message`)
      return
    }

    // no pushname
    if (!IWMI.pushName) {
      console.log(`[${modeLabel}] message without pushname`)
      return
    }

    // ===== save to store (normal message) =====
    messageStore?.saveMessage?.(IWMI)

    // ===== auth =====
    const user = userManager.isAuth(IWMI.key)

    if (user.permission === Permission.BLOCKED) {
      console.log(
        user.message,
        userManager.blockedJids.get(user.jid) +
          ' at ' +
          (store.groupMetadata.get(IWMI.key?.remoteJid)?.subject ||
            IWMI.key.remoteJid) +
          '\n'
      )
      return
    }

    // ===== serialize =====
    const m = normalizeButtons(serialize(IWMI))
    const q = m.q
    const mPrint = consoleMessage(m, q, store)

    // ===== counter =====
    global.chatCounter ??= { groups: {} }
    if (isJidGroup(m.chatId) && m.senderId) {
      const gid = m.chatId
      const uid = m.senderId
      global.chatCounter.groups[gid] ??= { total: 0, users: {} }
      global.chatCounter.groups[gid].total++
      global.chatCounter.groups[gid].users[uid] =
        (global.chatCounter.groups[gid].users[uid] || 0) + 1
    }

    // ===== salam auto reply =====
    if (m.text) {
      const salamRegex =
        /^(assalamualaikum|assalamu'?alaikum|salam|samlekum|samelkom|samlikum)$/i
      if (salamRegex.test(m.text.trim())) {
        await sendText(sock, m.chatId, 'waalaikumsalam warahmatullahi wabarakatuh', m)
        return // stop, jangan lanjut plugin
      }
    }

    // ===== group middleware =====
    if (isJidGroup(m.chatId)) {
      global.db ??= { data: { chats: {} } }
      global.db.data.chats ??= {}
      global.db.data.chats[m.chatId] ??= {}

      // antilink
      if (global.db.data.chats[m.chatId].antilink) {
        const text =
          m.message?.conversation ||
          m.message?.extendedTextMessage?.text ||
          ''
        const linkRegex = /https?:\/\/[^\s]+/i

        if (linkRegex.test(text)) {
          const metadata = store.groupMetadata.get(m.chatId)
          const adminIds =
            metadata?.participants?.filter(p => p.admin)?.map(p => p.id) || []

          if (!adminIds.includes(m.senderId)) {
            await sock.sendMessage(m.chatId, {
              delete: {
                remoteJid: m.chatId,
                fromMe: false,
                id: m.key.id,
                participant: m.senderId
              }
            })

            await sendText(
              sock,
              m.chatId,
              '*– 乂 Anti Link - Detector*\nlink dilarang di grup ini.',
              m
            )
            return
          }
        }
      }

      // antitagsw
      if (global.db.data.chats[m.chatId].antitagsw) {
        if (m.type === 'groupStatusMentionMessage') {
          const metadata = store.groupMetadata.get(m.chatId)
          const adminIds =
            metadata?.participants?.filter(p => p.admin)?.map(p => p.id) || []

          if (!adminIds.includes(m.senderId)) {
            await sock.sendMessage(m.chatId, {
              delete: {
                remoteJid: m.chatId,
                fromMe: false,
                id: m.key.id,
                participant: m.senderId
              }
            })

            await sendText(
              sock,
              m.chatId,
              '*– 乂 Anti Tag Status*\nstatus / sw dilarang di grup ini.',
              m
            )
            return
          }
        }
      }

      // view once restore
      const viewOnce = m?.message?.[m.type]?.viewOnce
      const mentionedJid = m.message?.[m.type]?.contextInfo?.mentionedJid
      const botMentioned = mentionedJid?.some(lid => lid === bot.lid)

      if (viewOnce) {
        m.message[m.type].viewOnce = false
        await sock.sendMessage(
          m.chatId,
          { forward: m, contextInfo: { isForwarded: false } },
          { quoted: m }
        )
        return
      }

      // bot lock/unlock di group (mention required)
      if (/^lock/.test(m.text)) {
        if (!userManager.trustedJids.has(m.senderId)) return
        if (!botMentioned) return
        if (global.botLock) return
        global.botLock = true
        await sendText(sock, m.chatId, lockText)
        return
      }

      if (/^unlock/.test(m.text)) {
        if (!userManager.trustedJids.has(m.senderId)) return
        if (!botMentioned) return
        if (!global.botLock) return
        global.botLock = false
        await sendText(sock, m.chatId, unlockText)
        return
      }

      // afk mention handler
      if (mentionedJid?.length) {
        for (const jid of mentionedJid) {
          if (global?.afk?.[m.chatId]?.[jid]) {
            await sendText(
              sock,
              m.chatId,
              `lagi afk dia.. katanya lagi ${global.afk[m.chatId][jid].reason}`,
              m
            )
            global.afk?.[m.chatId]?.[jid].IMessage.push(m)
          }
        }
      }
    }

    // ===== private middleware =====
    if (isLidUser(m.chatId)) {
      if (/^lock/.test(m.text)) {
        if (!userManager.trustedJids.has(m.senderId)) return
        if (global.botLock) return
        global.botLock = true
        await sendText(sock, m.chatId, lockText)
        return
      }

      if (/^unlock/.test(m.text)) {
        if (!userManager.trustedJids.has(m.senderId)) return
        if (!global.botLock) return
        global.botLock = false
        await sendText(sock, m.chatId, unlockText)
        return
      }
    }

    // ===== permission gates =====
    if (user.permission === Permission.NOT_ALLOWED) {
      console.log(`[${modeLabel}] [not allowed] [save db]\n` + mPrint)
      return
    }

    if (!m.text) {
      console.log(`[${modeLabel}] [empty text] [save db]\n` + mPrint)
      return
    }

    // ===== plugin dispatch =====
    let handler = null
    let command = null

    try {
      const { valid, prefix } = prefixManager.isMatchPrefix(m.text)
      const textNoPrefix = prefix ? m.text.slice(prefix.length).trim() : m.text.trim()
      command = textNoPrefix.split(/\s+/g)?.[0]
      handler = pluginManager.plugins.get(command)

      if (handler && !global.botLock) {
        if (valid || handler.config?.bypassPrefix) {
          const jid = m.key.remoteJid
          const text = textNoPrefix.slice(command.length + 1)

          if (text === '-h') {
            await sendText(sock, m.chatId, pluginHelpSerialize(handler))
          } else {
            await handler({
              sock,
              jid,
              text,
              m,
              q,
              prefix,
              command,
              IWMI,
              messageStore
            })
          }
        }
      }
    } catch (e) {
      console.error(e.stack)
      const errorLine = getErrorLine(e.stack) || 'gak tauu..'
      const print =
        `🤯 *plugin fail*\n` +
        `✏️ used command: ${command}\n` +
        `📄 dir: ${dirPovCwd(handler?.dir)}\n` +
        `🐞 line: ${errorLine}\n` +
        `✉️ error message:\n${e.message}`
      await sendText(sock, m.chatId, print, m)
      return
    }

    console.log(`[${modeLabel}] [lookup command] [save db]\n` + mPrint)
  }

  // ===== main loop =====
  if (type === 'notify') {
    for (const IWMI of messages) {
      try {
        await handleOne(IWMI, 'notify')
      } catch (e) {
        console.error(e)
        console.log(JSON.stringify(IWMI, null, 2))
      }
    }
  } else {
    for (const IWMI of messages) {
      try {
        await handleOne(IWMI, 'append')
      } catch (e) {
        console.error(e)
        console.log(JSON.stringify(IWMI, null, 2))
      }
    }
  }
}