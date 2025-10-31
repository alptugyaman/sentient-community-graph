import { createClient } from '@supabase/supabase-js'

const TOKENS = 10
const INTERVAL = 60_000
const buckets = new Map<string, { tokens: number; updated: number }>()

function takeToken(ip: string): boolean {
    const now = Date.now()
    const bucket = buckets.get(ip) ?? { tokens: TOKENS, updated: now }
    const elapsed = now - bucket.updated

    if (elapsed > INTERVAL) {
        bucket.tokens = TOKENS
        bucket.updated = now
    }

    if (bucket.tokens <= 0) return false

    bucket.tokens -= 1
    bucket.updated = now
    buckets.set(ip, bucket)

    return true
}

export const config = {
    runtime: 'edge',
}

export default async function handler(request: Request): Promise<Response> {
    const supabaseUrl = process.env.SUPABASE_URL
    const serviceKey = process.env.SUPABASE_SERVICE_KEY

    if (!supabaseUrl || !serviceKey) {
        return new Response(JSON.stringify({ error: 'Supabase env vars missing.' }), {
            status: 500,
            headers: { 'content-type': 'application/json' },
        })
    }

    const ip =
        request.headers.get('x-forwarded-for') ??
        request.headers.get('x-real-ip') ??
        request.headers.get('x-vercel-ip') ??
        'unknown'

    if (!takeToken(ip)) {
        return new Response(JSON.stringify({ error: 'Too many requests' }), {
            status: 429,
            headers: { 'content-type': 'application/json' },
        })
    }

    const supabase = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } })

    if (request.method === 'GET') {
        const { data, error } = await supabase
            .from('community_users')
            .select('id, username, avatar_url, tier, created_at')
            .order('created_at', { ascending: false })

        if (error) {
            return new Response(JSON.stringify({ error: error.message }), {
                status: 500,
                headers: { 'content-type': 'application/json' },
            })
        }

        return new Response(JSON.stringify(data ?? []), {
            headers: { 'content-type': 'application/json' },
        })
    }

    if (request.method === 'POST') {
        const body = await request.json().catch(() => null)

        if (!body || typeof body !== 'object') {
            return new Response(JSON.stringify({ error: 'Invalid payload' }), {
                status: 400,
                headers: { 'content-type': 'application/json' },
            })
        }

        const { id, username, avatarUrl, tier } = body as {
            id?: string
            username?: string
            avatarUrl?: string
            tier?: string
        }

        if (!id || !username) {
            return new Response(JSON.stringify({ error: 'Missing id or username' }), {
                status: 400,
                headers: { 'content-type': 'application/json' },
            })
        }

        const { data, error } = await supabase
            .from('community_users')
            .insert({
                id,
                username,
                avatar_url: avatarUrl ?? null,
                tier: tier ?? 'peripheral',
            })
            .select('id, username, avatar_url, tier, created_at')
            .single()

        if (error) {
            return new Response(JSON.stringify({ error: error.message }), {
                status: 500,
                headers: { 'content-type': 'application/json' },
            })
        }

        return new Response(JSON.stringify(data), {
            status: 201,
            headers: { 'content-type': 'application/json' },
        })
    }

    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
        status: 405,
        headers: { 'content-type': 'application/json' },
    })
}
