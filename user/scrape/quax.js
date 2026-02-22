import axios from 'axios'
import FormData from 'form-data'
import { fileTypeFromBuffer } from 'file-type'

export const uploaderQuax = async (buffer) => {
  if (!buffer || !buffer.length) throw new Error('Empty buffer')

  const type = await fileTypeFromBuffer(buffer)
  if (!type) throw new Error('Unknown file type')

  const form = new FormData()
  form.append('files[]', buffer, {
    filename: `file.${type.ext}`,
    contentType: type.mime
  })

  const res = await axios.post(
    'https://qu.ax/upload.php',
    form,
    { headers: form.getHeaders() }
  )

  const json = res.data
  if (!json?.files?.[0]?.url) throw new Error('Upload gagal')

  return json.files[0].url.trim()
}

export default uploaderQuax