import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { z, ZodRawShape } from 'zod';
import type { RequiredMcpScope } from '../types.js';
import {
  withMcpGuardrails,
  type McpHandlerExtraLike,
  type OutputGuardResolver,
} from './outputGuard.js';

/** Describe every action a tool can perform, including optional writes and cancellations. */
export interface McpToolAnnotations {
  readOnlyHint: boolean;
  destructiveHint: boolean;
  idempotentHint: boolean;
  openWorldHint: boolean;
}

export interface ToolDefinition<TShape extends ZodRawShape = ZodRawShape> {
  readonly name: string;
  readonly title: string;
  readonly description: string;
  readonly inputSchema: TShape;
  readonly annotations: McpToolAnnotations;
  readonly requiredScope?:
    | RequiredMcpScope
    | ((args: z.infer<z.ZodObject<TShape>>) => RequiredMcpScope);
  readonly guard: OutputGuardResolver<z.infer<z.ZodObject<TShape>>>;
  readonly handler: (
    args: z.infer<z.ZodObject<TShape>>,
    extra: McpHandlerExtraLike,
  ) => Promise<unknown> | unknown;
}

export class McpToolRegistry {
  private readonly tools = new Map<string, ToolDefinition<ZodRawShape>>();

  register<TShape extends ZodRawShape>(definition: ToolDefinition<TShape>): this {
    if (this.tools.has(definition.name)) {
      throw new Error(`Duplicate MCP tool registration: "${definition.name}"`);
    }
    this.tools.set(definition.name, definition as unknown as ToolDefinition<ZodRawShape>);
    return this;
  }

  listToolNames(): string[] {
    return Array.from(this.tools.keys());
  }

  attachToServer(server: McpServer): void {
    for (const def of this.tools.values()) {
      server.registerTool(
        def.name,
        {
          title: def.title,
          description: def.description,
          inputSchema: def.inputSchema,
          annotations: def.annotations,
        },
        withMcpGuardrails(def.handler, def.guard, def.requiredScope),
      );
    }
  }
}
