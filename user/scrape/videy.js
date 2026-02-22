import axios from 'axios'
import FormData from 'form-data'
import { fileTypeFromBuffer } from 'file-type'

export const uploaderVidey = async (buffer) => {
  if (!buffer || !buffer.length) throw new Error('Empty buffer')

  const type = await fileTypeFromBuffer(buffer)
  if (!type) throw new Error('Unknown file type')

  if (!type.mime.startsWith('video/'))
    throw new Error('Need video')

  const form = new FormData()
  form.append('file', buffer, {
    filename: `file.${type.ext}`,
    contentType: type.mime
  })
  form.append('apikey', 'freeApikey')

  const res = await axios.post(
    'https://anabot.my.id/api/tools/videy',
    form,
    { headers: form.getHeaders() }
  )

  const json = res.data
  if (!json?.success || !json?.data?.result?.link)
    throw new Error('Upload gagal')

  return json.data.result.link.trim()
}

export default uploaderVidey