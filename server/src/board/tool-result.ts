// What a tool on /mcp answers: the board's tools (mcp.ts) and the world's manager's (manager/tools.ts). An agent reads
// plain words (spec/docs/model.md, Names): the isolates around the names in a sentence, and the direction mark in front
// of it, are for a screen, so every answer and every refusal is made here, without them.
import { plainWords } from '../one-line.ts';

export interface ToolResult { content: Array<{ type: 'text'; text: string } | { type: 'image'; data: string; mimeType: string }>; structuredContent?: Record<string, unknown>; isError: boolean }

/** A tool's answer: its data, and the same as JSON text; with `image`, a picture after the text. */
export function ok(data: Record<string, unknown>, image?: { data: string; mimeType: string }): ToolResult {
  const plain = plainWords(data);
  return { content: [{ type: 'text', text: JSON.stringify(plain) }, ...(image ? [{ type: 'image' as const, ...image }] : [])], structuredContent: plain, isError: false };
}

/** What a tool refuses, in words. */
export const bad = (text: string): ToolResult => ({ content: [{ type: 'text', text: plainWords(text) }], isError: true });
