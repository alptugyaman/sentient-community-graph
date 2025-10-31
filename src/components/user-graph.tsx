import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react"
import type { CSSProperties, JSX, RefObject } from "react"

import type { CommunityUser } from "../types/community"

export function UserGraph({ users, featuredUserId, onPulseComplete }: UserGraphProps): JSX.Element {
  if (!users.length) return <div className="empty-state">Henüz kullanıcı eklenmedi.</div>

  const containerRef = useRef<HTMLDivElement | null>(null)
  const { width, height } = useGraphDimensions({ containerRef, fallbackSize: { width: 760, height: 640 } })
  const [scale, setScale] = useState(1)
  const animationTick = useAnimationTick({ isActive: Boolean(width && height) })
  const [hoveredUserId, setHoveredUserId] = useState<string | null>(null)
  const [cursorPosition, setCursorPosition] = useState({ x: 0, y: 0 })
  const [isPointerActive, setIsPointerActive] = useState(false)
  const [activePulseId, setActivePulseId] = useState<string | null>(null)

  const nodes = useMemo(() => {
    if (!width || !height) return [] as GraphNode[]
    return computeGraphLayout({ users, width, height })
  }, [users, width, height])

  const animatedNodes = useMemo(() => {
    return nodes.map((node, index) => {
      const amplitude = node.tier === "core" ? 11 : node.tier === "active" ? 9 : 6.5
      const speed = 0.38 + (index % 9) * 0.055
      const phase = index * 0.85
      const offsetX = Math.sin(animationTick * speed + phase) * amplitude
      const offsetY = Math.cos(animationTick * (speed + 0.08) + phase) * amplitude

      return {
        ...node,
        x: node.x + offsetX,
        y: node.y + offsetY,
      }
    })
  }, [animationTick, nodes])

  useEffect(() => {
    if (!featuredUserId) return
    setActivePulseId(featuredUserId)
    const timeoutId = window.setTimeout(() => {
      setActivePulseId(null)
      onPulseComplete?.()
    }, 2200)

    return () => window.clearTimeout(timeoutId)
  }, [featuredUserId, onPulseComplete])

  const handleWheel = useCallback((event: React.WheelEvent<HTMLDivElement>) => {
    event.preventDefault()
    const zoomFactor = 0.0015
    const minScale = 0.5
    const maxScale = 2.8

    setScale((previous) => {
      const next = previous - event.deltaY * zoomFactor
      if (next < minScale) return minScale
      if (next > maxScale) return maxScale
      return Number(next.toFixed(3))
    })
  }, [])

  const handlePointerMove = useCallback((event: React.MouseEvent<HTMLDivElement>) => {
    const rect = containerRef.current?.getBoundingClientRect()
    if (!rect) return
    setCursorPosition({ x: event.clientX - rect.left, y: event.clientY - rect.top })
  }, [])

  const handlePointerEnter = useCallback((event: React.MouseEvent<HTMLDivElement>) => {
    setIsPointerActive(true)
    handlePointerMove(event)
  }, [handlePointerMove])

  const handlePointerLeave = useCallback(() => {
    setIsPointerActive(false)
    setHoveredUserId(null)
  }, [])

  const transform = useMemo(() => {
    if (!width || !height) return ""
    const centerX = width / 2
    const centerY = height / 2
    return `translate(${centerX} ${centerY}) scale(${scale}) translate(${-centerX} ${-centerY})`
  }, [height, scale, width])

  const hoveredNode = useMemo(() => {
    if (!hoveredUserId) return undefined
    return animatedNodes.find((node) => node.id === hoveredUserId)
  }, [animatedNodes, hoveredUserId])

  const connectedUserIds = useMemo(() => {
    if (!hoveredNode) return new Set<string>()
    return new Set<string>(hoveredNode.connections)
  }, [hoveredNode])

  const hoverEdges = useMemo(() => {
    if (!hoveredNode) return []

    return hoveredNode.connections
      .map((targetId) => {
        const target = animatedNodes.find((node) => node.id === targetId)
        if (!target) return null
        return {
          id: `${hoveredNode.id}-${target.id}`,
          source: hoveredNode,
          target,
        }
      })
      .filter(Boolean) as GraphEdge[]
  }, [animatedNodes, hoveredNode])

  const surfaceStyle = useMemo<GraphSurfaceStyle>(() => {
    return {
      "--cursor-x": `${cursorPosition.x}px`,
      "--cursor-y": `${cursorPosition.y}px`,
      "--lens-active": isPointerActive ? 1 : 0,
    }
  }, [cursorPosition.x, cursorPosition.y, isPointerActive])

  return (
    <div
      ref={containerRef}
      className="graph-surface"
      onWheel={handleWheel}
      onMouseMove={handlePointerMove}
      onMouseEnter={handlePointerEnter}
      onMouseLeave={handlePointerLeave}
      style={surfaceStyle}
    >
      <svg role="img" aria-label="Sentient topluluk grafiği" viewBox={`0 0 ${width} ${height}`}>
        <Defs nodes={animatedNodes} />
        <BackgroundRings width={width} height={height} transform={transform} />
        <HoverEdges edges={hoverEdges} transform={transform} />
        <Nodes
          nodes={animatedNodes}
          transform={transform}
          hoveredUserId={hoveredUserId}
          connectedUserIds={connectedUserIds}
          onHoverChange={setHoveredUserId}
          activePulseId={activePulseId}
        />
      </svg>
    </div>
  )
}

