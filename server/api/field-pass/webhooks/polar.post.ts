import {
  defineEventHandler,
  readRawBody,
  getRequestHeader,
  setResponseStatus,
  createError
} from 'h3'

export default defineEventHandler(async (event) => {
  const config = typeof useRuntimeConfig === 'function' ? useRuntimeConfig(event) : undefined
  const cmsInternal = String(
    config?.cmsApiInternal || process.env.NUXT_CMS_API_INTERNAL || process.env.CMS_API_INTERNAL || 'http://localhost:3000/api'
  ).replace(/\/+$/, '')

  const rawBody = await readRawBody(event, false)

  const headers: Record<string, string> = {
    'Content-Type': getRequestHeader(event, 'content-type') || 'application/json',
    Accept: 'application/json'
  }

  const webhookId = getRequestHeader(event, 'webhook-id')
  const webhookTimestamp = getRequestHeader(event, 'webhook-timestamp')
  const webhookSignature = getRequestHeader(event, 'webhook-signature')

  if (webhookId) headers['webhook-id'] = webhookId
  if (webhookTimestamp) headers['webhook-timestamp'] = webhookTimestamp
  if (webhookSignature) headers['webhook-signature'] = webhookSignature

  let upstream: Response
  try {
    upstream = await fetch(`${cmsInternal}/field-pass/webhooks/polar`, {
      method: 'POST',
      headers,
      body: (rawBody ?? '') as BodyInit
    })
  } catch (err: any) {
    throw createError({
      statusCode: 502,
      statusMessage: `Polar webhook proxy error: ${err?.message || 'Could not reach CMS'}`
    })
  }

  const data = (await upstream.json().catch(() => ({}))) as Record<string, any>
  if (!upstream.ok) {
    throw createError({
      statusCode: upstream.status,
      statusMessage: data?.error || upstream.statusText || 'Webhook rejected',
      data
    })
  }

  setResponseStatus(event, upstream.status)
  return data
})
