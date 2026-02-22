import axios from 'axios'
import { prepareWAMessageMedia, generateWAMessageFromContent, proto } from 'baileys'
import { sendText,  } from '#helper'

async function handler({ sock, m, text, jid }) {
    const target = m.q || m
    let query = text?.trim()

    if (!query && m.q) {
        query = (m.q.text || m.q.caption || m.q.body || '').trim()
    }

    if (!query) {
        return await sendText(sock, jid, 'Enter search keyword or reply to a message.', m)
    }

    try {
        const res = await axios.get(`https://api.nexray.web.id/search/youtube?q=${encodeURIComponent(query)}`)
        const data = res.data

        if (!data.status || !Array.isArray(data.result) || data.result.length === 0) {
            return await sendText(sock, jid, 'No results found.', target)
        }

        const results = data.result.slice(0, 10)
        const cards = []

        for (const item of results) {
            try {
                const media = await prepareWAMessageMedia(
                    { image: { url: item.image_url } },
                    { upload: sock.waUploadToServer }
                )

                cards.push({
                    body: proto.Message.InteractiveMessage.Body.fromObject({
                        text: `\`\`\`Title: ${item.title}\nChannel: ${item.channel}\nDuration: ${item.duration || '-'}\nViews: ${item.views || '-'}\nUploaded: ${item.upload_at || '-'}\`\`\``
                    }),
                    footer: proto.Message.InteractiveMessage.Footer.fromObject({
                        text: item.channel || 'YouTube'
                    }),
                    header: proto.Message.InteractiveMessage.Header.fromObject({
                        title: item.title,
                        hasMediaAttachment: true,
                        imageMessage: media.imageMessage
                    }),
                    nativeFlowMessage: proto.Message.InteractiveMessage.NativeFlowMessage.fromObject({
                        buttons: [
                            {
                                name: "cta_url",
                                buttonParamsJson: JSON.stringify({
                                    display_text: "Watch on YT",
                                    url: item.url,
                                    merchant_url: item.url
                                })
                            },
                            {
                                name: "quick_reply",
                                buttonParamsJson: JSON.stringify({
                                    display_text: "Video",
                                    id: `ytv ${item.url}`
                                })
                            },
                            {
                                name: "quick_reply",
                                buttonParamsJson: JSON.stringify({
                                    display_text: "Audio",
                                    id: `yta ${item.url}`
                                })
                            },
                            {
                                name: "quick_reply",
                                buttonParamsJson: JSON.stringify({
                                    display_text: "Lyrics",
                                    id: `lyrics ${query}`
                                })
                            }
                        ]
                    })
                })
            } catch {}
        }

        const msg = generateWAMessageFromContent(
            jid,
            {
                viewOnceMessage: {
                    message: {
                        interactiveMessage: proto.Message.InteractiveMessage.fromObject({
                            body: proto.Message.InteractiveMessage.Body.fromObject({
                                text: `\`\`\`Result for: ${query}\`\`\``
                            }),
                            footer: proto.Message.InteractiveMessage.Footer.fromObject({
                                text: `\`\`\`Find ur fav vids\`\`\``
                            }),
                            header: proto.Message.InteractiveMessage.Header.fromObject({
                                hasMediaAttachment: false
                            }),
                            carouselMessage: proto.Message.InteractiveMessage.CarouselMessage.fromObject({
                                cards: cards
                            })
                        })
                    }
                }
            },
            { userJid: sock.user.id, quoted: target }
        )

        await sock.relayMessage(jid, msg.message, { 
            messageId: msg.key.id,
            additionalNodes: [
                {
                    tag: "biz",
                    attrs: {},
                    content: [
                        {
                            tag: "interactive",
                            attrs: { type: "native_flow", v: "1" },
                            content: [
                                { tag: "native_flow", attrs: { v: "9", name: "mixed" } }
                            ]
                        }
                    ]
                }
            ]
        })

    } catch (error) {
        await sendText(sock, jid, `Error occurred: ${error.message}`, target)
    }
}

handler.pluginName = 'YouTube Search'
handler.command = ['yts']
handler.category = ['search']
handler.description = `Searches YouTube for video results based on your query. It displays the top five matching videos in an interactive Carousel format, including thumbnails, titles, channel names, and duration. You can swipe through the results and click the button to watch the video directly.`
handler.meta = {
fileName: 'search-youtube.js'
}
export default handler