function Defs({ nodes }: DefsProps): JSX.Element {
  return (
    <defs>
      <filter id="node-shadow" x="-40%" y="-40%" width="180%" height="180%">
        <feDropShadow dx="0" dy="8" stdDeviation="12" floodColor="rgba(20, 8, 16, 0.55)" />
      </filter>
      <radialGradient id="halo-gradient" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stopColor="rgba(255, 122, 180, 0.82)" />
        <stop offset="100%" stopColor="rgba(255, 122, 180, 0)" />
      </radialGradient>
      {nodes.map((node) => (
        <clipPath id={node.clipPathId} key={node.clipPathId} clipPathUnits="userSpaceOnUse">
          <circle cx={node.x} cy={node.y} r={node.avatarRadius} />
        </clipPath>
      ))}
    </defs>
  )
}

function BackgroundRings({ width, height, transform }: BackgroundRingsProps): JSX.Element {
  if (!width || !height) return <g />

  const centerX = width / 2
  const centerY = height / 2
  const maxRadius = Math.min(width, height) * 0.45
  const ringCount = 6
  const ringGap = maxRadius / ringCount

  return (
    <g className="graph-rings" transform={transform}>
      {Array.from({ length: ringCount }).map((_, index) => {
        const radius = ringGap * (index + 1)
        const opacity = 0.05 + index * 0.04
        const dashArray = index % 2 === 0 ? "12 18" : "6 14"

        return (
          <circle
            key={`ring-${radius}`}
            cx={centerX}
            cy={centerY}
            r={radius}
            fill="none"
            stroke={`rgba(255, 120, 180, ${opacity.toFixed(2)})`}
            strokeWidth={index === ringCount - 1 ? 1.6 : 1.1}
            strokeDasharray={dashArray}
          />
        )
      })}
    </g>
  )
}

function HoverEdges({ edges, transform }: HoverEdgesProps): JSX.Element {
  if (!edges.length) return <g />

  return (
    <g className="graph-edges" transform={transform}>
      {edges.map((edge) => (
        <line
          key={edge.id}
          x1={edge.source.x}
          y1={edge.source.y}
          x2={edge.target.x}
          y2={edge.target.y}
          stroke="rgba(255, 132, 192, 0.45)"
          strokeWidth={1.6}
          strokeLinecap="round"
        />
      ))}
    </g>
  )
}

