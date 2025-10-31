import { useEffect, useState } from "react"
import type { JSX } from "react"

import "./App.css"
import { UserForm } from "./components/user-form"
import { UserGraph } from "./components/user-graph"
import { initialUsers } from "./data/initial-users"
import { communityTierValues } from "./types/community"
import type { CommunityUser } from "./types/community"

const avatarBaseUrl = "https://api.dicebear.com/9.x/adventurer/svg?size=96&backgroundColor=transparent&seed="
const API_BASE = import.meta.env.VITE_API_BASE ?? "/api"

function App(): JSX.Element {
  const [users, setUsers] = useState<CommunityUser[]>([])
  const [featuredUserId, setFeaturedUserId] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState<boolean>(true)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  useEffect(() => {
    let isActive = true

    async function loadUsers() {
      setIsLoading(true)
      try {
        const response = await fetch(`${API_BASE}/members`)
        if (!response.ok) throw new Error(`Status ${response.status}`)
        const rows = (await response.json()) as SupabaseCommunityUserRow[]

        if (!isActive) return

        if (!rows.length) {
          setUsers([])
          setErrorMessage("No members yet. Be the first to pin yourself below.")
        } else {
          setUsers(rows.map(mapRowToCommunityUser))
          setErrorMessage(null)
        }
      } catch (error) {
        console.error("Members fetch failed:", error)
        if (!isActive) return
        setUsers(initialUsers)
        setErrorMessage("Live data unavailable. Showing sample members.")
      } finally {
        if (isActive) setIsLoading(false)
      }
    }

    loadUsers()

    return () => {
      isActive = false
    }
  }, [])

  async function handleUserSubmit({ user }: HandleUserSubmitParams) {
    const normalizedUser: CommunityUser = { ...user, connections: user.connections ?? [] }

    try {
      const response = await fetch(`${API_BASE}/members`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          id: normalizedUser.id,
          username: normalizedUser.username,
          avatarUrl: normalizedUser.avatarUrl,
          tier: normalizedUser.tier,
        }),
      })

      if (!response.ok) throw new Error(`Status ${response.status}`)

      const row = (await response.json()) as SupabaseCommunityUserRow
      const mapped = mapRowToCommunityUser(row)
      setUsers((previous) => [mapped, ...previous])
      setFeaturedUserId(mapped.id)
      setErrorMessage(null)
      return
    } catch (error) {
      console.error("Member insert failed:", error)
      setErrorMessage("Remote save failed—this member only lives locally for now.")
      setUsers((previous) => [normalizedUser, ...previous])
      setFeaturedUserId(normalizedUser.id)
    }
  }

  return (
    <div className="app-shell">
      {isLoading && <div className="graph-loading">Syncing…</div>}
      {!isLoading && errorMessage && <div className="graph-error">{errorMessage}</div>}
      <UserGraph users={users} featuredUserId={featuredUserId} onPulseComplete={() => setFeaturedUserId(null)} />

      <section className="overlay-heading" aria-label="Graph summary">
        <h1 className="graph-title">Sentient Community Graph</h1>
        <p className="graph-meta">{users.length} members live</p>
      </section>

      <aside className="panel-entry">
        <UserForm existingUsers={users} onSubmit={handleUserSubmit} />
      </aside>
    </div>
  )
}

export default App

interface HandleUserSubmitParams {
  user: CommunityUser
}

interface SupabaseCommunityUserRow {
  id: string
  username: string
  avatar_url: string | null
  tier: string | null
  created_at?: string | null
}

function mapRowToCommunityUser(row: SupabaseCommunityUserRow): CommunityUser {
  const tier = resolveTier(row.tier)

  return {
    id: row.id,
    username: row.username,
    avatarUrl: resolveAvatarUrl(row.avatar_url ?? "", row.username),
    tier,
    connections: [],
  }
}

function resolveTier(value: string | null): CommunityUser["tier"] {
  if (!value) return "peripheral"
  return communityTierValues.includes(value as CommunityUser["tier"]) ? (value as CommunityUser["tier"]) : "peripheral"
}

function resolveAvatarUrl(avatarUrl: string, username: string): string {
  const trimmed = avatarUrl?.trim()
  if (trimmed) return trimmed
  const safeSeed = username || "sentient"
  return `${avatarBaseUrl}${encodeURIComponent(safeSeed)}`
}
