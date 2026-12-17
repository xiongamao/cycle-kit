import { describe, expect, it } from 'vitest'
import { TOOL_REGISTRY, getTool, isLiveTool } from './registry'

describe('tool registry', () => {
  it('lists the four workbench tools in order with expected status and routes', () => {
    expect(TOOL_REGISTRY.map((tool) => tool.id)).toEqual([
      'fitting',
      'compare',
      'gearing',
      'tire-pressure',
    ])
    expect(TOOL_REGISTRY.map((tool) => tool.index)).toEqual(['01', '02', '03', '04'])

    const live = TOOL_REGISTRY.filter(isLiveTool)
    expect(live.map((tool) => tool.id)).toEqual(['fitting'])
    expect(live[0].to).toBe('/fitting')

    const planned = TOOL_REGISTRY.filter((tool) => tool.status === 'planned')
    expect(planned.map((tool) => tool.id)).toEqual(['compare', 'gearing', 'tire-pressure'])
    for (const tool of planned) {
      expect('to' in tool).toBe(false)
    }
  })

  it('references i18n keys only and resolves tools by id', () => {
    for (const tool of TOOL_REGISTRY) {
      expect(tool.i18nKey).toBe(`tools.${tool.id}`)
    }
    expect(getTool('gearing')?.i18nKey).toBe('tools.gearing')
    expect(getTool('gearing')?.status).toBe('planned')
  })
})