function Nodes({
  nodes,
  transform,
  hoveredUserId,
  connectedUserIds,
  onHoverChange,
  activePulseId,
}: NodesProps): JSX.Element {
  return (
    <g className="graph-nodes" transform={transform}>
      {nodes.map((node) => (
        <g
          key={node.id}
          filter="url(#node-shadow)"
          transform={buildScaleTransform({ node, hoveredUserId, activePulseId })}
          style={{ opacity: resolveNodeOpacity({ nodeId: node.id, hoveredUserId, connectedUserIds }) }}
          onMouseEnter={() => onHoverChange(node.id)}
          onMouseLeave={() => onHoverChange(null)}
          onFocus={() => onHoverChange(node.id)}
          onBlur={() => onHoverChange(null)}
          tabIndex={0}
        >
          {activePulseId === node.id && (
            <circle
              cx={node.x}
              cy={node.y}
              r={node.avatarRadius + 14}
              className="node-pulse"
              stroke="rgba(255, 140, 200, 0.55)"
              fill="none"
            />
          )}
          <circle
            cx={node.x}
            cy={node.y}
            r={node.avatarRadius + 10}
            fill={selectNodeHalo({ tier: node.tier })}
            opacity={resolveHaloOpacity({ nodeId: node.id, hoveredUserId, connectedUserIds })}
          />
          <image
            href={node.avatarUrl}
            x={node.x - node.avatarRadius}
            y={node.y - node.avatarRadius}
            width={node.avatarRadius * 2}
            height={node.avatarRadius * 2}
            clipPath={`url(#${node.clipPathId})`}
            preserveAspectRatio="xMidYMid slice"
            opacity={resolveAvatarOpacity({ nodeId: node.id, hoveredUserId, connectedUserIds })}
          />
          <circle
            cx={node.x}
            cy={node.y}
            r={node.avatarRadius - 1}
            fill="transparent"
            stroke={selectNodeStroke({ tier: node.tier })}
            strokeWidth={resolveStrokeWidth({ nodeId: node.id, hoveredUserId })}
            opacity={resolveStrokeOpacity({ nodeId: node.id, hoveredUserId, connectedUserIds })}
          />
          <NodeLabel node={node} />
        </g>
      ))}
    </g>
  )
}

function NodeLabel({ node }: NodeLabelProps): JSX.Element {
  const labelY = node.y + node.avatarRadius + 20
  const labelBackgroundWidth = Math.max(node.username.length * 7.8, 72)

  return (
    <g>
      <rect
        x={node.x - labelBackgroundWidth / 2}
        y={labelY - 26}
        width={labelBackgroundWidth}
        height={26}
        rx={2}
        fill="rgba(26, 8, 18, 0.78)"
        stroke="rgba(255, 120, 170, 0.35)"
      />
      <text
        x={node.x}
        y={labelY - 7}
        textAnchor="middle"
        fontSize={12.4}
        fontWeight={500}
        fill="rgba(255, 220, 232, 0.92)"
        style={{ letterSpacing: "0.02em" }}
      >
        {node.username}
      </text>
    </g>
  )
}

function useGraphDimensions({ containerRef, fallbackSize }: UseGraphDimensionsParams): UseGraphDimensionsResult {
  const [dimensions, setDimensions] = useState(fallbackSize)

  useLayoutEffect(() => {
    const element = containerRef.current
    if (!element) return

    if (typeof ResizeObserver === "undefined") {
      setDimensions(fallbackSize)
      return
    }

    const observer = new ResizeObserver((entries) => {
      const entry = entries[0]
      const box = entry?.contentRect

      if (!box) return

      const nextWidth = Math.max(box.width, fallbackSize.width)
      const nextHeight = Math.max(box.height, fallbackSize.height)
      setDimensions({ width: nextWidth, height: nextHeight })
    })

    observer.observe(element)

    return () => observer.disconnect()
  }, [containerRef, fallbackSize.height, fallbackSize.width])

  return dimensions
}

function computeGraphLayout({ users, width, height }: ComputeGraphLayoutParams): GraphNode[] {
  const centerX = width / 2
  const centerY = height / 2
  const maxDistance = Math.min(width, height) * 0.45
  const baseRadius = Math.max(24, Math.min(40, Math.min(width, height) * 0.045))
  const goldenAngle = Math.PI * (3 - Math.sqrt(5))

  return users.map((user, index) => {
    const strength = Math.min(user.connections.length, 8)
    const avatarRadius = Math.max(22, Math.min(baseRadius + strength * 2.4, 48))
    const total = Math.max(users.length - 1, 1)
    const ratio = users.length === 1 ? 0 : index / total
    const distance = Math.pow(ratio, 0.82) * maxDistance
    const angle = goldenAngle * index
    const x = centerX + Math.cos(angle) * distance
    const y = centerY + Math.sin(angle) * distance

    return {
      ...user,
      x,
      y,
      avatarRadius,
      clipPathId: `clip-${user.id}`,
    }
  })
}

function selectNodeHalo({ tier }: SelectNodeHaloParams): string {
  if (tier === "core") return "rgba(255, 120, 190, 0.42)"
  if (tier === "active") return "rgba(255, 120, 190, 0.32)"
  return "rgba(255, 120, 190, 0.26)"
}

function selectNodeStroke({ tier }: SelectNodeStrokeParams): string {
  if (tier === "core") return "rgba(236, 168, 198, 0.92)"
  if (tier === "active") return "rgba(236, 150, 188, 0.9)"
  return "rgba(236, 130, 176, 0.85)"
}

