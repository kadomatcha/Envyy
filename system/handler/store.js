export const makeInMemoryStore = (opts = {}) => {
  const {
    maxPerChat = 500,           // limit messages per chat
    maxTotal = 0,               // 0 = unlimited total across chats
    enableLogging = false,
    storeOwnMessages = true,    // store messages fromMe
    shouldStore = null          // (msg) => boolean
  } = opts

  // jid -> { array: [], idToIndex: Map<string, number> }
  const chats = Object.create(null)

  let totalCount = 0

  const log = (...a) => enableLogging && console.log('[store]', ...a)

  const ensureChat = (jid) => {
    if (!chats[jid]) {
      chats[jid] = { array: [], idToIndex: new Map() }
    }
    return chats[jid]
  }

  const getMsgId = (msg) => msg?.key?.id || null
  const getJid = (msg) => msg?.key?.remoteJid || null

  const reindexFrom = (chat, start = 0) => {
    for (let i = start; i < chat.array.length; i++) {
      const id = chat.array[i]?.key?.id
      if (id) chat.idToIndex.set(id, i)
    }
  }

  const evictIfNeeded = (chat) => {
    while (chat.array.length > maxPerChat) {
      const removed = chat.array.shift()
      const rid = removed?.key?.id
      if (rid) chat.idToIndex.delete(rid)
      // karena shift, semua index mundur 1
      reindexFrom(chat, 0)
      totalCount = Math.max(0, totalCount - 1)
    }
  }

  const evictGlobalIfNeeded = () => {
    if (!maxTotal || maxTotal <= 0) return
    // evict paling tua lintas chat (simple strategy: cari chat dengan msg paling tua)
    // biar murah, kita scan jid yang ada (biasanya sedikit). kalau chat banyak banget, matiin maxTotal aja.
    while (totalCount > maxTotal) {
      let oldestJid = null
      let oldestTs = Infinity

      for (const [jid, chat] of Object.entries(chats)) {
        const m0 = chat.array[0]
        const ts = m0?.messageTimestamp
          ? Number(m0.messageTimestamp)
          : Number(m0?.messageTimestamp?.low ?? Infinity)
        if (chat.array.length && ts < oldestTs) {
          oldestTs = ts
          oldestJid = jid
        }
      }

      if (!oldestJid) break
      const chat = chats[oldestJid]
      const removed = chat.array.shift()
      const rid = removed?.key?.id
      if (rid) chat.idToIndex.delete(rid)
      reindexFrom(chat, 0)
      totalCount = Math.max(0, totalCount - 1)
    }
  }

  const saveMessage = (msg) => {
    const jid = getJid(msg)
    if (!jid) return

    if (!storeOwnMessages && msg?.key?.fromMe) return
    if (typeof shouldStore === 'function' && !shouldStore(msg)) return

    const id = getMsgId(msg)
    if (!id) return

    const chat = ensureChat(jid)

    // kalau id sudah ada, replace aja (hindari duplikat)
    const existingIndex = chat.idToIndex.get(id)
    if (existingIndex != null) {
      chat.array[existingIndex] = msg
      return
    }

    chat.array.push(msg)
    chat.idToIndex.set(id, chat.array.length - 1)
    totalCount++

    evictIfNeeded(chat)
    evictGlobalIfNeeded()

    log('saved', jid, id, 'len=', chat.array.length)
  }

  const deleteMessage = (jid, id) => {
    const chat = chats[jid]
    if (!chat || !id) return false

    const idx = chat.idToIndex.get(id)
    if (idx == null) return false

    chat.array.splice(idx, 1)
    chat.idToIndex.delete(id)
    reindexFrom(chat, idx)
    totalCount = Math.max(0, totalCount - 1)

    log('deleted', jid, id)
    return true
  }

  const editMessage = (jid, id, newMsg) => {
    const chat = chats[jid]
    if (!chat || !id) return false

    const idx = chat.idToIndex.get(id)
    if (idx == null) return false

    chat.array[idx] = newMsg
    log('edited', jid, id)
    return true
  }

  const loadMessage = async (jid, id) => {
    if (!id) return null

    if (jid && chats[jid]) {
      const chat = chats[jid]
      const idx = chat.idToIndex.get(id)
      if (idx != null) return chat.array[idx] || null
    }

    // fallback scan all chats
    for (const chat of Object.values(chats)) {
      const idx = chat.idToIndex.get(id)
      if (idx != null) return chat.array[idx] || null
    }

    return null
  }

  const getChat = (jid) => chats[jid]?.array || []
  const getAllMessages = () => chats

  const unwrapEditedMessage = (msg) => {
    // baileys: protocolMessage(type=14) biasanya ada editedMessage di dalamnya
    const pm = msg?.message?.protocolMessage
    const edited = pm?.editedMessage
    if (!edited) return null

    // kita bangun message baru yang key/id nya tetap id lama yang diedit
    const key = pm?.key
    if (!key?.remoteJid || !key?.id) return null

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

  const bind = (ev) => {
    ev.on('messages.upsert', ({ messages: msgs }) => {
      for (const msg of msgs) {
        if (!msg) continue

        // skip stub type tertentu (contoh: history sync)
        if (msg.messageStubType == 2) continue

        const pm = msg.message?.protocolMessage
        if (pm) {
          const type = pm.type

          // delete
          if (type === 0) {
            const id = pm.key?.id
            const jid = pm.key?.remoteJid || msg.key?.remoteJid
            if (jid && id) deleteMessage(jid, id)
            continue
          }

          // edit
          if (type === 14) {
            const editedMsg = unwrapEditedMessage(msg)
            if (editedMsg) {
              const jid = editedMsg.key.remoteJid
              const id = editedMsg.key.id
              // replace kalau ada, kalau belum ada ya simpan biar loadMessage tetep bisa nemu
              if (!editMessage(jid, id, editedMsg)) saveMessage(editedMsg)
            }
            continue
          }

          continue
        }

        if (!msg.message && !msg.messageStubType) continue
        saveMessage(msg)
      }
    })
  }

  return {
    chats,
    bind,
    loadMessage,
    getChat,
    getAllMessages,
    deleteMessage,
    editMessage,
    saveMessage
  }
}