export const communityTierValues = ["core", "active", "peripheral"] as const

export interface CommunityUser {
  id: string
  username: string
  avatarUrl: string
  tier: typeof communityTierValues[number]
  connections: string[]
}