function buildScaleTransform({ node, hoveredUserId, activePulseId }: BuildScaleTransformParams): string | undefined {
  const isHovered = node.id === hoveredUserId
  const isPulsing = node.id === activePulseId
  const scaleFactor = isHovered ? 1.08 : isPulsing ? 1.05 : 1

  if (scaleFactor === 1) return undefined
  return `translate(${node.x} ${node.y}) scale(${scaleFactor}) translate(${-node.x} ${-node.y})`
}

function resolveNodeOpacity({ nodeId, hoveredUserId, connectedUserIds }: ResolveOpacityParams): number {
  if (!hoveredUserId) return 1
  if (nodeId === hoveredUserId) return 1
  if (connectedUserIds.has(nodeId)) return 0.85
  return 0.35
}

function resolveHaloOpacity({ nodeId, hoveredUserId, connectedUserIds }: ResolveOpacityParams): number {
  if (!hoveredUserId) return 0.78
  if (nodeId === hoveredUserId) return 0.95
  if (connectedUserIds.has(nodeId)) return 0.72
  return 0.38
}

function resolveAvatarOpacity({ nodeId, hoveredUserId, connectedUserIds }: ResolveOpacityParams): number {
  if (!hoveredUserId) return 1
  if (nodeId === hoveredUserId) return 1
  if (connectedUserIds.has(nodeId)) return 0.92
  return 0.55
}

function resolveStrokeWidth({ nodeId, hoveredUserId }: ResolveStrokeWidthParams): number {
  if (nodeId === hoveredUserId) return 2.6
  return hoveredUserId ? 1.8 : 2.2
}

function resolveStrokeOpacity({ nodeId, hoveredUserId, connectedUserIds }: ResolveOpacityParams): number {
  if (!hoveredUserId) return 0.95
  if (nodeId === hoveredUserId) return 1
  if (connectedUserIds.has(nodeId)) return 0.85
  return 0.45
}

export interface UserGraphProps {
  users: CommunityUser[]
  featuredUserId?: string | null
  onPulseComplete?: () => void
}

interface DefsProps {
  nodes: GraphNode[]
}

interface BackgroundRingsProps {
  width: number
  height: number
  transform: string
}

interface HoverEdgesProps {
  edges: GraphEdge[]
  transform: string
}

interface NodesProps {
  nodes: GraphNode[]
  transform: string
  hoveredUserId: string | null
  connectedUserIds: Set<string>
  onHoverChange: (nodeId: string | null) => void
  activePulseId: string | null
}

interface NodeLabelProps {
  node: GraphNode
}

interface UseGraphDimensionsParams {
  containerRef: RefObject<HTMLDivElement | null>
  fallbackSize: GraphSize
}

interface UseGraphDimensionsResult extends GraphSize { }

interface GraphNode extends CommunityUser {
  x: number
  y: number
  avatarRadius: number
  clipPathId: string
}

interface GraphEdge {
  id: string
  source: GraphNode
  target: GraphNode
}

interface GraphSize {
  width: number
  height: number
}

interface ComputeGraphLayoutParams {
  users: CommunityUser[]
  width: number
  height: number
}

interface SelectNodeHaloParams {
  tier: CommunityUser["tier"]
}

interface SelectNodeStrokeParams {
  tier: CommunityUser["tier"]
}

interface BuildScaleTransformParams {
  node: GraphNode
  hoveredUserId: string | null
  activePulseId: string | null
}

interface ResolveOpacityParams {
  nodeId: string
  hoveredUserId: string | null
  connectedUserIds: Set<string>
}

interface ResolveStrokeWidthParams {
  nodeId: string
  hoveredUserId: string | null
}

interface UseAnimationTickParams {
  isActive: boolean
}

interface GraphSurfaceStyle extends CSSProperties {
  "--cursor-x"?: string
  "--cursor-y"?: string
  "--lens-active"?: number
}

function useAnimationTick({ isActive }: UseAnimationTickParams): number {
  const [tick, setTick] = useState(0)

  useLayoutEffect(() => {
    if (!isActive) return

    let rafId: number
    let previous = performance.now()

    const frame = (time: number) => {
      const delta = time - previous
      previous = time
      setTick((current) => current + delta * 0.0015)
      rafId = requestAnimationFrame(frame)
    }

    rafId = requestAnimationFrame(frame)

    return () => cancelAnimationFrame(rafId)
  }, [isActive])

  return tick
}

