export type ToolId = 'fitting' | 'compare' | 'gearing' | 'tire-pressure'

export type LiveToolId = 'fitting' | 'gearing'

export type PlannedToolId = Exclude<ToolId, LiveToolId>

export type ToolStatus = 'live' | 'planned'

export type ToolI18nKey = `tools.${ToolId}`

export interface LiveToolDefinition {
  id: LiveToolId
  index: string
  status: 'live'
  i18nKey: ToolI18nKey
  to: '/fitting' | '/gearing'
}

export interface PlannedToolDefinition {
  id: PlannedToolId
  index: string
  status: 'planned'
  i18nKey: ToolI18nKey
}

export type ToolDefinition = LiveToolDefinition | PlannedToolDefinition

export const TOOL_REGISTRY = [
  { id: 'fitting', index: '01', status: 'live', i18nKey: 'tools.fitting', to: '/fitting' },
  { id: 'compare', index: '02', status: 'planned', i18nKey: 'tools.compare' },
  { id: 'gearing', index: '03', status: 'live', i18nKey: 'tools.gearing', to: '/gearing' },
  { id: 'tire-pressure', index: '04', status: 'planned', i18nKey: 'tools.tire-pressure' },
] as const satisfies readonly ToolDefinition[]

export function isLiveTool<T extends ToolDefinition>(
  tool: T,
): tool is T & LiveToolDefinition {
  return tool.status === 'live'
}

export function isPlannedTool<T extends ToolDefinition>(
  tool: T,
): tool is T & { id: PlannedToolId; status: 'planned' } {
  return tool.status === 'planned'
}

export function getTool(id: ToolId): ToolDefinition | undefined {
  return TOOL_REGISTRY.find((tool) => tool.id === id)
}
